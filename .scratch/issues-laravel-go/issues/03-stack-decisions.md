# 栈决策锁定

Type: grilling

Blocked by: 01, 02

## Question

基于 [Laravel Go 框架事实核查](01-laravel-go-framework-facts.md) 与 [htmx 4 现状核查](02-htmx4-status-facts.md) 的研究事实，与用户逐项锁定 Go 侧全部栈决策（会话形式 grilling，调用 Skill("grilling") + Skill("domain-modeling")）：

1. **数据层终选**：官方 ORM × SQLite 支持度 → 用官方设施还是回退纯 Go 驱动 + 标准库；迁移机制与 `:memory:` 测试库的落地方式。
2. **模板 / 视图方案**：官方视图设施 vs stdlib `html/template`；片段 / 整页按 `HX-Request` / `HX-Target` 判定的实现手法。
3. **错误信封与校验**：7 错误码 → HTTP 映射的 Go 等价组织方式；请求校验设施选型。
4. **认证**：密码 hash（argon2 / bcrypt 选型与参数）、会话表 + httpOnly cookie、API Token Bearer 的实现设施。
5. **测试基建**：go test 组织、httptest 集成模式、Playwright e2e 的 webServer 起 Go 服务方式、lint 工具（golangci-lint 可用性 or go vet + gofmt）。
6. **htmx 4 引入方式**：vendored 静态文件落点与版本钉法；对八条交互模式是否需「等效适配」（依 02 号结论）。
7. **Go 版本线钉法**（go.mod `go` / `toolchain` 指令）与 **M0 骨架的 Go 项目结构**（内部包划分、module path）。

产出：逐条决策有处可查（本票 Answer + 需要时立 ADR），供 [docs 架构与路线图落地](05-docs-architecture-roadmap-agents-md.md) 成文。已锁死不可重开的上级约束见地图 Notes「已锁定决策」。
