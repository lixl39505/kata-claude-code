# task-041-final-requirements-implementation-ui-audit.md

## 目标

执行一次最终的 Requirements → Architecture → Implementation → UI → Tests 可追踪性审计。

本任务是**只读审计任务**。

核心目标:

- 判断 `specs/requirements.md` 中每一条业务需求是否已经被完整实现
- 判断 Requirements 与 Architecture 是否一致
- 判断 Architecture 与实际后端实现是否一致
- 判断所有用户可操作的后端能力是否具有可达 UI
- 判断 ADMIN / MEMBER / VIEWER 权限在后端与前端是否一致
- 判断核心领域模型是否存在旧定义残留
- 判断测试是否覆盖关键业务规则
- 判断 roadmap / progress 是否与实际完成状态一致
- 识别实现中存在但 Requirements 未定义的功能
- 输出最终审计报告 `specs/audit-final.md`

明确禁止:

- 不修改业务代码
- 不修改数据库
- 不修改 migration
- 不修改测试
- 不修改 UI
- 不修改 Requirements
- 不修改 Architecture
- 不修改 Roadmap
- 不修改 Progress
- 不允许发现问题后顺手修复
- 不允许为了让审计通过而改变任何被审计对象

本任务只允许读取项目并生成审计报告。

## 审计原则

### Source of Truth

`specs/requirements.md` 是业务需求 Source of Truth。

审计关系:

Requirements
→ Architecture
→ Backend Implementation
→ Frontend UI
→ Tests
→ Progress

`roadmap.md` 用于描述阶段计划。

`progress.md` 用于描述实际完成状态。

不得使用 roadmap / progress 反向覆盖 Requirements。

### 原子需求

必须将 Requirements 拆分为可独立验证的原子需求。

错误示例:

- Admin 可以创建、编辑、关闭 Issue

正确拆分:

- Admin 可以创建 Issue
- Admin 可以编辑 Issue
- Admin 可以关闭 Issue

每条原子需求必须分配稳定审计 ID。

建议格式:

- AUTH-001
- USER-001
- RBAC-001
- PROJECT-001
- ISSUE-001
- COMMENT-001
- NOTIFICATION-001
- AUDIT-001
- PRODUCTIVITY-001
- DASHBOARD-001

## 审计范围

必须读取:

- `specs/requirements.md`
- `specs/architecture.md`
- `specs/roadmap.md`
- `specs/progress.md`

必须检查:

- DB schema
- migrations
- domain types
- validators
- services
- permission checks
- transactions
- audit logging
- API routes
- frontend API clients
- pages
- components
- navigation
- frontend permission visibility
- unit / integration tests

重点模块:

- Auth
- User
- RBAC
- Project
- Project Member
- Issue
- Issue State
- Assignee
- Comment
- Mention
- Notification
- AuditLog / Activity
- Batch Action
- Preset View
- Saved View
- Dashboard

## 第一阶段: Requirements 原子化

读取 `specs/requirements.md`。

将所有需求拆成原子需求，并建立 Requirement Traceability Matrix。

每条需求至少记录:

| 字段 | 含义 |
|---|---|
| ID | 稳定审计编号 |
| Requirement | 原始需求含义 |
| Architecture | 是否有对应设计 |
| Backend | 是否有真实实现 |
| UI | 是否存在可达 UI |
| Tests | 是否有测试 |
| Status | COMPLETE / PARTIAL / MISSING |

要求:

- 不得因为 Task 标记 completed 就认为需求完成
- 不得因为 Architecture 写了某能力就认为代码已经实现
- 不得因为 API 存在就认为 UI 已实现
- 必须检查真实代码

## 第二阶段: Requirements → Architecture

逐条检查 Requirement 是否有 Architecture 支撑。

重点检查:

- Entity / Domain Model
- Service responsibility
- API
- Validator
- Permission
- Transaction
- Audit
- Error model
- Concurrency

缺失时标记:

`ARCHITECTURE_GAP`

示例:

Requirement:

- VIEWER 不允许发表评论

若 Architecture 未定义 Comment 写权限:

- ARCHITECTURE_GAP

## 第三阶段: Architecture → Backend

对每项后端能力追踪真实调用链。

写操作至少检查:

API
→ Validator
→ Service
→ Permission
→ Repository / DB
→ Transaction
→ AuditLog

读取操作至少检查:

API
→ Validator
→ Service
→ Permission / data scope
→ Repository / DB

重点确认:

- 权限判断必须存在于 Service 层
- API 层不得成为唯一权限边界
- VIEWER 写接口必须真正返回 FORBIDDEN
- MEMBER Project 数据访问必须受 membership 限制
- ADMIN 跨 Project 能力必须与 Requirements 一致
- 写操作事务边界与 Architecture 一致
- 并发写操作使用既定乐观锁机制

缺失时按情况标记:

- BACKEND_GAP
- PERMISSION_GAP
- TRANSACTION_GAP
- AUDIT_GAP
- CONCURRENCY_GAP
- VALIDATION_GAP

## 第四阶段: Backend → UI

所有面向用户的业务能力都必须检查是否具有 UI 闭环。

检查链路:

Backend capability
→ Page
→ Visible Action
→ Interaction
→ API Client
→ Success State
→ Error State

重点检查:

### Auth

- 登录
- 退出
- 当前用户

### Project

- 列表
- 创建
- 详情
- 归档
- 成员查看
- 成员添加
- 成员移除

### Issue

- 列表
- 创建
- 详情
- title 编辑
- description 编辑
- OPEN / CLOSED
- closeReason
- assignee
- 筛选
- 排序
- 批量操作

### Comment

- 查看
- 创建
- 删除

### Collaboration

- mention
- notification
- unread count
- notification read
- Issue Activity

### Productivity

- Preset View
- Saved View
- Dashboard

缺失时标记:

`UI_GAP`

UI 完整标准:

- 页面可达
- 操作入口可达
- 权限展示正确
- 请求真实 API
- loading 正确
- success 正确
- validation / forbidden / conflict / internal error 有合理反馈

## 第五阶段: RBAC 矩阵审计

建立独立 RBAC Matrix。

至少覆盖:

| Capability | ADMIN | MEMBER | VIEWER |
|---|---|---|---|
| 查看 Project | | | |
| 创建 Project | | | |
| 归档 Project | | | |
| 管理 Project Member | | | |
| 查看 Issue | | | |
| 创建 Issue | | | |
| 编辑 Issue | | | |
| 修改 Issue State | | | |
| 修改 Assignee | | | |
| 创建 Comment | | | |
| 删除 Comment | | | |
| 查看 Activity | | | |
| Batch Write | | | |
| Saved View | | | |
| Dashboard | | | |

每个格子必须分别检查:

1. Requirements 期望
2. Backend enforcement
3. Frontend visibility

不得只检查前端。

例如:

VIEWER 创建 Comment:

- Requirements: DENY
- Backend: POST comment → FORBIDDEN
- Frontend: comment form 不可用

三者一致才算 PASS。

## 第六阶段: 核心模型一致性审计

### User

最终模型必须统一为:

{
  id: string,
  email: string,
  name: string,
  role: "ADMIN" | "MEMBER" | "VIEWER",
  createdAt: string,
  updatedAt: string
}

检查:

- DB
- migration
- domain type
- Auth
- Service
- API
- frontend API client
- CurrentUser
- UI
- tests
- Requirements
- Architecture

全项目搜索旧字段:

`displayName`

要求:

- 业务代码中不得继续依赖旧 User 字段
- 若存在兼容性代码，必须记录具体位置和原因

### Issue State

最终:

- OPEN
- CLOSED

检查是否残留:

- IN_PROGRESS
- RESOLVED
- DONE

若存在业务代码残留，必须记录。

### closeReason

最终仅允许:

- COMPLETED
- NOT_PLANNED
- DUPLICATE

全项目搜索:

`OTHER`

检查:

- DB constraint
- migrations
- TypeScript
- Zod
- Services
- API
- frontend
- tests
- fixtures
- Requirements
- Architecture

业务模型中不得继续接受 OTHER。

历史 migration 中若必须保留旧字符串用于数据迁移，应区分:

- 合理历史记录
- 当前业务残留

不得简单以字符串出现次数判断失败。

## 第七阶段: Tests 覆盖审计

对每条核心 Requirement 检查测试。

重点必须覆盖:

- Auth
- ADMIN 权限
- MEMBER 权限
- VIEWER 只读
- Project membership 数据隔离
- Issue 创建
- Issue 编辑
- Issue State
- closeReason
- assignee
- Comment 创建 / 删除
- mention
- Notification
- AuditLog
- Batch Action
- Saved View
- Dashboard
- optimistic locking
- transaction rollback

测试存在不代表测试有效。

必须确认:

- 测试断言真实业务结果
- 权限测试包含 allow 与 deny
- 不只测试 HTTP status，而忽略数据边界
- 不使用与真实实现脱节的大量 mock 伪造通过

缺失时标记:

`TEST_GAP`

## 第八阶段: 反向审计

执行:

Implementation / UI → Requirements

目标:

识别已经实现但 Requirements 未定义的功能。

标记:

`UNSPECIFIED_FEATURE`

必须记录:

- 功能名称
- Backend 位置
- UI 位置
- Architecture 是否定义
- 是否可能是合理基础设施
- 是否属于真正业务能力

不要把纯技术基础设施误判为业务需求。

例如:

- error helper
- DB utility
- shared UI component

通常不属于 UNSPECIFIED_FEATURE。

真正需要关注的是用户可感知的额外业务能力。

## 第九阶段: Roadmap / Progress 一致性

### roadmap.md

检查:

- 是否仍存在明显过期的“当前阶段”
- Phase 状态是否与实际实现一致
- 是否把未完成能力标记为完成
- 是否存在已经完成但 Roadmap 仍描述为未来能力的情况

### progress.md

检查:

- 当前阶段是否真实
- Task completed 是否与代码一致
- 是否仍保留已经解决的风险 / 待决问题
- 是否遗漏实际存在的 gap
- 是否可以从 progress 判断当前项目是否达到 Requirements 范围内可用状态

标记:

`DOCUMENTATION_DRIFT`

## 第十阶段: 可达性审计

不能只确认组件存在。

必须确认用户能够从正常产品导航到达功能。

检查:

App Shell
→ Project
→ Issue
→ Comment / Activity

以及:

- Notifications
- Dashboard
- Saved Views
- User / role management（若 Requirements 要求可操作 UI）

检查是否存在:

- 页面实现但没有导航入口
- 按钮存在但永远不可见
- 路由存在但无法正常进入
- 页面依赖手工输入 URL
- 操作完成后进入死路

标记:

`NAVIGATION_GAP`

## 审计结果分类

统一使用以下分类:

- COMPLETE
- PARTIAL
- MISSING

问题类型:

- ARCHITECTURE_GAP
- BACKEND_GAP
- UI_GAP
- TEST_GAP
- PERMISSION_GAP
- TRANSACTION_GAP
- AUDIT_GAP
- CONCURRENCY_GAP
- VALIDATION_GAP
- NAVIGATION_GAP
- DOCUMENTATION_DRIFT
- MODEL_DRIFT
- UNSPECIFIED_FEATURE

严重程度:

### CRITICAL

- 权限绕过
- 数据越权
- 核心数据损坏
- Requirements 核心流程无法完成

### HIGH

- Requirements 核心能力缺失
- Backend 有能力但没有可达 UI
- 关键事务 / 并发规则缺失

### MEDIUM

- 测试缺口
- 次要 UI 状态缺失
- 文档与实现明显漂移

### LOW

- 命名不一致
- 非关键文档过期
- 轻微体验问题

## 输出文件

只允许新增:

`specs/audit-final.md`

不得修改其他文件。

报告必须包含:

# Final Requirements → Implementation → UI Audit

## 1. Executive Summary

至少给出:

- Requirements 总数
- COMPLETE 数
- PARTIAL 数
- MISSING 数
- Backend Coverage
- UI Coverage
- Test Coverage
- RBAC Coverage
- Critical / High / Medium / Low 问题数量
- Final Verdict

Coverage 计算方式必须在报告中说明。

## 2. Requirement Traceability Matrix

格式:

| ID | Requirement | Architecture | Backend | UI | Tests | Status |
|---|---|---|---|---|---|---|

每一条 Requirements 原子需求必须出现。

## 3. RBAC Matrix

格式:

| Capability | Role | Requirement | Backend | UI | Result |
|---|---|---|---|---|---|

ADMIN / MEMBER / VIEWER 分别验证。

## 4. Core Model Consistency

至少包含:

- User
- Issue State
- closeReason

记录:

- Expected
- Actual
- Residual references
- Result

## 5. Architecture Gaps

列出所有 ARCHITECTURE_GAP。

## 6. Backend Gaps

列出:

- BACKEND_GAP
- VALIDATION_GAP
- TRANSACTION_GAP
- AUDIT_GAP
- CONCURRENCY_GAP

## 7. Permission Gaps

单独列出所有权限问题。

权限问题不得混入普通 UI 问题。

## 8. UI / Navigation Gaps

列出:

- UI_GAP
- NAVIGATION_GAP

每项注明:

- Requirement ID
- Backend capability
- Missing UI
- Severity

## 9. Test Gaps

列出所有 TEST_GAP。

## 10. Documentation Drift

比较:

- requirements.md
- architecture.md
- roadmap.md
- progress.md
- actual implementation

## 11. Unspecified Features

列出真正的用户可感知额外业务能力。

若没有:

明确写 `None found`。

## 12. Findings

统一表格:

| Finding ID | Requirement ID | Type | Severity | Description | Evidence |
|---|---|---|---|---|---|

Finding ID:

- F-001
- F-002
- ...

Evidence 必须尽量包含:

- 文件路径
- 类 / 函数 / Route 名称
- 必要时行号

不得只写模糊描述。

## 13. Recommended Follow-up Tasks

只提出任务建议，不执行。

规则:

- CRITICAL / HIGH 优先
- 同一根因尽量合并
- 不把无关问题塞进同一任务
- 不因为 LOW 问题制造大量无价值 Task

示例:

- Task 042: Fix Viewer write-permission bypass
- Task 043: Complete missing UI actions

实际编号仅为建议，不创建任务文件。

## 14. Final Verdict

只能使用:

### PASS

条件:

- 无 CRITICAL
- 无 HIGH
- Requirements 核心能力全部 COMPLETE
- RBAC 无权限漏洞
- Backend / UI 核心链路完整

### PASS_WITH_GAPS

条件:

- 无 CRITICAL
- 可以正常完成 Requirements 核心业务流程
- 仍存在 MEDIUM / LOW 或少量非阻塞 HIGH gap

### FAIL

条件:

- 存在 CRITICAL
- 存在权限 / 数据隔离漏洞
- 核心 Requirements 无法完成
- 大量 Backend / UI 缺失

必须说明判定原因。

## 执行约束

### 只读

除 `specs/audit-final.md` 外:

- 禁止修改任何文件
- 禁止格式化代码
- 禁止自动修复 lint
- 禁止 migration
- 禁止安装 / 升级依赖
- 禁止生成业务代码

### 测试

允许执行:

- 已有 unit tests
- 已有 integration tests
- typecheck
- lint
- build

不进行 E2E 测试。

不得为了通过测试修改代码。

若测试失败:

- 记录失败
- 分析与 Requirement 的关系
- 写入 audit-final.md

### 证据优先级

审计结论优先依据:

1. 实际代码
2. 实际测试结果
3. DB schema / migration
4. architecture.md
5. progress.md / roadmap.md

但业务期望始终以 `requirements.md` 为准。

当 Requirements 与 Implementation 冲突:

- 不自行判断 Implementation 更合理
- 标记 drift / gap
- 在报告中描述冲突

## 完成与交付标准

必须交付:

- [ ] 完整读取四份 specs
- [ ] Requirements 原子化
- [ ] Requirement Traceability Matrix
- [ ] Architecture 对照
- [ ] Backend 实现对照
- [ ] UI 覆盖对照
- [ ] RBAC Matrix
- [ ] User 模型一致性扫描
- [ ] Issue State 残留扫描
- [ ] closeReason 残留扫描
- [ ] Tests 覆盖审计
- [ ] 反向 UNSPECIFIED_FEATURE 审计
- [ ] Roadmap / Progress 漂移审计
- [ ] UI 可达性审计
- [ ] Findings 严重程度分类
- [ ] Final Verdict
- [ ] 仅新增 `specs/audit-final.md`

完成条件:

- [ ] 审计过程未修改被审计实现
- [ ] 每条 Requirement 都有明确状态
- [ ] 每个 Finding 都有证据
- [ ] RBAC 后端与 UI 分别验证
- [ ] 不以 Task completed 状态代替代码验证
- [ ] 不隐藏测试失败
- [ ] 不自动修复发现的问题
- [ ] 最终报告足以用于决定是否继续创建修复 Task

## 后续动作

本任务完成后停止继续开发。

将 `specs/audit-final.md` 交给用户审阅。

由用户根据审计结果决定:

- PASS:
  - 结束当前功能开发阶段
  - 进入实际使用 / Bug Fix / 按需迭代

- PASS_WITH_GAPS:
  - 根据 Findings 决定是否创建 Task 042

- FAIL:
  - 根据 CRITICAL / HIGH Findings 拆分后续修复任务

不得在 Task 041 内自行开始修复。
