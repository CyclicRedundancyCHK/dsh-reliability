# Continue a tool-using turn after quota exhaustion

[中文](handoff.zh-CN.md) · [Overview](../README.md) · [Verification](verification.md)

## Run the offline decision matrix

Use Git, Node.js 24.22.3 and pnpm 11.28.5 in a new directory. Cloning and installing packages can use the network. The example runs in a separate process with temporary homes, synthetic tools, a replacement for `fetch` and a TCP connection guard. It takes no API keys and starts no Web server.

```sh
git clone --depth 1 https://github.com/CyclicRedundancyCHK/dsh-reliability.git
git clone --single-branch --branch community/reliability-0.2.3-alpha.4 https://github.com/CyclicRedundancyCHK/deepseek-harness.git dsh-source
cd dsh-source
git switch --detach b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c
pnpm install --frozen-lockfile --ignore-scripts
node ../dsh-reliability/examples/run.mjs
```

The detached revision is the tested source. The branch adds a bilingual README on top. If pnpm reports a stale lockfile, check the revision and pnpm version before changing anything. The title plugin plays no part in this example.

Expect exit code 0 and these counters.

```text
{ passed: 76, total: 76, A: 76, B: 19, network: 0, restores: 76 }
```

Each case has a new in-memory session. In the 19 switch cases B must receive the exact fresh value produced by A. The other cases cover throttling, malformed responses and errors after output. All 76 check the primary route on the next turn. The runner also verifies the journal prefix, the turn number and the native wire formats. A nonzero exit identifies a case or a setup failure. See the [matrix](../examples/handoff.mjs) and [synthetic streams](../examples/offline-sse.mjs).

## Where the decision happens

1. OpenAI issues `read_test_receipt`. It returns fresh random text with no external effect.
2. On step two the fixture returns a synthetic quota error. The [retry policy](https://github.com/CyclicRedundancyCHK/deepseek-harness/blob/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c/packages/llm/llm-retry/src/index.ts) checks the configured primary and the classified failure. A plain rate limit follows retry policy. Once any attempt in that step publishes a content block, the switch window closes.
3. The [handoff projection](https://github.com/CyclicRedundancyCHK/deepseek-harness/blob/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c/packages/core/agent-loop/src/tool-handoff.ts) prepares the backup request from the journal. The receipt crosses as labelled data. Foreign reasoning, call arguments and replay metadata stay out. A is unavailable to the backup for the rest of this turn. The test exposes only `verify_test_receipt` as B.
4. DeepSeek must request B with the value from A. The fixture returns the final answer using B's result and keeps DeepSeek's own reasoning for continuation. The original session remains append-only.
5. The saved primary selection applies on the next turn unless the user has made another selection. The backup can take over once per turn. A backup failure ends the turn.

## Understand the configuration before adapting it

This is the relevant **entry inside an existing test configuration**, using the route names in the example. Do not register a second retry plugin. The snippet assumes configured providers, tool implementations and access to the target models. It contains no authentication or fault injection. Set the primary effort to `medium` in its model selection and enable `thinking` in the DeepSeek adapter. The backup's `reasoningEffort` alone does not enable thinking.

```yaml
- id: llm-retry
  name: '@deepseek-ai/dsh-llm-retry'
  config:
    quotaFailover:
      primary: { provider: openai, model: gpt-6.3-astra }
      backup: { provider: deepseek-official, model: deepseek-flash, reasoningEffort: high }
      handoffToolResults: [read_test_receipt]
```

- Use explicit tool names. An empty list rejects foreign results. Omitting the field or setting it to `null` keeps the original history behavior and can forward foreign history. Authorize the backup provider to receive the conversation and the allowed receipts. The list is not a general data filter.
- The receipt path rejects unapproved, ambiguous, unmatched, unresolved or non-text results. The combined record budget is 16,384 UTF-16 code units including labels and JSON escaping. Keep responses small. Receipt-only tools are blocked for the remainder of the turn. Other permitted tools can still run.
- Real providers can both bill the session. Use synthetic data when testing. A process interruption can leave a tool with `TOOL_OUTCOME_UNKNOWN`. Verify the external outcome before trying it again. Same-turn handoff does not guarantee exactly-once effects for arbitrary tools.

See the [retry contract](https://github.com/CyclicRedundancyCHK/deepseek-harness/blob/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c/packages/llm/llm-retry/README.md), [receipt tests](https://github.com/CyclicRedundancyCHK/deepseek-harness/blob/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c/packages/core/agent-loop/tests/tool-handoff.spec.ts) and [official API test record](verification.md).
