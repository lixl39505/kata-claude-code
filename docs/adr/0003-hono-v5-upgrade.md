# Web 框架随安全线升级 hono 5（4.13 → ^5.0.3）

hono v4 线仅安全维护至 2027-04，v5 已 GA（5.0.3，2026-12-14），且 5.0.3 带两个安全修复（GHSA-4g8q-x826-x59j / GHSA-j3r2-rrfw-mq2r，后者波及 validator 类中间件——本应用经 `@hono/standard-validator` + arktype 正在此面上）。升级前盘点：官方迁移指南 23 条 breaking changes 无一咬断本应用（导入面仅 `hono` core / `hono/html` / `hono/cookie` / `hono/factory` / `hono/utils/*`；`AppError` extends Error；无 `*` 通配路由；仅未签名 cookie；无 JSX），**零代码改动**完成迁移；`@hono/node-server` ^2.1.13 与 `@hono/standard-validator` ^0.4.2 同线补丁随升（两者 peer 早已容 v5，非强制）；`drizzle-orm` 1.0.0-rc.6（见 ADR 0002）/ `arktype` / `htmx.org` 核实与 hono 无 peer 耦合，维持冻结；engines `>=26.11` 与零构建形态不动（v5 发布物为纯 JS + .d.ts，engines `>=22.12`，Node type stripping 不受影响）。验证：181 项单元/集成 + 7 项 e2e + Hono CLI 12 步 batch 冒烟（双轨登录 / 全页渲染 / API 合同抽样）全绿。遗留行为差异：`c.json()` payload 构造器返回 undefined 由静默空 body 变为抛 TypeError；UI 轨无 onError 时 re-throw 非 Error 值落 500（现无已知触发源）。devDependency 新增 `@hono/cli`（agent 验证面，engines `>=22.15`，其 hono 依赖 `^4.9.12 || ^5.0.0-0` 跨越升级前后）。

## Considered Options

- **停留 hono 4.13.x**：2027-04 安全维护截止后无补丁回流，5.0.3 的两个安全修复不可达。
- **升 ^5.0.0**：缺两个安全修复，validator 中间件面（本应用在用）暴露于 GHSA-j3r2-rrfw-mq2r。
- **升 ^5.0.3（采纳）**：安全线对齐；兼容核查与全量回归证实零改码，风险面收敛为两条已知行为差异。
