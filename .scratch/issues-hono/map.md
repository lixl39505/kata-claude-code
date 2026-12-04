# Wayfinder 地图: issues-hono 重新实现规划

Labels: wayfinder:map

## Destination

`apps/issues-hono` 达到「可直接开工」：docs 下 requirements / architecture / api-contract / roadmap 四份文档齐备且完全自包含（数据 schema 以 Drizzle ORM 代码为单一事实来源，不设 data-model.md），子项目 AGENTS.md 就位；关键技术决策全部锁定并有处可查（数据层、认证、API 合同、aihero 集成面、UI 交互模式、测试分界、node-skills 安装清单）。系统编码实现在地图之外按正常开发流程执行。

## Notes

- **领域**：单组织 issue 追踪系统（RBAC / 审计 / 双轨接口）。整个仓库视为单一领域上下文：根 `GLOSSARY.md` + 根 `docs/adr/`（用户已确认，不采用子项目专属布局）。
- **参考基线**：`apps/issues-nextjs/specs/requirements.md` 仅作前期功能全集参考——语义照搬、自包含重写，新 spec 产出后旧文件不再作为依据；旧 nextjs 应用冻结，不做数据迁移。
- **已锁定决策**（charting 会话 grilling 结论，后续票不得重开）：
  - 目的地形态：规划型（文档齐备 + 决策锁定）；文档撰写与技能安装的执行纳入本地图（Notes override plan-don't-do）。
  - 接口：双轨——完整 JSON REST API + htmx 服务端渲染 UI，共享同一业务层；JSON API 同时是 agent/aihero 的集成面。
  - 栈：零构建 TS（Node 原生 type stripping，无 JSX，模板用 hono/html tagged templates）；校验 = arktype + `@hono/standard-validator`；数据 = node:sqlite 内置模块 + Drizzle ORM + Drizzle Kit（迁移）；测试 = node:test 集成为主 + Playwright 核心流程 e2e；CSS 遵循 `reference/css.md`（原生现代 CSS，禁 Tailwind/PostCSS）；认证 = SQLite session 表 + httpOnly cookie。
  - 功能基线：旧 requirements 全集照搬，无预设补充。
  - node-skills：用 `skills` CLI 安装到仓库根目录，兼容 codex/claude；清单经 [jasnell/node-skills 技能清单与 skills CLI 安装方式](issues/02-node-skills-inventory.md) → [node-skills 挑选确认](issues/05-node-skills-selection.md) 两票确定。
- **技能约定**：grilling 票工作时调用 Skill("grilling") + Skill("domain-modeling")；research 票调用 Skill("research")；原型票调用 Skill("prototype")。术语沉淀进根 `GLOSSARY.md`；难逆、无上下文会令人意外、真实取舍的决策写根 `docs/adr/`。
- **Git 约定**（依 `reference/workspace.md`）：子代理不做任何 git 操作；研究产物先落 `tmp/research/`，由主代理提交到一次性 `research/<NN>-<slug>` 分支（不合并、不开 PR），票据内保留指针。
- **并发**：多 session 可能并行工作票据；每张票动工前先把 `Status:` 置为 `claimed`。

## Decisions so far

- [aihero.dev/skills 对 issues 追踪器的期望接口](issues/01-aihero-skills-interface.md)：技能的一等后端只有 GitHub / GitLab / 本地 markdown 三种（上游明确拒绝第四种一等后端）；REST 后端的接入路径 = 写第四份 tracker doc（Other prose + curl 命令面）或 `.scratch/` ↔ sqlite 文件适配层投影，取舍留给 aihero 集成合同票。发现分支：`research/01-aihero-skills-interface`
- [jasnell/node-skills 技能清单与 skills CLI 安装方式](issues/02-node-skills-inventory.md)：18 技能全清单三方核对一致；推荐核心 7（node-sqlite / modules-loading / test-runner / crypto / networking / utilities / experimental-check）+ 可选 2 + 明确不选 9；claude/codex 双兼容唯一可行路径是 `npx skills add jasnell/node-skills -a claude-code -a codex`（`.agents/skills/` 本体 + `.claude/skills/` 符号链接 + `skills-lock.json`，不追加 AGENTS.md）。发现分支：`research/02-node-skills-inventory`
- [零构建栈事实核查（Node 26 / hono / arktype / drizzle / 测试）](issues/03-zero-build-stack-facts.md)：Node 26 原生 TS 为 strip-only（禁 enum / 运行时 namespace / 参数属性，v26 无逃生门；import 需显式 `.ts`，tsconfig 的 paths 不可用，类型检查仍靠 tsc）；hono 4.13.23 + @hono/node-server 2.1.11，hono/html 仅 `html` / `raw`（插值自动转义，布局用自定义 Layout 组件）；@hono/standard-validator 0.4.1 × arktype 2.2.10 实测兼容 Standard Schema v1；**drizzle + node:sqlite 组合仅在 1.0 RC 线成立**（版本线取舍留给迁移与种子策略票），node:sqlite 本身是 RC、`DatabaseSync` 已更名 `Database`；Playwright 1.65.2 与 `node --test` 零旗标跑 `.ts` 双脚本共存；htmx 生产自托管用 npm 包 `htmx.org` 2.0.11（npm `htmx` 是无关占位包）。发现分支：`research/03-zero-build-stack-facts`
- [node-skills 挑选确认](issues/05-node-skills-selection.md)：安装核心 7（node-sqlite / modules-loading / test-runner / crypto / networking / utilities / experimental-check），可选 2 不装；`.agents/skills/` 本体与 `skills-lock.json` 提交入库，`.claude/skills/` 符号链接维持 gitignore；使用全局 `skills` 命令（非 npx）。
- [安装 node-skills](issues/10-install-node-skills.md)：27 个既有技能迁入 `.agents/skills/` canonical 并重建 `.claude/skills/` 符号链接（CLI v1.8.1 无法接管非 git 本地目录，手动 `ln -s` 同构产物）；node-skills 核心 7 经 `skills add jasnell/node-skills -a claude-code -a codex` 装毕并入锁文件；`.agents/skills/` 共 34 项，`.agents/` 与 `skills-lock.json` 待提交入库。
- [aihero 集成合同](issues/04-aihero-integration-contract.md)：本系统为**独立部署、面向其他项目**的 tracker，接入 = JSON REST API + Tracker Doc 模板（Other prose + curl，入产品文档），不做文件适配层（ADR 0001）；agent 鉴权 = API Token 实体（归属用户、Bearer、可撤销、入审计）；与本仓库自身 `.scratch/` 工作流完全解耦。
- [JSON API 合同设计](issues/08-api-contract-design.md)：REST 复数资源 + 全局自增 `number` 对外 + `/api/v1` + camelCase；错误信封 `{code,message,details?,requestId?}` 沿用旧 7 错误码（补 HTTP 映射表，认领竞态落 CONFLICT 409）；分页 `page/per_page` 包络、`assignee=none`、`no_open_blockers=true`、priority 业务权重排序；端点 = requirements 全集 + `api-tokens` + `blocked-by`/`sub-issues` + `?include=` 一票全读 + labels（含 `labels=none`）；双轨组织 = `src/services` 纯业务层 + `api`/`ui` 两个 hono 子应用。核查：覆盖 matt skills 语义资源全部十条。
- [迁移与种子策略](issues/07-migration-and-seeding.md)：钉 `drizzle-orm@1.0.0-rc.6` / `drizzle-kit@1.0.0-rc.6` 精确版本、坚持 node:sqlite（ADR 0002）；启动时幂等自动迁移 → 应用逻辑幂等 seed（`ensureBootstrapAdmin`，存在即跳过）；`ISSUES_DB_PATH` 默认 `./data/issues.db`，单测 `:memory:` 程序化迁移、e2e 临时文件库程序化初始化。
- [测试策略分界](issues/09-test-strategy-boundary.md)：双层集成——services 纯函数单测 + `app.request()` API 集成（`:memory:` 程序化迁移，不起真端口）；e2e 仅 4 条（登录 / 验收流程 6 步 / 通知流 / 批量操作），API 专属语义在集成层必测；根 `test` 不含 e2e、显式 `test:e2e` 分 job；tsconfig `erasableSyntaxOnly` 等零构建加载对齐。
- [htmx 交互模式与页面骨架](issues/06-htmx-interaction-patterns.md)：单一交换区 `#issue-region`；URL 是视图状态唯一事实来源（所有交换触发器 push-url，POST 从 `HX-Current-URL` 恢复）；服务端钳制分页；片段 vs 整页由 `HX-Request`/`HX-Target` 请求头判定；批量 = 同 form + `hx-include` + `:has()` 高亮；锚点跳转走 MPA 导航 + View Transitions；零构建全链路实测成立。原型捕获分支 `research/06-htmx-proto`。
- [撰写 docs/requirements.md（自包含重写）](issues/11-requirements-rewrite.md)：已落地 `apps/issues-hono/docs/requirements.md`——旧 requirements 全集语义照搬 + 技术栈痕迹抹平，并入 API Token / labels / 阻塞边与子票 / Frontier 补充实体；旧文件永久退场。
- [撰写 docs/api-contract.md](issues/12-api-contract-writing.md)：已落地 `apps/issues-hono/docs/api-contract.md`——08 号票合同全量成文（错误映射 / 列表约定 / 端点 schema / frontier / Tracker Doc 模板 / 伴随面注记）；两处基线缝隙经用户裁断定案（2026-12-04）：删除 Issue 正式入规格并入审计，Owner 来源维持合同现补规则。
- [撰写 docs/architecture.md](issues/13-architecture-doc.md)：已落地 `apps/issues-hono/docs/architecture.md`——零构建红线、栈版本表、目录结构、双轨分层链路、认证会话、htmx 八条交互模式、迁移与测试库策略、workspace 脚本映射。
- [撰写 docs/roadmap.md](issues/14-roadmap-doc.md)：已落地 `apps/issues-hono/docs/roadmap.md`——M0–M6 七期（骨架 → 认证用户 → 项目成员 → Issue 核心 → 评论审计 → 通知视图 → aihero 语义收官），每期双层测试判据、e2e 4 条 M6 全绿、验收 6 步 M4 全通。
- [撰写子项目 AGENTS.md](issues/15-agents-md.md)：已落地 `apps/issues-hono/AGENTS.md`——目录摘要 + docs 四件套前置阅读、质量控制映射（根 test 不含 e2e）、零构建语法约束、GLOSSARY / ADR 指针。**目的地达成：四份 docs + 子项目 AGENTS.md 齐备，全部决策锁定有处可查。**

## Not yet specified

（已清空——交互取舍由 06 号原型结论覆盖并入 architecture 撰写票，workspace/scripts 接入由 09 号结论覆盖，UI 信息架构已由原型回答；剩余工作全部为已立执行票 11–15。）

## Out of scope

- **系统编码实现本身**：目的地是规划型，文档齐备后走正常开发流程执行。
- **`apps/issues-nextjs` 的维护、修改或数据迁移**：旧应用冻结，旧 specs 仅作前期基线参考。
