# DeepSeek Harness reliability tools

English · [简体中文](README.zh-CN.md) · [Test results](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/verification.md) · [Community reports](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/reports.md)

Two ways to use this unofficial project. Choose the one that matches your problem.

| Goal | What to use | Compatibility |
| --- | --- | --- |
| Keep a recent title visible on the first list after a crash | Install the small `dsh-title-checkpoint` plugin below | Stock DSH Web `0.3.0-rc.4` |
| Continue a tool-using turn on a backup provider when quota runs out | [Run the offline example](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/handoff.md) against the [tested source](https://github.com/CyclicRedundancyCHK/deepseek-harness/tree/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c) | Modified Harness `0.2.3-alpha.4` |
| Investigate Windows, PowerShell, WSL, presets or subagents | [Find the report, patch and remaining limits](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/reports.md) | Source branch and test notes |

**The plugin only checkpoints titles.** The source branch also changes the agent loop, provider adapters and platform packages. Installing the plugin leaves those components untouched.

## Try the plugin

A title may arrive after the end of a turn. If the process stops before the next cache write, the first session list can show stale text even when the journal contains the rename. This plugin asks the host to checkpoint the session when it receives `session/title`.

Use Node.js 24.22.3 and the Web profile of DSH 0.3.0-rc.4. Stop the test host before changing its plugins. Download both files from [v0.1.0](https://github.com/CyclicRedundancyCHK/dsh-reliability/releases/tag/v0.1.0), compare the SHA-256 digest with `SHA256SUMS`, then run these commands from the download directory. The example uses a new profile in a fresh PowerShell window.

```powershell
$archive = (Resolve-Path -LiteralPath ./dsh-title-checkpoint-0.1.0.tgz).Path
$expected = (Get-Content -LiteralPath ./SHA256SUMS -Raw).Trim()
if ($expected -ne "$((Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash)  dsh-title-checkpoint-0.1.0.tgz") { throw 'Checksum mismatch' }
$trial = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
$env:DSH_HOME = Join-Path $trial 'home'
$env:DSH_AGENTS_HOME = Join-Path $trial 'agents'
dsh plugin --profile web add "$archive"
dsh --profile web --no-open --port 0
```

Open the local URL printed by DSH. Create and rename a disposable session. To remove the plugin, stop the host and use the same shell.

```powershell
dsh plugin --profile web remove dsh-title-checkpoint
```

Close the shell to drop the temporary environment settings. The test profile remains under `$trial`. Removal leaves existing session data intact. For a forced-stop comparison on throwaway data, see [the host test](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/verification.md).

The plugin uses the built-in cache writer, which can flush the session log and all versioned projections. It adds I/O on title changes, coalesces bursts within one event dispatch and queues at most one follow-up per busy session. A crash before the write completes can still lose the latest cache update. The plugin has no runtime dependencies, model calls or telemetry of its own.

## Follow a tool receipt across providers

In the [keyless example](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/handoff.md), OpenAI calls A. A local fixture injects a quota error before the next step emits content. DeepSeek receives the approved receipt with thinking enabled, calls B and returns its result. The next user turn goes back to OpenAI. The example exercises both adapters with synthetic responses and blocks outgoing TCP connections in the test process.

The [validation record](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/verification.md) separates that replay from an earlier live run with both official APIs. The quota error was simulated in both.

## Project boundaries

This is an independent community project. It follows the [upstream contribution guide](https://github.com/deepseek-ai/deepseek-harness/blob/master/CONTRIBUTING.md). Read [CONTRIBUTING](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/CONTRIBUTING.md) for checks and [SECURITY](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/SECURITY.md) before sharing diagnostics. [MIT license](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/LICENSE).
