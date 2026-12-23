# Contributing to this community project

This repository owns a host plugin, an offline example and the verification notes. The [source branch](https://github.com/CyclicRedundancyCHK/deepseek-harness/tree/community/reliability-0.2.3-alpha.4) contains the integrated Harness changes. Follow [DeepSeek's guide](https://github.com/deepseek-ai/deepseek-harness/blob/master/CONTRIBUTING.md) for upstream participation. Direct issues about this project to this repository.

## Reproduce a problem

Include the OS, Node and DSH versions, profile type, relevant commit or release, minimal synthetic steps and the observed result. Describe which step failed. Review the [privacy checklist](SECURITY.md) first. Keep reports of a historical upstream issue separate from evidence of a regression in this project.

## Verify a change

1. Use Node.js 24.22.3 and pnpm 11.28.5. Run `npm test` and `git diff --check`.
2. For host changes, run the [packed CLI test](docs/verification.md). Preserve the stock, installed and removed controls. Inspect `npm pack --dry-run --ignore-scripts`. The archive contains the manifest, plugin entry, patch, both READMEs and license.
3. For a provider change, run the [offline matrix](docs/handoff.md) from the matched source checkout. Keep test credentials synthetic. A new live API run requires separate authorization.
4. Keep the English and Chinese instructions in sync. Use permanent source links and give the limits of any measurement. Submit one focused change with a regression test and list skipped checks.

## 中文

本仓库维护宿主插件、离线示例和验证记录。完整 Harness 改动位于[源码分支](https://github.com/CyclicRedundancyCHK/deepseek-harness/tree/community/reliability-0.2.3-alpha.4)。上游参与方式以[官方指南](https://github.com/deepseek-ai/deepseek-harness/blob/master/CONTRIBUTING.zh.md)为准。与本项目直接相关的问题请在本仓库反馈。

反馈请注明系统、Node 和 DSH 版本、配置类型、提交号或版本号、合成复现步骤及失败位置。先看[隐私检查清单](SECURITY.md)，区分上游历史问题与本项目回归。

使用 Node.js 24.22.3 和 pnpm 11.28.5，执行 `npm test` 和 `git diff --check`。宿主改动需复跑[打包测试](docs/verification.zh-CN.md)，保留原版、安装和卸载三组对照。用 `npm pack --dry-run --ignore-scripts` 检查包内只有清单、入口、补丁、两份 README 和许可证。模型相关改动在配套源码上跑[离线矩阵](docs/handoff.zh-CN.md)。使用合成凭据，实测付费接口前须单独获得授权。提交时同步两种语言，使用固定源码链接，注明验证边界、回归用例和跳过项。
