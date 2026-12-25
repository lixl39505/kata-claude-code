# htmx 4 现状核查

Type: research
Status: claimed

## Question

已知（见 `.scratch/issues-hono/issues/03-zero-build-stack-facts.md` 答案第 6 条）：htmx GitHub 已发布 v4.0.2（2026-11-18），npm latest 仍为 2.0.11（`htmx.org` 包），官方生产建议自托管。本次以官方发布页 / 文档 / 升级指南为准核查（每条注明版本与来源链接）：

1. **版本线**：2.x / 3.x / 4.x 各线的发布状态；v4 当前 latest；2.x 是否仍维护。
2. **破坏性变更清单**：2.x → 4.x 的 breaking changes 全量盘点，重点咬合 hono 版八条交互模式（`apps/issues-hono/docs/architecture.md` §6）：单一交换区 target、`hx-push-url`、`HX-Request` / `HX-Target` 请求头判定、批量 form `hx-include` + `ids[]` 序列化、纯 CSS `tr:has(input:checked)` 高亮、MPA + View Transitions + `:target` 锚点跳转、预设 / Saved View 链接交换、静态自托管。
3. **分发与自托管**：官方分发渠道（GitHub release assets？npm dist-tags？CDN）；生产自托管取用哪个 dist 产物；在无 npm 的 Go 应用中以 vendored 静态文件引入的可行方式与版本钉法。
4. **Go 侧协作**：htmx 4 对服务端的要求（响应头、片段语义、事件负载）相对 2.x 是否有变化，是否影响 Go 模板方案选型。

结论供 [栈决策锁定](03-stack-decisions.md) 与 M0 / M3 执行票使用。
