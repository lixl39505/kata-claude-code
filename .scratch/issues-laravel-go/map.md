# Wayfinder 地图: issues-laravel-go 等效实现

Labels: wayfinder:map

## Destination

`apps/issues-laravel-go` 达到「等效实现完成」：docs 四件套落地（requirements 照搬、api-contract 语义零漂移、architecture / roadmap Go 重写）、子项目 AGENTS.md 就位、栈决策锁定有处可查、M0–M6 等效里程碑全实现、e2e 4 条场景全绿、根 `pnpm lint / typecheck / test / test:e2e` 全过、`requirements.md` 验收 6 步全通。执行纳入本地图（Notes override plan-don't-do）。

## Notes

- **领域**：单组织 issue 追踪系统（RBAC / 审计 / 双轨接口）。产品决策已在上一张地图 `.scratch/issues-hono/` 全部锁定——本地图**不重开任何产品 / 领域决策**，需求与 API 合同以 `apps/issues-hono/docs/requirements.md` 与 `apps/issues-hono/docs/api-contract.md` 为唯一语义基线；`apps/issues-hono` 是行为与测试要求的参照实现。
- **已锁定决策**（charting 会话 grilling 结论，后续票不得重开）：
  - 目的地形态：执行型地图（执行纳入地图）。
  - docs 落地：requirements.md 原样照搬；api-contract.md 端点 / 语义 / 错误模型 / Tracker Doc 模板原样，仅 schema 表述改栈中立；architecture.md / roadmap.md 以 hono 版为蓝本全新撰写。
  - 框架名：研究钉死官方名；docs 与代码以官方名为准，目录名 `apps/issues-laravel-go` 不变。
  - workspace 接入：薄 shim package.json（scripts 转调 go 命令，零 dependencies），根 `pnpm -r` 四命令继续扫全仓库。
  - 数据层：SQLite 等效（`ISSUES_DB_PATH` 一套贯穿、文件库部署 + `:memory:` 测试库）；数据访问跟随 Laravel Go 官方实践，SQLite 支持不佳时回退纯 Go 驱动 + 标准库；终选由栈决策票锁定。
  - 零构建红线等价：前端零构建（htmx4 生产自托管、原生 CSS 按 `reference/css.md`、无打包器 / 无 CSS 工具链 / 无 JSX）；Go `go build` 属正常编译不算违例；hono 版 htmx 八条交互模式照搬。
  - 测试三层等效：services 单测（go test 表驱动）+ API 集成（httptest + `:memory:` 程序化迁移，不起真端口，API 专属语义必测于此）+ Playwright e2e 同 4 场景（登录 / 验收 6 步 / 通知流 / 批量操作）；每期完成判据同 hono roadmap。
  - 范围边界：见 Out of scope 五条。
- **技能约定**：grilling 票工作时调用 Skill("grilling") + Skill("domain-modeling")；research 票调用 Skill("research")；所有票动工前先读根 `AGENTS.md`（05 号票落地后再读子项目 `AGENTS.md`）。术语沉淀进根 `GLOSSARY.md`；新 ADR 按三条件（难逆 / 无上下文令人意外 / 真取舍）逐个判断，不预立。
- **Git 约定**（依 `reference/workspace.md`）：子代理不做任何 git 操作；研究产物先落 `tmp/research/`，由主代理提交到一次性 `research/<NN>-<slug>` 分支（发现文件落 `.scratch/issues-laravel-go/research/NN-<slug>.md`，推远端、不合并、不开 PR），票据内保留指针。
- **并发**：多 session 可能并行工作票据；每张票动工前先把 `Status:` 置为 `claimed`。
- **模型路由**（`reference/model-routing.md`）：research 子代理 sonnet(high)；架构级重大决策如需委派用 opus(high)。
- **执行票开工方式**：每张里程碑票 = 一个完整会话；开工前读该票 + 本地图 + 子项目 docs 四件套；完成判据含根命令全绿。

## Decisions so far

<!-- 逐票闭合后追加：[票名](issues/NN-slug.md)：一行答案 gist -->

- [htmx 4 现状核查](issues/02-htmx4-status-facts.md)：v4.0.2 为 GitHub latest（3.x 不存在；2.x 无限期维护；npm latest 仍 2.0.11，4.x 挂 next 至 2027 初）；破坏面核心 = fetch() 取代 XHR、显式继承（`:inherited`）、4xx/5xx 默认 swap、`HX-Target` 变 `tag#id`、`HX-Trigger`+`HX-Trigger-Name` 合并为 `HX-Source`、新增 `HX-Request-Type: partial|full`；八条模式判定 = 5 照搬 / 2 等效适配（#4 片段判定、#1/#7 继承面）/ 1 无关，无一需重设计；自托管钉法 = `dist/htmx.min.js` 入库 + sha256（三渠道字节一致实测）+ 版本化 URL。发现分支：`research/02-htmx4-status-facts`

## Not yet specified

- **执行票粒度再切分**：M3（Issue 核心）偏大，到达时可能拆 API 轨 / UI 轨两票；其余里程碑若超一张会话的量亦同——推进到前沿时再切，不预切。
- **认证细节选型**（hash 算法参数、会话 cookie 属性、API Token hash 方式）与 **M0 骨架的 Go 项目结构**（内部包划分、module path）：挂靠在栈决策锁定票内，不单独立票。

## Out of scope

- 不修改 `apps/issues-hono` 任何代码与文档：移植中发现 hono 侧缝隙时，Go 侧按 docs 为准实现；docs 本身有歧义交用户裁断（docs-first），不回写 hono。
- 不抽跨应用共享 packages：等效 = 行为等效，两应用各自自包含。
- 产品范围照搬 `requirements.md` 范围限制（无多组织、无富文本渲染、无搜索引擎、无邮件、无实时协作、无 OAuth / SSO、无文件适配层……），无功能增补。
- 不改根 `GLOSSARY.md` 与既有 ADR 的既有语义（新 ADR 仅按三条件新增）。
- 根 `AGENTS.md` / 根 `package.json` 仅做接入新应用的最小必要增补。
