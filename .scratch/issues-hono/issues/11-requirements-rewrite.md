# 撰写 docs/requirements.md（自包含重写）

Type: task
Status: resolved

## Question

## Question

在 `apps/issues-hono/docs/requirements.md` 落地完全自包含的需求规格（地图 Notes override 的文档执行票，不引入新决策）：

- 语义照搬 `apps/issues-nextjs/specs/requirements.md` 全集（角色 / 实体 / 状态机 / 功能 / 审计 / 验收流程），抹平技术栈痕迹（API 路径示例、Next 痕迹），此后旧文件不再是任何依据。
- 并入本 effort 已拍板的补充实体：**API Token**（归属用户、可撤销、操作入审计——[aihero 集成合同](04-aihero-integration-contract.md)）、**Issue 标签**（labels 字符串集合，含 `labels=none` 的 unlabeled 语义——[JSON API 合同设计](08-api-contract-design.md)）、**阻塞边与子票**（父子保序）。
- 验收流程章节沿用旧 6 步验收（建项目 → 建 issue → 指派 → 关闭 → 重开 → 审计可溯）。
- 术语与根 `GLOSSARY.md`、`docs/adr/0001` 一致（Tracker Doc / API Token / 阻塞边 / Frontier）。
- 完成后对照根 AGENTS.md 质量要求自查（文档票无代码，lint/typecheck/test 不适用，但需在票内注明）。

## Answer

产出：`apps/issues-hono/docs/requirements.md`（完全自包含，此后旧 `apps/issues-nextjs/specs/requirements.md` 永久退场，不再作为任何依据）。

- 语义照搬旧 requirements 全集（角色 / 实体 / 状态机 / 功能 / 审计 / 6 步验收流程），已抹平技术栈痕迹（旧文件内的 API 路径示例全部移除，端点归 `api-contract.md`）。
- 并入已拍板补充实体：API Token（04 号票）、Issue 标签（labels 整体替换 + 无标签桶，08 号票）、阻塞边与子票（父子保序）+ Frontier 一等查询语义（GLOSSARY）；User 删除级联补「其名下 API Token 删除」；审计清单补「API Token 创建 / 撤销」与「经 Token 操作照常入审计」。
- Issue 描述字段统一为 `body`（08 号票 create 语义：markdown/原文透传不解析）；新增对外 `number` 编号规则；Bootstrap Admin 术语对齐根 GLOSSARY。
- 审计可读性沿用旧基线的不对称（ADMIN 与 VIEWER 可读、MEMBER 未授予），未新增也未收窄权限。
- 自查：纯文档票，无代码改动，根 `lint` / `typecheck` / `test` 不适用（未执行）。术语已对齐根 `GLOSSARY.md`，无新增术语需入表。
