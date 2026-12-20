# hono v5 伴生依赖兼容矩阵 — 研究发现

- 研究日期: **2026-12-20**, 环境: Node v26.13.0 (本机), npm registry 只读查询 (`npm view`) + GitHub Releases / 官方文档 (hono.dev) + 本仓库源码/锁文件只读核对
- 票据: `.scratch/hono-v5-migration/issues/03-dependency-compat-matrix.md` (wayfinder research 票)
- 方法: 每个结论附证据出处与核实日期; 版本/peer/engines 数据一律以 npm registry 逐版本查询为准 (`npm view <pkg>@<ver> peerDependencies engines`), release 内容以官方 GitHub Releases / package CHANGELOG 为准; 本仓库波及面以 grep package.json + pnpm-lock.yaml 为准
- 命名说明: `tmp/research/` 已有上一研究波 (2026-12-02, issues-hono 规划图) 的 `01`–`03` 文件; 本文件按 hono-v5-migration 图谱 research 票序号命名为 `03-*`, 由主代理按图谱 Git 约定落到 `research/03-dependency-compat-matrix` 分支, 与上一波同名前缀不冲突 (提交分支不同)
- 只读调查: 未改 package.json / 源码 / 锁文件, 未执行任何 git / pnpm install 操作

---

## 0. 结论 (一行式)

> **建议目标: hono `^4.13.23 → ^5.0.3` + @hono/node-server `^2.1.11 → ^2.1.13` + @hono/standard-validator `^0.4.1 → ^0.4.2`; arktype 3.0.4 / drizzle-orm 1.0.0-rc.6 / drizzle-kit 1.0.0-rc.6 / htmx.org 2.0.11 / @standard-schema/spec ^1.1.0 全部冻结; `engines.node >=26.11` 不动。**
>
> 其中仅 hono 主版本升级是**必需**项; node-server 与 standard-validator 的现有钉版 (2.1.11 / 0.4.1) 按 peer 范围**已兼容 hono v5**, 升到 2.1.13 / 0.4.2 是同线补丁跟随 (非 peer 强制, 见 §1/§2)。

---

## 1. @hono/node-server

### 结论表

| 问题 | 结论 | 证据 (核实 2026-12-20) |
|---|---|---|
| 哪个版本起支持 hono v5 | **2.1.4** — 首个 peer 放行 `^4 \|\| ^5.0.0-0` | `npm view @hono/node-server@2.1.4 peerDependencies.hono` → `^4 \|\| ^5.0.0-0`; 逐版本核查: 2.1.1/2.1.2/2.1.3 → `^4`, 2.1.4–2.1.13 → `^4 \|\| ^5.0.0-0` |
| 最低可用版本 | 2.1.4 | 同上 (2.1.3 及更早的 `^4` 不含 v5) |
| **当前钉版 2.1.11 是否已兼容** | **是** — peer 即 `^4 \|\| ^5.0.0-0`, 对 v5 升级**无强制** | `npm view @hono/node-server@2.1.11 peerDependencies` → `{hono: "^4 \|\| ^5.0.0-0"}` (2026-11-20 发布) |
| 最新版本 / peer / engines | latest **2.1.13** (2026-12-15); peer `^4 \|\| ^5.0.0-0`; engines `node >=20` | `npm view @hono/node-server dist-tags --json`; `npm view @hono/node-server@latest peerDependencies engines --json` |
| serve 基础用法是否不变 | **不变** — v2 官方公告原文 "the public API stays the same"; 本应用 `serve({ fetch, port })` 形态 (src/main.ts:10) 不受任何 2.1.x 变更影响 | [v2 release](https://github.com/honojs/node-server/releases) (v2 公告); [compare v2.1.11...v2.1.13](https://github.com/honojs/node-server/compare/v2.1.11...v2.1.13) 17 commits 全部为 serve-static / websocket / request.signal / response Content-Type 修复, 无 serve() 签名或语义变更 |

### 要点

1. **v2 线仅两条历史 breaking, 均与本应用无关**: ① 弃 Node 18 (要求 `>=20`, 本应用 `>=26.11` 远超); ② 移除 `@hono/node-server/vercel` adapter (本应用未用)。v2 公告原文: "the public API stays the same — the headline of this release is the large performance improvement"。来源: https://github.com/honojs/node-server/releases (v2 公告置顶 release)。
2. **2.1.12 / 2.1.13 (2026-12-14/15) 内容**: serve-static `rewriteRequestPath` 返回路径校验 (#439)、Blob body 默认 Content-Type (#432)、WebSocket upgrade 头对齐 (#433)、`request.signal` 内存泄漏修复 (#431, undici FinalizationRegistry 强持有)、serve-static `onFound` 时序 (#438)、WS 非法 URL 返 400 (#440)、WS 客户端断开中止 signal (#441)、2.1.13 追加 serve-static 按 Content-Length 停读的私有安全合并。**没有任何一项触及 `serve()` / `getRequestListener()` 公开 API**。来源: GitHub compare v2.1.11...v2.1.13。
3. **peer 写法说明**: `^5.0.0-0` 是带 prerelease 后缀的 semver range, 含 5.0.0-rc.x 及全部 5.0.x 正式版 (官方 PR 标题即 "accept Hono v5 prereleases in the hono peer range", honojs/hono#5537 同款做法)。

---

## 2. @hono/standard-validator

### 结论表

| 问题 | 结论 | 证据 (核实 2026-12-20) |
|---|---|---|
| 兼容 hono v5 的最低版本 | **0.4.1 (当前钉版) 即兼容** — peer 为开放式上界 `hono >=4.11.2`, 5.0.3 满足 | `npm view @hono/standard-validator@0.4.1 peerDependencies` → `{hono: ">=4.11.2", "@standard-schema/spec": "^1.0.0"}` |
| peer 范围 | 0.4.1 与 0.4.2 **完全相同**: `hono >=4.11.2` + `@standard-schema/spec ^1.0.0`; 无 engines 字段; 零 runtime dependencies | `npm view @hono/standard-validator@0.4.2 peerDependencies dependencies engines --json`; `npm view @hono/standard-validator versions --json` (0.1.0–0.4.2 共 14 版) |
| `>=4.11.2` 起源 | 0.3.0 引入 — "Use `InferInput` from `hono/validator` instead of a local copy (requires hono >=4.11.2)" | [packages/standard-validator/CHANGELOG.md](https://raw.githubusercontent.com/honojs/middleware/main/packages/standard-validator/CHANGELOG.md) §0.3.0 |
| 0.4.2 变更内容 | **仅一处 patch**: header 校验默认 400 响应体的嵌套部分不再回显 cookie 头 (middleware#2322); 无 API / peer / hono-v5 专项改动 | 同上 CHANGELOG §0.4.2 (hono-kun bot, commit 69903c1) |
| arktype 适配器路径 (Standard Schema v1) | **不受影响** — 该包无按库分设的 adapter, 唯一入口 `sValidator(target, schema)` 接受任意 `StandardSchemaV1`; 本应用直接传 arktype schema (src/api/validate.ts:12–16), 走 `@standard-schema/spec ^1.0.0` 契约, 该契约与 hono 版本解耦 | 源码核实; npm peer 仅 `@standard-schema/spec`; hono v5.0.0 release 反向佐证: `defineHandler()` 新特性继续以 "Each option accepts a Standard Schema" 为卖点 |

### 要点

1. **hono v5 继续满足 peer**: `npm view hono@5.0.3 version` = 5.0.3 ≥ 4.11.2, peer 命中。v5 升级对该包**零强制**。
2. **`hono/validator` 子路径在 v5 仍在**: standard-validator 0.3.0+ 依赖 `hono/validator` 的 `InferInput`; `npm view hono@5.0.3 exports --json` 含 `"./validator"` (核实 2026-12-20)。适配路径不因 v5 断裂。
3. **ESM 兼容**: 包 `"type": "module"`, dist 双格式 (`./dist/index.mjs` import + `./dist/index.cjs` require) — 零构建 ESM 应用 import 走 mjs, 无碍。来源: `npm view @hono/standard-validator type main module exports --json`。
4. **升级 0.4.2 的价值**: 非 peer 强制, 而是 400 信封脱敏补丁 (防 cookie 头泄漏进错误响应体)。本应用自定义了 hook 信封 (src/api/validate.ts:16–25), 默认 400 体仅在校验函数未抛出时不可达, 故实际暴露面小; 建议仍随升 (同线 patch, 风险≈0)。
5. **@standard-schema/spec**: dist-tags latest = 1.1.0; 本应用 devDep `^1.1.0` 满足其 peer `^1.0.0`, 无需动。来源: `npm view @standard-schema/spec dist-tags --json` + apps/issues-hono/package.json:26。

---

## 3. drizzle-orm RC 线 / arktype / htmx.org — 冻结核实

三个包对 hono **均无 peer 依赖、无版本耦合**, 可冻结 (证据为逐包 npm 元数据全文核对, 核实 2026-12-20):

| 包 | peerDependencies | dependencies | engines | 结论 |
|---|---|---|---|---|
| `arktype@3.0.4` | **无** (空) | **无** (空) | 无字段 | 冻结 ✓ — 纯独立校验库; hono 侧不反向依赖它 (hono@5.0.3 peer/deps 均空) |
| `drizzle-orm@1.0.0-rc.6` | 45 项, **全部 optional**, 为 DB 驱动 (pg/mysql2/better-sqlite3/@libsql/client…) + 校验器 (arktype >=2.0.0 / zod / valibot / effect…) — **列表中无 hono** | (核心自含) | `^20.19.0 \|\| >=22.12.0` (已满足) | 冻结 ✓ — `npm view drizzle-orm@1.0.0-rc.6 peerDependencies peerDependenciesMeta engines --json` 全文核对 |
| `drizzle-kit@1.0.0-rc.6` | `oxc-parser ^0.157.0` + `drizzle-orm >=1.0.0-rc.5` — 无 hono | — | `^20.19.0 \|\| >=22.12.0` (已满足) | 冻结 ✓ |
| `htmx.org@2.0.11` | **无** | **无** (devDeps 全是上游自身 CI 工具: ws/chai/mocha/sinon…, 不进安装树) | 无字段 | 冻结 ✓ — 纯浏览器静态资源, 与 Node 侧 hono 无任何解析关系 |

补充: `npm view hono@5.0.3 peerDependencies dependencies --json` 输出为空 — hono v5 自身零依赖零 peer, 不向 drizzle/arktype/htmx 施加任何约束。冻结方向双向成立。

---

## 4. Node engines 对照 vs `>=26.11`

| 包 (目标版本) | engines.node | 对 `>=26.11` |
|---|---|---|
| hono@5.0.3 | `>=22.12.0` | 满足 ✓ — **目标组合的约束下界 (最严项)** |
| @hono/node-server@2.1.13 | `>=20` | 满足 ✓ |
| @hono/standard-validator@0.4.2 | 无 engines 字段 | 不适用 |
| arktype@3.0.4 (冻结) | 无 engines 字段 | 不适用 |
| drizzle-orm@1.0.0-rc.6 (冻结) | `^20.19.0 \|\| >=22.12.0` | 满足 ✓ |
| drizzle-kit@1.0.0-rc.6 (冻结) | `^20.19.0 \|\| >=22.12.0` | 满足 ✓ |
| htmx.org@2.0.11 (冻结) | 无 engines 字段 | 不适用 |

结论: **绑定约束是 hono v5 的 `node >=22.12.0`** (v4.13.23 仅为 `>=16.9.0`, v5 抬高了下界但仍远低于本仓库 `>=26.11`)。本机 v26.13.0 满足。**package.json 的 `engines` 字段无需任何改动**, 亦不构成升级阻碍。来源: `npm view hono@4.13.23 engines` / `npm view hono@5.0.3 engines` (2026-12-20)。

另注 (v5 ESM-only 与 engines 同源): hono v5 移除 CJS 构建, 官方要求 Node 22.12+ (该版本起可 `require()` ESM) 且 tsconfig `moduleResolution` 为 `bundler`/`node16`/`nodenext` — 本应用 `"type": "module"` + tsconfig `module: nodenext, moduleResolution: nodenext` (apps/issues-hono/tsconfig.json) **均已就位**, 这两项 v5 前置条件零改动。来源: [官方迁移指南](https://hono.dev/docs/guides/migrating-to-v5) §ESM only。

---

## 5. pnpm workspace 波及面

核实方式: grep 全仓库 `package.json` (排除 node_modules/锁文件) + 读根 `pnpm-workspace.yaml` + 查 `pnpm-lock.yaml` 解析记录 (2026-12-20):

- 根 `pnpm-workspace.yaml`: workspace 仅 `apps/*` + `packages/*`; `packages/` 目录为空 — 无共享包可被波及。
- hono 系版本**只钉在 `apps/issues-hono/package.json`** 三行 (hono ^4.13.23 / @hono/node-server ^2.1.11 / @hono/standard-validator ^0.4.1); 另一 app `issues-nextjs` 无任何 hono 系依赖。
- `pnpm-lock.yaml` 单点解析: `hono@4.13.23`、`@hono/node-server@2.1.11(hono@4.13.23)`、`@hono/standard-validator@0.4.1(@standard-schema/spec@1.1.0)(hono@4.13.23)` — 无重复实例。

结论: **升级影响面 100% 限于 apps/issues-hono 单个包**, 无 workspace 级连锁 (其他 app 的 node_modules 树不重解析 hono)。

---

## 6. 附: hono v5 面向本应用的波及点快查 (供 02 号 breaking-changes 票接手)

依赖矩阵范围外的源码级核对已顺带完成 (grep src/ + e2e/, 2026-12-20), 结论如下, 明细盘点归 02 号票:

| v5 变更 (官方迁移指南) | 本应用状态 |
|---|---|
| ESM only / CJS 移除 | ✓ 无碍 — `type: module` + nodenext; hono@5.0.3 exports 已无 `require` 条件 (v4 有), ESM 导入方不受影响 |
| 运行时适配器拆出 (`hono/bun` 等 → `@hono/*`) | ✓ 零命中 — 本应用不 import 任何 `hono/<runtime>`; `hono/adapter` 保留且本应用也未用 |
| 移除弃用 API (app.mount/fire, matchedRoutes, routePath, getColorEnabledAsync, getQueryStrings, toSSG hooks, `timingSafeEqual` 转 string-only, UnOfficalStatusCode…) | ✓ 零命中 — 全部 grep 无结果; `timingSafeEqual` 唯一命中是 `node:crypto` (src/lib/hash.ts:1,76), 与 `hono/utils/buffer` 无关 |
| 签名 cookie 签名算法变更 (v4 签发的 cookie 在 v5 校验失败) | ✓ 不适用 — 仅用 `getCookie`/`setCookie` 未签名 cookie (src/ui/index.ts:1, src/api/middleware.ts:1, src/api/auth.ts:2) |
| 通配路由语义统一 (`*` 可空匹配、`/x*y` 非通配) | ✓ 零命中 — 全部路由为字面量或 `:param` 形态, 无 `*` |
| `c.req.query()` 可含 undefined / `c.req.json()` 返 unknown / `c.json()` 对不可序列化值抛 TypeError / 非 Error throw 走 onError | ⚠ 代码级迁移点, **归 02 号票逐条盘点** (依赖矩阵内无影响) |
| 安全区 | v5.0.3 含两个安全修复 (GHSA-4g8q-x826-x59j TrieRouter 中间件旁路; GHSA-j3r2-rrfw-mq2r validator Content-Type 多媒体类型跳过校验) — 后者波及一切架在 hono validator 工具上的校验中间件 (standard-validator 属此类), **升级目标应取 5.0.3 而非 5.0.0** |

hono 版本线事实 (npm `time`/`dist-tags`, 核实 2026-12-20): 5.0.0-rc.1 (2026-10-10) → **5.0.0 (2026-12-08)** → 5.0.1 (12-10) → 5.0.2 (12-12) → **5.0.3 (12-14, latest)**; 4.x 维护线 `latest-4` = 4.13.27 (12-14), 官方口径 "Hono v4 gets security fixes only, until the end of April 2027" (v5.0.0 release)。

---

## 7. 证据来源清单

npm registry (全部 `npm view` 只读查询, 核实 2026-12-20):

- `hono`: dist-tags (latest 5.0.3 / latest-4 4.13.27 / next 5.0.0-rc.1); `hono@5.0.3` engines `>=22.12.0`、peer/deps 空、exports 全量; `hono@4.13.23` engines `>=16.9.0`、exports `./utils/*` 带 require; `hono time` 各版本发布时间
- `@hono/node-server`: dist-tags (latest 2.1.13); 逐版本 peer (1.19.20 / 2.0.0–2.1.13) 与 engines; `type` = module
- `@hono/standard-validator`: versions 0.1.0–0.4.2; 0.4.1 与 0.4.2 peer 完全一致; deps/engines 空; type/exports 双格式
- `arktype@3.0.4`: peer/deps/engines 全空; latest 3.0.11
- `drizzle-orm@1.0.0-rc.6` / `drizzle-kit@1.0.0-rc.6`: peer+peerDependenciesMeta 全文 (无 hono) / engines
- `htmx.org@2.0.11`: deps/peer 空; `@standard-schema/spec`: latest 1.1.0

官方一手文档 / release:

- https://hono.dev/docs/guides/migrating-to-v5 (v5 迁移指南全文: ESM only、适配器拆分、移除清单、类型收紧、通配语义)
- https://github.com/honojs/hono/releases/tag/v5.0.0 (v5 公告: 包体积 -46%、v4 维护口径、全部 PR 清单含 #5537 peer 放行)
- https://github.com/honojs/hono/releases/tag/v5.0.3 (安全修复 GHSA-4g8q-x826-x59j / GHSA-j3r2-rrfw-mq2r)
- https://github.com/honojs/node-server/releases (v2 公告 "public API stays the same"; Node >=20; Vercel adapter 移除)
- https://github.com/honojs/node-server/compare/v2.1.11...v2.1.13 (17 commits 全为修复, 无 API 变更)
- https://raw.githubusercontent.com/honojs/middleware/main/packages/standard-validator/CHANGELOG.md (0.3.0 起 `hono >=4.11.2`; 0.4.2 仅 cookie 头脱敏 patch)

本仓库 (只读):

- apps/issues-hono/package.json (基线版本 / engines / devDeps)
- apps/issues-hono/tsconfig.json (`module`/`moduleResolution` = nodenext)
- apps/issues-hono/src/ 与 e2e/ grep: hono 导入面 41 处 (hono×17, hono/html×10, hono/utils/html×7, hono/cookie×3, hono/utils/http-status×2, hono/factory×2); 移除 API / 通配路由 / 签名 cookie 零命中
- pnpm-workspace.yaml + 全仓库 package.json grep + pnpm-lock.yaml 解析记录
