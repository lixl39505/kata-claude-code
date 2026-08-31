# task-042-batch-optimistic-locking.md

## 目标

实现 Issue 批量操作乐观锁对齐，关闭 Task 041 的 HIGH Finding `F-003`。

当前单条 Issue 的状态、负责人、标题、描述更新均使用 `expectedUpdatedAt`，但批量状态 / assignee 更新未携带每条 Issue 的版本信息，存在并发场景下静默覆盖其他用户修改的风险。

必须实现：

- 每个批量目标携带独立 `expectedUpdatedAt`
- Service 在同一事务中逐条执行真实版本校验
- 任意目标冲突时整个 batch 返回 `CONFLICT`
- 整个 batch 保持 all-or-nothing，不允许部分成功
- Issue / AuditLog / Notification 等本次事务副作用全部 rollback
- 前端提交用户当前看到的 Issue 版本
- CONFLICT 后提示重新加载并清除旧 selection
- 更新 Architecture / Progress
- 补充并发与事务回滚测试

明确不实现：

- Issue priority
- 新的批量操作类型
- 部分成功模式
- 自动合并并发修改
- 悲观锁 / 行锁
- E2E
- Task 041 其他 Finding

## 设计决策

采用客户端为每条 Issue 提交 `expectedUpdatedAt`：

```ts
{
  issues: [
    { id: string, expectedUpdatedAt: string }
  ]
}
```

不采用“Service 提交时读取数据库当前 updatedAt，再将它作为 expectedUpdatedAt”的方案。

原因：

- 乐观锁要比较“用户看到的版本”和“数据库当前版本”
- 服务端提交时才读取当前版本无法发现列表加载后的并发修改
- 与现有单条更新契约一致
- 冲突语义清晰且容易测试

不得使用单个全局 `expectedUpdatedAt`。

## 变更范围

预计涉及：

- `lib/validators/issue.ts`
- `lib/services/issue.ts`
- `lib/db/issues.ts`
- `lib/api/issues.ts`
- Issue List / Batch Action 相关组件
- batch / optimistic-locking / transaction rollback 测试
- `specs/architecture.md`
- `specs/progress.md`

实际路径以项目当前结构为准，不得人为创建重复模块。

## API

### 批量更新 Issue

沿用现有：

`PATCH /api/issues/batch`

请求调整为：

```ts
{
  issues: [
    {
      id: string,
      expectedUpdatedAt: string
    }
  ],
  state?: "OPEN" | "CLOSED",
  closeReason?: "COMPLETED" | "NOT_PLANNED" | "DUPLICATE",
  assigneeId?: string | null
}
```

约束：

- `issues` 非空
- 每项必须有 `id` 和 `expectedUpdatedAt`
- 同一 id 不允许重复
- 至少提供一个实际更新字段
- state / closeReason 遵守现有状态机
- assignee 遵守现有 Project membership 约束
- ADMIN / MEMBER / VIEWER 遵守现有 Task 039 RBAC
- 缺少版本字段的旧请求不再接受
- 不得使用数据库当前版本作为 fallback

若现有字段命名需要保留，可以调整具体 DTO 形状，但“每条 Issue 独立携带 expectedUpdatedAt”是强制契约。

## 乐观锁语义

每条更新必须满足：

```text
database.updatedAt === expectedUpdatedAt
```

否则：

- 返回 `CONFLICT`
- 整个 batch rollback
- 不保留本次任何 Issue 修改
- 不保留本次 AuditLog / Notification 等副作用

示例：

```text
用户加载:
A.updatedAt = T1
B.updatedAt = T2

其他用户随后修改 B:
B.updatedAt = T3

当前用户提交:
A expectedUpdatedAt = T1
B expectedUpdatedAt = T2
```

结果必须是：

- B 检测到 T2 != T3
- API 返回 CONFLICT
- 即使 A 已在事务中更新，也必须 rollback
- A 保持原值
- B 保持其他用户修改后的真实值
- 不产生本次 batch 的部分审计 / 通知

## Validator

必须验证：

- issues 非空
- id 合法
- expectedUpdatedAt 合法
- id 不重复
- 至少一个更新字段
- state / closeReason 合法
- assigneeId 合法

错误输入返回统一 `VALIDATION_ERROR`。

不得：

- 接受仅 `issueIds: string[]` 的旧调用
- 忽略缺失版本
- 忽略重复 id

## Service

`batchUpdateIssues` 或实际对应 Service 必须：

1. requireAuthenticatedUser
2. requireWriteAccess
3. 加载全部目标 Issue
4. 校验全部存在
5. 执行现有 ADMIN / MEMBER 权限规则
6. 执行 Project / assignee / state / closeReason 校验
7. 在一个事务内执行全部修改
8. 每条使用客户端提供的 `expectedUpdatedAt`
9. 任意版本冲突立即抛出 CONFLICT
10. 整个事务 rollback
11. 全部成功后才 commit

不得捕获单条冲突后继续并返回部分成功。

应复用现有单条 DB 乐观锁能力，而不是复制另一套状态规则。

## DB 层

如果现有 `updateIssueDb` 已支持 `expectedUpdatedAt`，batch 必须真实传入。

必须确认：

- UPDATE 本身包含版本条件或等价的原子保护
- 不能只“先 SELECT 比较，再无版本条件 UPDATE”
- 版本不匹配明确映射为 CONFLICT
- 成功更新生成新的 updatedAt
- transaction rollback 能撤销前面已经执行的 batch item

目标是消除 lost update，而不是只增加一次表面上的版本检查。

## AuditLog / Notification

现有副作用保持不变：

成功：

- Issue 全部更新
- AuditLog 正常写入
- Notification 按现有规则产生

任意 CONFLICT：

- Issue rollback
- AuditLog rollback
- Notification rollback
- 其他同事务副作用 rollback

## 前端

### Selection

批量提交时必须能获得：

```ts
{
  id,
  expectedUpdatedAt
}
```

可以：

- selection 只保存 id，提交时从当前列表映射 updatedAt
- 或 selection 保存 id + updatedAt

但版本必须对应用户当前看到的数据。

以下情况应清理旧 selection/version：

- 筛选变化
- Project 变化
- Saved View / Preset View 变化
- 主动刷新
- batch 成功
- batch CONFLICT 后 reload

继续遵守现有“筛选变化清空选择”的安全策略。

### Batch API Client

建议：

```ts
type BatchIssueTarget = {
  id: string
  expectedUpdatedAt: string
}

type BatchUpdateIssuesInput = {
  issues: BatchIssueTarget[]
  state?: "OPEN" | "CLOSED"
  closeReason?: "COMPLETED" | "NOT_PLANNED" | "DUPLICATE"
  assigneeId?: string | null
}
```

迁移全部调用点后删除只接受 `issueIds` 的旧入口，不保留无意义兼容层。

### CONFLICT UI

冲突时必须：

- 使用统一 Conflict Feedback
- 明确本次批量操作没有应用
- 提示部分 Issue 在列表加载后已经发生变化
- 提供 reload
- reload 后清空 selection
- 不显示成功反馈
- 不保留 optimistic UI 假状态

## 测试用例

必须至少覆盖：

### Validator

- 缺少任一 expectedUpdatedAt → VALIDATION_ERROR
- issues 为空 → VALIDATION_ERROR
- 重复 id → VALIDATION_ERROR

### 全部版本一致

- batch 成功
- 所有目标更新
- updatedAt 更新
- AuditLog / Notification 正常

### 第一条冲突

- CONFLICT
- 所有目标均不应用本次修改
- 无部分副作用

### 中间条目冲突

这是关键测试：

- A 已在事务中更新
- B 发生版本冲突
- A rollback
- B 保持并发修改后的真实值
- 后续目标不保留本次修改
- AuditLog / Notification 无部分残留

### 最后一条冲突

- 前面多条已经执行
- 最后一条 CONFLICT
- 整体 rollback

### 并发状态修改

列表加载后其他请求修改 state / closeReason：

- 旧版本 batch 返回 CONFLICT
- 不覆盖最新状态

### 并发 assignee 修改

列表加载后其他请求修改 assignee：

- 旧版本 batch 返回 CONFLICT
- 不覆盖最新负责人

### RBAC 回归

- ADMIN 有 batch 权限，但不能绕过乐观锁
- MEMBER 保持现有逐条权限校验
- VIEWER 仍返回 FORBIDDEN

### 前端

- request 包含每条 id + expectedUpdatedAt
- CONFLICT 不显示成功
- CONFLICT reload 后清空旧 selection
- 成功后刷新列表并清空 selection

### Regression

继续通过：

- 单条 title / description 乐观锁
- 单条 state 乐观锁
- 单条 assignee 乐观锁
- Batch RBAC
- Batch transaction
- AuditLog
- Notification
- closeReason
- Issue List / Filter / Saved View

## 文档更新

### `specs/architecture.md`

必须明确：

- batch 同样属于乐观锁保护范围
- 每个 batch target 携带 expectedUpdatedAt
- 任一冲突整体 rollback
- API 示例与实现一致

### `specs/progress.md`

必须：

- 记录 Task 042
- 标记 Task 041 F-003 已解决
- 更新对应并发风险状态
- 不提前标记 Task 043 完成

## 完成与交付标准

前置：

修改前先输出变更计划，用户确认后再执行。

必须交付：

- [ ] 每个 Batch target 携带 expectedUpdatedAt
- [ ] Validator 强制版本字段
- [ ] 重复 Issue id 校验
- [ ] Service 传递真实 expectedUpdatedAt
- [ ] DB 执行真实乐观锁保护
- [ ] 任一 CONFLICT 整体 rollback
- [ ] AuditLog / Notification 等副作用一起 rollback
- [ ] 前端 selection 能映射每条 updatedAt
- [ ] Batch API Client 契约更新
- [ ] CONFLICT UI 与 reload
- [ ] reload 清理旧 selection
- [ ] 并发 / rollback 测试补齐
- [ ] 单条更新乐观锁无回归
- [ ] RBAC 无回归
- [ ] 全部测试通过
- [ ] typecheck 通过
- [ ] lint 通过
- [ ] `specs/architecture.md` 更新
- [ ] `specs/progress.md` 更新

完成条件：

- [ ] Task 041 F-003 完整关闭
- [ ] batch 不存在已知 lost update 路径
- [ ] ADMIN 也不能绕过版本检查
- [ ] batch 保持 all-or-nothing
- [ ] 权限、事务、数据边界正确
- [ ] 所有相关测试通过

## 后续动作

Task 042 完成后进入 Task 043。

Task 043 已确定包含：

- 为 Issue 正式实现 `priority`
- priority 业务值：
  - `Urgent`
  - `High`
  - `Medium`
  - `Low`
- ADMIN / MEMBER 可修改 priority
- VIEWER 只读
- Issue 列表支持按 priority 筛选
- Issue 列表支持按 priority 排序
- priority 贯穿 Requirements / Architecture / DB / Migration / Validator / Service / API / UI / Tests
- reporter / createdById 命名收敛
- Requirements 正式补充 Notification / Saved View / Dashboard / Preset View
- 清理 Task 041 F-008 的 displayName 测试 cosmetics

Task 043 的默认 priority、排序语义、创建时是否允许指定 priority 等细节，在生成 Task 043 时统一确定；本任务不得提前实现 priority。
