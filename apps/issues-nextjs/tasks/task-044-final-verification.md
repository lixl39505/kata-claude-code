# task-044-final-verification.md

## 目标

执行项目最终收尾验证。

本任务不是功能开发任务，而是 Task 042 / Task 043 完成后的最终质量门。

核心目标:

- 确认 Task 041 审计中的阻塞 / 收敛 Findings 已被真正关闭
- 确认 Task 042 批量乐观锁修复没有回归
- 确认 Task 043 priority 全链路实现完整
- 确认 Requirements / Architecture / Roadmap / Progress 与实际实现一致
- 执行 typecheck / lint / unit tests / integration tests
- 输出最终验证报告
- 判断项目是否可以正式进入“实际使用 / Bug Fix / 按需迭代”

明确禁止:

- 不新增业务功能
- 不修改产品范围
- 不新增 UI 模块
- 不新增 API 能力
- 不修改 RBAC 规则
- 不顺手修复发现的问题
- 不为了让验证通过而改代码
- 不进行 E2E 测试

如果发现问题，只记录，不在本任务内修复。

## 前置条件

Task 042 已完成:

- Batch Update 每条 Issue 携带 expectedUpdatedAt
- 任一 CONFLICT 整批 rollback
- AuditLog / Notification 无部分副作用
- F-003 已关闭

Task 043 已完成:

- Issue priority 全链路实现
- priority filter / sort
- priority optimistic locking
- priority AuditLog / Activity
- Requirements 功能定义收敛
- reporter -> createdById
- F-001 / F-002 / F-004 / F-005 / F-008 已处理

若前置任务未完成:

- 直接在报告中标记 BLOCKED
- 不自行补实现

## 验证范围

必须读取:

- `specs/requirements.md`
- `specs/architecture.md`
- `specs/roadmap.md`
- `specs/progress.md`
- `specs/audit-final.md`（Task 041 审计基线）

必须检查:

- DB schema
- migrations
- Issue domain model
- User domain model
- validators
- services
- permissions
- API routes
- API clients
- Issue list
- Issue detail
- Issue create
- Batch Action
- Saved View
- Preset View
- Dashboard
- Activity
- Notification
- tests

重点只验证 Task 041 Findings 与 Task 042/043 影响面，不重新做一次完整 Task 041 审计。

## 第一部分: Task 041 Findings 关闭验证

逐项验证:

### F-001 — Issue priority 缺失

必须确认:

- DB 有 priority
- migration 存在且已纳入 migration governance
- 历史 Issue 默认迁移为 MEDIUM
- domain type 有 priority
- Validator 有统一枚举
- Create API 支持 priority
- Update Priority API 存在
- Service 有权限与乐观锁
- UI 可创建 / 查看 / 修改
- List 可 filter / sort
- Tests 覆盖
- Requirements / Architecture 已正式定义

结果:

- CLOSED
- OPEN
- PARTIAL

### F-002 — reporter / createdById 命名漂移

必须确认:

- 当前 Requirements 统一使用 createdById
- Architecture 统一使用 createdById
- API / domain / UI 当前模型不存在 reporter 数据字段
- 若历史文档存在 reporter，只能作为历史说明

结果:

- CLOSED / OPEN / PARTIAL

### F-003 — Batch 乐观锁缺失

必须确认:

- batch target 每条携带 expectedUpdatedAt
- Validator 强制版本字段
- Service 真实传递 expectedUpdatedAt
- DB update 使用原子版本保护
- 任意目标 CONFLICT 整批 rollback
- AuditLog / Notification 一起 rollback
- ADMIN 不绕过版本校验
- 前端 CONFLICT 后 reload / selection reset
- 回归测试通过

结果:

- CLOSED / OPEN / PARTIAL

### F-004 — Preset View 未进入 Requirements

必须确认:

- Requirements 正式定义当前存在的 Preset View
- 定义与实际实现一致
- 不新增实现中不存在的 Preset

结果:

- CLOSED / OPEN / PARTIAL

### F-005 — Notification / Saved View / Dashboard 定义不足

必须确认 Requirements 中有正式功能定义:

- Notification
- Saved View
- Preset View
- Dashboard

并与实际实现一致。

结果:

- CLOSED / OPEN / PARTIAL

### F-008 — displayName cosmetics

全局搜索:

`displayName`

当前业务代码 / API types / 当前模型测试中不得残留旧字段。

允许:

- 历史 migration
- audit-final.md 中历史 Finding
- 明确解释旧字段的文档

结果:

- CLOSED / OPEN / PARTIAL

## 第二部分: Priority 全链路验证

### 枚举

只能存在:

- URGENT
- HIGH
- MEDIUM
- LOW

UI 文案:

- Urgent
- High
- Medium
- Low

不得存在未经定义的:

- NORMAL
- CRITICAL
- P0/P1/P2/P3
- NONE

### 默认值

确认:

- 新 Issue 未指定 priority -> MEDIUM
- DB default / Service default / Validator / UI default 不冲突

### 权限

确认:

ADMIN:

- 可查看
- 创建时可设置
- 可修改

MEMBER:

- 可查看
- 创建时可设置
- 可修改所属 Project 内 Issue

VIEWER:

- 可查看
- 可 filter / sort
- 不可修改
- 后端写接口返回 FORBIDDEN
- 前端无修改入口

### 乐观锁

Update Priority 必须使用:

`expectedUpdatedAt`

验证:

- 正确版本成功
- stale version -> CONFLICT
- stale request 不覆盖最新 priority
- CONFLICT 不产生虚假 AuditLog

### Audit / Activity

确认:

- priority 变化生成 `ISSUE_PRIORITY_CHANGED` 或项目约定等价 action
- metadata 有 from / to
- Activity UI 正确展示
- same-value update 不产生虚假变更事件

### Filter

验证:

- priority=URGENT 仅返回 Urgent
- 与 project / state / assignee 可组合
- URL Query 可恢复

### Sort

业务顺序必须是:

DESC:

URGENT → HIGH → MEDIUM → LOW

ASC:

LOW → MEDIUM → HIGH → URGENT

确认:

- 不使用字典序
- 同 priority 下 secondary sort 稳定

### Saved View

验证:

- priority filter 可保存
- priority sort 可保存
- reopen Saved View 后恢复

### Preset View

验证:

- Preset View 与 priority filter 能组合
- 不互相错误覆盖 query

## 第三部分: Batch 乐观锁回归

重点运行 Task 042 新增测试。

至少确认:

- 第一条 CONFLICT
- 中间条 CONFLICT
- 最后一条 CONFLICT
- 整体 rollback
- AuditLog rollback
- Notification rollback
- MEMBER permission 不回归
- VIEWER 仍禁止
- ADMIN 也受 optimistic locking 保护

特别检查:

不存在任何旧调用仍只发送:

```ts
issueIds: string[]
```

而绕过 expectedUpdatedAt。

## 第四部分: 核心模型残留扫描

### User

最终:

```ts
{
  id
  email
  name
  role
  createdAt
  updatedAt
}
```

搜索:

- displayName
- legacy role naming

### Issue State

仅:

- OPEN
- CLOSED

搜索业务代码是否残留:

- IN_PROGRESS
- RESOLVED
- DONE

### closeReason

仅:

- COMPLETED
- NOT_PLANNED
- DUPLICATE

搜索:

`OTHER`

历史 migration / negative test 可以存在。

当前业务模型不得接受 OTHER。

### Priority

仅:

- URGENT
- HIGH
- MEDIUM
- LOW

检查 DB / TypeScript / Zod / Service / API / UI / tests 是否一致。

## 第五部分: Specs 一致性

### requirements.md

确认:

- User model 正确
- RBAC 正确
- Issue state 正确
- closeReason 正确
- priority 正确
- createdById 正确
- Notification 正式定义
- Saved View 正式定义
- Preset View 正式定义
- Dashboard 正式定义
- Scope 与当前真实能力一致

### architecture.md

确认:

- 与当前 DB / Service / API / UI 一致
- Batch optimistic locking 描述正确
- Priority 数据流完整
- 不存在已过时架构说明

### roadmap.md

确认:

- 无错误“当前阶段”
- 不把已完成能力写成未来任务
- 不新增无必要 Phase
- 当前定位为实际使用 / Bug Fix / 按需迭代

### progress.md

确认:

- Task 042 / 043 已记录
- F-001/F-002/F-003/F-004/F-005/F-008 已关闭
- F-006/F-007 仅作为非阻塞观察项
- 当前状态真实

## 第六部分: Quality Gates

必须执行现有项目支持的:

### Typecheck

结果必须记录:

- PASS / FAIL
- 实际执行命令

### Lint

结果必须记录:

- PASS / FAIL
- 实际执行命令

### Unit Tests

执行全量。

记录:

- suites
- tests
- passed
- failed
- skipped

### Integration Tests

若项目已有独立 integration test command:

执行并记录。

若当前测试体系未区分 unit / integration:

明确说明实际测试组织方式。

### Build

如果项目现有 CI / scripts 将 build 作为质量门:

执行 build。

如果没有:

不得为了 Task 044 临时创建 build 流程。

### E2E

明确:

`NOT RUN — out of project scope`

本任务不得执行 E2E。

## 第七部分: 最终报告

只允许新增:

`specs/final-verification.md`

除该文件外，不允许修改其他文件。

报告结构:

```md
# Final Verification

## 1. Executive Summary

Final Verdict: READY / READY_WITH_OBSERVATIONS / NOT_READY

Quality Gates:
- Typecheck:
- Lint:
- Tests:
- Build:

Task 041 Findings:
- F-001:
- F-002:
- F-003:
- F-004:
- F-005:
- F-008:

Remaining observations:
- F-006
- F-007

## 2. Finding Closure

| Finding | Expected Fix | Evidence | Result |
| ... |

## 3. Priority Verification

...

## 4. Batch Optimistic Locking Verification

...

## 5. Model Consistency

...

## 6. Specs Consistency

...

## 7. Quality Gate Results

...

## 8. Remaining Observations

...

## 9. Final Verdict

...
```

Evidence 必须尽量提供:

- 文件路径
- Route / function / class 名
- 测试名称
- 必要时行号

不得仅写“已确认”。

## Final Verdict

只能使用以下结果:

### READY

条件:

- F-001/F-002/F-003/F-004/F-005/F-008 全部 CLOSED
- priority 全链路通过
- batch optimistic locking 通过
- 无权限 / 数据隔离问题
- typecheck PASS
- lint PASS
- 全量 tests PASS
- specs 一致
- 无新的 HIGH / CRITICAL 问题

### READY_WITH_OBSERVATIONS

条件:

- 所有阻塞 Finding 已关闭
- 核心质量门全部通过
- 仅存在类似 F-006 / F-007 的非阻塞 LOW observation
- 不影响实际使用

### NOT_READY

任一条件成立:

- F-003 未真正关闭
- Priority 核心链路不完整
- RBAC / 数据隔离存在问题
- typecheck / lint / tests 有关键失败
- specs 与实现仍存在阻塞级漂移
- 出现新的 HIGH / CRITICAL 问题

## 发现新问题时

本任务禁止修复。

新问题必须记录:

| ID | Type | Severity | Description | Evidence |
|---|---|---|---|---|

Severity:

- CRITICAL
- HIGH
- MEDIUM
- LOW

如果最终为 NOT_READY:

在报告中提出建议后续 Task，但不创建 Task 文件。

如果 READY / READY_WITH_OBSERVATIONS:

不再建议继续创建功能任务。

## 完成与交付标准

前置:

修改前先输出验证计划，用户确认后再执行。

本任务本身为只读验证，因此确认后只能新增最终验证报告。

必须交付:

- [ ] 读取 Task 041 审计基线
- [ ] 验证 F-001
- [ ] 验证 F-002
- [ ] 验证 F-003
- [ ] 验证 F-004
- [ ] 验证 F-005
- [ ] 验证 F-008
- [ ] Priority DB / Migration 验证
- [ ] Priority RBAC 验证
- [ ] Priority optimistic locking 验证
- [ ] Priority Audit / Activity 验证
- [ ] Priority filter / sort 验证
- [ ] Priority Saved View / Preset View 验证
- [ ] Batch optimistic locking 回归
- [ ] User 模型残留扫描
- [ ] Issue State 残留扫描
- [ ] closeReason 残留扫描
- [ ] Priority 枚举残留扫描
- [ ] Requirements 一致性
- [ ] Architecture 一致性
- [ ] Roadmap 一致性
- [ ] Progress 一致性
- [ ] typecheck
- [ ] lint
- [ ] 全量 unit / integration tests
- [ ] build（若现有质量门要求）
- [ ] E2E 明确记为 NOT RUN
- [ ] 只新增 `specs/final-verification.md`
- [ ] Final Verdict

完成条件:

- [ ] 验证过程中未修改业务代码
- [ ] 未自动修复任何问题
- [ ] 所有结论都有证据
- [ ] Quality Gate 结果真实记录
- [ ] Final Verdict 可用于正式结束当前开发阶段

## 后续动作

若结果为:

### READY

项目正式进入:

- 实际使用
- Bug Fix
- 按需迭代

停止按既定 Roadmap 继续创建功能 Task。

### READY_WITH_OBSERVATIONS

同样进入实际使用。

保留非阻塞 observation，不主动制造新 Task。

只有实际使用证明 observation 产生真实成本时，再建立针对性任务。

### NOT_READY

根据报告中的 HIGH / CRITICAL / 阻塞 MEDIUM Finding 创建后续修复 Task。

不得把所有问题混入一个大任务。
