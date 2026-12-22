# Web 框架随安全线升级 hono 5（4.13 → ^5.0.3）

hono v4 线仅安全维护至 2027-04；v5 的 5.0.3 带两个安全修复（GHSA-4g8q-x826-x59j / GHSA-j3r2-rrfw-mq2r），后者波及 validator 类中间件——本应用经 `@hono/standard-validator` + arktype 正在此面上。因此版本下限钉 **^5.0.3** 而非 ^5.0.0。升级经官方迁移指南逐条核对为零咬合、零代码改动（盘点与验证证据存 `.scratch/hono-v5-migration/` 图谱）；冻结组（`drizzle-orm` 1.0.0-rc.6 / `arktype` / `htmx.org`）经核实与 hono 无 peer 耦合，不随升级联动。两条 v5 行为差异留存备查：`c.json()` 的 payload 构造器返回 undefined 时抛 TypeError（v4 为静默空 body）；UI 轨无 onError 时 re-throw 非 Error 值落 500。

## Considered Options

- **停留 hono 4.13.x**：安全维护 2027-04 截止后无补丁回流，安全修复不可达。
- **升 ^5.0.0**：缺两个安全修复，validator 中间件面暴露于 GHSA-j3r2-rrfw-mq2r。
- **升 ^5.0.3（采纳）**：安全线对齐，零改码，风险面收敛为上述两条已知行为差异。
