# Verification record

[中文](verification.zh-CN.md) · [Overview](../README.md) · [Source index](reports.md)

Recorded on 23 December 2026. The [source snapshot](https://github.com/CyclicRedundancyCHK/deepseek-harness/tree/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c) has Git tree `b7d0e83d14890b4fa8bb59726edfe28783f1e74b`. It matches the source used for the live test. The [next commit](https://github.com/CyclicRedundancyCHK/deepseek-harness/commit/a0ecbb0a39d3a86b7bad84f54e17b635bbd052d1) changes only the two README files and their translation record. The [series](https://github.com/CyclicRedundancyCHK/deepseek-harness/compare/684825d3926fbee3a67d222413503f5c50e300ea...b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c) builds on an experimental branch that already had basic quota failover. Use the integrated revision for testing. The individual commits group related files for review and can depend on each other.

## Title checkpoint on stock Web

Run from a clean checkout of this repository with Node.js 24.22.3, npm and pnpm 11.28.5 available. The host test uses the released CLI, ephemeral loopback ports and throwaway profiles. It terminates only its own child processes. Package installation can access the registry. No model prompt is sent.

```sh
npm test
npm pack --ignore-scripts
npm install --prefix .runtime --ignore-scripts --no-save --no-audit --no-fund @deepseek-ai/dsh@0.3.0-rc.4
node test/host.js .runtime/node_modules/@deepseek-ai/dsh/lib/bin.js dsh-title-checkpoint-0.1.0.tgz
```

The [host test](../test/host.js) creates a workspace and a session, waits for the initial checkpoint, renames the session, waits one second and checks the cache. It then forcibly stops the process, restarts it with the same profile and reads the title from the first cached `session/list` response. These are Windows results from the CLI and host API. The test does not measure browser rendering.

| DSH Web 0.3.0-rc.4 | New title on disk | New title in first list |
| --- | --- | --- |
| Stock | No | No |
| Packed plugin installed | Yes | Yes |
| Plugin removed, fresh session | No | No |

This reproduces one timing window. Storage delays, concurrent host writes or an earlier crash can change the outcome. A missing cache value alone says nothing about loss of the journal. The fork also has a [separate missing-title read path](https://github.com/CyclicRedundancyCHK/deepseek-harness/blob/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c/packages/client/ui-workspace/src/client/missing-titles.ts).

## Same-turn handoff

**Live model requests, simulated quota error.** The original isolated Web run sent only synthetic work to the official endpoints. Two OpenAI and two DeepSeek requests returned HTTP 200. No real quota was exhausted to cause the switch. No API keys, raw sessions or reasoning payloads are distributed here.

| Stage | Observation |
| --- | --- |
| Turn 1, step 1 | `gpt-6.3-astra` with effort `medium` at `api.openai.com/v1/responses` called A once. |
| Turn 1, step 2 | Before dispatch, a local hook injected `429 insufficient_quota`. Zero content blocks and zero new tools had started in that step. |
| Turn 1, steps 2–3 | `deepseek-flash` at `api.deepseek.com/anthropic/v1/messages` received A's receipt, called B once with that value and returned B's result. Only B was offered. No OpenAI reasoning was forwarded. |
| DeepSeek requests | Both used `thinking=enabled` and `high` effort. The two responses contained one and zero nonempty thinking blocks respectively. |
| Turn 2 after restart | The same session resumed on OpenAI with both tools available. Journal counts grew from 18 to 31 to 44 with earlier prefixes intact. |

The [public offline matrix](handoff.md) passed 76/76 with zero network calls. A separate local synthetic run lasted 80 min 41 s over 161 batches and 2,984 turns. In 1,170 handoffs A, B and return to the primary each occurred 1,170 times. It rejected 390 repeat attempts and 161 attempts after content started. This measures replay behavior, not provider availability.

## Platform comparisons

- **Windows sandbox.** An inherited permissions setup denied 25 of 48 cases before execution. A newly created dedicated root under the same parent passed 48 of 48. No existing ACL was rewritten. A protected child or private temporary directory can still deny access.
- **PowerShell 7.7.0.** Under the restricted token, redirected output went from 0/64 to 64/64 in the fixed-version case. The synchronous pipe fallback targets Win32 error 5 during capture setup, with the same token and policy. Of 458 strict native comparisons, 441 agreed, 13 differed and four lacked a native result. Early closure, exception types and constrained conversions remain limits.
- **WSL on Ubuntu 24.04.** 81/81 combined child-directory, authentication and denial cases passed. Tests included injected faults. A separate 18-case group used mounted paths of 300–318 Windows UTF-16 code units. All 16 process restarts preserved directory and session identity. A new port or browser context can still open a blank view. Select the original workspace and session before inferring data loss.
- **Case 45.** A reconstructed dependency set triggered duplicate `persona-prefix` registration on `687f282e8625`. The starting revision `684825d3926f` already passed 28/28 operations. A distinct preset selection race dropped from 60 incorrect outcomes in 72 trials to zero in 72. The historical failure is not counted as a new fix.
- **Case 50.** With the total limit disabled and depth set to 3, a synthetic tree reached 146 sessions including the root. The default `maxTotalSubagents` is 32 descendants. `maxDirectSubagents: 0` leaves the separate per-parent limit off. After reproducing React error 185, a 20-minute retest used 32 children, 192 compactions and 384 receipts. After restart all children returned and usage matched the synthetic ledger. No provider bill was measured.

A [test-only patch](../patches/web-restart-workspace.patch) reads `workspace.workspaceId` from the creation response and checks the selected path across a restart. From the detached checkout in the [example](handoff.md), run `git apply --check ../dsh-reliability/patches/web-restart-workspace.patch`. The patch is separate from the tested source. It also passed the application check against upstream `9e7a0955611d`. That check verifies patch context only.

## Regression scope

On the source checkout, after the dependency step in the [example](handoff.md), the following commands cover the publication checks. The desktop and native cases require platform-specific tooling.

```sh
pnpm run build:artifacts
pnpm run build:check
pnpm run doc-sync
pnpm run lint
pnpm run test:expected apps/cli/tests/profiles/sdk/ --maxWorkers=3
pnpm exec vitest run --maxWorkers=4 packages/core/agent-loop/tests packages/llm/llm-retry/tests packages/llm/llm-pi-ai/tests packages/llm/llm-deepseek/tests packages/subagent/subagent/tests packages/shell/ packages/sandbox/sandbox-windows-acl/tests packages/workspace/workspace/tests packages/session/session-projection-cache/tests packages/session/session-title/tests packages/core/session-store/tests
```

The Windows publication check passed 8 artifact gates, 2 aggregate build checks, 43 documentation gates, 15 SDK cases and 4,238 selected tests with 6 skipped. Lint reported zero warnings and errors across 8,549 files. The selected tests include platform conditions such as Unix search permissions and sandbox denials. Skips are excluded from passes.

Earlier broader Windows and WSL runs covered a union of 24,248 cases. 24,047 passed on both and 24,245 on at least one. Four Windows file-symlink cases failed with `EPERM` and passed on WSL. Three cases ran on neither platform (macOS kernel architecture, physical key/button events and a corrupt compressed subframe in uncompressed mode). An extra coverage check including excluded paths reached 5,100/5,212 branches across 139 files. Full cross-platform coverage remains open.
