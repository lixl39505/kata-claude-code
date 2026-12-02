# 零构建栈事实核查 — 研究发现

- 研究日期: 2026-12-02, 环境: Node v26.13.0 (本地实测验证, `node --version` 确认)
- 方法: npm registry (`npm view`) / GitHub Releases API / 官方文档页 (nodejs.org, hono.dev, orm.drizzle.team, playwright.dev, htmx.org, standardschema.dev) / 本地运行时实测 (临时目录 /tmp, 未污染仓库)
- 所有版本号均来自 npm registry 或 GitHub Releases 原始数据; 未确认项显式标注「未确认」

---

## a. Node.js 26 原生 TypeScript 执行 (type stripping)

### 结论表

| 事实 | 版本 | 来源 |
|---|---|---|
| 类型剥离 Stability **2 - Stable** | v25.2.0 / v24.12.0 标记 stable | https://nodejs.org/api/typescript.html (v26 文档) |
| 引入 (需 `--experimental-strip-types`) | v22.6.0 (PR #53725) | https://nodejs.org/api/typescript.html + [CHANGELOG_V22.md](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V22.md) |
| **默认启用** (unflag) | v23.6.0 / v22.18.0 (PR #56350) | 同上 + [CHANGELOG_V23.md](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V23.md) |
| 移除实验警告 | v24.3.0 / v22.18.0 (PR #58643) | https://nodejs.org/api/typescript.html |
| `--experimental-transform-types` 加入 | v22.7.0 | https://nodejs.org/api/typescript.html (历史表) |
| **`--experimental-transform-types` 移除 (SEMVER-MAJOR)** | **v26.0.0** (2026-05-05, PR #61803) | api/typescript 历史表 + [CHANGELOG_V26.md](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V26.md); 本地 v26.13.0 实测 `node --experimental-transform-types` → `bad option` |
| 关闭剥离的开关 | `--no-strip-types` | https://nodejs.org/api/cli.html |

### 要点

1. **边界 = 仅"可擦除语法" (strip-only)**。官方文档: "any TypeScript features that involve *replacing* TypeScript syntax with new JavaScript syntax will error"。**本地 v26.13.0 实测**, 以下均抛 `SyntaxError [ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX]: ... is not supported in strip-only mode`:
   - `enum` 声明 ("TypeScript enum is not supported in strip-only mode")
   - 含运行时代码的 `namespace` ("TypeScript namespace declaration is not supported..."); 仅导出 type 的 namespace 可用
   - 构造函数参数属性 ("TypeScript parameter property is not supported...")
   - `import foo = require(...)` / `import Bar = container.Bar` 别名
   - `.tsx` 文件不支持; TC39 Stage 3 装饰器不转换, 直接解析错误
2. **Node 26 中不存在任何官方旗标可以解开上述语法** — transform 模式随 v26.0.0 移除。要跑 enum 只能靠外部包 amaro 的 `amaro/transform` loader (第三方依赖, 破坏零构建宣称) 或干脆不用这些语法。
3. **tsconfig: Node 完全忽略**。官方原话: "**Node.js ignores `tsconfig.json` files** and therefore features that depend on settings within `tsconfig.json`, such as paths or converting newer JavaScript syntax to older standards, are intentionally unsupported"。`paths` 不可用 → 推荐子路径导入 (`#` 开头, package.json `imports` 字段)。Node 不做类型检查 — 类型被替换为空白, 不生成 source map。文档推荐 (给 tsc/编辑器用的) tsconfig: `noEmit: true, target: "esnext", module: "nodenext", rewriteRelativeImportExtensions: true, erasableSyntaxOnly: true, verbatimModuleSyntax: true`, 要求 TypeScript 5.8+。
4. **Amaro**: 官方定义 "Amaro is a Node.js wrapper around the SWC TypeScript parser and type stripper" (nodejs org, 编译为 WASM; 环境无 WebAssembly 时抛 `ERR_WEBASSEMBLY_NOT_SUPPORTED`)。TypeScript 5.8 release notes 亦称 Amaro 为 "the underlying library for type-stripping in Node.js"。`erasableSyntaxOnly` 编译选项由 **TypeScript 5.8** 引入, 禁止的清单与 Node strip-only 拒绝的清单完全一致 (enum、含运行代码的 namespace/module、参数属性、`import =`/`export =`), 并明确以 Node 23.6 unflag 为动机。
5. **文件扩展名规则**: `.ts` 按 `.js` 同规则判定模块系统 (就近 package.json `type`); `.mts` 恒 ESM; `.cts` 恒 CJS; import/require 必须写显式 `.ts` 扩展名 (`import './file.ts'`); type-only 导入必须用 `import type` / 内联 `type` 修饰符, 否则运行时报错。
6. **`node --test` 跑 .ts**: 当前文档默认 glob 在 JS 模式之外, "Unless `--no-strip-types` is supplied" 追加匹配 `**/*.test.{cts,mts,ts}`、`**/*-test.{...}`、`**/*_test.{...}`、`**/test-*.{...}`、`**/test.{...}`、`**/test/**/*.{...}`。**本地 v26.13.0 实测**: `test/math.test.ts`(含 `node:test` + 类型标注) 与引用 `../src.ts` 的用例, `node --test` 零旗标直接通过 (2 pass)。历史: TS 默认 glob 由 PR #55081 "test_runner: support typescript files in default glob" 落地于 **v22.10.0 / v23.0.0** (CHANGELOG_V22.md 行 3618 → 归属 22.10.0 节; CHANGELOG_V23.md 行 2001 → 归属 23.0.0 节)。局限: 测试文件同样受 strip-only 语法边界约束 (enum 等不可用); `--experimental-test-module-mocks` (TS 模块 mock 支持, PR #54878) 仍为 Stability 1.0 Early development。
7. 新增 (供参考): **v26.14.0 'Lithium' (LTS, 2026-11-30)** 加 `--experimental-strip-private-modules` (PR #63869) — 默认拒绝剥离 `node_modules` 下 TS 文件。本地 26.13.0 无此旗标。

**来源 URL**:
- https://nodejs.org/api/typescript.html (Stability 2, 全部历史表)
- https://nodejs.org/api/cli.html (`--no-strip-types`, `--experimental-strip-private-modules`)
- https://nodejs.org/api/test.html (默认 glob + TS 追加模式)
- https://github.com/nodejs/amaro (Amaro 定义)
- https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-8.html (`erasableSyntaxOnly`, 禁止语法清单, 引用 Amaro)
- https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V22.md / CHANGELOG_V23.md / CHANGELOG_V24.md / CHANGELOG_V26.md (版本归属映射)

---

## b. hono

### 结论表

| 包 | npm latest | GitHub Release | 来源 |
|---|---|---|---|
| hono | **4.13.23** (2026-11-26) | [v4.13.23](https://github.com/honojs/hono/releases/tag/v4.13.23) | `npm view hono version` + `gh api repos/honojs/hono/releases/latest` |
| @hono/node-server | **2.1.11** (2026-11-20) | [v2.1.11](https://github.com/honojs/node-server/releases/tag/v2.1.11) | `npm view @hono/node-server version` + GitHub API |

- 注意: hono 的 npm dist-tag 存在预发布线 `next: 5.0.0-rc.1`, latest 仍是 4.13.23。

### @hono/node-server 用法

- 官方快速开始 ([hono.dev/docs/getting-started/nodejs](https://hono.dev/docs/getting-started/nodejs)): `import { serve } from '@hono/node-server'` + `serve(app)`, 自定义端口 `serve({ fetch: app.fetch, port: 8787 })`; 默认端口 **3000** (README)。`serve()` 包装 `node:http` 并返回底层 server 实例 (优雅关闭自己做)。`c.env.incoming` / `c.env.outgoing` 可取原生 Node API; WebSocket 内置 (`@hono/node-ws` 已弃用); 静态文件 `serveStatic` 来自 `@hono/node-server/serve-static`。
- 版本要求: README 原话 "It works on Node.js versions greater than **20.x**" (hono.dev 快速开始页则写 "greater than 18.x", 两处不一致, 以 README 的 20.x 为准更稳妥)。
- **`getRequestListener`**: 是包的公开导出 (本地安装 2.1.11 后在 `dist/index.d.mts` 确认签名 `(fetchCallback, options?) => node listener`, options 含 `hostname/errorHandler/overrideGlobalObjects/autoCleanupIncoming`), 但 **README 与 hono.dev 快速开始页均未文档化** — 官方文档缺口, 使用时以类型声明为准。

### hono/html (标签模板, 非 JSX)

- 导出: `hono` 4.13.23 的 `exports['./html']` 存在; **`hono/html` 只公开导出 `html` 与 `raw` 两个函数** (实测安装包内 `dist/types/helper/html/index.d.ts`: `export declare const html: (strings, ...values) => HtmlEscapedString | Promise<...>` + `export { raw }`)。**没有公开的 `escape()` 帮助函数** (转义是内部 `escapeToBuffer`, 位于 `dist/types/utils/html.d.ts`)。
- 渲染机制: `html` 是标签模板, 返回 `HtmlEscapedString` (= `string & HtmlEscaped` 类型), 可直接传给 `c.html()`, 也可当组件用。插值 (`${value}`) **自动 HTML 转义**; `raw()` 标记字符串跳过转义原样输出, 官方原话: "Using `raw()`, the content will be rendered as is. You have to escape these strings by yourself"。来源: https://hono.dev/docs/helpers/html
- 布局组合: 官方 html 文档的推荐模式是**用户自定义 Layout 组件** — `interface SiteData { title; description; image; children?: any }` + `const Layout = (props: SiteData) => html\`...\`` (插值 `${props.title}` 等自动转义), 内容组件把 children 传进 Layout。**「hono/layout」模块不存在** — npm `exports` 无 `./layout` 子路径 (已核实); JSX 一侧的类型 `export type Layout<T = Record<string, any>> = (props: T) => any` 与 `c.setLayout/getLayout` 位于 `hono/context` (实测 4.13.23 `dist/types/context.d.ts`), 属 Renderer/JSX Renderer 中间件体系, 不是独立的 `hono/layout` 包。题目假设的 "layout() helper from hono/layout" → **未确认 (确认不存在该子路径)**。
- 来源: https://hono.dev/docs/helpers/html ; https://hono.dev/docs/guides/jsx (html 中间件 + Layout 组件示例)

---

## c. 验证 (Validation)

### 结论表

| 包 | npm latest | 发布时间 | 来源 |
|---|---|---|---|
| @hono/standard-validator | **0.4.1** | 2026-10-26 (GitHub release) | `npm view @hono/standard-validator version` + https://github.com/honojs/middleware/releases |
| arktype | **2.2.10** (next: 3.0.0-rc.12) | 2026-11-18 ([arktype@2.2.10](https://github.com/arktypeio/arktype/releases/tag/arktype%402.2.10)) | `npm view arktype version` |
| @hono/zod-validator | **0.9.1** | — | `npm view @hono/zod-validator version` |
| @standard-schema/spec (规范包) | v1 (规范版本 1) | — | https://github.com/standard-schema/standard-schema + https://standardschema.dev |

### 要点

1. **@hono/standard-validator**: "The validator middleware using Standard Schema Spec for Hono applications"。导出函数名是 **`sValidator`** (不是 `validator`), 签名 `sValidator(target, schema, hook?)`; 源码核心一行: `const result = await schema['~standard'].validate(value)` — 即纯 Standard Schema 接口, **任何实现 `~standard` 的库都可用**。peerDependencies: `hono >=4.11.2`, `@standard-schema/spec ^1.0.0`。hook 签名 `(result, c)`, result 为 `{ success: true; data } | { success: false; error: readonly StandardSchemaV1.Issue[]; data }` 且带 `target`; hook 返回 Response 则直接作为中间件响应。目标: `json` / `header` / `query` / `form`。README 示例用 zod 与 valibot (未提 arktype, 但接口兼容)。
2. **arktype Standard Schema 合规 — 本地运行时实测确认** (v2.2.10): `type({...})['~standard']` 存在, `{ version: 1, vendor: 'arktype', validate(value) }`; validate 同步返回 Success/Failure Result (issues[].message 如 "age must be a number (was a string)")。源码佐证: arktype 仓库 `ark/schema/shared/standardSchema.ts`。**arktype 官方文档站 (arktype.io) 中描述 Standard Schema 的专门页面 URL: 未确认** (站点为 JS 渲染, 抓取不到对应页; 以运行时实测 + 源码为证据)。与 @hono/standard-validator 搭配: `sValidator('json', arktypeSchema)` 即可, 类型经 `StandardSchemaV1.InferInput/InferOutput` 推断。
3. **Standard Schema 规范**: 版本 **v1** (`readonly version: 1`), 接口属性: `version: 1` / `vendor: string` / 可选 `types?: { input; output }` / `validate(value) => Result | Promise<Result>`, Result 为 `{ value } | { issues: ReadonlyArray<Issue> }`。npm 包 `@standard-schema/spec`。官网 standardschema.dev 不提供官方实现库清单 (无法用其佐证 arktype/hono 的合规声明)。
4. **与 @hono/zod-validator 的差异**: zValidator 是 **zod 专属** (泛型约束 `T extends z.ZodSchema`, 默认调 `schema.safeParseAsync`, 可用第 4 参 `validationFunction` 覆盖, 也有 throw `HTTPException` 的包装模式); hook 同为 `(result, c)`。standard-validator 是厂商无关 (~standard 接口), hook 的 error 直接是 `StandardSchemaV1.Issue[]`, 另提供 `flattenErrors(result.error)` 分组为 `formErrors`/`fieldErrors` (Zod 与 Valibot 输出略有差异)。输入/输出类型: zod-validator 侧用 `InferInput` from `hono/validator`; standard-validator 侧由 `StandardSchemaV1.InferInput/InferOutput<Schema>` 推断。

**来源 URL**:
- https://github.com/honojs/middleware (releases: `@hono/standard-validator@0.4.1`)
- https://raw.githubusercontent.com/honojs/middleware/main/packages/standard-validator/src/index.ts (sValidator 源码)
- https://raw.githubusercontent.com/honojs/middleware/main/packages/zod-validator/README.md
- https://github.com/standard-schema/standard-schema (spec v1 接口)
- https://standardschema.dev
- https://github.com/arktypeio/arktype (arktype@2.2.10 release; `ark/schema/shared/standardSchema.ts`)

---

## d. 数据层 (drizzle + node:sqlite)

### 结论表

| 事实 | 版本 | 来源 |
|---|---|---|
| drizzle-orm npm latest (stable) | **0.45.4** (GitHub 0.45.4, 2026-10-08) | `npm view drizzle-orm version` + GitHub API |
| **0.45.4 无 `./node-sqlite` 导出** (exports 亦无 `"./*"` 通配) | 0.45.4 | `npm view drizzle-orm@0.45.4 exports` 实测 |
| `drizzle-orm/node-sqlite` 驱动引入 | **v1.0.0-beta.17** (2026-03-11) "New SQLite driver `node-sqlite`" | https://github.com/drizzle-team/drizzle-orm/releases/tag/v1.0.0-beta.17 |
| drizzle-orm@**rc** (dist-tag) = **1.0.0-rc.6**, node-sqlite 可用 | 1.0.0-rc.6 | `npm view drizzle-orm dist-tags` + 本地安装实测 |
| drizzle-kit npm latest (stable) | **0.31.11** — **无 node:sqlite 支持** | `npm view drizzle-kit version` + 0.31.x release notes 无提及 |
| drizzle-kit node:sqlite 支持 | **v1.0.0-beta.18** (2026-03-17): "You can now use the `node:sqlite` driver to run migrations and browse Drizzle Studio. If `node:sqlite` is available at runtime, we will automatically detect it and use it." (fix issue #5471) | https://github.com/drizzle-team/drizzle-orm/releases/tag/v1.0.0-beta.18 |
| drizzle-kit@rc | **1.0.0-rc.6** | `npm view drizzle-kit@rc version` |
| node:sqlite 引入 (实验, `--experimental-sqlite`) | **v22.5.0** | https://nodejs.org/api/sqlite.html |
| 去旗标 (仍 experimental) | v23.4.0 / v22.13.0 (PR #55890) | 同上 + CHANGELOG_V23.md (行 1133 → 23.4.0 节) |
| **状态: Stability 1.2 Release candidate (尚未 Stable)** | "SQLite is now a release candidate" 于 **v25.7.0** | https://nodejs.org/api/sqlite.html (v26 文档) |
| `DatabaseSync` → 更名 `Database` (DEP0210 弃用别名) | **v26.11.0** (2026-10-07, PR #65988) | deprecations.md DEP0210 + CHANGELOG_V26.md; 本地 26.13.0 实测 `Database === DatabaseSync === true` |

### 要点

1. **官方 node:sqlite 驱动存在, 但只在 1.0 beta/rc 线**。官方文档页 https://orm.drizzle.team/docs/sqlite/get-started-sqlite 明确: "Drizzle has native support for SQLite connections with the `libsql`, `node:sqlite` and `better-sqlite3` drivers", 用法三种:
   ```ts
   import { drizzle } from 'drizzle-orm/node-sqlite';
   const db = drizzle(process.env.DB_FILE_NAME);
   // 或 drizzle({ connection: { path: process.env.DB_FILE_NAME } })
   // 或自带 client:
   import { DatabaseSync } from 'node:sqlite';
   const db = drizzle({ client: new DatabaseSync('sqlite.db') });
   ```
   该页安装命令使用 `@rc` 标签 — 即**文档站当前主推 v1.0 RC 线**。注意: 文档示例仍用 `DatabaseSync` (在 Node 26.11+ 是已弃用别名, 新代码建议 `new Database(...)`, rc.6 的驱动兼容两者 — 本地已用 `DatabaseSync` 冒烟通过)。
   **本地实测** (drizzle-orm@1.0.0-rc.6, Node v26.13.0): `import { drizzle } from 'drizzle-orm/node-sqlite'` + `new DatabaseSync(':memory:')` + `db.all('select 1')` 通过; rc 包内含 `node-sqlite.js/.d.ts`、`node-sqlite/migrator.js` (迁移运行时 API), 通过 exports 通配 `"./*": { types: "./*.d.ts", default: "./*.js" }` 解析。
   **对 0.45.x 稳定线: 无此驱动** — 零构建运行时若坚持 npm latest 稳定版, drizzle + node:sqlite 组合不成立, 须 (a) 采用 `drizzle-orm@rc` (1.0.0-rc.6), 或 (b) 退回 better-sqlite3 驱动。
2. **drizzle-kit 与零构建的关系**: drizzle-kit 是 **devDependency / 构建期工具** — 它的 CLI 运行时依赖 `tsx` + `esbuild` + `@esbuild-kit/esm-loader` (实测 0.31.11 dependencies), 直接读取 `.ts` schema 与 `drizzle.config.ts` 并即时转译; 这发生在开发/CI 期, **不破坏"运行时零构建"宣称** (运行时 drizzle-orm 是已发布的 JS ESM, `migrate()` 只读 `.sql` 文件)。配置: `defineConfig({ dialect: "sqlite", schema: "./src/schema.ts", out: "./drizzle", dbCredentials: { url: "./database.db" } })`; 文档中 `driver` 字段仅列 `aws-data-api` / `pglite` (无 node-sqlite 值 — node:sqlite 走 beta.18 的运行时自动探测)。drizzle-kit 命令: `generate` / `migrate` / `push` / `pull` / `studio` / `check` / `up` / `export` (https://orm.drizzle.team/docs/kit-overview, https://orm.drizzle.team/docs/drizzle-config-file)。**稳定线 drizzle-kit 0.31.11 不能对 node:sqlite 执行 migrate/studio** — 同样需要 @rc。
3. **node:sqlite API 基础** (https://nodejs.org/api/sqlite.html): `new Database(path[, options])` (同步 API; options: `open` 默认 true, `readOnly`, `timeout`, `readBigInts`, `defensive` 默认 true 等); `db.exec(sql)` 批量执行无结果 SQL (适合跑迁移脚本); `db.prepare(sql)` → `Statement`, `statement.run(...)` 返回 `{ changes, lastInsertRowid }`, `get(...)` 返回首行对象或 undefined, `all(...)` 返回对象数组, `iterate()` (v23.4.0/v22.13.0)。仅能经 `node:` 前缀导入。**尚未 Stable** — 当前 (v26 文档) 为 Stability 1.2 RC; `--no-experimental-sqlite` 旗标仍存在 (本地 v26 --help 可见), 说明模块仍带 experimental 语义开关。

---

## e. 测试 (@playwright/test 与 node:test 共存)

### 结论表

| 事实 | 版本 | 来源 |
|---|---|---|
| @playwright/test npm latest | **1.65.2** (GitHub [v1.65.2](https://github.com/microsoft/playwright/releases/tag/v1.65.2), 2026-12-01; next: 1.66.0-alpha) | `npm view @playwright/test version` + GitHub API |
| engines | `node >= 20` | `npm view @playwright/test engines` |
| 官方系统要求 | "Node.js: latest **22.x, 24.x or 26.x**" | https://playwright.dev/docs/intro |

### 要点

1. **独立 runner**: Playwright 是完全独立的测试运行器 — `npx playwright test` (headless、Chromium/Firefox/WebKit 三浏览器并行), `playwright.config.ts` 集中配置 (目标浏览器、timeout、retries、projects、reporters); 初始化 `npm init playwright@latest` (或 `pnpm create playwright`); UI 模式 `npx playwright test --ui`; 更新 `npm install -D @playwright/test@latest` + `npx playwright install --with-deps`。来源: https://playwright.dev/docs/intro
2. **与 node:test 共存 = 两个 runner 各管一层**: `node --test` 负责 Node 侧 (单元/集成, Node 26 零旗标原生跑 `.ts`, 见 a 节), `npx playwright test` 负责 E2E。常见 package.json 双脚本 `"test": "node --test"` + `"test:e2e": "playwright test"` — **这是实践约定, 官方没有专门文档页描述两者组合** (playwright.dev 与 nodejs.org 均各自只描述自己的 runner); 该模式成立的事实基础是二者互不干扰、入口命令不同。→ 组合方式本身标注: 官方指引「未确认」(合理但非官方文档背书)。
3. **浏览器二进制管理**: `npx playwright install` (可指定 `chromium`/`webkit`/`msedge`, `--with-deps` 装系统依赖, `--list` 列出); 默认缓存位置 — **macOS `~/Library/Caches/ms-playwright`, Windows `%USERPROFILE%\AppData\Local\ms-playwright`, Linux `~/.cache/ms-playwright`**; 可用 `PLAYWRIGHT_BROWSERS_PATH` 覆盖; 旧版本浏览器有垃圾回收 (`PLAYWRIGHT_SKIP_BROWSER_GC=1` 关闭, `npx playwright uninstall` / `--all` 卸载); 每个 Playwright 版本需要配套浏览器版本, 升级后需重跑 install。来源: https://playwright.dev/docs/browsers

---

## f. htmx

### 结论表

| 事实 | 版本 | 来源 |
|---|---|---|
| npm htmx.org latest | **2.0.11** (2026-09-22 发布; dist-tag `next: 4.0.2`) | `npm view htmx.org dist-tags` |
| GitHub 最新发布 (非 prerelease) | **v4.0.2** (2026-11-18); v4.0.0 (2026-08-28); v2.0.11 (2026-11-01) | https://github.com/bigskysoftware/htmx/releases |
| 官方文档 CDN 片段引用版本 | **2.0.11** | https://htmx.org/docs/ (installing 节) |

### 要点

1. **4.x 已在 GitHub 发布但未接管 npm latest**: GitHub `releases/latest` 返回 v4.0.2 (非 prerelease), 但 npm latest 仍是 2.0.11, 官方文档 CDN 示例也仍引用 `htmx.org@2.0.11` — **当前稳定主线 = 2.x**。
2. **CDN vs 自托管** (官方 https://htmx.org/docs/ installing 节原话):
   - "The fastest way to get going with htmx is to load it via a CDN." (最快上手是 CDN)
   - 自托管: "The next easiest way to install htmx is to simply copy it into your project." (下载 `htmx.min.js` 放进项目)
   - **生产建议倾向自托管**: "While the CDN approach is extremely simple, you may want to consider not using CDNs in production" (链接至反对生产环境用 JS CDN 的文章)。
3. **SRI**: 文档没有独立的 SRI 说明段落, 但所有 CDN 代码片段均带 `integrity` + `crossorigin="anonymous"` (2.0.11 min 版 `integrity="sha384-2OatzQy1H+Zd/IIrjr1TcuDGqLXeHhbooAyJY1KdQMKnr4LZ22k31GBLdYKHmVjg"`)。自托管 (本地静态文件) 天然无需 SRI。
4. npm 方式: `npm install htmx.org@2.0.11` (面向打包系统); 官方强调 "There is no need for a build system to use it" — 零构建栈里直接 `<script src="/static/htmx.min.js">` 本地自托管即可。
5. **包名坑 (复核补充)**: 官方 npm 包名是 **`htmx.org`**; npm 上名为 `htmx` 的包是无关占位包 (latest **0.0.2**, `npm view htmx version` 实测) — 依赖声明切勿写成 `htmx`。

---

## 对下游票的影响

### 对 07-迁移与种子策略 (drizzle / node:sqlite 迁移种子)

1. **关键风险: 组合只在 v1.0 rc 线成立**。`drizzle-orm/node-sqlite` 驱动 (含 `node-sqlite/migrator`) 自 v1.0.0-beta.17 (2026-03-11) 才有, npm latest 稳定版 0.45.4 **没有**该导出; drizzle-kit 对 node:sqlite 的 migrate/studio 支持自 v1.0.0-beta.18 才有 (稳定线 0.31.11 无)。→ 票里若要求 drizzle + node:sqlite, 必须显式钉住 `drizzle-orm@rc` / `drizzle-kit@rc` (当前均 1.0.0-rc.6), 并接受 RC 线; 否则改用 better-sqlite3 + 0.45.x 稳定线。
2. **node:sqlite 尚未 Stable**: 当前 Stability 1.2 (Release candidate, 自 v25.7.0)。零构建宣称可以成立 (默认开启、无警告), 但票中措辞应为 "release candidate" 而非 "stable"。
3. **API 更名坑**: `DatabaseSync` 自 Node v26.11.0 (DEP0210) 起是 `Database` 的弃用别名 — 新代码 (尤其种子/迁移脚本) 直接用 `new Database(path)`; drizzle 文档示例仍写 `DatabaseSync`, 可运行但带弃用语义。
4. **构建期 vs 运行期边界**: drizzle-kit 用 tsx/esbuild 即时转译 TS schema 与 drizzle.config.ts, 属 devDependency; 运行时迁移只需 `drizzle-orm/node-sqlite/migrator` 读 `.sql` 文件 — "零构建" 宣称只在**运行时**成立, 开发期 CLI 的 TS 转译不可避免 (且官方文档明示 Node 忽略 tsconfig, schema 文件同样只能用可擦除语法)。
5. 种子脚本如用原生 node:sqlite: `db.exec()` 适合批量 DDL/DML, `prepare().run()` 返回 `{ changes, lastInsertRowid }`。

### 对 09-测试策略分界 (node:test vs playwright)

1. **Node 26 下 `node --test` 零旗标原生跑 `.ts`** (默认 glob 含 `**/*.test.{ts,mts,cts}` 等; 本地 26.13.0 实测通过) — 单元/集成测试无需 vitest/jest/ts-node, 零构建成立。前提: 所有测试文件遵守可擦除语法 (禁 enum、运行时 namespace、参数属性 — strip-only 硬边界, 且 Node 26 无 transform 逃生门)。
2. **测试文件 import 必须显式 `.ts` 扩展名** + `import type`; `paths` 别名不可用 (Node 忽略 tsconfig) → 单测间引用用相对 `../src.ts` 或 package.json `imports` 子路径别名。
3. **分界**: `@playwright/test` 1.65.2 是独立 runner (独立配置 `playwright.config.ts`, 独立命令 `npx playwright test`), 与 node:test 天然共存; `"test": "node --test"` + `"test:e2e": "playwright test"` 双脚本是合理实践 (官方无合并指引)。浏览器二进制走 `npx playwright install`, 缓存于 `~/Library/Caches/ms-playwright` (macOS), CI 需显式安装; Playwright 官方支持的 Node 为 "latest 22.x, 24.x or 26.x" — Node 26 在支持列表内。
