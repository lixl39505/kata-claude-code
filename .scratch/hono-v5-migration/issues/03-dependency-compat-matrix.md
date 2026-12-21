# hono v5 伴生依赖兼容矩阵

Type: research
Status: resolved

## Question

判定 hono v5 升级牵动的依赖兼容面。当前基线（`apps/issues-hono/package.json`）：`hono` 4.13.23、`@hono/node-server` 2.1.11、`@hono/standard-validator` 0.4.1、`arktype` 3.0.4、`drizzle-orm` 1.0.0-rc.6、`drizzle-kit` 1.0.0-rc.6、`htmx.org` 2.0.11、engines `node >=26.11`。

- `@hono/node-server`：哪个版本起支持 / 要求 hono v5？peerDependencies 范围？自身有无 breaking changes（`serve` 基础用法是否不变）？
- `@hono/standard-validator`：兼容 hono v5 的最低版本？arktype 适配器（Standard Schema v1）路径是否受影响？
- `drizzle-orm` 1.0.0-rc 线 / `arktype` / `htmx.org`：对 hono 有无 peer 依赖或版本耦合（预期无，需证据确认可冻结）？
- 各建议目标版本的 Node engines 要求 vs 本项目 `>=26.11`（本机 v26.13.0）。
- pnpm workspace 层面：版本钉在 `apps/issues-hono`，升级对 workspace 其他项目的波及面。
- 产出：findings 文件 `tmp/research/03-dependency-compat-matrix.md`，给出建议目标版本矩阵。**禁改 package.json 与源码，禁 git 操作。**

## Answer

**建议目标版本矩阵：hono `^4.13.23 → ^5.0.3`（必须，勿取 5.0.0）+ @hono/node-server `^2.1.11 → ^2.1.13`（可选随升）+ @hono/standard-validator `^0.4.1 → ^0.4.2`（可选随升）；arktype 3.0.4 / drizzle-orm 1.0.0-rc.6 / drizzle-kit 1.0.0-rc.6 / htmx.org 2.0.11 / @standard-schema/spec ^1.1.0 全部冻结；engines.node >=26.11 不动。**

关键事实（全部附 npm view / 官方 release 证据，2026-12-20）：

- **@hono/node-server**：2.1.4 起支持 hono v5（peer `^4` → `^4 || ^5.0.0-0`）；现装 2.1.11 peer 已容 v5，零强制；latest 2.1.13（2026-12-15）同 peer、engines >=20；2.1.11...2.1.13 的 17 commits 全为 serve-static/websocket/request.signal 修复，`serve({fetch, port})` 用法不变（src/main.ts:10 现状兼容）；v2 公告原文 "the public API stays the same"
- **@hono/standard-validator**：0.4.1 与 0.4.2 peer 完全相同（`hono >=4.11.2` 开放上界 + `@standard-schema/spec ^1.0.0`），无 engines、零 runtime deps——现装 0.4.1 已兼容 v5；0.4.2 仅一处 patch（header 校验 400 响应体 cookie 头脱敏，middleware#2322）；arktype 路径不受影响：无按库 adapter，`sValidator(target, schema)` 接受任意 StandardSchemaV1（src/api/validate.ts 现状），v5 仍导出 `hono/validator`（其 InferInput 依赖）
- **冻结组核实成立**：arktype@3.0.4 peer/deps/engines 全空；drizzle-orm@1.0.0-rc.6 的 45 项 peer 全 optional 且为 DB 驱动+校验器、无 hono；drizzle-kit@1.0.0-rc.6 peer 仅 oxc-parser+drizzle-orm；htmx.org@2.0.11 无 deps/peers；反向 hono@5.0.3 自身 peer/deps 均空
- **engines**：目标组合最严约束 = hono@5.0.3 的 `>=22.12.0`，对 `>=26.11` 严格满足；ESM-only 前置零改动（type: module + nodenext 已就位）
- **workspace 波及 = 0**：hono 系只钉在 apps/issues-hono/package.json 三行；issues-nextjs 无 hono；packages/ 为空；锁文件单点解析（hono 无重复实例）
- **版本选择依据**：5.0.3 含两个安全修复（GHSA-4g8q-x826-x59j / GHSA-j3r2-rrfw-mq2r，后者波及 validator 类中间件——本应用正用 standard-validator），故钉 ^5.0.3 而非 ^5.0.0

完整发现: tmp/research/03-dependency-compat-matrix.md（149 行，§6 为 v5 变更逐项波及快查表）
发现分支: `research/03-dependency-compat-matrix`（`.scratch/hono-v5-migration/research/03-dependency-compat-matrix.md`，一次性分支，不合并）

来源：

- npm view 逐版本 peer/engines/dist-tags/time：hono、@hono/node-server、@hono/standard-validator、arktype、drizzle-orm、drizzle-kit、htmx.org
- https://hono.dev/docs/guides/migrating-to-v5
- github.com/honojs/hono releases v5.0.0 / v5.0.3（含 GHSA-4g8q-x826-x59j、GHSA-j3r2-rrfw-mq2r）
- github.com/honojs/node-server releases + compare v2.1.11...v2.1.13；honojs/middleware standard-validator CHANGELOG
- 本仓库源码/锁文件 grep（v5 移除 API 零命中、无 `*` 通配路由、仅未签名 cookie、41 处 hono 导入全部在 v5 exports 可解析）
