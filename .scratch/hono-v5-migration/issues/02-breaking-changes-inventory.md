# Hono v5 迁移指南 breaking changes 盘点

Type: research
Status: resolved

## Question

读官方迁移指南 https://hono.dev/docs/guides/migrating-to-v5 全文（含其链接的子页面），枚举全部 breaking changes，逐条判定对本应用的咬合：

- 本应用 hono 导入面（grep 实测）：`hono` core ×17、`hono/html` ×10、`hono/utils/html` ×7、`hono/cookie` ×3、`hono/utils/http-status` ×2、`hono/factory` ×2。用法形态：`Hono()` 子应用 `.route()` 挂载（api/ui 双轨）、`createMiddleware`、自定义 Layout tagged templates（`hono/html` 插值自动转义）、cookie 会话读写、`app.request()` 集成测试、`c.html()` / 状态码常量。
- 逐条 breaking change：变了什么 → 咬不咬本应用 → 咬哪些文件 → 官方迁移写法是什么。
- 运行时对照：hono v5 的 engines / 环境要求 vs 本项目 Node >= 26.11（本机 v26.13.0）；零构建（Node 直接执行 .ts、无转译器）在 v5 下是否仍成立。
- TypeScript 配置：v5 对 tsconfig（`erasableSyntaxOnly`、moduleResolution 等）有无新要求或坑。
- 产出：findings 文件 `tmp/research/02-breaking-changes-inventory.md`，供执行票具象化。**禁改 package.json 与源码，禁 git 操作。**

## Answer

**总体结论：官方指南 23 条 breaking changes 无一咬断本应用，0 个文件需为指南条目改码。迁移本体 = 版本升级 + 四件套回归，不存在需要 grilling 裁断的多路径取舍。**

版本事实（npm 实测，2026-12-20）：

- hono v5 已 GA：latest 5.0.3（2026-12-14），v5.0.0 GA 2026-12-08；v4 latest 4.13.27
- engines `node >=22.12.0`——本项目 `>=26.11`（本机 v26.13.0）严格满足；发布物纯 JS + .d.ts（全 exports 无 require 条件），**零构建成立**（type stripping 只作用本应用 .ts）
- tsconfig **零改动**：唯一硬要求 moduleResolution bundler/node16/nodenext，本项目已 nodenext；TS1479 坑不适用（无 CJS 输出）；typesVersion 移除对 TS 6.0.3 无影响

逐条咬合（23 条全不咬）：

- 触及文件但语义不受影响：`c.req.query()`（触及 4 文件，全带 key 调用，不含 undefined 形态）、request body 单源缓存（触及 1 文件：ui/index.ts 的 parseBody 单次读体）、`c.json()` 不可序列化抛 TypeError（触及 12 文件 29 调用点，全为对象字面量/payload 构造器）
- 明确不咬：AppError extends Error（errors.ts:25，非 Error throw 归 onError 语义只会更收敛）、无 `*` 通配路由、只用无签名 getCookie/setCookie（signed cookie 签名变更无关）、禁 jsx（SignalLike 变更无关）、timingSafeEqual 来自 node:crypto（hash.ts，非 hono 导出）、StatusCode/ContentfulStatusCode 两类型在 5.0.3 tarball 实测均在、移除清单 11 项（app.mount/fire/matchedRoutes 等）本应用零使用

伴生包主线（深挖归 03 号票）：@hono/node-server 2.1.11 peer 已含 `hono ^5.0.0-0`；@hono/standard-validator 0.4.1 peer `hono >=4.11.2`——semver 均满足，无强制升级。

遗留运行时风险（供 ADR）：

1. `c.json()` payload 构造器若返回 undefined：v4 静默空 body → v5 抛 TypeError
2. UI 轨无 onError 时 re-throw 非 Error 值：语义收敛后落 500（现无已知非 Error 源）
3. v4 仅安全维护至 2027-04（升级动机加分项）

完整发现: tmp/research/02-breaking-changes-inventory.md（217 行，含逐条对照表）
发现分支: `research/02-breaking-changes-inventory`（`.scratch/hono-v5-migration/research/02-breaking-changes-inventory.md`，一次性分支，不合并）

来源：

- https://hono.dev/docs/guides/migrating-to-v5（官方迁移指南及子页面）
- npm registry：hono@5.0.3（解包证据 tmp/hono5pkg/）、hono@4.13.27 dist-tags/time
