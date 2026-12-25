# M0 — 骨架与数据层（Go 等效）

Type: task

Blocked by: 04, 05

## Question

按 `apps/issues-laravel-go/docs/roadmap.md` M0 期清单实现（行为依据 requirements.md，接口面 api-contract.md，栈依据 architecture.md）：

- Go module 与目录骨架；schema 与迁移机制（启动幂等自动迁移）；`ensureBootstrapAdmin()` 种子（`admin` / `admin123`，幂等，存在即完全跳过）；根 app 挂载（`/api/v1` JSON 子应用 + ui 子应用 + htmx4 与 CSS 静态自托管）；`ISSUES_DB_PATH` 一套贯穿。
- workspace 接入：薄 shim package.json 四脚本接入根 `pnpm -r` 分发（lint / typecheck / test / test:e2e）。
- 测试基建：go test 组织 + httptest 集成模式（`:memory:` 库程序化迁移，不起真端口）+ Playwright 配置（`testDir` 锁定 e2e/、webServer 起 Go 服务、临时文件库）。

判据（同 hono roadmap M0）：迁移幂等与 seed 幂等的集成测试绿；根 `pnpm lint / typecheck / test` 全过。
