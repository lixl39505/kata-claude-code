# Final Requirements → Implementation → UI Audit

- 审计任务: task-041-final-requirements-implementation-ui-audit
- 审计日期: 2026-08-27
- 审计方式: 只读审计（除本文件外未修改任何被审计对象）
- 证据基准: 实际代码 > 实际测试结果 > DB schema/migration > architecture.md > progress/roadmap

---

## 1. Executive Summary

| 指标 | 数值 |
|---|---|
| 原子需求总数 | 38 |
| COMPLETE | 37 |
| PARTIAL | 1 |
| MISSING | 0 |
| Backend Coverage | 97.4%（37/38） |
| UI Coverage | 100%（31/31 项用户可操作需求；7 项非可操作需求记 N/A） |
| Test Coverage | 94.7%（36/38；2 项仅间接覆盖） |
| RBAC Coverage | 100%（45/45 矩阵格一致） |
| CRITICAL | 0 |
| HIGH | 1 |
| MEDIUM | 1 |
| LOW | 6 |

**Coverage 计算方式**：
- Backend Coverage = 矩阵中 Backend 列为 ✓ 的需求数 / 总数（✗ 即缺失；本审计无纯后端缺失，唯一 ✗ 为 ISSUE-011 priority 字段）
- UI Coverage = 分母仅计入"用户可操作"需求（模型/约束类需求 UI 列记 N/A 不计入分母）
- Test Coverage = Tests 列为 ✓ 的需求数 / 总数；"~"（间接覆盖，经 Service/Validator 层测试而非专属用例）按 0.5 计入说明但不计入 ✓ 数，此处分母计总数、✗/~ 均从 ✓ 数中扣除
- RBAC Coverage = RBAC Matrix 中三方（Requirements/Backend/UI）一致的格子数 / 45

**Final Verdict: PASS_WITH_GAPS**

判定原因：无 CRITICAL；Requirements 六步验收流程可完整走通；RBAC 三角色在后端 enforcement 与前端 visibility 完全一致，未发现权限绕过或数据越权；存在 1 项非阻塞 HIGH（批量操作绕过乐观锁）与 1 项 MEDIUM（requirements 声明的 Issue priority 字段未实现），均为局部问题，不影响核心业务流程。

---

## 2. Requirement Traceability Matrix

图例：✓ = 存在/通过；✗ = 缺失；~ = 间接/部分；N/A = 非用户可操作需求

| ID | Requirement | Architecture | Backend | UI | Tests | Status |
|---|---|---|---|---|---|---|
| AUTH-001 | 用户可登录（登录页 + session） | ✓ | ✓ login service + /api/auth/login | ✓ /login + LoginForm | ✓ services/auth + LoginForm/AuthProvider 组件测试 | COMPLETE |
| AUTH-002 | 所有写操作必须登录（401） | ✓ | ✓ requireAuthenticatedUser 覆盖全部写服务 | N/A（由 API 兜底） | ✓ services 各测试 + api-handler 401 映射 | COMPLETE |
| USER-001 | User 模型统一 id/email/name/role/createdAt/updatedAt | ✓ | ✓ lib/db/users.ts User + services/auth.ts User | ✓ AppShell 展示 | ✓ users.test / auth.test / UserAdmin.test | COMPLETE |
| USER-002 | role 非空、仅 ADMIN/MEMBER/VIEWER | ✓ | ✓ DB NOT NULL + userRoleSchema + Service 校验 | ✓ 角色下拉仅三项 | ✓ validators/users.test + rbac-migrations.test | COMPLETE |
| USER-003 | 全栈统一 name，不使用 displayName | ✓ | ✓ 业务代码 0 残留（grep 证据见 §4） | ✓ | ✓（2 处测试夹具 cosmetics 残留，见 F-008） | COMPLETE |
| USER-004 | /api/auth/me 与 /api/users 返回统一模型、不含 passwordHash/session | ✓ | ✓ toPublicUser / listUsersForCurrentUser 剥离 | ✓ | ✓ services/users.test "never leaks password hashes" | COMPLETE |
| USER-005 | 注册不接受 role；首用户 ADMIN、其余 MEMBER | ✓ | ✓ register() 按 countUsers 引导，registerSchema 无 role | N/A | ✓ auth.test 首用户 ADMIN 用例 | COMPLETE |
| USER-006 | 角色仅 ADMIN 可改；至少保留一名 ADMIN | ✓ | ✓ updateUserRoleForCurrentUser（requireAdmin + countUsersByRole 保护） | ✓ /admin/users | ✓ services/users.test 5 个角色管理用例 | COMPLETE |
| RBAC-001 | ADMIN 能力集（管理用户/创建归档 Project/跨项目查看/编辑任意 Issue/删任意评论/管理成员/批量/统计视图通知） | ✓ | ✓ 见 §3 RBAC Matrix | ✓ | ✓ project/issue/comment/users 服务测试 | COMPLETE |
| RBAC-002 | MEMBER 能力集 + 不可 Admin 专属 | ✓ | ✓ | ✓ | ✓（含"MEMBER 即使 Owner 也不能归档/管成员"deny 用例） | COMPLETE |
| RBAC-003 | VIEWER 只读 + 个人能力（Notification 已读、Saved View 保存/删除） | ✓ | ✓ | ✓ | ✓ issue/comment/batch/组件 VIEWER 用例 | COMPLETE |
| RBAC-004 | VIEWER 九类写操作禁止 | ✓ | ✓ requireWriteAccess / requireAdmin 拒绝 | ✓ 全部写入口隐藏 | ✓ | COMPLETE |
| RBAC-005 | role × membership 同时生效（ADMIN 跨项目；MEMBER/VIEWER 受限） | ✓ | ✓ permissions.ts canAccessProject/readableProjectIds | ✓ | ✓ permissions.test + issue/project 服务测试 | COMPLETE |
| PROJECT-001 | Project 实体 name/description/archived | ✓ | ✓ lib/db/projects.ts（另含 id/key/ownerId 超集字段） | N/A | ✓ db/projects.test | COMPLETE |
| PROJECT-002 | Admin 创建 Project | ✓ | ✓ createProject → requireAdmin | ✓ ProjectList(ADMIN) → CreateProjectForm | ✓ project.test ADMIN/MEMBER/VIEWER 三用例 | COMPLETE |
| PROJECT-003 | Admin 归档任意 Project | ✓ | ✓ archiveProjectForCurrentUser（幂等 + 审计） | ✓ ProjectDetail 归档按钮（ADMIN） | ✓ project.test + archive.test + ProjectDetail.test | COMPLETE |
| PROJECT-004 | ADMIN 查看所有 / MEMBER・VIEWER 查看所属 | ✓ | ✓ listProjectsForCurrentUser + getProjectByIdForCurrentUser | ✓ | ✓ project.test admin 全量用例 | COMPLETE |
| MEMBER-001 | 仅 ADMIN 添加/移除 Project 成员 | ✓ | ✓ addProjectMember/removeProjectMember → requireAdmin | ✓ ProjectMembers（canManage=ADMIN） | ✓ project-members.test + members api test | COMPLETE |
| MEMBER-002 | 不可移除最后一名 Owner | ✓ | ✓ countProjectOwners 保护 | ✓ 前端隐藏最后 Owner 移除按钮 | ✓ 服务 + 组件测试 | COMPLETE |
| MEMBER-003 | 有未关闭 Issue 的成员不可移除 | ✓ | ✓ findUnclosedIssuesByAssigneeInProject | ✓ 后端错误显式展示 | ✓ services + ProjectMembers.test | COMPLETE |
| ISSUE-001 | Issue 实体 title/description/state/closeReason/assignee/project | ✓ | ✓ lib/db/issues.ts Issue | N/A | ✓ db 层测试 | COMPLETE |
| ISSUE-002 | Member/Admin 可创建（MEMBER 限所属 Project） | ✓ | ✓ createIssueInProject（requireWriteAccess + requireProjectAccess） | ✓ CreateIssueForm + 列表创建入口 | ✓ issue.test RBAC 用例（ADMIN 非成员可建/MEMBER 非成员拒） | COMPLETE |
| ISSUE-003 | 创建者或 Admin 可编辑 title/description | ✓ | ✓ updateIssue（creator-or-admin） | ✓ IssueEditForm（权限显隐） | ✓ issue.test RBAC + IssueDetail 编辑测试 6 例 + api update.test | COMPLETE |
| ISSUE-004 | assignee 必须是 Project 成员 | ✓ | ✓ updateIssueAssignee + batch 校验 | ✓ 候选仅来自成员列表 | ✓ assignee 相关服务测试 | COMPLETE |
| ISSUE-005 | 状态权限：ADMIN 任意；MEMBER 仅自己负责 | ✓ | ✓ updateIssueState + batch 逐条校验 | ✓ 状态按钮按 canChangeIssueState 显隐 | ✓ issue.test RBAC + batch MEMBER 用例 | COMPLETE |
| ISSUE-006 | 状态转换仅 OPEN↔CLOSED | ✓ | ✓ validateStateTransition 状态机 | N/A | ✓ issue.test 转换矩阵用例 | COMPLETE |
| ISSUE-007 | OPEN→closeReason 空；CLOSED 必有；缺省 COMPLETED；重开清空 | ✓ | ✓ getCloseReasonForState + DB CHECK | ✓ CloseReason 表单 | ✓ issue.test + optimistic-locking.test | COMPLETE |
| ISSUE-008 | closeReason 仅三枚举；非法值 VALIDATION_ERROR | ✓ | ✓ Zod enum + DB CHECK + migration 010 | ✓ 仅三选项 | ✓ validators/issue.test OTHER 拒绝用例 | COMPLETE |
| ISSUE-009 | 按 project/state/assignee 过滤 | ✓ | ✓ listIssuesWithFilters + findIssuesWithFilters | ✓ IssueList 筛选区（URL query） | ✓ issue.test + list api test + IssueList.test | COMPLETE |
| ISSUE-010 | 批量操作：ADMIN 开放；MEMBER 逐条校验；VIEWER 禁止 | ✓ | ✓ batchUpdateIssues（requireWriteAccess + 逐条 assignee 校验） | ✓ IssueBatchBar（VIEWER 无选择框） | ✓ issue-batch.test 角色用例 | COMPLETE |
| ISSUE-011 | Issue 实体 priority 字段 | ✗（architecture 未定义该字段） | ✗（DB/Validator/API/UI 全链路不存在） | ✗ | ✗ | **PARTIAL**（见 F-001） |
| ISSUE-012 | Issue 实体 reporter 字段 | ✓（architecture 记 createdById） | ~ 实现为 createdById（语义等价映射） | ✓ UI 展示 "opened this issue" | ✓ | COMPLETE（命名漂移见 F-002） |
| COMMENT-001 | ADMIN 评论任意 Issue、删除任意评论 | ✓ | ✓ createCommentInIssue / deleteCommentFromIssue | ✓ 评论表单 + Delete 按钮 | ✓ issue-comment.test | COMPLETE |
| COMMENT-002 | MEMBER 评论所属 Project、删除自己的 | ✓ | ✓ author-or-admin 规则 | ✓ 权限显隐 | ✓ services + IssueDetail 删除测试 5 例 | COMPLETE |
| COMMENT-003 | VIEWER 评论只读 | ✓ | ✓ requireWriteAccess | ✓ 无任何评论写入口 | ✓ services + IssueDetail viewer 用例 | COMPLETE |
| AUDIT-001 | 九类关键行为写入审计（含角色变更/批量） | ✓ | ✓ 10 个 action 全部在 Service 事务内写入（grep 证据 §6） | N/A | ✓ issue-audit-logs + 各服务审计断言 | COMPLETE |
| AUDIT-002 | 审计可追溯（查询） | ✓ | ✓ getAuditLogsForIssue（分页） | ✓ IssueActivity 区块 | ✓ services + IssueActivity.test | COMPLETE |
| FLOW-001 | 六步验收流程可完成 | ✓ | ✓ 逐链路见 §4/§8 | ✓ 全程可达（§10） | ~ 无端到端测试（分步全覆盖） | COMPLETE |

---

## 3. RBAC Matrix

每格验证 Requirements 期望 → Backend enforcement → Frontend visibility，三方一致为 PASS。
Backend 证据集中在 `lib/services/permissions.ts`（requireAdmin / requireWriteAccess / requireProjectAccess / canAccessProject / readableProjectIds）与各 Service；Frontend 证据集中在 `lib/ui/permissions.ts` + 组件显隐逻辑。

| Capability | Role | Requirement | Backend | UI | Result |
|---|---|---|---|---|---|
| 查看 Project | ADMIN | 所有 Project | listProjects 全量 | 列表全量 | PASS |
| 查看 Project | MEMBER | 所属 Project | findProjectIdsByUserId 限定 | 列表 | PASS |
| 查看 Project | VIEWER | 所属 Project | 同上（只读） | 列表 | PASS |
| 创建 Project | ADMIN | 允许 | createProject→requireAdmin | New Project 入口（仅 ADMIN） | PASS |
| 创建 Project | MEMBER | 禁止 | FORBIDDEN | 入口隐藏（ProjectList/表单双重） | PASS |
| 创建 Project | VIEWER | 禁止 | FORBIDDEN | 入口隐藏 | PASS |
| 归档 Project | ADMIN | 任意 Project | requireAdmin（幂等+审计） | 归档按钮（仅 ADMIN） | PASS |
| 归档 Project | MEMBER | 禁止（含 Owner） | FORBIDDEN | 无按钮 | PASS |
| 归档 Project | VIEWER | 禁止 | FORBIDDEN | 无按钮 | PASS |
| 管理 Project Member | ADMIN | 允许 | add/remove→requireAdmin | ProjectMembers 管理控件 | PASS |
| 管理 Project Member | MEMBER | 禁止（含 Owner） | FORBIDDEN | 只读列表 | PASS |
| 管理 Project Member | VIEWER | 禁止 | FORBIDDEN | 只读列表 | PASS |
| 查看 Issue | ADMIN | 全部 | readableProjectIds→null | 全量列表/详情 | PASS |
| 查看 Issue | MEMBER | 所属 Project | membership 限定（指定不可访问项目返回空集） | 列表 | PASS |
| 查看 Issue | VIEWER | 所属 Project | 同上 | 只读详情 | PASS |
| 创建 Issue | ADMIN | 任意 Project | requireProjectAccess 放行 | 创建入口+表单 | PASS |
| 创建 Issue | MEMBER | 所属 Project | membership 校验 | 创建入口（成员） | PASS |
| 创建 Issue | VIEWER | 禁止 | requireWriteAccess→FORBIDDEN | 入口隐藏+表单只读态 | PASS |
| 编辑 Issue（title/desc） | ADMIN | 任意 | updateIssue creator-or-admin | Edit 按钮 | PASS |
| 编辑 Issue | MEMBER | 仅自己创建 | createdById 校验→FORBIDDEN | 入口仅创建者可见 | PASS |
| 编辑 Issue | VIEWER | 禁止 | FORBIDDEN | 无入口 | PASS |
| 修改 Issue State | ADMIN | 任意 | updateIssueState 放行 | Close/Reopen 按钮 | PASS |
| 修改 Issue State | MEMBER | 仅自己负责 | assigneeId 校验→FORBIDDEN | 按钮 assignee 显隐 | PASS |
| 修改 Issue State | VIEWER | 禁止 | FORBIDDEN | 无按钮 | PASS |
| 修改 Assignee | ADMIN | 任意 | updateIssueAssignee 放行 | 下拉可选 | PASS |
| 修改 Assignee | MEMBER | 所属 Project 内 | requireProjectAccess | 下拉（成员） | PASS |
| 修改 Assignee | VIEWER | 禁止 | FORBIDDEN | 纯文本展示 | PASS |
| 创建 Comment | ADMIN | 任意可访问 Issue | 放行 | 评论表单 | PASS |
| 创建 Comment | MEMBER | 所属 Project | requireProjectAccess | 评论表单（成员） | PASS |
| 创建 Comment | VIEWER | 禁止 | FORBIDDEN | 无表单 | PASS |
| 删除 Comment | ADMIN | 任意 | author-or-admin | Delete 按钮 | PASS |
| 删除 Comment | MEMBER | 仅自己的 | authorId 校验→FORBIDDEN | 仅自己评论有按钮 | PASS |
| 删除 Comment | VIEWER | 禁止 | FORBIDDEN | 无按钮 | PASS |
| 查看 Activity | ADMIN | 任意 | requireProjectAccess 放行 | Activity 区块 | PASS |
| 查看 Activity | MEMBER | 所属 Project | 同上 | Activity 区块 | PASS |
| 查看 Activity | VIEWER | 所属 Project | 同上（只读） | Activity 区块 | PASS |
| Batch Write | ADMIN | 允许 | 放行（事务） | IssueBatchBar | PASS |
| Batch Write | MEMBER | 逐条校验（状态=assignee） | 逐条 assignee 校验→FORBIDDEN | 批量选择（成员） | PASS |
| Batch Write | VIEWER | 禁止 | requireWriteAccess→FORBIDDEN | 无选择框 | PASS |
| Saved View | ADMIN/MEMBER/VIEWER | 个人能力（保存/删除/使用自己的） | userId 隔离（findSavedViewById + userId 比对） | IssueViewTabs（全角色） | PASS（3 格） |
| Dashboard | ADMIN/MEMBER/VIEWER | 只读统计 | 项目范围按可访问性 | DashboardView（全角色） | PASS（3 格） |

权限专项核查（未发现漏洞）：
- 全部 32 个 API 路由中,每个写路由的鉴权都在 Service 层完成（permissions.ts 被 issue/issue-comment/project/project-members/users 五个服务引用）,API 层无自拼权限规则
- notification 标记已读有属主校验（notification.ts:116-123 非 owner → FORBIDDEN）;saved view 使用/删除有属主校验（saved-view.ts:116,149）
- /api/users 对所有已登录用户可见（含 email）——requirements 未限制可见范围,判定为符合预期（单组织内部系统）,记录为观察项而非漏洞

---

## 4. Core Model Consistency

### User

| 项 | 结果 |
|---|---|
| Expected | { id, email, name, role: ADMIN/MEMBER/VIEWER, createdAt, updatedAt } |
| Actual（DB） | users 表: id/email/password_hash/name/role(NOT NULL DEFAULT 'MEMBER')/created_at/updated_at；schema.sql 保持 legacy 基线（与 008 archived 同一既定模式,由 migration 009 补列,architecture 已注明） |
| Actual（domain/service/API/前端） | lib/db/users.ts User / services/auth.ts User / toPublicUser / lib/api/auth.ts CurrentUser / lib/api/users.ts UserSummary 全部含 role + name |
| UI | AppShell 展示 name + 角色标签;UserAdmin 角色管理 |
| Residual references | 业务代码（lib/app/components）中 displayName = 0 处;仅测试文件残留 2 处 cosmetics（见 F-008）与文档中"已移除"的说明性引用 |
| Result | **PASS** |

### Issue State

| 项 | 结果 |
|---|---|
| Expected | OPEN / CLOSED 二态 |
| Actual | DB CHECK + validators/issue.ts enum + services 状态机 |
| Residual references | IN_PROGRESS/RESOLVED/DONE 仅出现在 2 个测试文件中作为**任意字符串载荷**（issue-audit-logs.test 造数据、api-handler.test 错误文案),无任何业务代码（schema/validator/service/UI）引用 |
| Result | **PASS**（测试载荷为通用透传验证,非业务残留） |

### closeReason

| 项 | 结果 |
|---|---|
| Expected | COMPLETED / NOT_PLANNED / DUPLICATE;OTHER 非法 |
| Actual | DB CHECK（三枚举）+ Zod enum + UI 三选项 + migration 010 历史清洗（已执行,dev DB 验证 0 行 OTHER） |
| Residual references | OTHER 出现位置分类:(1) migration 010 及其测试——合理历史迁移记录;(2) validators 测试断言 OTHER 被拒——合法负向用例;(3) projects.test 中 'OTHER' 为项目 key 字符串,与枚举无关;(4) 文档中"已移除"的说明。**无业务模型接受 OTHER** |
| Result | **PASS** |

---

## 5. Architecture Gaps

无 ARCHITECTURE_GAP。

例外记录：ISSUE-011（requirements 声明 Issue priority 字段）——architecture 同样未定义该字段,即该需求在 Architecture 与 Implementation 双缺失。已在矩阵标注,归类为 requirements↔实现漂移（F-001）,不重复计为独立 ARCHITECTURE_GAP。

---

## 6. Backend Gaps

- **BACKEND_GAP**: 仅 ISSUE-011 priority（见 F-001）。
- **VALIDATION_GAP**: 无。32 个路由全部经 Zod 校验（路径参数 + 查询参数 + 请求体）;8 个 validator 文件覆盖 auth/users/project/project-members/issue/issue-comment/notification/saved-view。
- **TRANSACTION_GAP**: 无。架构声明的事务覆盖清单（创建 Issue/状态/指派/编辑/评论增删/成员增删/角色变更/批量）全部在 executeInTransaction(Async) 内与审计/通知/mention 同事务（grep 证实 5 个服务使用事务;transaction-rollback.test 验证回滚语义）。
- **AUDIT_GAP**: 无。requirements 要求的 9 类行为对应 10 个 audit action 全部由 Service 层在事务内写入（grep 证据:lib/services/ 下 ISSUE_CREATED/ISSUE_STATUS_CHANGED/ISSUE_ASSIGNEE_CHANGED/ISSUE_TITLE_CHANGED/ISSUE_DESCRIPTION_CHANGED/ISSUE_COMMENT_DELETED/PROJECT_ARCHIVED/PROJECT_MEMBER_ADDED/PROJECT_MEMBER_REMOVED/USER_ROLE_CHANGED）。
- **CONCURRENCY_GAP**: **1 项（HIGH）**——批量操作绕过乐观锁,见 F-003。

---

## 7. Permission Gaps

无 PERMISSION_GAP。后端 enforcement 与前端 visibility 与 requirements 三方一致（§3 全部 PASS）。附加观察（非漏洞,不构成 gap）:
- /api/users 对全部已登录用户暴露 email/name 列表——requirements 明确其为成员候选与角色管理数据源且未限定可见范围,单组织模型下接受;若未来需要最小化信息暴露可另立需求。

---

## 8. UI / Navigation Gaps

无 UI_GAP、无 NAVIGATION_GAP。

可达性核查（App Shell → 各功能）:
- MainNav: Projects / Issues / Notifications / Dashboard / Users（仅 ADMIN）→ 五个区域全部可达
- Projects → 列表 → 详情（成员/归档）→ Project Issues → Issue 详情（编辑/状态/closeReason/assignee/评论/删除/Activity）
- /issues 列表 → 筛选/排序/分页/预设视图 Tabs/Saved View/批量操作 → 详情
- Notifications → 单条已读/批量已读/全部已读 → mention 锚点跳转 Issue 评论
- Dashboard → 统计卡片 → 跳转 Issue 列表（带筛选）
- /admin/users（ADMIN 导航入口）→ 角色修改 + 确认
- 登录: 根路径 → /login → 认证后 AuthGate 进入 (app)
- 无"实现了但无导航入口"的页面;无依赖手工 URL 的主流程;归档项目详情仍可进入（只读语义,归档确认框已明示不可从 UI 恢复）

---

## 9. Test Gaps

实际执行结果: **typecheck PASS · lint PASS · 84 套件 / 1115 测试全部通过**（审计期间执行,未修改任何代码）。

覆盖核查结论:
- 审计重点清单（Auth/三角色权限/membership 隔离/Issue CRUD/State/closeReason/assignee/Comment/mention/Notification/AuditLog/Batch/SavedView/Dashboard/乐观锁/事务回滚）全部存在测试,且权限测试包含 allow 与 deny 双向、断言业务结果而非仅 HTTP status
- FLOW-001 六步验收流程无端到端串联测试,但每步均有独立用例覆盖（记 "~",不计入缺失）

TEST_GAP（1 项,LOW）:
- **F-007** 32 个路由中 22 个无路由级 handler 测试（auth login/register/logout/me、notifications 全部、comments、state、assignee、saved-view CRUD、stats）。这些 handler 为"校验 + 调 Service + handleApiError"薄适配层,逻辑已由 Service/Validator/api-handler 测试覆盖;风险仅在参数解析与响应形状接线层面。

---

## 10. Documentation Drift

| 文档 | 一致性 | 说明 |
|---|---|---|
| requirements.md | 基本一致 | 漂移 2 处:F-001（priority 声明未实现）;F-005（Notification/SavedView/Dashboard 仅在角色列表中出现,功能章节无定义;范围限制"基础列表筛选"与已实现的效率型能力存在表述张力;预设视图完全未提及） |
| architecture.md | 一致 | 与实现逐项吻合（含 permissions 模块、迁移 009-011、编辑/删除 UI 约束、API 形状）;PATCH /api/issues/:id 响应契约与实现一致 |
| roadmap.md | 一致 | Phase 1–4 完成状态与实现吻合,无"未完成标完成"或反向情况 |
| progress.md | 一致 | 当前阶段（实际使用/Bug Fix/按需迭代）真实;已完成能力清单与代码对应;风险/待决问题无已解决项残留 |

无 DOCUMENTATION_DRIFT 级别以上的问题（F-005 为 LOW）。

---

## 11. Unspecified Features

反向审计（实现 → requirements）逐模块核查结果:

| 功能 | Backend | UI | requirements 是否定义 | 判定 |
|---|---|---|---|---|
| 预设视图（My/Open/Closed Issues） | /api/issues/views(+/:key) | IssueViewTabs | **未提及** | **UNSPECIFIED_FEATURE（LOW）**——用户可感知;可辩护为"筛选"的快捷形态,但 requirements 应明确收录或移除（F-004） |
| 批量操作 / Saved View / Dashboard / 通知 | 有 | 有 | 角色列表中点名（能力级）,功能章节无定义 | 非 UNSPECIFIED（已被 requirements 引用）;定义粒度不足记入 F-005 |
| 健康检查 /api/health | 有 | 无 | architecture 定义 | 技术基础设施,不计 |
| 注册 API（无注册 UI） | /api/auth/register | 无 | requirements 认证仅要求"可登录" | 非 UNSPECIFIED;无 UI 属观察项（F-006） |
| 错误映射 / form / ConfirmDialog / feedback / states 等共享层 | 有 | 有 | architecture 定义 | 技术基础设施,不计 |

除上述外: **None found**（无其他用户可感知的未定义业务能力;Issue 删除、评论编辑、多组织、OAuth 等明确不在范围且确实未实现）。

---

## 12. Findings

| Finding ID | Requirement ID | Type | Severity | Description | Evidence |
|---|---|---|---|---|---|
| F-001 | ISSUE-011 | MODEL_DRIFT / BACKEND_GAP | MEDIUM | requirements 将 priority 列为 Issue 实体字段,但全链路（DB 列/Validator/API/UI）均不存在;无任何功能需求使用它,属声明性漂移而非能力缺失 | specs/requirements.md:134;grep 全项目仅 specs/requirements.md:134 与 lib/api/issues.ts:7 注释（声明 priority 不属于契约）两处提及;lib/db/schema.sql issues 表无该列 |
| F-002 | ISSUE-012 | MODEL_DRIFT | LOW | requirements 实体字段名 reporter,实现为 createdById（API 同名）;语义完全等价（"谁创建/报告了 Issue"）,UI 文案 "opened this issue" 语义一致 | specs/requirements.md:135;lib/db/issues.ts（created_by_id）;lib/api/issues.ts Issue.createdById |
| F-003 | ISSUE-010 | CONCURRENCY_GAP | HIGH | 批量状态/指派更新不使用乐观锁:架构规定"所有更新操作（状态、指派、标题、描述）必须提供 expectedUpdatedAt",单条路径均执行,但 batchUpdateIssues 调 updateIssueDb 未传该参数且 batch schema 无此字段——并发场景下批量操作可能静默覆盖他人对 status/closeReason/assignee 的修改 | lib/services/issue.ts:690（batch 调用无 expected 参数）vs :253/:345/:452（单条均传入）;lib/db/issues.ts:83（expectedUpdatedAt 为可选参数,不传即跳过校验）;lib/validators/issue.ts:101-109（batchUpdateIssuesSchema 无 expectedUpdatedAt） |
| F-004 | （反向） | UNSPECIFIED_FEATURE | LOW | 预设视图（My/Open/Closed Issues）已实现后端 + UI,requirements 完全未提及 | app/api/issues/views/route.ts、app/api/issues/views/[key]/route.ts;components/issues/IssueViewTabs.tsx;specs/requirements.md 全文无"预设视图" |
| F-005 | RBAC-001..003 | DOCUMENTATION_DRIFT | LOW | requirements 功能章节缺少 Notification/Saved View/Dashboard 的功能级定义（仅在角色权限列表点名）;范围限制"基础列表筛选"的表述与已实现的效率型能力存在张力;预设视图未收录（联动 F-004） | specs/requirements.md 范围限制/功能 章节 vs specs/architecture.md 前端结构及各专项约束章节 |
| F-006 | AUTH-001 | （观察项） | LOW | 用户注册仅有 API 无 UI;ADMIN 用户管理页也不能创建用户。首个用户引导（ADMIN）依赖直接调用 API。requirements 仅要求"用户可登录",非违规;记录为产品化观察项 | app/api/auth/register/route.ts 存在;app 目录无 register 页面;components/admin/UserAdmin.tsx 无创建入口 |
| F-007 | （横切） | TEST_GAP | LOW | 22/32 路由无 handler 级测试（auth/notifications/comments/state/assignee/saved-view CRUD/stats）;逻辑已由 Service+Validator+handleApiError 测试覆盖,风险限于参数接线与响应形状 | __tests__/unit/api/ 仅 10 个测试文件（health/issues-list/issues-update/views×3/saved-view-issues/projects-archive/projects-members/users×2） |
| F-008 | USER-003 | MODEL_DRIFT（cosmetics） | LOW | 测试文件残留 displayName 措辞:projects API client 测试的成员夹具仍用 displayName 字段名（数据透传不影响断言）;IssueActivity 一处用例标题与 mentions 测试局部变量名 | __tests__/unit/lib/api/projects.test.ts:155,181;__tests__/unit/components/IssueActivity.test.tsx:138;__tests__/unit/lib/db/issue-comment-mentions.test.ts:353-354 |

严重程度分布: CRITICAL 0 · HIGH 1（F-003） · MEDIUM 1（F-001） · LOW 6（F-002, F-004, F-005, F-006, F-007, F-008）

---

## 13. Recommended Follow-up Tasks

仅建议,不执行;编号为建议值:

1. **Task 042（建议）: 批量操作乐观锁对齐**（对应 F-003, HIGH）
   - 为 batchUpdateIssues 设计并发保护（方案二选一: 请求携带每条 issue 的 expectedUpdatedAt 列表;或批量前重读并在事务内检测 updated_at 漂移返回 CONFLICT）
   - 范围: lib/validators/issue.ts、lib/services/issue.ts、lib/db/issues.ts、lib/api/issues.ts、IssueBatchBar CONFLICT 反馈、测试
2. **Task 043（建议）: Requirements 实体与功能定义收敛**（对应 F-001/F-002/F-004/F-005, 文档）
   - 决策 priority: 实现或从 requirements 实体删除
   - reporter → createdById 统一命名说明（或改 requirements 措辞为 createdById/报告人）
   - 功能章节补 Notification/SavedView/Dashboard/预设视图定义,范围限制措辞与效率型能力对齐
   - 顺带清理 F-008 测试 cosmetics（displayName 夹具/标题）——同根因小改动,合并入本任务
3. **不单独建任务**: F-006（注册无 UI——产品决策,待真实需求出现再评估）;F-007（路由级测试补齐——可在后续维护中渐进补充,不为 LOW 项制造任务）

---

## 14. Final Verdict

### PASS_WITH_GAPS

判定依据:
- **无 CRITICAL**: 未发现权限绕过、数据越权或核心数据损坏;RBAC 45/45 格三方一致;数据隔离（membership/通知/保存视图属主）全部有 Service 层 enforcement 与测试
- **核心流程可完成**: 六步验收流程（Admin 建项目 → Member 建 Issue → 指派 → 关闭 → Admin 重开 → 审计追溯）每一环有真实实现、可达 UI 与测试
- **存在的 gap 均非阻塞**: 1 项 HIGH（F-003 批量乐观锁）为并发正确性边缘风险,不阻碍任何功能完成;1 项 MEDIUM（F-001 priority 声明漂移）为文档-实现不一致,无功能影响;其余为 LOW
- **质量门**: typecheck PASS / lint PASS / 1115 测试全 PASS

建议路径: 按 §13 创建 Task 042（并发对齐）与 Task 043（文档收敛）后,项目可进入实际使用、Bug Fix 与按需迭代阶段。
