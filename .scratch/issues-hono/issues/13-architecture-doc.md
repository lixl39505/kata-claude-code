# 撰写 docs/architecture.md

Type: task
Status: resolved

## Question

## Question

在 `apps/issues-hono/docs/architecture.md` 落地架构设计（文档执行票，输入全部已锁定，不引入新决策）：

- **栈全貌**：Node 26 原生 TS（strip-only 约束 + tsconfig `erasableSyntaxOnly` 组合，03/09 号票）、hono + @hono/node-server、hono/html tagged templates（非 JSX 的理由：零构建）、arktype + `@hono/standard-validator`、drizzle-orm/node-sqlite + drizzle-kit RC 精确锁定（ADR 0002）、htmx 自托管、CSS 遵循 `reference/css.md` 分层。
- **分层**：`src/services/*` 纯业务层 + `src/api/*` / `src/ui/*` 两个 hono 子应用（08 号票），请求链路图（路由 → 校验 → service → db）。
- **认证**：SQLite session 表 + httpOnly cookie（人类）/ API Token Bearer（agent，04 号票）；bootstrap admin 启动 seed（07 号票）。
- **htmx 交互模式**：单一交换区、URL 为状态源、请求头判定片段/整页、批量 form、锚点 MPA + View Transitions（06 号票结论，含分页钳制）。
- **数据层**：drizzle 迁移工作流（启动幂等 migrate）、`ISSUES_DB_PATH` 环境约定、测试库策略（` :memory:` / e2e 临时库，07/09 号票）。
- **workspace 接入**：子项目 `lint` / `typecheck` / `test` / `test:e2e` 脚本与根 workspace 分发关系（09 号票）。
- 依据：地图 Notes 已锁定决策 + 各票 Answer；术语对齐根 `GLOSSARY.md`。

## Answer

产出：`apps/issues-hono/docs/architecture.md`（红线 / 技术栈表 / 目录结构 / 分层与请求链路 / 认证与会话 / htmx 交互模式 / 数据层 / 测试架构 / workspace 接入）。

- 全部输入按已锁定决策成文：栈版本与 strip-only 语法约束、`erasableSyntaxOnly` tsconfig 组合、hono/html 非 JSX 理由、arktype + standard-validator、drizzle RC 精确锁定（引 ADR 0002）、htmx 自托管（`htmx.org` 包）、CSS 引 `reference/css.md` 六层 layers。
- 分层图落实 08 号票双轨组织：`services` 纯业务（无 HTTP 概念）+ `api` / `ui` 两子应用 + `db` / `lib`；依赖方向单向。
- 认证：session 表 + httpOnly cookie / Bearer API Token；argon2 走 `node:crypto` 同一代码路径；bootstrap admin 启动 seed（幂等）。
- htmx 八条交互模式照搬 06 号票原型结论（含服务端分页钳制、批量 form、锚点 MPA + View Transitions）。
- 测试：双层集成 + e2e 4 条；双 runner 以 `*.test.ts` vs `*.spec.ts` 命名 + `testDir` 互不干扰；workspace 脚本映射表（根 `test` 不含 e2e、显式 `test:e2e`、CI 双 job）。
- 文档自包含：无 `.scratch/` 与 `issues-nextjs/specs` 引用；仅引根 GLOSSARY、ADR 0001/0002、`reference/css.md` 与同目录 `docs/*.md`。数据 schema 单一事实来源 = `src/db/schema.ts`（目的地约束，不设 data-model 文档）。lint 工具取 eslint flat config（与 issues-nextjs 既有约定一致，非新决策）。自查：纯文档票，根 `lint` / `typecheck` / `test` 不适用（未执行）。
