# 按需调用采用「物化」机制

DSH 每次会话把全部挂载工具的完整说明与参数 schema 注入上下文，未用工具浪费严重。候选三种机制：A 调度器式（`tool_invoke` 代执行）、B 短说明式（保留 schema、description 换短）、C 物化式（移出原生清单，模型经 `tool_info` 读完整说明时把完整定义动态注册回该 agent 的工具清单）。我们选 C：token 节省接近 A，执行语义（审批、工具卡片、参数校验）保持原生。

## Considered Options

- A 调度器式：省得最多，但模型凭文档手写 JSON 参数，审批流与会话工具卡片都要插件自行适配。
- B 短说明式：实现最简、请求缓存稳定，但参数 schema 的 token 省不掉。

## Consequences

- 三态统一实现为「全量定义注册在 agent.ctx + 每个 agent 一套 restriction（`{allow?, deny?}` 名称名单）」；物化 = 去掉该名称后重应用 restriction。`dsh-subagent` 已有 `childCtx.tools.restrict(composition.toolFilter)` 先例。
- 物化发生时工具清单中途变化，会触发一次请求缓存 miss；按需说明写在工具自己的 description 里，系统提示词只留一句 `odNote`（有按需条目时才注入），与工具注册表互不干扰。
- `tool_info` 自身永远启用，不受三态控制；禁用工具被硬调时返回引导错误。