# JSON API 合同设计

Type: grilling
Status: resolved
Blocked by: 04

## Question

设计 JSON REST API 合同（api-contract.md 的骨架），供人类 UI 与 agent 双方使用：

- 资源建模与路由清单（users / projects / issues / comments / audit-logs / notifications / views / dashboard …），与 requirements 行为一一对应。
- 错误响应格式：统一 error shape，错误码语义（VALIDATION_ERROR / FORBIDDEN / NOT_FOUND 等，沿用旧需求命名？）。
- 分页、筛选、排序的查询参数约定（含 priority 业务权重排序，非字典序）。
- 双轨组织：HTML 路由与 JSON 路由在代码层的共享边界（业务层抽离形态）。
- [aihero 集成合同](04-aihero-integration-contract.md) 的结论作为 API 面的验收输入。

## Answer

用户拍板（2026-12-03）：

1. **风格基准**：REST 复数资源；**对外标识 = 全局自增 `number`**（跨 feature 唯一稳定，支持 `#123` 引用；UUID 仅内部）；前缀 `/api/v1`；JSON 字段 camelCase。
2. **错误响应**：沿用平坦信封 `{ code, message, details?, requestId? }`；错误码沿用旧 7 个（`UNAUTHENTICATED` / `FORBIDDEN` / `VALIDATION_ERROR` / `NOT_FOUND` / `INVALID_STATE_TRANSITION` / `CONFLICT` / `INTERNAL`），文档补「错误码 → HTTP 状态」映射表（401/403/400/404/409/409/500）；认领竞态落既有 `CONFLICT`（409），不新增码。
3. **列表约定**：分页 `?page=&per_page=`，包络 `{ items, page, perPage, total }`；筛选 `project / state / assignee(<n>|none) / priority / labels`；排序 `sort=created_at|updated_at|priority`（priority 按业务权重 URGENT>HIGH>MEDIUM>LOW，服务端排序）；frontier 一等参数 `state=open&assignee=none&no_open_blockers=true&sort=number&order=asc`。
4. **端点清单**：`auth`（login/logout/me）、`users`、`me/password`、`projects`、`projects/:n/members`、`issues`（CRUD + 状态流转 + `POST /issues/batch` 批量）、`issues/:n/comments`、`issues/:n/blocked-by`、`issues/:n/sub-issues`、`audit-logs`、`notifications`、`saved-views`、`dashboard`、`api-tokens`；Preset View 不设端点（固定三视图由列表参数表达）。
5. **双轨代码组织 = A**：纯业务层 `src/services/*`（无 HTTP 概念，arktype 校验在入口）+ `src/api/*` 与 `src/ui/*` 两个 hono 子应用，根 app `app.route('/api/v1', apiApp)` 组合。

**对 Q4 的核查（对照 01 号票语义资源十条）**：全部覆盖，另落定三个合同细节——

- `GET /api/v1/issues/:number?include=comments,blocked_by,children`：一次取全（对齐 `gh issue view --json` 的一票全读）。
- **labels 写入语义**：issue 实体含 `labels: string[]`，经 PATCH 整体替换；`labels=none` 过滤支持 unlabeled 桶（triage 需要）。labels 是旧 requirements 之外的补充实体（aihero 语义驱动），随 [撰写 docs/requirements.md](11-requirements-rewrite.md) 并入规格。
- `POST /api/v1/issues` 接受 `{ title, body, labels?, parent?, blockedBy?, assignee? }` 一步到位；两段式（先建后补边）同样支持。

reopen 沿用基线（OPEN↔CLOSED + closeReason 三枚举）；`PATCH {assignee:"me"}` 仅当当前为空时生效、否则 409——认领原子性语义。本文档撰写由 [撰写 docs/api-contract.md](12-api-contract-writing.md) 执行。
