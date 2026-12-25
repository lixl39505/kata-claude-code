# Wayfinder 地图: issues-hono 升级 Hono v5

Labels: wayfinder:map

## Destination

`apps/issues-hono` 升级到 hono v5 并在 feature 分支 `hono-v5-migration` 落地：官方迁移指南（https://hono.dev/docs/guides/migrating-to-v5）的全部 breaking changes 修复完毕，运行时 / TypeScript 配置 / 第三方依赖兼容性核查过，架构、业务逻辑与 API 契约（`docs/api-contract.md`）不变；`pnpm lint` + `typecheck` + `test` + `test:e2e` 全绿，`@hono/cli` 对关键接口冒烟验证；取舍与遗留运行时风险落一条根 `docs/adr/` ADR 并汇报。停在分支等人工验收，不自动开 PR、不合 main。

## Notes

- **领域**：单组织 issue 追踪系统，全量背景见 [issues-hono 规划地图](../issues-hono/map.md) 及其 Decisions so far；术语按根 `GLOSSARY.md`，本次迁移不新增领域词。
- **前置阅读**：动 `apps/issues-hono` 代码前，按序读该子项目 `AGENTS.md` 与 docs 四件套（requirements / architecture / api-contract / roadmap）。
- **技能**：01 号 task 票负责安装官方 hono skill（`skills add honojs/skills --skill hono -a codex`，用全局 `skills` 命令）与 Hono CLI（`npx @hono/cli agent-init`）；research 票动工时调用 Skill("research")。
- **已锁定决策**（charting 会话 grilling 结论，后续票不得重开）：
  - 目的地形态：执行型——升级落地纳入本地图（Notes override plan-don't-do）。
  - 版本联动：hono → v5 时允许连带升级 `@hono/node-server`、`@hono/standard-validator` 到兼容版本；`drizzle-orm` 1.0.0-rc 线、`arktype`、`htmx.org` 冻结，仅当兼容性强制才动。
  - 验收口径：零构建无 build 产物；验收 = lint + typecheck + test + test:e2e 四件套，`@hono/cli` 接口验证为补充、不替代既有测试。
  - 文档：迁毕写一条根 `docs/adr/` 轻量 ADR（取舍 + 依赖联动 + 遗留运行时风险），风险同时汇报在会话总结；`docs/requirements.md` 行为需求不动；`architecture.md` 仅选型事实变化处微调。
  - 交付：全程在 `hono-v5-migration` 分支，停在分支等验收，不自动开 PR / 不合 main / 不主动 commit（验收点除外）。
- **红线**：不使用 hono/jsx 与 hono-void（用户明示）；不引实验性 API；无关重构不做；API 契约与业务行为不变。
- **Git 约定**（沿 issues-hono 图谱先例）：子代理不做任何 git 操作；研究产物先落 `tmp/research/`，由主代理提交到一次性 `research/<NN>-<slug>` 分支（不合并、不开 PR），票据内保留指针。
- **并发**：多 session 可能并行工作票据；每张票动工前先把 `Status:` 置为 `claimed`。

## Decisions so far

- [Hono v5 迁移指南 breaking changes 盘点](issues/02-breaking-changes-inventory.md)：官方指南 23 条 breaking changes 无一咬断本应用，0 文件需为指南条目改码——迁移本体 = 版本升级 + 四件套回归，无多路径取舍；hono v5 GA（latest 5.0.3），engines >=22.12 满足、零构建成立、tsconfig 零改动；遗留风险 2 条（c.json undefined payload 变 TypeError、UI 轨非 Error re-throw 落 500）+ v4 安全维护至 2027-04。发现分支：`research/02-breaking-changes-inventory`
- [hono v5 伴生依赖兼容矩阵](issues/03-dependency-compat-matrix.md)：目标矩阵 = hono ^5.0.3（必取，含 GHSA 安全修复且波及 validator 中间件）+ @hono/node-server ^2.1.13 / @hono/standard-validator ^0.4.2 可选随升（现版 peer 已容 v5，零强制）；arktype / drizzle-orm rc.6 / htmx.org 冻结成立（无 hono peer 耦合）；engines 与 workspace 波及均为 0。发现分支：`research/03-dependency-compat-matrix`
- [安装 hono skill 与 Hono CLI](issues/01-install-hono-skill-and-cli.md)：skill 落 `.agents/skills/hono/`（copied，入 skills-lock；`-a codex` 字面量执行，无 .claude 链接，会话内按内容直读）；agent-init 须在 `apps/issues-hono` 内跑（根跑会误写根 AGENTS.md + 撞 workspace 守卫），产物 = 应用 AGENTS.md 的 hono-cli 标记块 + devDep `@hono/cli@^1.0.1`（依赖 hono `^4.9.12 || ^5.0.0-0`，升级前后通用）；清理：删 npm 异物 package-lock.json、补 pnpm-lock 同步、allowBuilds 放行 esbuild；CLI 验证面 = routes / request / batch / diff，batch 流（cookie 携带 + save + expect）适配登录→页面→API 抽样整流冒烟；应用是 `createApp(db)` 工厂，CLI 冒烟需薄包装文件
- [执行 Hono v5 升级与回归验收](issues/04-execute-upgrade-and-verify.md)：hono ^5.0.3 + node-server ^2.1.13 + standard-validator ^0.4.2 落地，冻结组未动，**代码改动 0**；lint / typecheck / test 181 / e2e 7 全绿；Hono CLI 冒烟 routes + batch 12 步全过（双轨登录 / 六页渲染 / API 合同守卫 401 / 会话 200 / 登出）；ADR 0003 落档（安全动机 + 两条遗留行为差异）、architecture.md 版本表微调；停在 `hono-v5-migration` 分支等人工验收。附带发现两处既有漂移（architecture.md arktype 行 2.x vs 实装 3.0.4；eslint 10 peer 警告），均先于本图、未动。**2026-12-25 用户验收通过，随合并入 main——本图谱收官。**

## Not yet specified

（已清空——@hono/cli 验证方案已随 01 号票能力面在 04 号票内定案（routes + batch 12 步整流）；其余雾区随 02/03 号票结论放晴。全图决策票结清，剩人工验收 HITL 一步。）

## Out of scope

- **业务行为与 API 契约变更**：`docs/api-contract.md` 是红线，迁移不得改语义。
- **drizzle-orm 脱 RC、arktype / htmx.org 主动升级**：冻结，兼容强制才动。
- **hono/jsx、hono-void**：用户明示不使用。
- **UI 改版、样式调整、无关重构**：不做。
- **PR / 合并 main / 发布**：停在分支等人工验收。
