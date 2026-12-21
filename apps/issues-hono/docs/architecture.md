# Architecture

`apps/issues-hono` 的技术架构。行为需求见 `requirements.md`，接口合同见 `api-contract.md`，里程碑见 `roadmap.md`。术语见仓库根 `GLOSSARY.md`；关键取舍记录于根 `docs/adr/0001`（追踪器接入形态）与 `docs/adr/0002`（数据层版本线）。

## 1. 红线：零构建

运行时无任何构建步骤：无 JSX、无打包器、无转译器、无 CSS 工具链。Node 直接执行 `.ts` 源码，浏览器直接执行原生 CSS，htmx 与样式文件自托管静态分发。所有技术选型都服从这一约束。

## 2. 技术栈

| 层 | 选型 | 版本 | 说明 |
|---|---|---|---|
| 运行时 | Node.js 原生 TS（type stripping） | `>=26.11` | strip-only：仅可擦除语法；`node:sqlite` 的 `Database` 命名要求 26.11+ |
| Web 框架 | hono + @hono/node-server | 5.x / 2.x | `serve({ fetch: app.fetch, port })`；升级裁决见 ADR 0003 |
| 模板 | hono/html（tagged templates） | 同 hono | 无 JSX 的理由即零构建；插值自动 HTML 转义，`raw()` 需自行转义、原则上不用；布局用自定义 Layout 组件 |
| 校验 | arktype + @hono/standard-validator | 2.x / 0.4.x | 经 Standard Schema v1 对接，`sValidator` 挂路由 |
| 数据 | node:sqlite（内置模块）+ drizzle-orm | drizzle `1.0.0-rc.6` | **精确版本锁定**（不用 `^`，防 RC 漂移），理由见 ADR 0002 |
| 迁移 | drizzle-kit | `1.0.0-rc.6` | 仅 devDependency（生成期工具），产物 SQL 随仓库分发 |
| UI 交互 | htmx（npm 包 `htmx.org`，勿装占位包 `htmx`） | 2.x | 生产自托管：启动时 readFileSync 注入静态路由，不用 CDN |
| 样式 | 原生现代 CSS | — | 遵循仓库根 `reference/css.md`：cascade layers + design tokens，禁 Tailwind / PostCSS |
| 单元 / 集成测试 | node:test | 内置 | 零旗标匹配 `**/*.test.ts` |
| e2e | Playwright | 1.x | 仅浏览器端才成立的场景 |

语法约束（strip-only 的直接推论）：禁 `enum`、禁含运行时代码的 `namespace`、禁构造函数参数属性、禁 `import =` 别名；import 一律显式 `.ts` 扩展名；不用 tsconfig `paths` 别名（确需子路径时用 package.json `imports`）。

## 3. 目录结构

```text
apps/issues-hono/
├── AGENTS.md
├── docs/                        # 产品文档（requirements / architecture / api-contract / roadmap）
├── drizzle/                     # drizzle-kit generate 产物 SQL（随仓库分发）
├── e2e/                         # Playwright e2e（*.spec.ts，node --test 不匹配此命名）
├── playwright.config.ts
├── public/
│   └── css/                     # 按 reference/css.md 组织：app.css（@layer 入口）+ reset/theme/base/utilities + components/ features/
├── src/
│   ├── main.ts                  # 入口：migrate → ensureBootstrapAdmin → serve
│   ├── app.ts                   # 根 hono app：挂 /api/v1 子应用、ui 子应用与静态资源
│   ├── db/
│   │   ├── schema.ts            # drizzle schema —— 数据模型的单一事实来源（不另设 data-model 文档）
│   │   ├── client.ts            # new Database(ISSUES_DB_PATH) + drizzle 实例
│   │   └── migrate.ts           # 启动幂等迁移（node-sqlite/migrator）
│   ├── services/                # 纯业务层（权限 / 状态机 / 审计），无任何 HTTP 概念
│   │   └── *.test.ts            # services 单测同置
│   ├── api/                     # JSON 子应用（挂载于 /api/v1）
│   │   └── *.test.ts            # app.request() 集成测试同置
│   ├── ui/                      # htmx 子应用（服务端渲染：layout / pages / fragments）
│   └── lib/                     # 横切件：错误信封、cookie、argon2 hash 等
├── eslint.config.mjs
├── tsconfig.json
└── package.json
```

tsconfig 与零构建加载对齐：`strict` + `erasableSyntaxOnly`（把 strip-only 约束提前到 typecheck 期报错）+ `verbatimModuleSyntax` + `allowImportingTsExtensions` + `noEmit`。

## 4. 分层与请求链路

双轨共享同一业务层（`api-contract.md` 总则的两轨不得分叉，在代码组织上落实为）：

```text
JSON 轨：  hono 路由（/api/v1） → sValidator(arktype) ─┐
                                                       ├→ src/services/* → drizzle → node:sqlite
UI 轨：    hono 路由（ui 子应用） → 同一 arktype schema ─┘        │
              ↑                                                   ↓
         hono/html 渲染（片段或整页） ←──── service 返回领域数据 ──┘
```

- **`src/services/*` 纯业务层**：权限判定、状态机、审计写入、Frontier 语义都住这里；不 import hono，不感知请求 / 响应。格式校验在轨道入口完成（API 经 `sValidator`，UI 表单复用同一 arktype schema），service 只接收已校验数据。
- **`src/api/*`**：`api-contract.md` 的逐一实现；错误经 `lib` 的信封统一序列化（7 错误码 → HTTP 映射）。
- **`src/ui/*`**：服务端渲染 htmx 片段与整页；返回片段还是整页由请求头判定（见 §6）。
- **依赖方向**：`api` / `ui` → `services` → `db` / `lib`；`services` 之间可互相调用，禁止反向依赖。

## 5. 认证与会话

- **人类用户**：登录成功后创建会话记录（SQLite `sessions` 表：随机会话 id、用户、过期时间），下发 httpOnly cookie（`SameSite=Lax`；生产叠加 `Secure`）。登出删除会话记录。
- **agent / 外部系统**：API Token（`Authorization: Bearer`）。token 明文仅创建响应出现一次，库中只存 hash；撤销即失效。权限完全继承归属用户（`requirements.md`）。
- **凭证校验**：会话查 `sessions` 表，token 查 hash 比对；两类凭证在 API 轨等价接受，UI 轨只认会话。
- **密码与 token hash**：统一走 `node:crypto` 内置 argon2，与应用共用同一代码路径。
- **Bootstrap Admin**：应用启动时迁移完成后运行 `ensureBootstrapAdmin()`——查无登录名 `admin` 的用户则 INSERT（argon2 hash 存储），已存在则完全跳过（不重置密码、不覆盖 name / role）。种子是应用启动逻辑而非迁移内嵌数据，「修改后不因重启恢复」由此自然成立。

## 6. UI：htmx 交互模式

原型已实测验证的全链路模式，实现遵循：

1. **单一交换区**：列表页所有动态行为（筛选 / 排序 / 分页 / 视图切换 / 批量结果）只替换 `#issue-region` 一个片段，target 永不变化。
2. **URL 是视图状态的唯一事实来源**：每个触发交换的元素 `hx-push-url="true"`；批量 POST 从 `HX-Current-URL` 请求头恢复完整查询状态。
3. **服务端钳制分页**：`page = min(max(1, page), pages)`，不信任客户端页码（数据变更使总页数缩小时防落空页）。
4. **片段 vs 整页**：由 `HX-Request: true` + `HX-Target` 请求头判定，URL 保持干净。
5. **批量操作**：工具栏与表格同处一个 `<form>`，按钮 `hx-include="closest form"` 序列化 `ids[]` + action；返回整块 region；勾选行高亮用纯 CSS `tr:has(input:checked)`。
6. **锚点跳转**：通知 → 评论锚点走普通 MPA 导航 + CSS `@view-transition` + `:target` 高亮 + `scroll-margin-top`，htmx 不介入。
7. **视图体系**：Preset 视图 = 一组链接同 target 交换；Saved View = 同机制 + 预填查询参数。
8. **静态资源**：htmx 与 CSS 由服务端 readFileSync 自托管分发；CSS 按 `reference/css.md` 六层 cascade layers 组织，改样式刷新即生效。

## 7. 数据层

- **schema 即代码**：`src/db/schema.ts`（drizzle sqlite-core）是数据模型的单一事实来源；不另设 data-model 文档。
- **迁移工作流**：开发期 `drizzle-kit generate` 产出 SQL 落 `drizzle/`（随仓库分发）；应用启动时幂等应用（`__drizzle_migrations` 记账）→ 种子 → 监听端口。drizzle-kit 仅存在于 devDependencies，运行时零构建不破。
- **数据库位置**：环境变量 `ISSUES_DB_PATH` 一套贯穿——开发默认 `./data/issues.db`（已 gitignore）；生产显式设置。
- **测试库策略**：
  - 单元 / 集成：`:memory:` 库，每用例程序化跑迁移（不起真端口，经 `app.request()` 内存调用）；
  - e2e：`fs.mkdtempDisposable` 临时文件库 + 程序化初始化（与生产同一迁移与 seed 函数，不经 CLI）+ 随机端口 + 自动清理。
- 迁移 / 种子脚本一律 `new Database(path)`（`DatabaseSync` 是弃用别名）。

## 8. 测试架构

双层集成 + 窄 e2e：

| 层 | 工具 | 对象 | 边界 |
|---|---|---|---|
| services 单测 | node:test | 纯函数级直测 | 权限矩阵、状态流转、审计写入的正常与失败路径在此层打 |
| API 集成 | node:test + `app.request()` | 路由 → 校验 → service → db 全链路 | `:memory:` 程序化迁移，不起真端口；**API 专属语义（API Token 认证、blocked-by / sub-issues / frontier、labels）必测于此** |
| e2e | Playwright（`e2e/*.spec.ts`） | 仅浏览器端才成立的东西 | 4 条：登录 / 验收流程 6 步 / 通知流 / 批量操作 |

双 runner 互不干扰：`node --test` 只匹配 `*.test.ts`（e2e 用 `*.spec.ts` 命名躲开）；Playwright `testDir` 锁定 `e2e/`，`webServer` 以 `node src/main.ts` 零构建直起、环境变量指向临时库。

## 9. workspace 接入

子项目脚本与根 workspace 分发（在仓库根执行，经 pnpm workspace 分发到各子项目）：

| 命令 | 子项目脚本 | 根脚本 |
|---|---|---|
| `pnpm lint` | `eslint .`（flat config） | `pnpm -r lint` |
| `pnpm typecheck` | `tsc --noEmit` | `pnpm -r typecheck` |
| `pnpm test` | `node --test` | `pnpm -r test`（**不含 e2e**） |
| `pnpm test:e2e` | `playwright test` | `pnpm -r test:e2e`（显式新增） |

CI 对 `test` 与 `test:e2e` 分设两条 job；Playwright 浏览器二进制需显式 `playwright install`。
