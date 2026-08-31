# task-043-issue-priority-and-requirements-alignment.md

## 目标

实现 Issue `priority` 能力，并完成 Task 041 审计中剩余文档 / 模型定义收敛。

本任务必须解决:

- Task 041 F-001：Requirements 声明 priority，但实现缺失
- Task 041 F-002：`reporter` 与 `createdById` 命名不一致
- Task 041 F-004：Preset View 已实现但 Requirements 未正式定义
- Task 041 F-005：Notification / Saved View / Dashboard / Preset View 在 Requirements 中定义粒度不足
- Task 041 F-008：测试中存在 `displayName` cosmetic 残留

同时正式实现 Issue Priority 全链路能力。

## Priority 业务定义

Issue priority 固定为四级:

- `URGENT`
- `HIGH`
- `MEDIUM`
- `LOW`

UI 展示:

- `Urgent`
- `High`
- `Medium`
- `Low`

### 默认值

新建 Issue 默认:

`MEDIUM`

数据库字段必须非空。

### 创建 Issue

ADMIN / MEMBER:

- 创建时可以主动选择 priority
- 未提供时默认 `MEDIUM`

VIEWER:

- 不可创建 Issue

### 修改 Priority

ADMIN:

- 可以修改任意可访问 Issue 的 priority

MEMBER:

- 可以修改所属 Project 内任意 Issue 的 priority
- 不要求是 creator
- 不要求是 assignee

VIEWER:

- 只读
- 不显示修改入口
- 直接调用写 API 必须返回 FORBIDDEN

Priority 属于团队协作排序属性，不属于“仅创建者可编辑”的 title / description 内容字段。

### 排序语义

业务优先级固定:

`URGENT > HIGH > MEDIUM > LOW`

排序:

- priority descending: Urgent → High → Medium → Low
- priority ascending: Low → Medium → High → Urgent

同 priority 下必须使用稳定 secondary sort。

优先沿用现有列表次级排序；若当前无明确规则，使用 `updatedAt DESC`。

不得使用字符串字典序作为 priority 业务排序。

### 筛选

Issue List 支持:

- All priorities
- 单个 priority

筛选状态必须同步 URL Query。

如果现有 Filter 架构天然支持多选可以复用，但本任务不要求单独新增 priority 多选。

## 变更范围

允许修改:

- `/app/**`
- `/components/**`
- `/lib/db/**`
- `/lib/services/**`
- `/lib/validators/**`
- `/lib/api/**`
- `/lib/ui/**`
- `/__tests__/**`
- `/specs/requirements.md`
- `/specs/architecture.md`
- `/specs/roadmap.md`
- `/specs/progress.md`

实际路径以项目当前结构为准。

明确不实现:

- 自定义 priority
- Project 级 priority 配置
- Priority 权重编辑
- Priority 自动计算
- SLA
- Due Date
- Severity
- Labels / Tags
- Drag reorder
- Priority analytics
- Priority notification
- Batch 修改 priority
- 注册 UI
- 补齐所有 LOW handler-level tests
- E2E

## 数据模型

Issue 新增:

```ts
priority: "URGENT" | "HIGH" | "MEDIUM" | "LOW"
```

最终核心模型至少包含:

```ts
{
  id: string
  projectId: string
  title: string
  description: string
  state: "OPEN" | "CLOSED"
  closeReason: "COMPLETED" | "NOT_PLANNED" | "DUPLICATE" | null
  priority: "URGENT" | "HIGH" | "MEDIUM" | "LOW"
  assigneeId: string | null
  createdById: string
  createdAt: string
  updatedAt: string
}
```

`reporter` 不再作为数据字段名存在。

Requirements 统一使用 `createdById`；自然语言可写“创建者（createdById）”。

## DB Migration

新增 migration。

必须:

- issues 增加非空 `priority`
- 默认 `MEDIUM`
- 历史 Issue 全部迁移为 `MEDIUM`
- 增加合法值约束
- migration 幂等
- 被现有 migration governance 正常记录
- 补 migration tests

数据库仅存:

- URGENT
- HIGH
- MEDIUM
- LOW

不得存储 UI 文案大小写形式。

## Validator

新增统一:

```ts
issuePrioritySchema
```

例如:

```ts
z.enum(["URGENT", "HIGH", "MEDIUM", "LOW"])
```

复用于:

- create issue
- update priority
- issue list priority filter
- priority sort 相关校验

非法 priority 返回 `VALIDATION_ERROR`。

不得在多个 Validator 中维护不同枚举。

## API

### 创建 Issue

现有 Create Issue API 增加:

```ts
priority?: "URGENT" | "HIGH" | "MEDIUM" | "LOW"
```

缺省:

`MEDIUM`

响应必须返回 priority。

### 修改 Priority

建议新增:

`PATCH /api/issues/:id/priority`

输入:

```ts
{
  priority: "URGENT" | "HIGH" | "MEDIUM" | "LOW",
  expectedUpdatedAt: string
}
```

权限:

- ADMIN: 允许
- MEMBER: 所属 Project 内允许
- VIEWER: FORBIDDEN

必须:

- requireWriteAccess
- Project access
- expectedUpdatedAt 乐观锁
- AuditLog
- 返回最新 priority + updatedAt

该接口独立于 title / description 编辑权限。

### Issue List

增加:

- priority filter
- priority sort

如果现有排序契约为:

```text
sortBy=priority&sortOrder=asc|desc
```

则沿用。

若现有 API 使用单一 sort token，也可以增加等价的:

- `priority_asc`
- `priority_desc`

不得同时保留两套前端排序契约。

## Service

### Create

创建时:

- 接受 priority
- 缺省 MEDIUM
- 写入合法枚举

### Update Priority

Service 必须:

1. requireAuthenticatedUser
2. requireWriteAccess
3. load Issue
4. requireProjectAccess
5. 按 ADMIN / MEMBER 规则鉴权
6. 使用 expectedUpdatedAt
7. 在事务中更新
8. 写 AuditLog
9. commit
10. 返回最新数据

VIEWER 必须在 Service 层被拒绝。

### AuditLog

新增:

`ISSUE_PRIORITY_CHANGED`

或遵循现有 action 命名规范的等价名称。

metadata 至少包含:

```ts
{
  from: "LOW",
  to: "HIGH"
}
```

要求:

- 真实变化才产生 change audit
- 相同值更新遵循现有幂等语义
- 不产生虚假 change event
- Issue Activity UI 能正确显示

## Repository / Query

priority filter:

- 精确匹配枚举

priority sort:

必须显式定义业务权重，例如:

```sql
CASE priority
  WHEN 'URGENT' THEN 4
  WHEN 'HIGH' THEN 3
  WHEN 'MEDIUM' THEN 2
  WHEN 'LOW' THEN 1
END
```

再应用 asc / desc。

同 priority 下使用现有稳定 secondary sort。

## 前端

### CreateIssueForm

增加 Priority:

- 默认 Medium
- ADMIN / MEMBER 可选
- UI 显示 Urgent / High / Medium / Low
- API 发送 URGENT / HIGH / MEDIUM / LOW

### Issue Detail

必须展示 Priority。

ADMIN / MEMBER:

- 可修改
- submitting 防重复
- 成功后同步 priority + updatedAt
- CONFLICT 使用现有统一反馈

VIEWER:

- 只读
- 无修改入口

### Issue List

每条 Issue 展示 priority。

建议使用现有 Badge / compact label 体系，不引入复杂新视觉系统。

增加:

- priority filter
- priority sort

必须:

- URL Query 同步
- reload 后恢复
- Saved View 能保存 / 恢复 priority filter 与 sort
- Preset View 可与 priority filter 组合
- Dashboard drill-down 不应无故覆盖 priority query

### Batch

本任务明确不新增 batch 修改 priority。

若当前通用 Batch UI 会自动暴露新字段，必须确保 priority 不被意外加入。

## 权限矩阵

| Capability | ADMIN | MEMBER | VIEWER |
|---|---|---|---|
| 查看 priority | ✓ | ✓ | ✓ |
| 创建时设置 priority | ✓ | ✓ | ✗ |
| 修改 priority | ✓ | ✓（所属 Project） | ✗ |
| priority filter | ✓ | ✓ | ✓ |
| priority sort | ✓ | ✓ | ✓ |

Frontend visibility 仅用于 UX，Service 是最终权限边界。

## Requirements 收敛

更新 `specs/requirements.md`。

### Issue Priority

正式定义:

- priority 字段
- 四枚举
- 默认 MEDIUM
- 创建时可设置
- ADMIN / MEMBER 可修改
- VIEWER 只读
- Issue List 可筛选
- Issue List 可排序

### reporter → createdById

删除或改写旧 `reporter` 字段定义。

统一为:

`createdById`

### Notification

增加正式功能章节，按实际实现描述至少:

- mention 产生通知
- unread / read
- batch / all read
- 用户只能操作自己的通知
- 跳转对应 Issue / comment context

### Saved View

正式定义:

- 用户保存自己的 Issue 查询视图
- 用户只能管理自己的 Saved View
- 恢复筛选 / 排序状态
- priority filter / sort 纳入其状态

### Preset View

正式定义当前真实实现:

- My Issues
- Open Issues
- Closed Issues

不得写入代码中不存在的 Preset。

### Dashboard

按实际实现正式定义:

- total
- open
- closed
- closeReason distribution
- project filter
- drill-down Issue List

不得顺便新增 Dashboard 指标。

### Scope

修正与现有 Batch / Saved View / Preset View / Dashboard 等已实现能力冲突的旧范围描述。

Requirements 应描述当前真实产品范围，而非早期阶段状态。

## Architecture 更新

`specs/architecture.md` 同步:

- Issue priority
- DB default / constraint
- migration
- Validator
- create/update API
- RBAC
- optimistic locking
- AuditLog
- filter / sort
- frontend
- Saved View integration
- `createdById` 命名

不得继续把 `reporter` 作为正式数据字段。

## Roadmap 更新

`specs/roadmap.md`:

- 记录 priority 已纳入产品
- 不新增新的开发 Phase
- 保持进入实际使用 / Bug Fix / 按需迭代的定位
- F-006 / F-007 不升级为当前必做 Roadmap

## Progress 更新

`specs/progress.md`:

- 记录 Task 043 完成
- F-001/F-002/F-004/F-005/F-008 关闭
- F-003 保持 Task 042 已关闭
- F-006/F-007 保留为非阻塞观察项
- 当前阶段明确为实际使用 / Bug Fix / 按需迭代

## Test Cosmetics

清理 F-008 中当前测试代码里的 `displayName` 旧模型命名。

完成后全局搜索:

`displayName`

允许残留:

- 历史 migration
- 解释旧模型的文档
- audit-final 历史 Finding

当前业务代码、API 类型、组件与当前模型测试不得继续使用它。

## 测试用例

### Migration

- 历史 Issue -> MEDIUM
- 新 Issue 默认 MEDIUM
- 非法值受 DB constraint 拒绝
- migration 幂等

### Validator

允许:

- URGENT
- HIGH
- MEDIUM
- LOW

拒绝:

- urgent
- NORMAL
- CRITICAL
- 空字符串

### Create Issue

- 不传 -> MEDIUM
- ADMIN 可指定 URGENT
- MEMBER 可指定 LOW
- VIEWER 仍不可创建

### Update Priority

- ADMIN 可修改
- MEMBER 可修改所属 Project Issue
- MEMBER 修改非所属 Project 被拒
- VIEWER 被拒
- 非法 priority -> VALIDATION_ERROR

### Optimistic Lock

- 正确 expectedUpdatedAt -> 成功
- 旧版本 -> CONFLICT
- CONFLICT 不覆盖数据库最新 priority
- CONFLICT 不写 AuditLog

### AuditLog

LOW -> HIGH:

- ISSUE_PRIORITY_CHANGED
- from/to 正确

HIGH -> HIGH:

- 不产生虚假 change event

### Filter

priority=URGENT:

- 仅返回 URGENT

与 project / state / assignee 组合筛选正确。

### Sort DESC

顺序:

URGENT → HIGH → MEDIUM → LOW

### Sort ASC

顺序:

LOW → MEDIUM → HIGH → URGENT

### Stable Sort

相同 priority 下使用稳定 secondary sort。

### UI Create

- 默认 Medium
- 可选四级
- API 枚举值正确

### UI Detail

ADMIN / MEMBER 可修改。

VIEWER 只读。

成功:

- priority 更新
- updatedAt 更新

CONFLICT:

- 显示统一反馈

### UI Filter / Sort

- priority filter 更新 URL
- reload 恢复 filter
- priority sort 更新 URL
- reload 恢复 sort

### Saved View

带 priority filter / sort 的视图保存后可恢复。

### Preset View

Preset 与 priority filter 可组合。

### Regression

必须继续通过:

- Task 042 batch optimistic locking
- Issue title / description
- state / closeReason
- assignee
- comments
- Activity
- Notification
- Saved View
- Preset View
- Dashboard
- RBAC
- User role
- migration governance

## 完成与交付标准

前置:

修改前先输出变更计划，用户确认后再执行。

必须交付:

- [ ] Issue priority DB 字段
- [ ] priority migration
- [ ] 历史数据 -> MEDIUM
- [ ] DB constraint
- [ ] issuePrioritySchema
- [ ] Create Issue priority
- [ ] Update Priority API
- [ ] Priority Service RBAC
- [ ] Priority optimistic locking
- [ ] ISSUE_PRIORITY_CHANGED AuditLog
- [ ] Activity priority event
- [ ] Issue Detail 展示 / 修改
- [ ] Issue List 展示
- [ ] priority filter
- [ ] priority sort
- [ ] URL Query 同步
- [ ] Saved View priority state
- [ ] reporter -> createdById 收敛
- [ ] Requirements Notification 正式定义
- [ ] Requirements Saved View 正式定义
- [ ] Requirements Preset View 正式定义
- [ ] Requirements Dashboard 正式定义
- [ ] Requirements Scope 收敛
- [ ] F-008 displayName cosmetics 清理
- [ ] Architecture 更新
- [ ] Roadmap 更新
- [ ] Progress 更新
- [ ] Migration / Service / Validator / API / UI tests
- [ ] typecheck 通过
- [ ] lint 通过
- [ ] 全量测试通过

完成条件:

- [ ] F-001 关闭
- [ ] F-002 关闭
- [ ] F-004 关闭
- [ ] F-005 关闭
- [ ] F-008 关闭
- [ ] priority 全链路一致
- [ ] 排序不依赖字符串字典序
- [ ] VIEWER 无 priority 写权限
- [ ] MEMBER 仅在所属 Project 修改 priority
- [ ] Priority 更新受 optimistic locking 保护
- [ ] Requirements / Architecture / Implementation / UI / Tests 一致

## 后续动作

Task 043 完成后不再默认创建新的功能 Task。

执行轻量收尾检查:

- Task 042 F-003 是否仍关闭
- Task 043 对应 Findings 是否全部关闭
- typecheck
- lint
- 全量 unit / integration tests
- specs 状态一致性

若全部通过，项目进入:

- 实际使用
- Bug Fix
- 按需迭代

Task 041 剩余非阻塞观察项:

- F-006 注册无 UI
- F-007 部分薄 API Route 无 handler-level test

不作为当前阶段阻塞项；只有实际使用中出现明确需求或风险时再建任务。
