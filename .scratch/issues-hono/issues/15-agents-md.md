# 撰写子项目 AGENTS.md

Type: task
Status: resolved

## Question

## Question

在 `apps/issues-hono/AGENTS.md` 落地子项目协作约定（文档执行票，对齐根 AGENTS.md 的子项目约定）：

- 目录结构（`src/{services,api,ui,db,lib}`、`docs/`、`tests/` 或 `*.test.ts` 同置等——以 architecture.md 为准）；
- 前置阅读清单：`docs/requirements.md` → `docs/architecture.md` → `docs/api-contract.md` → `docs/roadmap.md`；
- 质量控制映射：根三命令在本子项目的具体脚本（09 号票）、双层测试写法要求、零构建语法约束（erasable-only，禁 enum / 运行时 namespace / 参数属性）；
- 术语指向根 `GLOSSARY.md`；ADR 指向根 `docs/adr/`；
- 本文件完成后，目的地（文档齐备 + 决策锁定）达成。

## Answer

产出：`apps/issues-hono/AGENTS.md`（写作经 writing-for-agents 技能校准：指针前置触发词、不重复 docs 内容、脚本细节留给 package.json 环境自证）。

- 目录结构摘要 + 权威指针（冲突以 `docs/architecture.md` §3–§4 为准）；前置阅读四件套按序排列并标注各文档的触发分支（改 API 面才必读 api-contract）。
- 质量控制映射：根三命令 → 子项目脚本（细节留 `package.json`）；显式指出根 `pnpm test` 不含 e2e 的非显然约定；双层测试写法要求与失败路径覆盖；e2e 仅 4 条、API 专属语义不进 e2e。
- 零构建语法约束（禁 enum / 运行时 namespace / 参数属性、显式 `.ts` 导入、hono/html 模板、CSS 引根 `reference/css.md`）；术语指向根 `GLOSSARY.md`，ADR 指向根 `docs/adr/`。
- 自查：纯文档票，根 `lint` / `typecheck` / `test` 不适用（未执行）。**至此五张执行票全部关票，目的地（docs 齐备 + 决策锁定）达成。**
