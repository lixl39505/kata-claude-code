# Hono v5 迁移指南 breaking changes 盘点 — 研究发现（wayfinder 票 02）

- 研究日期: **2026-12-20**（所有来源当日核实）
- 应用基线: `apps/issues-hono`，hono `^4.13.23`（实际安装 4.13.23），engines `node >=26.11`（本机 v26.13.0），零构建（Node 直接执行 `.ts`，type stripping；tsconfig 有 `erasableSyntaxOnly` + `verbatimModuleSyntax`，`type: module`）
- 方法: 官方迁移指南全文（hono.dev 渲染页 + GitHub raw markdown 源逐字比对，**以 raw 源为准**——渲染页截断了「request body 单源缓存」「signed cookie 签名」「JSX signal」等节）+ v5.0.0 GitHub Release Notes 交叉核对 + npm registry 元数据（`npm view`）+ **hono@5.0.3 包实物解包核查**（`package.json` exports、关键 `.d.ts` 导出面，解包物留存于仓库根 `tmp/hono5pkg/`）+ 应用侧全量只读 grep（`src/` `test/`）
- 指南子页面核查: 指南仅外链 2 个子页——[Mount Middleware](https://hono.dev/docs/middleware/builtin/mount) 与 [Signals](https://hono.dev/docs/guides/jsx-signal)，均已读：前者是 `hono/mount` 用法文档（应用不用 mount），后者是 hono/jsx 专属（应用红线禁用 jsx），对本应用均无咬合面

---

## TL;DR

1. **官方指南全部 23 条 breaking change 无一咬断本应用现有代码**——0 个文件需要为指南条目本身改动。迁移工作量 = 版本升级 + 全量回归验证（lint / typecheck / test / test:e2e）。
2. **零构建判定: 成立**。hono v5 是 `type: module` 纯 ESM（全部 exports 无 `require` 条件），发布物为 JS + `.d.ts`，Node type stripping 只作用于本应用自己的 `.ts`，与依赖发布物无关。
3. engines `node >=22.12.0`，应用要求 `>=26.11`，满足且余量大。
4. tsconfig 无需改动（`moduleResolution: nodenext` 已满足 v5 唯一硬要求）。
5. `@hono/node-server@2.1.11`（现装）peer 已声明 `hono ^4 || ^5.0.0-0`，`@hono/standard-validator@0.4.1`（现装）peer `hono >=4.11.2`——两者 semver 均已兼容 v5，无强制升级（深挖归 03 号依赖票）。

---

## 0. 版本与环境事实（npm registry，2026-12-20 实测）

| 事实 | 值 | 来源 |
|---|---|---|
| hono dist-tags | `latest: 5.0.3` / `next: 5.0.0-rc.1` / `latest-4: 4.13.27` | `npm view hono dist-tags --json` |
| v5 GA / 最新 patch | v5.0.0 发布 2026-12-08；5.0.1（12-10）→ 5.0.2（12-12）→ 5.0.3（12-14） | `npm view hono time --json` |
| hono@5.0.3 engines | `node >=22.12.0` | `npm view hono@5.0.3 engines --json` |
| 包形态 | `"type": "module"`，全部 exports 仅 `default` 条件（无 `require`）→ ESM only | 5.0.3 tarball `package.json` 解包核查 |
| `./utils/*` 导出 | `{"types": "./dist/utils/*.d.ts", "default": "./dist/utils/*.js"}`（v4 是 `dist/types/utils`，**发布物目录布局变了**） | 同上 |
| 安装体积 | v4.13.23 1.32 MB → v5.0.0 0.71 MB（-46%）；CJS 构建移除 + adapter 拆包 + 发布 .js 去 JSDoc | [v5.0.0 Release Notes](https://github.com/honojs/hono/releases/tag/v5.0.0) |
| v4 维护窗口 | **仅安全修复，至 2027 年 4 月底**（v4 分支出修复版） | 同上（issue #5707） |

要点: 应用现状 `^4.13.23` 会落在 4.13.27（latest-4）；升 v5 即 `hono@^5.0.3`（或当期 latest）。

---

## 1. 逐条 breaking change 咬合判定

判定记法: **咬 / 不咬** + 触及文件数（触及 = 代码面出现相关 API；咬合 = 需要改代码或行为受损）。

### 1.1 指南正文章节（11 条 + 1 条内嵌 tsconfig 要求）

**BC-01 ESM only（CJS 构建移除）**
- 变了什么: hono 只发 ESM；Node 上要求 ≥22.12（该版本可 `require()` ESM，故 `require('hono')` 仍能用）。
- 判定: **不咬**（0 文件）。应用 `type: module`、`dev = node src/main.ts`、import 全 ESM；实测 5.0.3 全部 exports 无 `require` 条件。
- 迁移写法: 无需改代码；仅需确保依赖解析走 ESM（见 BC-02）。
- 来源: 指南 §ESM only + tarball 实物。

**BC-02 moduleResolution 必须为 bundler / node16 / nodenext（指南 ESM 小节内嵌）**
- 变了什么: `moduleResolution: "node"`（node10）无法解析 `hono/cookie` 等子路径；坑: 若 TS 编译到 CJS，`"module": "node16"` 会对 `import { Hono } from 'hono'` 报 TS1479，应改用 `"module": "nodenext"`。
- 判定: **不咬**（0 文件）。tsconfig 已是 `module: nodenext` + `moduleResolution: nodenext`，且应用 `type: module` 不存在 CJS 输出形态。
- 来源: 指南 §ESM only（raw md 源比渲染页多出这一整段）；应用 `apps/issues-hono/tsconfig.json`。

**BC-03 运行时 adapter 拆分为独立 @hono/* 包**
- 变了什么: `hono/aws-lambda` / `hono/bun` / `hono/cloudflare-workers` / `hono/deno` / `hono/lambda-edge` / `hono/netlify` / `hono/service-worker` / `hono/vercel` → 同名 `@hono/*` 包；`hono/cloudflare-pages` 直接移除无替代；`hono/adapter`（`env()` / `getRuntimeKey()`）**保留在 hono 内**（5.0.3 exports 实测含 `./adapter`）。
- 判定: **不咬**（0 文件）。应用导入面只有 `hono` core / `hono/html` / `hono/utils/html` / `hono/cookie` / `hono/utils/http-status` / `hono/factory`，无任何被拆 adapter。注意 `hono/node-server` 本就不在表内——`@hono/node-server` 一直是独立包（应用 `apps/issues-hono/src/main.ts` 用它，见 §4）。
- 迁移写法: `import { serveStatic } from '@hono/bun'`（本应用无此需求）。Release notes 附注: 各 @hono/* adapter 包兼容 hono v4.13.9+，可先迁包再升 v5（本应用不涉及）。
- 来源: 指南 §Runtime adapters + v5.0.0 Release Notes。

**BC-04 非 Error throw 归入 onError**
- 变了什么: handler/middleware 抛出非 Error 值（字符串、普通对象）不再逃逸 `app.fetch()`，改为进 `onError`（默认 500），包装成 Error，原值在 `err.cause`，抛字符串时兼作 `err.message`。
- 判定: **不咬**（0 文件，语义只会更收敛）。应用所有 throw 都是 `AppError`（`apps/issues-hono/src/lib/errors.ts:25` `class AppError extends Error`）或原样 re-throw 捕获值；API 轨有唯一 `api.onError`（`apps/issues-hono/src/api/index.ts:28`）按 `instanceof AppError` 分流、兜底 500 信封。若某库真抛了非 Error 值，v4 会炸出 `app.fetch`（node-server 侧未处理），v5 变成 500 信封——是行为改善而非破坏。
- 迁移写法: 无。
- 来源: 指南 §Non-Error throws go to onError；v5.0.0 PR #5513。

**BC-05 `getColorEnabledAsync()` 移除（hono/utils/color）**
- 判定: **不咬**（0 文件）。应用无 `hono/utils/color` 导入（全量 grep 无命中）。
- 迁移写法: 用同步 `getColorEnabled()` 并传 bindings；`logger()` 中间件自行处理无需改。
- 来源: 指南 §getColorEnabledAsync。

**BC-06 `c.req.query()` / `c.req.queries()` 无 key 形态返回值含 `undefined`**
- 变了什么: 无 key 调用（整包形态）返回类型变为 `Record<string, string | undefined>` / `Record<string, string[] | undefined>`；**带 key 调用形态不变**（本来就 `string | undefined`）。
- 判定: **不咬**（触及 4 文件，全部带 key 形态）: `apps/issues-hono/src/ui/index.ts:382,549`、`apps/issues-hono/src/api/dashboard.ts:13`、`apps/issues-hono/src/api/issues.ts:96`。全项目无 `c.req.queries()`、无无 key `c.req.query()`。
- 来源: 指南 §c.req.query；v5.0.0 PR #5532。

**BC-07 `c.req.json()` 返回 `unknown`（原 `any`）**
- 判定: **不咬**（0 文件）。应用从不直接读 body——校验全部走 `@hono/standard-validator` + arktype（`apps/issues-hono/src/api/validate.ts` 的 `sValidator` → `c.req.valid('json' | 'query')`），全量 grep 无 `c.req.json/text/form/body`。
- 迁移写法: `c.req.json<{ name: string }>()` 或改用 validator（本应用已是后者）。
- 来源: 指南 §c.req.json；PR #5533。

**BC-08 request body 单源缓存（新 breaking 语义）**
- 变了什么: `HonoRequest` 对 body 只留一份源（text 或 bytes），其余表示按需构建；`c.req.json()` 每次返回同一对象；`cloneRawRequest()` 在 bytes 由 text 重建且长度变化（如 BOM）时丢弃 `Content-Length`。
- 判定: **不咬**（触及 1 文件）。应用唯一 body 消费面是 UI 轨的 `c.req.parseBody()`（表单解析，`apps/issues-hono/src/ui/index.ts`），每请求只读一次体，无「先 parseBody 再 json」双重消费；也不做请求代理（无 `cloneRawRequest`）。
- 来源: 指南 §The request body is cached as one source（渲染页截漏，见 raw md）；PR #5385。

**BC-09 `c.json()` 对不可 JSON 序列化的值抛 `TypeError`**
- 变了什么: `c.json(undefined)` 由「空 body」改为抛 `TypeError`（与 `Response.json()` 一致）；function / symbol 同理。
- 判定: **不咬**（触及 12 文件 29 个调用点，全量过目）。全部调用点为对象字面量或 payload 构造器结果（`toXxxPayload(...)`、`.map(toXxxSummaryPayload)`、`stats`、`payload`），无以 `undefined` 为根值的调用。注意两点: (a) `errorBody('INTERNAL', '内部错误', undefined, requestId)` 里 undefined 是对象字段值，非 `c.json()` 根值，不受影响；(b) 残余前提是各 payload 构造器不得返回 `undefined`——现状类型签名均返回对象，属 typecheck + 既有测试兜底的观察项（§7）。
- 来源: 指南 §c.json() throws；PR #5534。
- 触及文件: `apps/issues-hono/src/api/{comments,projects,api-tokens,notifications,validate,dashboard,saved-views,users,index,auth,audit,issues}.ts`

**BC-10 通配符匹配在所有 router 统一 + 通配符后可选参数不再支持**
- 变了什么: 段尾 `*` 是通配符且可匹配空；段中 `*`（如 `/x*y`）不是通配符；纯 `*` 段只匹配一个非空段；RegExpRouter 中 `/x*/y` 与 `/x/*` 不能共存（`UnsupportedPathError` → SmartRouter 退 TrieRouter）；**`/files/*/:name?` 形态不再支持**（原注册成 `/files/*` + `/files/*/:name`）。
- 判定: **不咬**（0 文件）。应用路由全量 grep 无任何含 `*` 的路由串、无正则参数、无通配符后可选参数；三层 `app.route()` 挂载形态（父 `/api/v1` + 子 `/` + 孙带完整前缀路径，见 `apps/issues-hono/src/app.ts`、`src/api/index.ts`）不涉通配符。唯一含 `*` 的响应头逻辑（htmx CORS 相关）不存在——无命中。
- 来源: 指南 §Wildcard matching；PR #5243 / #5558。
- 触及文件: 无

**BC-11 signed cookie 签名纳入 cookie 名**
- 变了什么: `setSignedCookie()` / `getSignedCookie()` / `serializeSigned()` / `parseSigned()` 改为「名+值」联合签名；v4 签发的 signed cookie 在 v5 校验失败（表现为 cookie 视同缺失，应用需重新下发）；secret 可沿用。
- 判定: **不咬**（0 文件）。应用只用无签名 `getCookie` / `setCookie`（`apps/issues-hono/src/ui/index.ts`、`src/api/middleware.ts`、`src/api/auth.ts`，cookie 属性集中在 `src/lib/cookies.ts`），无任何 signed cookie API、无 secret。
- 迁移写法: 无（如未来引入 signed cookie，需知道升级时用户全员重登）。
- 来源: 指南 §Signed cookies；PR #5589。

**BC-12 JSX 属性接受 signal（`T | SignalLike`）**
- 判定: **不咬**（0 文件）。应用红线禁用 hono/jsx（wayfinder map Out of scope），无任何 JSX 面代码；自定义 Layout 是 `hono/html` tagged template 函数（`apps/issues-hono/src/ui/layout.ts`），与 JSX 类型无关。
- 来源: 指南 §JSX attributes accept a signal + 子页 [Signals](https://hono.dev/docs/guides/jsx-signal)（已读，确认属 hono/jsx 体系）。

### 1.2 Removed deprecated features（12 条）

| # | 移除项 | 替代（官方迁移写法） | 判定 | 证据 |
|---|---|---|---|---|
| BC-13 | `app.mount()` | `app.all('/x/*', mount(handle))`，`import { mount } from 'hono/mount'`（5.0.3 exports 实测含 `./mount`） | **不咬**（0 文件） | 应用只用 `app.route()`，全量 grep 无 `.mount(` |
| BC-14 | `app.fire()` | `@hono/service-worker` 的 `fire(app)` | **不咬**（0 文件） | 无 service-worker 面 |
| BC-15 | `c.req.matchedRoutes` / `c.req.routePath`（属性） | `hono/route` 的 `matchedRoutes()` / `routePath()` | **不咬**（0 文件） | 无 `hono/route` 导入 |
| BC-16 | `toSSG()` 的 hook options | 经 `plugins` 传插件；`defaultPlugin()` 需要时显式加 | **不咬**（0 文件） | 无 `hono/ssg` |
| BC-17 | Bearer Auth 自定义消息顶层选项（`noAuthenticationHeaderMessage` 等 3 个） | 改嵌套 `.message` 形态 | **不咬**（0 文件） | 无 `hono/bearer-auth`；应用自建会话认证 |
| BC-18 | serve-static `pathResolve` 选项 | 移除（早已无用） | **不咬**（0 文件） | 应用静态资源是 `app.get(path, () => new Response(...))` 手工注册（`src/app.ts`），不用 `hono/serve-static` |
| BC-19 | `SSG_DISABLED_RESPONSE` | `X_HONO_DISABLE_SSG_HEADER_KEY` | **不咬**（0 文件） | 无 ssg 面 |
| BC-20 | `hono/utils/buffer` 的 `timingSafeEqual()` 仅收字符串 | Basic/Bearer Auth 的 `hashFunction` 类型随之收窄 | **不咬**（0 文件） | 应用的 `timingSafeEqual` 来自 **`node:crypto`**（`apps/issues-hono/src/lib/hash.ts:1`），与 hono 无关；无 `hono/utils/buffer` 导入 |
| BC-21 | `hono/utils/url` 的 `getQueryStrings()` | 改用 URL API | **不咬**（0 文件） | 无 `hono/utils/url` 导入 |
| BC-22 | `hono/utils/http-status` 的 `UnOfficalStatusCode`（拼写错误导出） | `UnofficialStatusCode` | **不咬**（0 文件） | 应用仅类型导入 `StatusCode`（`src/ui/index.ts`）与 `ContentfulStatusCode`（`src/api/index.ts:3`）；**5.0.3 tarball 实测两类型均在**（且 v5 中 `UnofficialStatusCode` 收窄为 `-1` 字面量），被移除的只有拼写错误版 |
| BC-23 | `hono/utils/url` 的 `checkOptionalParameter()` 不再导出（内部化） | 无（router 内部助手） | **不咬**（0 文件） | 无命中 |

### 1.3 汇总

- 指南条目共 **23 条**（正文 11 + 内嵌 moduleResolution 1 + Removed deprecated 12 节合并计数），**咬合数 0，需改文件数 0**。
- 触及但不咬: BC-06（4 文件带 key query）、BC-08（1 文件单次 parseBody）、BC-09（12 文件 29 处 c.json，全对象形态）、BC-22（2 文件类型导入，类型仍在）。
- 结论: 指南层面对本应用是「**免改码迁移**」——所有 breaking change 均落在应用未使用的 API 面。这与 wayfinder map「breaking change 多路径取舍待 02 结论才知道有没有」的悬置对应: **不存在需要 grilling 裁断的多路径取舍**。

---

## 2. engines / 环境要求 vs Node >= 26.11；零构建判定（票问 2）

| 维度 | 事实 | 判定 |
|---|---|---|
| engines | hono@5.0.3 `node >=22.12.0`；应用 `>=26.11`（本机 v26.13.0） | **满足**，两层都有余量（26.13 ≥ 26.11 ≥ 22.12） |
| ESM only | `"type": "module"` + 全 exports 无 `require` 条件（tarball 实测） | 应用是 ESM（`type: module`），**成立** |
| 零构建 type stripping | hono 发布物是**纯 JS + `.d.ts`**（`dist/**/*.js` + `*.d.ts`），不含 TS 源；Node type stripping 只作用于本应用自己的 `.ts` 文件 | **成立**，依赖发布物形态与 strip-only 无交互 |
| `require('hono')` | Node ≥22.12 可 `require()` ESM，指南明示仍可用 | 应用不用 require，不涉及 |
| Node 26.14+ 新旗标 `--experimental-strip-private-modules`（默认拒绝剥离 node_modules 下 TS 文件） | hono v5 发布 JS 不含 TS，不受影响 | 无风险（事实见 `tmp/research/03-zero-build-stack-facts.md` §a.7） |
| 发布 .js 去 JSDoc（v5 新变更，PR #5542） | 只影响包体积，运行时无关 | 无影响 |

**判定: 零构建在 hono v5 下完全成立，无任何逃生门需求。** 附带收益: 安装体积 -46%（1.32 MB → 0.71 MB）。

---

## 3. tsconfig 要求与坑（票问 3）

| 要求 / 坑 | 应用现状 | 结论 |
|---|---|---|
| `moduleResolution` 必须 `bundler` / `node16` / `nodenext`（node10 解不了子路径） | `nodenext` | 合规，**无需改** |
| 坑: CJS 输出 + `module: node16` → TS1479 | `type: module` + `module: nodenext`，无 CJS 输出形态 | 不踩坑 |
| package.json `typesVersion` 移除（PR #5519） | TypeScript `^6.0.3`，新到足以消费 v5 的 `.d.ts` 布局（`dist/utils/*.d.ts`） | 无风险；且 `skipLibCheck: true` 兜底 |
| `erasableSyntaxOnly` / `verbatimModuleSyntax` | 与 v5 无交互——这两项约束的是**本应用源码**语法（strip-only 红线），hono 的 `.d.ts` 由 tsc 消费、其 `.js` 由 Node 直接执行，均不经 stripping | 无需改 |

**结论: v5 对本应用 tsconfig 零改动。** 唯一要留意的非配置项事实: v5 发布物目录从 `dist/types/utils` 改为 `dist/utils`（对 `hono/utils/*` 子路径导入方透明，exports 映射已处理好）。

---

## 4. 伴生依赖主线事实（票问 4；深挖归 03 号依赖兼容矩阵票）

| 包 | 现装 | peerDependencies（现装版实测） | latest | 判定 |
|---|---|---|---|---|
| `@hono/node-server` | 2.1.11（`^2.1.11`） | `hono: "^4 \|\| ^5.0.0-0"`；engines `node >=20` | 2.1.13（2026-12 前后，peer 同） | **已兼容 v5，无强制升级**；map 允许连带升级 |
| `@hono/standard-validator` | 0.4.1（`^0.4.1`） | `hono: ">=4.11.2"` + `@standard-schema/spec: ^1.0.0` | 0.4.2（peer 同） | **semver 上 v5 满足（5.0.3 ≥ 4.11.2），无强制升级**；应用 devDep `@standard-schema/spec ^1.1.0` 满足另一 peer |

补充主线事实:
- `@hono/node-server` 不在指南拆包表内——它本就是独立包，v5 迁移不改变其地位；应用 `src/main.ts` 的 `serve({ fetch: createApp(db).fetch, port })` 用法形态无任何指南条目触及。
- v5 新增（非破坏）: `hono/handler` + `defineHandler()`（experimental，Standard Schema 原生，与本项目 `sValidator` + arktype 同路线）——03 号票可评估是否顺势收敛校验形态，但非迁移必需。
- v5.0.0 Release Notes: 各 `@hono/*` adapter 包向下兼容 hono v4.13.9+，允许「先迁包后升 v5」的两步走（本应用无 adapter，不适用）。

---

## 5. 指南外补充: v5.0.0 Release Notes 交叉核对

指南未列、release notes 里有、对本应用值得记一笔的运行时行为修正（均为 fix，非 guide breaking 条目）:

| PR | 内容 | 对本应用 |
|---|---|---|
| #5510 | router 尊重 strict trailing-slash 路由 | 应用无尾斜杠路由定义；`app.get('/', ...)` 为精确路径；既有 `app.test.ts` 的 404 断言可兜底回归 |
| #5488 | RegExpRouter 拒绝可匹配空串的参数模式 | 应用无 `:p{regex}` 形态参数（grep 无 `{` 模式路由） |
| #4424 | `next()` 后保留 `c.req.routeIndex` | 应用中间件极简（1 个 `api.use` + 路由级 guard），无依赖 routeIndex 的逻辑 |
| #5547 / #5552 | 路由路径支持行终止符 / regex 量词后斜杠 | 不涉及 |
| #5233 | `c.executionCtx.access` 类型化（Cloudflare Access） | 不涉及（Node 运行时） |

新增能力（非 breaking，供实现票/ADR 参考）: `hono/handler`（`defineHandler` / `composeHandlers`）、`hono/jsx/signal`（应用禁 jsx，不涉及）、`@hono/ant` adapter、Hono CLI 1.0（`@hono/cli`——即 map 里 01 号票正在装的验证工具，官方定位「agent-first」，`hono request/batch/routes/snapshot/diff/browse`）。

---

## 6. 与既有 hono v4 认知的差异标注（以官方指南为准）

1. 既有认知: hono v4 是 CJS/ESM 双构建、`hono/bun` 等 adapter 内置。**指南为准**: v5 移除 CJS（PR #5114）、adapter 全部拆出（PR #5499）——本研究的 tarball 实测与指南一致。
2. 既有认知: `UnOfficalStatusCode`（拼写错误版）存在于 v4。**指南为准**: v5 移除该拼写，改 `UnofficialStatusCode`；tarball 实测后者在 v5 收窄为 `-1` 字面量联合成员。
3. 既有认知（来自 `tmp/research/03-zero-build-stack-facts.md`，2026-12-02 快照）: hono latest 停在 4.13.23、`next` 是 5.0.0-rc.1。**2026-12-20 现状**: v5 已 GA（5.0.0，2026-12-08）并迭至 5.0.3，`latest` 已翻转；v4 线以 `latest-4` tag（4.13.27）继续安全维护至 2027-04。
4. `tmp/research/03` 记录的 v4 导出面结论（`hono/html` 仅公开 `html`/`raw`、`hono/layout` 不存在、Layout 为自定义组件模式）在 v5 tarball 中**全部维持不变**（`dist/helper/html/index.d.ts` 实测同前）。

---

## 7. 遗留风险与实现票注意（本票判断，供 ADR 汇入）

1. **c.json() payload 构造器不得返回 `undefined`**（BC-09 残余前提）: 29 个调用点现状全安全，但这条从「静默空 body」变成「TypeError 500」，是把潜在 bug 从静默变显性——升级后跑全量 test 即可验证，无需预防性改码。
2. **非 Error re-throw 的语义走向**（BC-04）: UI 轨无 `onError`（404 全手写），其 try/catch 中 re-throw 的非 Error 值在 v5 会落 Hono 默认 500 而非逃逸进程。应用无已知的非 Error throw 源（AppError extends Error；arktype / drizzle / node:sqlite 均抛 Error 子类），风险接近零。
3. **UI 轨未知路径仍依赖 Hono 默认 404**: `src/app.test.ts` 已有断言，升级后必须全绿。
4. **回归口径**（map 已锁定）: lint + typecheck + test + test:e2e 四件套 + `@hono/cli` 冒烟；本票结论是代码零改动，回归即验收主体。
5. v4 仅安全维护至 **2027-04**——迁移时间窗事实，供 ADR 引用。

---

## 来源 URL

- 迁移指南（官方，本票主源）: https://hono.dev/docs/guides/migrating-to-v5
  - raw markdown 源（更全，以此为准）: https://raw.githubusercontent.com/honojs/website/refs/heads/main/docs/guides/migrating-to-v5.md
- 指 linked 子页: https://hono.dev/docs/middleware/builtin/mount ；https://hono.dev/docs/guides/jsx-signal
- v5.0.0 Release Notes（交叉核对 + PR 归属）: https://github.com/honojs/hono/releases/tag/v5.0.0
- npm registry（2026-12-20 `npm view`）: hono dist-tags / time / engines / peerDeps；@hono/node-server@2.1.11 与 @2.1.13；@hono/standard-validator@0.4.1 与 @0.4.2
- hono@5.0.3 包实物（本仓库 `tmp/hono5pkg/` 解包留存）: `package.json`（type / engines / exports）+ `dist/utils/http-status.d.ts` + `dist/utils/html.d.ts` + `dist/helper/{html,cookie,factory}/index.d.ts`
- 应用侧事实: `apps/issues-hono/` 全量只读 grep（src/、test/、package.json、tsconfig.json）与定点读取（`src/api/index.ts`、`src/lib/errors.ts`）
- Node type stripping 事实: `tmp/research/03-zero-build-stack-facts.md`（2026-12-02，nodejs.org 官方文档快照）
