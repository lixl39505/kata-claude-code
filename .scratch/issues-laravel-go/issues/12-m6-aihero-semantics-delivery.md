# M6 — aihero 语义与交付收官（Go 等效）

Type: task

Blocked by: 11

## Question

按 `apps/issues-laravel-go/docs/roadmap.md` M6 期清单实现：labels（增量迁移 + PATCH 整体替换 + `labels=none` 无标签桶）、`blocked-by`（阻塞边 + open blocker 计数）、`sub-issues`（父子保序）、Frontier 一等查询参数组合、`api-tokens`（CRUD + Bearer 凭证轨全 API 生效 + 创建 / 撤销入审计）；UI Profile 的 API Token 管理区（明文仅展示一次）与 Issue 详情的标签 / 阻塞边 / 子票展示与编辑；交付核对（Tracker Doc 模板与实现一致性、消费者接入说明核对）。

判据（目的地）：e2e 4 条场景全绿；根 `pnpm lint / typecheck / test / test:e2e` 全部通过；`requirements.md` 验收 6 步 + 全部 `api-contract.md` 端点经集成测试覆盖；docs 四件套与本实现一致。全绿后本地图收官。
