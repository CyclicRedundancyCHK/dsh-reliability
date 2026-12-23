# 验证记录

[English](verification.md) · [项目首页](../README.zh-CN.md) · [问题索引](reports.zh-CN.md)

记录日期为 2026 年 12 月 23 日。[验收提交](https://github.com/CyclicRedundancyCHK/deepseek-harness/tree/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c)的 Git 源码树为 `b7d0e83d14890b4fa8bb59726edfe28783f1e74b`，与真实 API 测试的源码一致。[后一笔提交](https://github.com/CyclicRedundancyCHK/deepseek-harness/commit/a0ecbb0a39d3a86b7bad84f54e17b635bbd052d1)只更新两份 README 和翻译校验记录。[这组改动](https://github.com/CyclicRedundancyCHK/deepseek-harness/compare/684825d3926fbee3a67d222413503f5c50e300ea...b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c)基于已有基础额度切换功能的实验分支。为便于审阅，提交按模块拆分，彼此可能存在依赖。复测请使用合并后的版本。

## 官方 Web 的标题写回

在本仓库的干净副本中执行，准备 Node.js 24.22.3、npm 和 pnpm 11.28.5。宿主测试使用已发布的 CLI、临时回环端口和一次性配置，只终止自己启动的进程。安装包时可能访问 npm 软件源，测试不会向模型发消息。

```sh
npm test
npm pack --ignore-scripts
npm install --prefix .runtime --ignore-scripts --no-save --no-audit --no-fund @deepseek-ai/dsh@0.3.0-rc.4
node test/host.js .runtime/node_modules/@deepseek-ai/dsh/lib/bin.js dsh-title-checkpoint-0.1.0.tgz
```

[宿主测试](../test/host.js)新建工作区和会话，等首次缓存写入，然后改名。等待一秒后检查磁盘缓存，强制停止进程，使用同一份配置重启，从第一次 `session/list` 返回的缓存投影读取标题。下表记录 Windows 命令行与宿主接口的结果，未测量浏览器渲染。

| DSH Web 0.3.0-rc.4 | 磁盘有新标题 | 第一份列表有新标题 |
| --- | --- | --- |
| 官方原版 | 否 | 否 |
| 安装打包插件 | 是 | 是 |
| 卸载后新建会话 | 否 | 否 |

这只验证了一个时间窗口。磁盘延迟、宿主并发写入或更早退出都可能改变结果。缓存缺少新标题不能说明原始日志已丢失。源码分支里另有[缺失标题补读逻辑](https://github.com/CyclicRedundancyCHK/deepseek-harness/blob/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c/packages/client/ui-workspace/src/client/missing-titles.ts)。

## 同回合主备接手

**模型请求使用真实 API，额度错误由本地模拟。** 此前隔离 Web 实测只向两家官方端点发送合成任务。OpenAI 和 DeepSeek 各有两次 HTTP 请求，全部返回 200。没有故意消耗完真实额度。公开材料不含密钥、原始会话或推理内容。

| 阶段 | 实际观察 |
| --- | --- |
| 第 1 回合第 1 步 | `gpt-6.3-astra` 以 `medium` 强度请求 `api.openai.com/v1/responses`，工具 A 执行一次。 |
| 第 1 回合第 2 步 | 下一次主模型请求发出前，本地钩子注入 `429 insufficient_quota`。这一步已发布内容块为 0，新启动工具数为 0。 |
| 第 1 回合第 2 至 3 步 | `deepseek-flash` 通过 `api.deepseek.com/anthropic/v1/messages` 接收 A 回执，精确取值调用 B 一次，并返回 B 的结果。此时只提供 B，没有转发 OpenAI 推理字段。 |
| 两次 DeepSeek 请求 | 均设置 `thinking=enabled` 和 `high`。响应中非空思考块分别为 1 个和 0 个。 |
| 重启后的第 2 回合 | 原会话回到 OpenAI，可再次使用两个工具。日志条数从 18 增至 31、44，原记录前缀保持不变。 |

[公开离线矩阵](handoff.zh-CN.md)通过 76/76，网络请求为 0。另一次本地合成压力测试用时 80 分 41 秒，共 161 批、2,984 回合。1,170 条接手链中，A、B 和恢复主模型各发生 1,170 次。拒绝重复执行 390 次，拒绝开始输出后的接手 161 次。此处测量的是离线回放行为，不能据此推断供应商可用率。

## 平台与版本对照

- **Windows 沙箱。** 继承权限的目录下，48 项中有 25 项在命令执行前被拒。换成同一父目录下新建的专用根目录后通过 48/48。没有重写现有 ACL。受保护的子项和私有临时目录仍可能拒绝访问。
- **PowerShell 7.7.0。** 固定版本、受限令牌下的标准输出捕获从 0/64 变为 64/64。只在捕获准备阶段命中特定 Win32 错误 5 时改用同步管道，保留原令牌与策略。458 个严格原生对照点中 441 个一致、13 个不同、4 个缺少原生结果。提前关管、异常类型、受限语言转换仍有差异。
- **WSL 与 Ubuntu 24.04。** 子目录、登录和拒绝场景共通过 81/81，其中包含注入故障。另有 18 例使用 Windows 侧长 300 至 318 个 UTF-16 码元的挂载路径。16 次进程重启都保留了目录和会话身份。换端口或浏览器环境仍可能先显示空白页。请先选回原工作区和旧会话，再判断是否丢失数据。
- **第 45 项。** 依照原帖构造的依赖组合在 `687f282e8625` 复现 `persona-prefix` 重复注册。起始提交 `684825d3926f` 已经通过同组 28/28 次操作。另一个预设选择时序问题从 72 次中错选 60 次降至 72 次中 0 次。历史故障消失不计为本轮修复。
- **第 50 项。** 关闭累计总量限制并设置深度 3，合成任务树达到 146 个会话，含根会话。`maxTotalSubagents` 默认最多 32 个后代，`maxDirectSubagents: 0` 表示不开启单独的直属限制。复现 React 错误 185 后，复测运行 20 分钟，涉及 32 个子任务、192 次压缩和 384 条回执。重启后全部子任务可见，用量与合成记录一致。没有核对供应商真实账单。

[仅修改测试的补丁](../patches/web-restart-workspace.patch)从创建响应读取 `workspace.workspaceId`，并核对重启前后的实际路径。进入[示例](handoff.zh-CN.md)中的固定提交副本，执行 `git apply --check ../dsh-reliability/patches/web-restart-workspace.patch`。补丁单独提供，不在验收源码中。它也在上游 `9e7a0955611d` 上通过了应用检查。该操作只检查补丁上下文。

## 回归范围

按[示例](handoff.zh-CN.md)完成源码依赖安装后，在源码根目录运行下列发布检查。桌面和原生用例还需要对应平台的工具链。

```sh
pnpm run build:artifacts
pnpm run build:check
pnpm run doc-sync
pnpm run lint
pnpm run test:expected apps/cli/tests/profiles/sdk/ --maxWorkers=3
pnpm exec vitest run --maxWorkers=4 packages/core/agent-loop/tests packages/llm/llm-retry/tests packages/llm/llm-pi-ai/tests packages/llm/llm-deepseek/tests packages/subagent/subagent/tests packages/shell/ packages/sandbox/sandbox-windows-acl/tests packages/workspace/workspace/tests packages/session/session-projection-cache/tests packages/session/session-title/tests packages/core/session-store/tests
```

Windows 发布副本通过了 8 项产物构建、2 项汇总构建检查、43 项文档检查、15 个 SDK 用例和 4,238 个选定回归用例，另有 6 项跳过。lint 扫描 8,549 个文件，警告和错误均为 0。选定集含 Unix 目录搜索权限和沙箱拒绝等有平台条件的用例。跳过不计入通过。

更早的大范围 Windows 与 WSL 回归去重后为 24,248 项。24,047 项两端通过，24,245 项至少一端通过。Windows 有 4 个文件符号链接用例因 `EPERM` 失败，在 WSL 通过。另有 3 项两端均未执行，分别是 macOS 内核架构、真实键鼠按压和释放、无压缩模式中的损坏压缩子帧。显式纳入排除路径的附加覆盖检查在 139 个文件中覆盖 5,100/5,212 个分支。仍有跨平台验证缺口。
