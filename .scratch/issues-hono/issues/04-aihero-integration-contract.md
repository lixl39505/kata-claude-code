# aihero 集成合同

Type: grilling
Status: resolved
Blocked by: 01

## Question

基于 [aihero.dev/skills 对 issues 追踪器的期望接口](01-aihero-skills-interface.md) 的研究发现，决定本系统作为这些技能的 issues 追踪器时的集成合同：

- 走 HTTP JSON API 即可，还是还需文件 / CLI 兼容层？
- 若 aihero 技能期望本地 markdown 约定：是否在本系统旁提供导出 / 同步层，还是仅支持 API 型用法、放弃文件型技能？
- agent 鉴权方式：API token（新实体）还是复用用户 session？
- 结论直接约束 [JSON API 合同设计](08-api-contract-design.md) 的 API 面。

## Answer

用户拍板（2026-12-03）：

- **接入形态 = 第四份 Tracker Doc（HTTP API）**。本系统定位为**独立部署、面向其他项目**的 issue tracker：接入面 = JSON REST API + 产品文档中的 Tracker Doc 模板与接入指南（`docs/agents/issue-tracker.md` 的 Other prose 形态，逐操作给 curl 命令，分节对齐上游模板）。消费者项目只需在自己仓库放该文档并指向本系统实例 URL；aihero 技能侧零改动（上游机制明确允许）。**不做 `.scratch/` 文件适配层**——选用远程追踪器本身就是「不想用本地文件管理」的表达：想用文件管理的开发者会直接沿用 local-markdown 模式，不会成为本系统的消费者；该需求自相矛盾，无投影层立项的正当性（见 ADR 0001）。
- **agent 鉴权 = API Token 第一类凭证**。新增 `api_token` 实体：归属用户、hash 存储、可撤销、操作入审计日志；agent 以 `Authorization: Bearer <token>` 调 API，权限继承所属用户角色；管理入口在 Profile 页。UI 人类用户保持 session cookie 不变。这是旧 requirements 之外「可以补充」项的第一个实体。
- **范围澄清（用户纠正）**：本系统与本仓库自身的 `.scratch/` 本地 markdown 工作流**完全解耦**——dogfood 不是本 effort 的交付物，此前把两者并置讨论是提问方的混淆，已纠正。
- **对 [JSON API 合同设计](08-api-contract-design.md) 的约束**：必须覆盖研究草案的语义资源最小集（issue 稳定编号 + markdown body 透传、有序评论、labels、认领原子性 409/If-Match、阻塞边 + open blocker 计数、子票保序、frontier 查询 `state=open AND assignee 为空 AND 无 open blocker`）；鉴权统一走 Bearer token；reopen 语义沿用基线（OPEN ↔ CLOSED + closeReason），上游模板未定义 reopen 不构成约束。
- **伴随面注记**：`.out-of-scope/*.md` 知识库、根 GLOSSARY.md、code-review 的 spec 兜底扫描是消费者仓库自己的文件伴随面，API 替代不了也无须替代——Tracker Doc 模板中加一段说明即可。

新术语已入根 `GLOSSARY.md`（**Tracker Doc** / **API Token**）；接入形态取舍已写 ADR `docs/adr/0001`。
