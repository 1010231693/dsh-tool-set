# dsh-tool-control（工具控制）

DSH 插件：按「全局一级 + 预设二级」两级生效范围，对 DSH 系统工具、MCP 工具、技能提供三态控制（启用 / 按需调用 / 禁用），减少未用工具对上下文的占用。设置面板新增「工具控制」页。

## 设计文档

- `GLOSSARY.md`：术语表（三态、按需目录、物化、生效态、预设覆盖、原生基线、短说明）。
- `docs/adr/0001-on-demand-materialization.md`：按需调用采用物化机制（含被否决方案）。
- `docs/adr/0002-two-level-effective-scope.md`：全局 + 预设覆盖两层生效范围。
- `docs/DETAIL.md`：插件详情页（功能 / 用法 / 限制）。
- `prototype/`：三版原型 HTML + 终版截图（方案 A 为最终布局）。

## 实现要点

- **Host（index.js）**：
  - 配置存于插件 Config 的三个 JSON 字符串字段：`statesJson`（稀疏三态）、`summariesJson`（短说明覆盖）、`universeJson`（Host 计算的工具宇宙，供面板只读）。
  - `agent/created` 时按 agent 预设解析生效态（预设覆盖 → 全局 → 原生基线），对非启用工具在 `agent.ctx` 上 `tools.restrict({deny})`；按需/禁用工具因此从 schema 呈现、查找、执行三处对齐移除。
  - 按需目录以 scoped systemPrompt section 注入（名称 `tool-control-catalog`）。
  - `tool_info(name)` 元工具：返回完整说明 + 参数 schema，并把该工具**物化**（从 deny 集移除后重应用 restriction），本会话内恢复原生可调用。
  - 技能三态：`tools/pre-execute` 拦截 `skill` 调用，禁用/按需未物化时拒绝并引导。
  - 工具宇宙每 60 秒重算一次，经 configEditor 写回 `universeJson`。
- **Client（client.js）**：在 `settings.section` 注册 id `tool-control` 的设置页；布局 = 原型方案 A 终版（tab 栏 全局》预设、分组折叠、组头一键三态、行内三态 + 描述弹窗、继承/覆盖标记、恢复继承、清空覆盖、统计与预估节省）。读写经 `ctx.remote.settings.describe()/update(ns, patch, revision)`，ns 按含 `tool-control` 反查。

## 安装与迭代

- 安装：`plugin_manager install_bundle` 指向本目录（或 Plugins → Add plugin 选本目录）。
- 改代码后：`set_plugin include:tool-control enabled:true` 触发重组（Client 改动经 HMR 到已打开页面）。
- 本目录 `node_modules/@deepseek-ai/schemastery` 是指向 profile 同名包的 junction：profile 链接安装下 Host 的 bare import 只从真实目录向上解析，缺它则 `ERR_MODULE_NOT_FOUND`。

## 已知限制

- 隐藏工具被硬调用时返回 DSH 原生 unknown-tool 错误（发生在 pre-execute 之前，文案不可改写）；引导依赖按需目录与 `tool_info`。
- 技能摘要块（available_skills）由技能包自带 section 生成，v1 不过滤其文本。
- 状态改动对新会话生效；运行中会话保持启动时组成。
- 工具宇宙刷新周期 60 秒。