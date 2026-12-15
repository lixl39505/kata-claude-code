# API Contract

本系统 JSON REST API 的完整合同。人类 Web UI 与 agent / 外部系统共用本 API，不设 UI 私有端点；权限模型见 `requirements.md`，本文只定义端点与数据格式。schema 以 arktype 风格表述（实现时即 arktype 定义）。

## 1. 总则

- **Base path**：全部端点位于 `/api/v1` 前缀下；破坏性变更以 `/api/v2` 新前缀演进，`/api/v1` 内只做非破坏性扩展。
- **资源命名**：REST 复数资源（`issues` / `projects` / `users` …），动作类操作用受限的子资源动词（如 `POST /issues/batch`）。
- **对外标识**：Issue 对外主键 = 全局自增 `number`（跨 Project 唯一稳定，支持 `#123` 式引用）；其余资源（user / project / comment …）对外主键 = 不透明字符串 `id`。内部主键形态不进入合同。
- **字段命名**：JSON 字段一律 camelCase；时间戳一律 ISO 8601 UTC 字符串。
- **内容类型**：请求与响应均为 `application/json`；Issue `body` 与评论 `content` 为原文文本（markdown 透传，服务端不解析不渲染）。
- **幂等性**：`GET` / `PUT` / `DELETE` 幂等；`POST` 不承诺幂等（批量端点除外，见端点明细）。

## 2. 认证

两种凭证，权限完全等价于其归属用户：

| 凭证 | 载体 | 使用方 |
|---|---|---|
| 会话 | httpOnly cookie（登录获得） | 人类浏览器 / Web UI |
| API Token | `Authorization: Bearer <token>` | agent / 外部系统 |

- `POST /auth/login` 成功后下发会话 cookie；`POST /auth/logout` 使其失效。
- API Token 明文仅在创建响应中出现一次，服务端只存 hash；撤销后立即失效。
- 无凭证或凭证无效 / 已撤销 → `401 UNAUTHENTICATED`。
- 凭证有效但角色 / 成员关系不满足 → `403 FORBIDDEN`。

## 3. 错误模型

所有错误返回统一平坦信封：

```ts
const ErrorBody = type({
  code: ErrorCodes,
  message: "string",
  "details?": "object",      // 逐字段校验错误等结构化补充
  "requestId?": "string",    // 服务端生成的请求标识，用于日志关联
})
```

错误码 → HTTP 状态映射（全 API 一致，无例外）：

| code | HTTP | 语义 |
|---|---|---|
| `UNAUTHENTICATED` | 401 | 未认证 / 凭证无效或已撤销 |
| `FORBIDDEN` | 403 | 角色或成员关系不满足；保护规则禁止（如操作 Bootstrap Admin、删除最后一名 ADMIN） |
| `VALIDATION_ERROR` | 400 | 请求体 / 查询参数不合法（`details` 含逐字段错误）；非法枚举值（含非法 `closeReason`）；数据引用不合法（assignee 非 Project 成员等） |
| `NOT_FOUND` | 404 | 资源不存在**或无权访问**（统一 404，不泄露存在性） |
| `INVALID_STATE_TRANSITION` | 409 | Issue 状态机非法流转（如对已 CLOSED 的 Issue 再关闭） |
| `CONFLICT` | 409 | 与当前系统状态冲突：认领竞态（assignee 非空时认领）、唯一性冲突（email / project key 重复）、子票已有父票 |
| `INTERNAL` | 500 | 服务端内部错误 |

## 4. 列表约定

适用于所有列表端点（`issues` / `users` / `projects` / `audit-logs` / `notifications` / `saved-views` …）。

分页：`?page=&per_page=`，服务端钳制（`page ≥ 1`、`per_page` 默认 20、上限 100）；响应包络：

```ts
const Page = <T>(item: T) => type({
  items: item.array(),
  page: "number>=1",
  perPage: "number>=1",
  total: "number>=0",
})
```

Issue 列表筛选参数：

| 参数 | 取值 | 语义 |
|---|---|---|
| `project` | project id | 限定 Project |
| `state` | `open` / `closed` | 限定状态；缺省 = 全部 |
| `closeReason` | `COMPLETED` / `NOT_PLANNED` / `DUPLICATE` | 关闭原因精确匹配；OPEN 票 closeReason 恒为空，故本筛选天然仅命中 CLOSED 票，可单用或与 `state=closed` 组合 |
| `assignee` | user id / `me` / `none` | `me` = 当前用户；`none` = 无人负责（unassigned 桶） |
| `priority` | `URGENT` / `HIGH` / `MEDIUM` / `LOW` | 精确匹配 |
| `labels` | 逗号分隔标签 / `none` | 多值取交集（AND）；`none` = 无标签（unlabeled 桶） |
| `no_open_blockers` | `true` | 仅返回无 open blocker 的 Issue |

排序：`sort=number|created_at|updated_at|priority` + `order=asc|desc`。`priority` 按业务权重排序（URGENT > HIGH > MEDIUM > LOW，服务端排序，不用字典序），`order=asc` 即该序（URGENT 在前）。缺省 `sort=number&order=asc`。

**Frontier 查询**是一等参数组合（无需专门端点）：

```
GET /api/v1/issues?state=open&assignee=none&no_open_blockers=true&sort=number&order=asc
```

## 5. 共享数据形状

```ts
import { type } from "arktype"

export const Role = type("'ADMIN' | 'MEMBER' | 'VIEWER'")
export const IssueState = type("'OPEN' | 'CLOSED'")
export const CloseReason = type("'COMPLETED' | 'NOT_PLANNED' | 'DUPLICATE'")
export const Priority = type("'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW'")

export const User = type({
  id: "string",
  email: "string",
  name: "string",
  role: Role,
  createdAt: "string.iso.date",
  updatedAt: "string.iso.date",
})

export const UserBrief = type({ id: "string", name: "string" })

export const Project = type({
  id: "string",
  name: "string",
  key: "string",
  "description?": "string",
  archived: "boolean",
  createdAt: "string.iso.date",
})

export const IssueSummary = type({
  number: "number>=1",
  title: "string",
  state: IssueState,
  "closeReason?": CloseReason,
  priority: Priority,
  labels: "string[]",
  assignee: UserBrief.or("null"),
  project: type({ id: "string", key: "string", name: "string" }),
  createdAt: "string.iso.date",
  updatedAt: "string.iso.date",
})

export const Issue = IssueSummary.and({
  body: "string",
  createdBy: UserBrief,
  "parent?": type({ number: "number" }),
  "openBlockers?": "number>=0",
})

export const Comment = type({
  id: "string",
  issueNumber: "number>=1",
  author: UserBrief,
  content: "string",
  createdAt: "string.iso.date",
})

export const AuditEntry = type({
  id: "string",
  action: "string",            // 如 ISSUE_CREATED / USER_ROLE_CHANGED / API_TOKEN_CREATED
  actor: UserBrief,
  "target?": type({ type: "string", id: "string" }),
  "details?": "object",
  createdAt: "string.iso.date",
})

export const Notification = type({
  id: "string",
  type: type("'MENTION' | 'ASSIGNEE_CHANGED'"),
  issueNumber: "number>=1",
  "commentId?": "string",
  read: "boolean",
  createdAt: "string.iso.date",
})

export const SavedView = type({
  id: "string",
  name: "string",
  query: "object",             // 合法 issues 列表查询参数集合（对象形式）
  createdAt: "string.iso.date",
})

export const ApiTokenView = type({
  id: "string",
  name: "string",
  createdAt: "string.iso.date",
  "lastUsedAt?": "string.iso.date",
  "revokedAt?": "string.iso.date",
})
```

不含明文或 hash：`User` 不含密码字段，`ApiTokenView` 不含 token 值。

## 6. 端点明细

权限以「认证用户的角色 + Project 成员关系」判定；错误分支只列该端点特有的，`401` 全局适用不再重复。所有写操作按 `requirements.md`「审计」清单写入审计日志。

### auth

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `POST /auth/login` | `{ email, password }` | `200` + `User` + 下发会话 cookie | `400`（缺字段）；`401`（凭证错误） |
| `POST /auth/logout` | — | `204`（会话失效） | — |
| `GET /auth/me` | — | `200` + `User` | `401` |

Bearer 与会话在所有端点等价接受；`auth/me` 对两类凭证返回同一 `User` 形状。普通用户以 email 登录，Bootstrap Admin 以固定登录名 `admin` 登录（`email` 字段传 `admin`）。

### users（ADMIN 专属）

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `GET /users` | 分页参数 | `200` + `Page<User>` | `403`（非 ADMIN） |
| `POST /users` | `{ name, email, role, password }` | `201` + `User` | `400`（email 格式 / 密码 < 8 字符 / role 非法）；`409`（email 或 name 已存在） |
| `PATCH /users/:id/role` | `{ role }` | `200` + `User` | `403`（降级最后一名 ADMIN / 降级 Bootstrap Admin）；`404` |
| `DELETE /users/:id` | — | `204`（软删除） | `403`（目标为 Bootstrap Admin / 登录管理员自己 / 最后一名 ADMIN）；`404` |
| `POST /users/:id/reset-password` | `{ newPassword }` | `204` | `403`（目标为 Bootstrap Admin，其密码仅本人可改）；`400`（密码 < 8 字符）；`404` |

### me

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `PATCH /me/password` | `{ currentPassword, newPassword }` | `204` | `400`（旧密码错误 / 新旧相同 / 密码 < 8 字符，`details` 指明字段） |

### projects

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `GET /projects` | 分页参数；`archived=true|false|all`（缺省 `false`） | `200` + `Page<Project>`；ADMIN 见全部，MEMBER / VIEWER 仅所属 | `401` |
| `POST /projects` | `{ name, key, description? }` | `201` + `Project`；创建者自动成为该 Project 的 Owner 成员 | `403`（非 ADMIN）；`409`（key 已存在） |
| `GET /projects/:id` | — | `200` + `Project` | `404`（不存在或非成员） |
| `POST /projects/:id/archive` | — | `200` + `Project`（归档，单向动作；本规格不含取消归档） | `403`（非 ADMIN）；`404` |
| `GET /projects/:id/members` | 分页参数 | `200` + `Page<User>` | `404`（不存在或非成员） |
| `POST /projects/:id/members` | `{ userId, owner? }` | `201` + `User` | `403`（非 ADMIN）；`404`（用户或项目不存在） |
| `DELETE /projects/:id/members/:userId` | — | `204` | `403`（非 ADMIN / 最后一名 Owner / 存在未关闭 Issue）；`404` |

### issues

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `GET /issues` | §4 全部参数 | `200` + `Page<IssueSummary>` | `400`（非法参数值） |
| `POST /issues` | 见下 | `201` + `Issue` | `403`（VIEWER / MEMBER 非该 Project 成员）；`400`（校验失败，含 assignee 非 Project 成员）；`404`（project / parent / blocker 编号不存在） |
| `GET /issues/:number` | `?include=comments,blocked_by,children` | `200` + `Issue`（`include` 对应附加 `comments: Comment[]` / `blockedBy: IssueSummary[]` / `children: IssueSummary[]`，一次取全） | `404`（不存在或无权访问） |
| `PATCH /issues/:number` | 部分字段，见下 | `200` + `Issue` | 见字段权限 |
| `DELETE /issues/:number` | — | `204` | `403`（仅 ADMIN 可删除 Issue） |
| `POST /issues/batch` | `{ ids: number[], patch: { state?, closeReason?, assignee? } }` | `200` + `{ results: ({ number, ok: true, issue } | { number, ok: false, error: ErrorBody })[] }` | `400`（`patch` 为空或含批量不支持的字段）；`403`（VIEWER 整体拒绝） |

`POST /issues` 请求体（一步到位，二段式「先建后补边」同样支持）：

```ts
const CreateIssue = type({
  project: "string",                       // project id
  title: "string>0",
  body: "string",
  "priority?": Priority,                   // 缺省 MEDIUM
  "assignee?": "string | 'me'",            // user id；必须是该 Project 成员
  "labels?": "string[]",
  "parent?": "number",                     // 父票 number
  "blockedBy?": "number[]",                // blocker numbers
})
```

`PATCH /issues/:number` 请求体（部分更新；同一请求内任一字段无权限则整体拒绝，不做部分应用）：

```ts
const PatchIssue = type({
  "title?": "string>0",        // 创建者或 ADMIN
  "body?": "string",           // 创建者或 ADMIN
  "labels?": "string[]",       // 创建者或 ADMIN；整体替换
  "priority?": Priority,       // ADMIN 任意；MEMBER 所属 Project 内；VIEWER 禁止
  "assignee?": "string | 'me' | null",
  "state?": IssueState,        // ADMIN 任意；MEMBER 仅自己负责的
  "closeReason?": CloseReason,
})
```

状态流转规则（服务端裁决）：

- `state: "closed"`：未提供 `closeReason` 时缺省 `COMPLETED`；对已 CLOSED 的 Issue 再关闭 → `INVALID_STATE_TRANSITION`
- `state: "open"`：`closeReason` 自动清空；传入 `closeReason` → `VALIDATION_ERROR`
- 非法 `closeReason` 值（如 `OTHER`）→ `VALIDATION_ERROR`

assignee 规则：

- 指派他人：值 = user id，必须是该 Issue 所属 Project 成员（否则 `400`）；ADMIN 任意 Issue，MEMBER 限所属 Project 内
- **认领**：`assignee: "me"` 仅在该 Issue 当前无人负责时生效；已被指派 → `CONFLICT`（409，认领竞态）
- `assignee: null` 解除指派，权限同指派他人

批量语义：ADMIN 逐条生效全量成功；MEMBER **逐条校验**（状态变更要求为 assignee），失败项进入 `results` 的 `ok: false` 分支，不回滚成功项；整体 200。

#### comments

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `GET /issues/:number/comments` | 分页参数 | `200` + `Page<Comment>`（稳定序：创建时间升序） | `404` |
| `POST /issues/:number/comments` | `{ content: "string>0" }` | `201` + `Comment` | `403`（VIEWER；MEMBER 非该 Project 成员）；`404` |
| `DELETE /issues/:number/comments/:commentId` | — | `204` | `403`（ADMIN 删任意；MEMBER 仅删自己的；VIEWER 禁止）；`404` |

#### blocked-by（阻塞边）

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `GET /issues/:number/blocked-by` | — | `200` + `IssueSummary[]`（各 blocker 含当前 state；`openBlockers` 计数见 `Issue` 形状） | `404` |
| `POST /issues/:number/blocked-by` | `{ blocker: number }` | `201` | `403`（权限 = 编辑该 Issue：创建者或 ADMIN）；`400`（blocker = 自身）；`404`（blocker 编号不存在） |
| `DELETE /issues/:number/blocked-by/:blockerNumber` | — | `204` | `403`；`404`（边不存在） |

#### sub-issues（子票，保序）

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `GET /issues/:number/sub-issues` | — | `200` + `IssueSummary[]`（挂载顺序，稳定） | `404` |
| `POST /issues/:number/sub-issues` | `{ child: number }` | `201` | `403`；`400`（child = 自身）；`409`（child 已有父票）；`404` |
| `DELETE /issues/:number/sub-issues/:childNumber` | — | `204` | `403`；`404` |

### audit-logs

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `GET /audit-logs` | 分页参数（稳定序：时间倒序） | `200` + `Page<AuditEntry>` | `403`（仅 ADMIN 与 VIEWER 可读；MEMBER 未授予） |

### notifications

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `GET /notifications` | 分页参数 | `200` + `Page<Notification>`（仅自己的） | `401` |
| `GET /notifications/unread-count` | — | `200` + `{ count: number }` | `401` |
| `POST /notifications/:id/read` | — | `204` | `404`（不存在或不属于自己） |
| `POST /notifications/batch-read` | `{ ids: string[] }` | `204`（失效 / 他人的 id 静默跳过） | `400` |
| `POST /notifications/read-all` | — | `204` | `401` |

只能操作自己的通知；他人通知按 `404` 处理（不泄露存在性）。唯一例外是 `batch-read`：对不存在 / 他人的 id 静默跳过并统一返回 `204`，批量只作用于自己的通知，同样不泄露存在性。

### saved-views

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `GET /saved-views` | 分页参数 | `200` + `Page<SavedView>`（仅自己的） | `401` |
| `POST /saved-views` | `{ name, query }` | `201` + `SavedView` | `400`（`query` 不是合法 issues 列表参数集合） |
| `DELETE /saved-views/:id` | — | `204` | `404`（不存在或不属于自己） |

使用视图 = 客户端以 `query` 请求 `GET /issues`；服务端只存取参数，权限边界在每次查询时照常生效。

### dashboard

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `GET /dashboard` | `?project=<id>`（缺省 = 全部可访问 Project） | `200` + `{ totalIssues, openCount, closedCount, closeReasons: { COMPLETED, NOT_PLANNED, DUPLICATE } }` | `404`（指定了无权访问的 project） |

全角色只读可用；统计范围始终受 Project 访问边界限制。

### api-tokens

| 端点 | 请求 | 响应 | 错误 |
|---|---|---|---|
| `GET /api-tokens` | — | `200` + `ApiTokenView[]`（仅自己的，不含 token 值） | `401` |
| `POST /api-tokens` | `{ name? }` | `201` + `{ token: string, tokenView: ApiTokenView }`（`token` 明文仅此一次） | `401` |
| `DELETE /api-tokens/:id` | — | `204`（撤销，立即失效） | `404`（不存在或不属于自己） |

创建与撤销写入审计日志；经 Token 执行的操作照常入审计，操作者为其归属用户。

### 预设视图

不设端点：固定三视图由列表参数表达——My Issues = `?assignee=me`、Open Issues = `?state=open`、Closed Issues = `?state=closed`。

## 7. 附录 A：Tracker Doc 模板

消费者项目将下述模板落于其 `docs/agents/issue-tracker.md`（占位符替换为本系统实例地址与 Token）。分节对齐上游 tracker doc 模板（Conventions / publish / fetch / Wayfinding operations）。

````markdown
# Issue tracker: <实例名>（HTTP API）

本仓库的 issue 追踪器为远程 HTTP API 实例。所有操作以 `curl` 完成：
基址 `BASE=<实例 URL>/api/v1`，认证 `Authorization: Bearer <AGENT_TOKEN>`。
agent 的权限等同该 Token 归属用户的角色。

## Conventions

- Issue 对外标识为全局自增 `number`（`#123` 式引用）；其余资源用不透明 `id`。
- Issue `body` 为 markdown 原文，API 原样透传，服务端不解析；发布正文时原样放入 JSON 字符串。
- 状态二态 `OPEN`/`CLOSED`，关闭需带 `closeReason`（`COMPLETED`/`NOT_PLANNED`/`DUPLICATE`，缺省 `COMPLETED`）；重开自动清空。
- 标签是字符串集合，写入 = 整体替换：先 `GET` 现值，合并后再 `PATCH`。
- 评论有序追加；`@提及` 在评论正文中写 `@<用户名>`。
- 认领 = `PATCH` 该 issue 的 `assignee: "me"`，已被他人认领返回 409，不得覆盖。
- 错误信封 `{code, message, details?, requestId?}`；`VALIDATION_ERROR` 时按 `details` 逐字段修正重试。

## When a skill says "publish to the issue tracker"

发布一张票（spec / ticket 均适用）：

```sh
curl -sS -X POST "$BASE/issues" -H "Authorization: Bearer $AGENT_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"project":"<PROJECT_ID>","title":"<标题>","body":"<markdown 正文>","labels":["needs-triage"]}'
```

- 需要父票 / 阻塞边时随后补挂（二段式；sub-issues 端点挂在**父票**编号下, body 为要挂载的子票编号）：

```sh
curl -sS -X POST "$BASE/issues/<parent_number>/sub-issues" ... -d '{"child":<child_number>}'
curl -sS -X POST "$BASE/issues/<number>/blocked-by"       ... -d '{"blocker":<blocker_number>}'
```

- 标签整体替换（如打 `ready-for-agent`，先取现值合并）：

```sh
curl -sS -X PATCH "$BASE/issues/<number>" ... -d '{"labels":["ready-for-agent"]}'
```

## When a skill says "fetch the relevant ticket"

一票全读（正文 + 评论 + 阻塞边 + 子票）：

```sh
curl -sS -H "Authorization: Bearer $AGENT_TOKEN" \
  "$BASE/issues/<number>?include=comments,blocked_by,children"
```

`body` 即正文原文；`comments[].content` 按时间升序；被阻塞时 `blockedBy` 中存在 `state: "OPEN"` 的 blocker。

## Wayfinding operations

- **Map**：一张普通 issue，`labels: ["wayfinder:map"]`；创建后把各票挂为其子票（sub-issues，保持编号依赖序）。
- **Ticket 标签**：只打 `wayfinder:research|prototype|grilling|task`；`Type:` 行对应标签，`Status:` 行对应「open（无）/ claimed（assignee 非空）/ resolved（CLOSED）」。
- **Claim**：`PATCH {assignee:"me"}`；返回 409 表示已被并行会话认领，跳过取下一张。
- **Resolve**：先评论答案（`POST .../comments`，`## Answer` 起），再 `PATCH {state:"closed", closeReason:"COMPLETED"}`，最后读 map 正文、追加一行 Decisions-so-far 指针后 `PATCH` 写回。
- **Frontier**（下一张可做票，编号最小优先）：

```sh
curl -sS -H "Authorization: Bearer $AGENT_TOKEN" \
  "$BASE/issues?state=open&assignee=none&no_open_blockers=true&sort=number&order=asc"
```

- **Blocking**：`Blocked by: NN, NN` 用阻塞边表达；票的可用性 = `no_open_blockers=true`。
- **废弃票**：`PATCH {state:"closed", closeReason:"NOT_PLANNED"}`（对应 wontfix / out-of scope 关闭）。
````

## 8. 附录 B：消费者接入说明（伴随面）

本 API 的职责边界是 issue 追踪器本身。以下伴随面是 mattpocock/skills 技能生态的能力，不属于 Tracker Doc 或本系统的职责范围，对消费者而言是可选项（不使用对应技能即可忽略）；相关文件由消费者仓库的本地文件工具直接读写，API 不替代也无须替代：

- `.out-of-scope/*.md`：triage 技能的知识库（被拒概念匹配、写入被拒 enhancement）
- `GLOSSARY.md` / `docs/adr/`：domain docs（各技能 explore 前先读）
- code-review 的 spec 兜底扫描（`docs/` / `specs/` / `.scratch/` 等）
- `AGENTS.md` 的 `## Agent skills` 块：接入本 tracker 时新增小节，指向 Tracker Doc

triage 评论的 `> *This was generated by AI during triage.*` 免责声明为内容约定，本 API 照存不清洗。
