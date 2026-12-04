# 撰写 docs/api-contract.md

Type: task
Status: resolved

## Question

## Question

按 [JSON API 合同设计](08-api-contract-design.md) 的 Answer 落地 `apps/issues-hono/docs/api-contract.md`（文档执行票，不引入新决策；发现问题回地图开票）：

- 风格基准：REST 复数资源、全局自增 `number` 对外、`/api/v1` 前缀、camelCase。
- 错误信封 `{code, message, details?, requestId?}` + 7 错误码 + 「错误码 → HTTP 状态」映射表（401/403/400/404/409/409/500）。
- 列表约定：`page/per_page` 分页包络 `{items, page, perPage, total}`；筛选 `project / state / assignee(none) / priority / labels(none)`；排序 `created_at|updated_at|priority`（业务权重）；frontier 查询参数。
- 端点逐一给出请求 / 响应 schema（arktype 风格表述）与错误分支：`auth`、`users`、`me/password`、`projects`、`projects/:n/members`、`issues`（CRUD、状态流转、认领原子性 409、批量 `POST /issues/batch`）、`issues/:n/comments`、`issues/:n/blocked-by`、`issues/:n/sub-issues`、`issues/:n?include=` 一票全读、`audit-logs`、`notifications`、`saved-views`、`dashboard`、`api-tokens`。
- 附 Tracker Doc 模板（Other prose + curl 逐操作，分节对齐上游模板）与消费者接入说明（`.out-of-scope/`、GLOSSARY 等仓库文件伴随面注记）。

## Answer

产出：`apps/issues-hono/docs/api-contract.md`（总则 / 认证 / 错误模型 / 列表约定 / 共享数据形状 / 端点明细 / Tracker Doc 模板 / 消费者伴随面注记，全部按 08 号票 Answer 落地）。

- 已锁定语义逐条落实：`/api/v1` + camelCase + Issue 全局 `number`；7 错误码 + HTTP 映射表；`{items, page, perPage, total}` 包络；`assignee=none` / `labels=none` / `no_open_blockers` / priority 业务权重排序；frontier 一等参数组合（无专设端点）；`?include=comments,blocked_by,children` 一票全读；认领 `{assignee:"me"}` 竞态 409；`POST /issues` 一步到位 + 二段式并存；Preset View 不设端点。
- 执行期补全（合同成文所需的最小惯例参数，非新决策）：分页缺省 `page=1` / `per_page=20`（上限 100）、列表缺省 `sort=number&order=asc`、`labels` 多值取交集、email 与 project key 重复落 `CONFLICT`、保护性规则统一落 `FORBIDDEN`、时间戳 ISO 8601。
- **两处基线缝隙（如实披露，未擅自立规，需要时可回地图开 grilling 票）**：
  1. Issue 删除：08 号票端点清单含 CRUD，故 `DELETE /issues/:number` 入合同，权限取 ADMIN（基线权限模型下唯一一致解读——MEMBER 的删除权仅及自己的评论）；基线审计清单未含「删除 Issue」，requirements 照搬未扩。
  2. Owner 成员来源：基线有「不可移除最后一名 Owner」保护但未定义 Owner 如何产生；合同补「创建 Project 者自动成为 Owner 成员」+ `POST members` 可设 `owner`，使该保护规则可被满足。另有推导已入 requirements：labels / 阻塞边 / 子票写权限 = 编辑该 Issue（创建者或 ADMIN），与 08 号票 PATCH 语义一致。
- Project 管理动作严格对齐基线（仅创建 / 归档 / 成员管理）：不设 name/description 编辑端点，归档为单向 `POST /projects/:id/archive`（基线无取消归档）。

## Comments

> 用户裁断（2026-12-04）：两处基线缝隙定案——
> 1. **采纳**：删除 Issue 成为正式能力。requirements 已更新（Admin 能力 + Viewer 明确禁止 + 审计清单「删除 Issue」）；`DELETE /issues/:number`（ADMIN 专属）随审计清单生效。
> 2. **维持**：Owner 来源按合同现补规则（创建 Project 者自动成为 Owner 成员 + `POST members` 可设 `owner`），不再开票。
