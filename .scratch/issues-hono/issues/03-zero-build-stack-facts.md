# 零构建栈事实核查（Node 26 / hono / arktype / drizzle / 测试）

Type: research
Status: resolved

## Question

以官方文档与发布页为准核查以下事实，每条注明版本号与来源链接：

1. **Node 26 原生跑 TS**：type stripping 的边界（仅 erasable syntax？enums / namespaces / parameter properties 是否禁用）、tsconfig 支持程度、`node --test` 直接跑 `.ts` 的方式与限制。
2. **hono**：最新发布版本；`@hono/node-server` 用法；hono/html（tagged templates）的渲染与转义机制——无 JSX 时的推荐写法与布局组合模式。
3. **校验**：`@hono/standard-validator` 与 arktype 的最新版本、Standard Schema 兼容性、与 `@hono/zod-validator` 的差异。
4. **数据层**：drizzle-orm 是否有官方 node:sqlite 驱动（import 路径、成熟度）；drizzle-kit 的 generate / migrate 工作流如何与 node:sqlite 协作；drizzle-kit 自身的 TS 转译是否破坏零构建主张。
5. **测试**：`@playwright/test` 与 node:test 的共存方式（独立 runner、如何纳入根 workspace 的 test 脚本而不互相拖累）、最新版本、浏览器二进制管理。
6. **htmx**：最新发布版本、自托管 vs CDN 的建议。

结论供 [迁移与种子策略](07-migration-and-seeding.md) 等下游票使用。

## Answer

研究日期 2026-12-02, 环境: Node v26.13.0 (本地实测)。逐条结论:

- 1. **Node 26 原生 TS = strip-only**: 仅可擦除语法, `enum` / 含运行时代码的 `namespace` / 构造函数参数属性 / `import =` 别名均抛 `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`; `--experimental-transform-types` 逃生门已于 v26.0.0 移除 (PR #61803); Node 忽略 tsconfig (`paths` 不可用, 不做类型检查); 类型剥离 Stability 2 - Stable。`node --test` 零旗标默认匹配 `**/*.test.{ts,mts,cts}` 等 (本地 v26.13.0 实测通过; 测试文件同样受 strip-only 约束, import 需显式 `.ts` 扩展名)。版本: stable 于 v25.2.0/v24.12.0, 默认启用于 v23.6.0/v22.18.0, 引入于 v22.6.0。来源: https://nodejs.org/api/typescript.html
- 2. **hono 4.13.23** (npm latest, GitHub v4.13.23 2026-11-26; 预发布线 next 5.0.0-rc.1); **@hono/node-server 2.1.11**, 用法 `serve({ fetch: app.fetch, port })` 默认端口 3000 (来源: https://hono.dev/docs/getting-started/nodejs ); **hono/html** 仅导出 `html` 与 `raw`: 插值 `${value}` 自动 HTML 转义返回 `HtmlEscapedString`, `raw()` 原样输出需自行转义; 布局 = 用户自定义 Layout 组件模式 (hono/html 里 `hono/layout` 子路径不存在, 已核实 npm exports)。来源: https://hono.dev/docs/helpers/html
- 3. **@hono/standard-validator 0.4.1**: 导出 `sValidator`, 核心调 `schema['~standard'].validate`, peer `hono>=4.11.2` + `@standard-schema/spec ^1.0.0`; **arktype 2.2.10** 实测实现 `~standard` v1 接口 (`{version:1, vendor:'arktype', validate}`), 与 sValidator 直接搭配; **@hono/zod-validator 0.9.1** 为 zod 专属 (泛型约束 `z.ZodSchema`, 默认 `safeParseAsync`, hook 模式相同)。规范 = Standard Schema v1。来源: https://github.com/standard-schema/standard-schema
- 4. **drizzle-orm 官方 node:sqlite 驱动存在但只在 1.0 预发布线**: `import { drizzle } from 'drizzle-orm/node-sqlite'` 引入于 v1.0.0-beta.17 (2026-03-11), 当前 rc = **1.0.0-rc.6** (本地冒烟通过, 含 `node-sqlite/migrator`); **npm latest 稳定版 0.45.4 无此导出** (exports 无 `./*` 通配, 已核实)。drizzle-kit 对 node:sqlite 的 migrate/studio 自 v1.0.0-beta.18 起自动探测 (稳定线 0.31.11 无; kit@rc = 1.0.0-rc.6)。drizzle-kit 用 tsx/esbuild 即时转译 TS schema, 属 **devDependency/构建期**, 不破坏「运行时零构建」; node:sqlite 本身 Stability 1.2 RC (自 v25.7.0, 未 Stable), `DatabaseSync` 于 v26.11.0 更名 `Database` (DEP0210 弃用别名)。来源: https://orm.drizzle.team/docs/sqlite/get-started-sqlite 、https://nodejs.org/api/sqlite.html
- 5. **@playwright/test 1.65.2** (engines node>=20; 官方系统要求 "latest 22.x, 24.x or 26.x"); 与 node:test 共存 = 独立 runner 各管一层: `"test": "node --test"` + `"test:e2e": "playwright test"` 双脚本 (实践约定, 官方无组合文档); 浏览器二进制 `npx playwright install`, 缓存 macOS `~/Library/Caches/ms-playwright`, CI 需显式安装。来源: https://playwright.dev/docs/intro 、https://playwright.dev/docs/browsers
- 6. **htmx 稳定主线 2.x**: npm 官方包名 `htmx.org` latest **2.0.11** (注意: npm `htmx` 是 0.0.2 无关占位包, 勿误装); GitHub 已发布 v4.0.2 (2026-11-18) 但未接管 npm latest, 官方文档 CDN 示例仍引 2.0.11; 官方建议: CDN 最快上手, 但 "you may want to consider not using CDNs in production" → **生产倾向自托管本地静态文件**, "There is no need for a build system"。来源: https://htmx.org/docs/ 、https://github.com/bigskysoftware/htmx/releases

未确认项: arktype 官方文档站中 Standard Schema 专门页面 URL (以源码 `ark/schema/shared/standardSchema.ts` + 本地运行时实测为证); standardschema.dev 不提供官方实现库清单; node:test 与 playwright 双 runner 组合无官方文档页。

完整发现: tmp/research/03-zero-build-stack-facts.md
发现分支: `research/03-zero-build-stack-facts`（`.scratch/issues-hono/research/03-zero-build-stack-facts.md`，一次性分支，不合并）
