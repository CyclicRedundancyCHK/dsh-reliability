# DeepSeek Harness 可靠性工具

[English](README.md) · 简体中文 · [验证记录](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/verification.zh-CN.md) · [社区问题索引](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/reports.zh-CN.md)

这是一个独立的社区项目。按需要选择直接安装插件或运行分支源码。

| 你遇到的问题 | 使用入口 | 验证版本 |
| --- | --- | --- |
| 异常退出后，重启时列表暂时看不到新标题 | 安装下方的 `dsh-title-checkpoint` 插件 | 官方 DSH Web `0.3.0-rc.4` |
| 主模型额度耗尽，希望备用模型接着用工具完成同一回合 | 按[离线示例](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/handoff.zh-CN.md)运行[验收版源码](https://github.com/CyclicRedundancyCHK/deepseek-harness/tree/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c) | 修改过的 Harness `0.2.3-alpha.4` |
| 排查 Windows、PowerShell、WSL、预设或子任务异常 | [按原帖找处理方法、源码和剩余限制](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/reports.zh-CN.md) | 源码分支与复现实验 |

**插件只处理标题写回。** 同回合接手和平台修复依赖分支里的智能体循环、模型适配器和平台包。安装插件不会替换这些组件。

## 试用标题插件

有些标题在回合结束后才生成。如果进程在下次缓存写入前退出，即使会话日志里已经有了新标题，重启后的第一屏也可能显示旧文字。插件收到 `session/title` 事件时，会请宿主立即保存该会话的投影缓存。

使用 Node.js 24.22.3 和 DSH 0.3.0-rc.4 的 Web 配置。修改插件前先停止测试主机。从 [v0.1.0](https://github.com/CyclicRedundancyCHK/dsh-reliability/releases/tag/v0.1.0) 下载插件压缩包和 `SHA256SUMS`，在下载目录新开一个 PowerShell 窗口。以下命令会校验 SHA-256，并使用新的测试配置。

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

打开 DSH 输出的本机地址，新建一个临时会话并改名。需要卸载时，停止测试主机后在同一个窗口执行下面的命令。

```powershell
dsh plugin --profile web remove dsh-title-checkpoint
```

关闭窗口后，临时环境设置随之失效。测试配置仍保存在 `$trial` 下。卸载会保留已有会话。要在一次性数据上对比强制退出前后的结果，参见[宿主实测](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/verification.zh-CN.md)。

宿主的缓存接口可能同时写入会话日志和所有带版本的投影，会增加磁盘写入。插件会合并同一轮事件分发里的改名，单个会话写入时最多再排一次。如果进程在写完前退出，新标题依然可能来不及进入缓存。插件本身没有运行时依赖、模型请求或遥测。

## 跟踪一次跨模型工具接手

在[免密钥示例](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/handoff.zh-CN.md)中，OpenAI 先调用 A。下一步输出内容前，本地测试程序模拟额度错误。DeepSeek 开启 thinking，读取获准转交的回执，调用 B 并返回结果。下一条用户消息回到 OpenAI。示例用合成响应运行两个适配器，并阻止测试进程建立对外 TCP 连接。

[验收记录](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/docs/verification.zh-CN.md)分别列出了离线回放和此前两家官方 API 实测的结果。两者的额度错误都由本地模拟。

## 项目范围

本项目遵循[上游贡献指南](https://github.com/deepseek-ai/deepseek-harness/blob/master/CONTRIBUTING.zh.md)。提交改进前请读[协作说明](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/CONTRIBUTING.md)，分享诊断信息前请读[安全说明](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/SECURITY.md)。项目使用 [MIT 许可证](https://github.com/CyclicRedundancyCHK/dsh-reliability/blob/main/LICENSE)。
