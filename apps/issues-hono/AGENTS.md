# apps/issues-hono

本文件为 `apps/issues-hono` 应用级约定, 文内路径均相对于本目录。仓库级结构与通用质量控制见根目录 `AGENTS.md`。

单组织 issue 追踪系统: hono + htmx + node:sqlite + drizzle 的 **零构建** TS 应用——Node 直接执行 `.ts`, 浏览器直接执行原生 CSS, 运行时无任何构建步骤。选型与分层的完整说明见 `docs/architecture.md`。

## 目录结构

- `src/services/`: 纯业务层（权限 / 状态机 / 审计）, 无 HTTP 概念; 两轨共享
- `src/api/`: JSON 子应用, 挂载 `/api/v1`, 实现 `docs/api-contract.md`
- `src/ui/`: htmx 服务端渲染子应用（layout / pages / fragments）
- `src/db/`: drizzle schema（数据模型单一事实来源）与迁移
- `src/lib/`: 横切件（错误信封 / cookie / hash）
- `drizzle/`: drizzle-kit 生成产物, 随仓库分发
- `e2e/`: Playwright `*.spec.ts`
- `public/css/`: 按 `reference/css.md` 分层组织的样式
- `docs/`: 产品文档四件套
- 测试同置于所在层目录（`*.test.ts`）

以上为摘要; 目录与分层的权威说明是 `docs/architecture.md` §3–§4, 与本节冲突时以其为准。

## 前置要求

修改任何代码前, 按序读完:

1. `docs/requirements.md` —— 行为需求与范围边界（唯一需求依据）
1. `docs/architecture.md` —— 零构建红线、分层、认证、迁移
1. `docs/api-contract.md` —— 改 API 面（端点 / schema / 错误码）前必读
1. `docs/roadmap.md` —— 当前里程碑与各期完成判据

## 质量控制

- 根 `pnpm lint / typecheck / test` 在本子项目经 workspace 分发为 `lint` / `typecheck` / `test` 脚本; 具体命令以 `package.json` 为准。
- 注意: 根 `pnpm test` **不含** e2e; e2e 走根 `pnpm test:e2e` 显式触发。
- 测试双层写法（`docs/architecture.md` §8）: services 纯函数单测 + `app.request()` API 集成（`:memory:` 库程序化迁移, 不起真端口）, 每个修改覆盖正常路径与关键失败路径; e2e 仅限既定 4 条场景, API 专属语义不进 e2e。

## 零构建语法约束

- tsconfig 已设 `erasableSyntaxOnly`, 语法越界在 typecheck 期报错; Node 运行时为 strip-only, 无逃生门: 禁 `enum` / 含运行时代码的 `namespace` / 构造函数参数属性。
- import 一律写显式 `.ts` 扩展名; 不用 tsconfig `paths` 别名（需子路径用 package.json `imports`）。
- 模板用 hono/html tagged templates（插值自动转义）; UI 交互遵循 `docs/architecture.md` §6 的八条模式; 样式遵循根 `reference/css.md`, 禁引入样式工具链。

## 术语与决策

- 术语统一按根 `GLOSSARY.md`（Tracker Doc / API Token / 阻塞边 / Frontier / Bootstrap Admin）。
- 已裁决的取舍查根 `docs/adr/`; 与四份 docs 冲突时, 以 docs 为准并回溯更新 ADR。

<!-- hono-cli:start -->
## Hono CLI

- Verify changes with Hono CLI instead of a browser or curl: `npx hono request <path>`, `npx hono batch -` for flows. Run `npx hono --help` first.
<!-- hono-cli:end -->
