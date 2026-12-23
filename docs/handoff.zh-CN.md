# 主模型额度耗尽时，在同一回合继续使用工具

[English](handoff.md) · [项目首页](../README.zh-CN.md) · [验证记录](verification.zh-CN.md)

## 在本机跑离线用例

在新目录中使用 Git、Node.js 24.22.3 和 pnpm 11.28.5。克隆仓库和安装依赖时可能需要联网。示例本身在独立进程中使用临时目录、合成工具和替代的 `fetch`，并阻止 TCP 连接。无需填写密钥，也不会启动 Web 服务。

```sh
git clone --depth 1 https://github.com/CyclicRedundancyCHK/dsh-reliability.git
git clone --single-branch --branch community/reliability-0.2.3-alpha.4 https://github.com/CyclicRedundancyCHK/deepseek-harness.git dsh-source
cd dsh-source
git switch --detach b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c
pnpm install --frozen-lockfile --ignore-scripts
node ../dsh-reliability/examples/run.mjs
```

固定提交对应真实验收时的源码。分支顶端在此基础上另有一笔中英文 README 更新。如果 pnpm 提示锁文件过期，请先核对提交号和 pnpm 版本。这个示例不需要安装标题插件。

预期退出码为 0，计数如下。

```text
{ passed: 76, total: 76, A: 76, B: 19, network: 0, restores: 76 }
```

每个用例新建一个内存会话。19 个接手用例中，B 必须收到 A 当次产生的完整值。其余用例覆盖普通限流、响应格式异常和开始输出后的错误。76 个用例都检查下一回合回到主模型。脚本还核对原记录前缀、回合号和两家请求格式。退出码非零时，先根据用例名或启动错误定位。参见[测试矩阵](../examples/handoff.mjs)和[合成事件流](../examples/offline-sse.mjs)。

## 代码在哪一步决定接手

1. OpenAI 调用 `read_test_receipt`。工具 A 只返回一次性随机文本，没有外部副作用。
2. 第二步中，测试程序返回合成额度错误。[重试策略](https://github.com/CyclicRedundancyCHK/deepseek-harness/blob/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c/packages/llm/llm-retry/src/index.ts)核对当前主模型和错误分类。一般限流仍走重试。只要这一步的任意一次尝试已经发布内容块，就不能切换。
3. [接手逻辑](https://github.com/CyclicRedundancyCHK/deepseek-harness/blob/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c/packages/core/agent-loop/src/tool-handoff.ts)根据原始记录为备用模型准备请求。获准的回执作为带标签的数据传递，排除其他模型的推理字段、调用参数和回放元数据。本回合剩余时间内，备用模型无法再调用 A。测试中它只能使用 B，即 `verify_test_receipt`。
4. DeepSeek 必须从回执中取值调用 B。测试程序用 B 的结果生成最终回答，后续请求保留 DeepSeek 自己的思考内容。原始会话只追加记录。
5. 下一回合恢复预先保存的主模型选择。用户另行选过模型时，以新选择为准。每回合最多接手一次，备用请求失败则结束该回合。

## 调整配置前要核对的条件

下面是**现有测试配置中的一个条目**，使用与示例相同的路由名。请勿再注册第二个重试插件。需要事先配置供应商、工具实现及模型访问权限。片段没有认证信息和注入故障的代码。主模型在模型选择中设置 `medium`，DeepSeek 适配器中显式开启 `thinking`。单独配置 `reasoningEffort` 无法保证开启思考。

```yaml
- id: llm-retry
  name: '@deepseek-ai/dsh-llm-retry'
  config:
    quotaFailover:
      primary: { provider: openai, model: gpt-6.3-astra }
      backup: { provider: deepseek-official, model: deepseek-flash, reasoningEffort: high }
      handoffToolResults: [read_test_receipt]
```

- 明确列出工具名。空列表拒绝转交其他路由的结果。省略字段或设为 `null` 会沿用原历史行为，可能把其他路由的历史交给备用模型。应先确认备用服务可以接收会话和获准的回执。这个名单只控制工具结果。
- 未获准、归属不明、无法配对、尚未完成或非文本的回执会阻止接手。所有转交记录合计最多 16,384 个 UTF-16 码元，包含标签和 JSON 转义。请控制回执长度。本回合内，已转交回执的工具会被禁用，其他获准工具仍可执行。
- 两家真实 API 均可能产生费用。测试时使用合成数据。若进程中断后工具状态为 `TOOL_OUTCOME_UNKNOWN`，先核实外部执行结果再决定是否重试。同回合接手无法保证任意外部操作都只执行一次。

另见[重试约定](https://github.com/CyclicRedundancyCHK/deepseek-harness/blob/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c/packages/llm/llm-retry/README.zh.md)、[回执测试](https://github.com/CyclicRedundancyCHK/deepseek-harness/blob/b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c/packages/core/agent-loop/tests/tool-handoff.spec.ts)和[官方 API 实测记录](verification.zh-CN.md)。
