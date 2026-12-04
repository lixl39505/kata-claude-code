# 撰写 docs/roadmap.md

Type: task
Status: resolved

## Question

## Question

在 `apps/issues-hono/docs/roadmap.md` 落地开发里程碑（文档执行票，不引入新决策）。分期建议依据：

- **验收流程 6 步**（旧 requirements 基线）为可验收主干；
- **e2e 4 条场景**（登录 / 验收 6 步 / 通知流 / 批量操作，09 号票）作为各里程碑的完成判据；
- **08 号票端点清单**按依赖排序分期：认证与 users → projects/members → issues 核心（CRUD / 状态流转 / 批量）→ comments / 审计 → 通知 / 视图 / dashboard → aihero 语义（labels / blocked-by / sub-issues / frontier）+ api-tokens + Tracker Doc 模板交付；
- 双轨中 JSON API 先行、htmx UI 随各期落地（06 号票交互模式已验证）；
- 每期完成判据 = 对应集成测试双层 +（末期）e2e 全绿，根 `pnpm lint / typecheck / test` 通过。

## Answer

产出：`apps/issues-hono/docs/roadmap.md`（M0–M6 七个里程碑，双轨节奏 + 每期判据 + 验收主干主线）。

- 分期严格按 08 号票端点依赖序：认证与 users（M1）→ projects/members（M2）→ issues 核心（M3）→ comments/审计（M4）→ 通知/视图/dashboard（M5）→ aihero 语义 + api-tokens + Tracker Doc 交付（M6），M0 为骨架与数据层（workspace / 迁移 / seed / 测试基建，各期共同前置）。
- 完成判据对齐 09 号票：每期双层集成测试全绿；e2e 4 条场景标注各期起可编写，M6 全绿收官；根三命令 + 显式 `test:e2e` 贯穿。
- 验收 6 步作主干主线：第 1–5 步 M3 API 全通，第 6 步（审计可溯）M4 全通——审计写入在 M4 统一贯通 M1–M3 写操作。
- 跨期依赖的两处显式处理：M2 的「未关闭 Issue 不可移除成员」保护先立规则、M3 补数据用例；labels / 阻塞边 / 子票以增量迁移落 M6（requirements 全集不变，实现分期）。
- 自查：纯文档票，根 `lint` / `typecheck` / `test` 不适用（未执行）；自包含，无 `.scratch/` 引用。
