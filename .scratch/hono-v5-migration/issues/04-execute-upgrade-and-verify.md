# 执行 Hono v5 升级与回归验收

Type: task
Status: resolved
Blocked by: 01

## Question

按已锁决策与 02/03 号票结论，在 feature 分支 `hono-v5-migration` 上完成升级落地：

- **版本联动**（03 号票矩阵）：hono `^4.13.23 → ^5.0.3`（安全修复底线，勿取 5.0.0）；@hono/node-server `^2.1.13`、@hono/standard-validator `^0.4.2` 同线补丁随升；arktype / drizzle-orm 1.0.0-rc.6 / drizzle-kit / htmx.org / @standard-schema/spec 冻结；engines、tsconfig 不动（02 号票已证零改动）。
- **代码预期 0 改动**（02 号票：23 条 breaking changes 无一咬断）；如实际回归暴露咬合，先记录再最小修复，禁止顺手重构。
- **验收四件套全绿**：`pnpm lint` + `pnpm typecheck` + `pnpm test` + `pnpm test:e2e`。
- **@hono/cli 关键接口冒烟**（方案依 01 号票能力面定案：登录 / issue 列表详情 / `/api/v1` 合同抽样），补充而非替代既有测试。
- **文档**：落一条根 `docs/adr/` ADR（取舍 + 依赖联动 + 遗留风险：c.json undefined payload 变 TypeError、UI 轨非 Error re-throw 落 500、v4 安全维护至 2027-04、5.0.3 安全修复动机）；architecture.md 选型事实如有变化处微调；requirements.md 不动。
- **红线复述**：无 hono/jsx、无 hono-void、无实验性 API；API 契约与业务行为不变；完成后停在分支等人工验收，不自动开 PR / 不合 main（验收点除外不 commit）。

AFK 可驱动至验收点；验收本身 HITL（用户跑判）。

## Answer

升级落地完成（2026-12-21，分支 `hono-v5-migration`，停在分支等人工验收）。

- **版本联动**：hono `^4.13.23 → ^5.0.3`；@hono/node-server `^2.1.13`、@hono/standard-validator `^0.4.2` 随升；冻结组未动（arktype 3.0.4 / drizzle-orm 1.0.0-rc.6 / drizzle-kit 1.0.0-rc.6 / htmx.org 2.0.11）；engines、tsconfig 未动（02 号票预测成立）
- **代码改动：0**（实质变更仅 package.json 三行 + 锁文件）
- **验收四件套**：lint ✅ / typecheck ✅ / test 181/181 ✅ / test:e2e 7/7 ✅
- **CLI 冒烟**：`hono routes` 路由表正常（SmartRouter + TrieRouter）；`hono batch` 12 步全过——登录页 200、API 轨无会话 401（合同守卫完好）、`/api/v1/auth/login` JSON 登录 200、UI form 登录 302、六个登录后页（issues / dashboard / notifications / profile / users / audit-logs）全 200、带会话 `/api/v1/issues` 200、登出 302。脚手架 `tmp/hono-cli-app.ts`（gitignored，不入 src）
- **文档**：ADR 0003 落根 `docs/adr/`（安全动机 + 考虑选项 + 遗留行为差异）；architecture.md §2 版本表 hono 行 `4.x → 5.x`；requirements.md 未动
- **附带发现（不属本票，未动）**：architecture.md 校验行 arktype 写 `2.x`、实装 3.0.4——先于本次迁移的既有文档漂移；pnpm peers check 报 eslint 10 vs react/a11y/import 插件不匹配——同样先于本次迁移、与 hono 无关
- **验收点提交**：分支单 commit（迁移 + 安装足迹 + 文档 + 图谱票据）；风险汇报见 ADR 0003 与会话总结
