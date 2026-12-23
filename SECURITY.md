# Handling sensitive data

Use disposable profiles and synthetic sessions to reproduce problems. Remove API keys, session identifiers, cookies, local login URLs, private paths, prompts, receipts and raw traces before sharing a report. Never paste an entire profile or a live terminal transcript into an issue.

Before enabling cross-provider handoff, check that the backup is authorized to receive the conversation and the text returned by every allowed tool. Start with an explicit empty `handoffToolResults` list. Add only a reviewed tool whose output is safe to transfer. A provider change cannot undo an external action.

For a suspected security defect, use GitHub's private vulnerability reporting option if available. If unavailable, open a short issue requesting a private contact channel with no sensitive details. Follow [upstream safety guidance](https://github.com/deepseek-ai/deepseek-harness/blob/master/SAFETY.md) for the Harness itself.

## 中文

复现问题时使用临时配置和合成会话。分享前删除密钥、会话标识、Cookie、本地登录链接、私有路径、提示词、回执和原始跟踪记录。不要将完整配置目录或真实终端记录贴进公开问题。

开启跨供应商接手前，确认备用服务可以接收会话以及获准工具返回的文本。先将 `handoffToolResults` 显式设为空列表，仅添加审查过、可转交输出的工具。切换供应商无法撤销已经发生的外部操作。

遇到疑似安全缺陷时，优先使用 GitHub 的私密漏洞报告功能。若入口不可用，请只公开请求私下联系渠道，省略敏感细节。Harness 本身的使用风险见[上游安全说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/SAFETY.md)。
