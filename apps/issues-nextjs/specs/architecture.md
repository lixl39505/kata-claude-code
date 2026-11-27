# Architecture

本文件定义实现约束。

## 系统形态

- 单体应用
- 仓库为 pnpm monorepo（workspace 含 `apps/*` 与 `packages/*`）, 应用位于 `apps/issues-nextjs`, 下文应用内路径均相对该目录
- 单组织
- 单数据库（SQLite）
- 不拆分微服务
- 不引入消息队列
- 不引入搜索引擎

## 技术选型

- **Next.js**: 16.x (App Router)
- **React**: 19.x
- **TypeScript**: 6.x
- **Jest**: 30.x
- **ESLint**: 10.x (flat config with @next/eslint-plugin-next)
- **Tailwind CSS**: 4.x (CSS-first configuration)
- **Zod**: 4.x
- **SQLite** (via better-sqlite3): 13.x

要求:

- 严格遵循框架版本约束. 如果需要升级, 需同时修改本文档
- 不得引入新的后端框架
- 不得引入新的 ORM 框架
- 不得引入新的数据库系统
- 不得引入额外验证库（统一使用 Zod）

## 分层结构

目录结构必须包含（均位于 `apps/issues-nextjs/` 下）：

```bash
/app
    /api
/lib
    /db
    /services
    /validators
    /errors
    /auth
    /audit
    /logger
```

分层规则：

- UI 层不得包含业务逻辑
- UI 不得访问数据库
- API 仅负责请求处理与调用 service. 禁止实现业务逻辑, 禁止直接访问数据库
- 业务逻辑必须在 services 层
- 仅 lib/db 可访问 SQLite
- 所有外部输入必须经过 Zod 校验. 禁止跳过 validator 直接处理原始输入
- Zod Schema 是输入结构唯一来源
- 校验必须在进入 service 前完成

## 前端结构

前端基于 Next.js App Router, 目录组织如下：

```bash
/app
    /(app)/            # 受保护路由组（客户端守卫）
        layout.tsx     # AuthProvider + AuthGate + AppShell
        admin/users/   # 用户管理页（列表 / 创建 / 删除 / 重置密码 / 角色修改, 仅 ADMIN 可见入口）
        profile/        # Profile 页（所有登录用户）
        dashboard/     # Dashboard 统计页（?projectId= 范围切换, 统计卡片跳转 /issues）
        notifications/
        issues/        # Issue 列表页（URL query 保存筛选）
        issues/new     # Issue 创建页（?projectId= 继承上下文）
        issues/[id]    # Issue 详情页（?projectId= 辅助定位, API 为嵌套路径）
        projects/      # Project 列表页
        projects/new   # Project 创建页
        projects/[id]  # Project 详情页（成员展示 / 归档）
        projects/[projectId]/issues  # Project 上下文 Issue 列表
    /login             # 登录页（最小登录表单）
    /page.tsx          # 跳转 /dashboard
/components
    /admin             # UserAdmin（用户列表 + System Admin 标识 + 创建用户 + 删除（软删除确认） + 重置密码 + 角色修改, 仅 ADMIN 显示管理控件）
    /auth              # AuthProvider / AuthGate / LoginForm
    /layout            # AppShell / MainNav
    /dashboard         # DashboardView / StatCard / CloseReasonBreakdown
    /notifications     # UnreadCountBadge / NotificationList / unread-sync(窗口事件)
    /profile           # ProfileView（基本信息 / 我的项目 / 分配给我的 Issues / @我的评论 / 修改自己的密码, 数据组合现有 API）
    /projects          # ProjectList / CreateProjectForm / ProjectDetail / ProjectMembers
    /issues            # IssueList / CreateIssueForm / IssueDetail / IssueEditForm / IssueActivity / IssueViewTabs / IssueBatchBar
    /ui                # 共享交互层: states(loading/error/empty, page/inline) / ConfirmDialog / feedback(Toast) / form(FormField・FormSelect・FormTextarea・FormError・required・hideLabel)
/lib/api
    client.ts          # apiFetch 基础封装 + ApiClientError
    auth.ts            # fetchCurrentUser / loginUser / logoutUser（CurrentUser 含 role）
    notifications.ts   # fetchUnreadCount / fetchNotifications / markNotificationRead / markNotificationsRead
    projects.ts        # fetchProjects / createProject / fetchProject / fetchProjectMembers / archiveProject / addProjectMember / removeProjectMember（成员 name 字段）
    issues.ts          # fetchIssues（含 priority 筛选 / priority 权重排序）/ createIssue（title・description・priority）/ fetchIssue / updateIssue（title・description 编辑）/ updateIssueState / updateIssueAssignee / updateIssuePriority / fetchComments / createComment / deleteComment / batchUpdateIssues（每条目标携带 expectedUpdatedAt）/ fetchDashboardStats / fetchIssueAuditLogs / preset・saved view 函数
    users.ts           # fetchUsers（{items,total}, 含 role 与 isSystemAdmin, 不含 passwordHash）/ updateUserRole / createUser / deleteUser / resetUserPassword / fetchMyProjects / changeMyPassword
/lib/ui
    format.ts          # formatTime 等共享展示格式化工具（单一实现, 组件不得重复定义）
    errors.ts          # friendlyApiError: ApiError code → 用户文案统一映射（基础映射 + 业务 override）
    permissions.ts     # 前端权限展示辅助（isAdmin / canWriteInProject / canChangeIssueState, 仅用于 UI 显隐, 不替代后端鉴权）
```

前端调用边界：

- UI 组件只能通过 `lib/api` 的 client 访问后端 API, 禁止在组件内直接 fetch
- 当前用户信息必须来自 Auth API (`/api/auth/me`), 禁止硬编码用户或绕过 Auth API 获取用户数据
- `lib/api/client.ts` 消费后端统一错误结构 `{ code, message, details?, requestId? }`, 非 2xx 一律转为 `ApiClientError`（含 code/status）, 网络失败兜底为 `NETWORK_ERROR`
- 前端错误展示按 code 映射友好文案, 不得渲染内部错误细节
- `CurrentUser` 类型与 `/api/auth/me` 实际返回对齐（统一 User 模型）：`{ id, email, name, role, createdAt, updatedAt }`, `role` 为 `ADMIN | MEMBER | VIEWER`; 全栈统一使用 `name`, 不再使用 displayName
- 前端权限判断统一使用 `lib/ui/permissions.ts`（系统 role + Project membership 推导）, 仅用于 UI 显隐：Project 创建 / 归档 / 成员管理 / 用户角色管理入口仅对 ADMIN 可见; Issue 状态按钮对 ADMIN 或 assignee 的 MEMBER 可见; VIEWER 隐藏全部业务写入口但保持完整只读能力; 最终鉴权由 Service 层执行, 前端判断不构成安全边界
- Project UI 权限控制：创建入口与归档 / 成员管理操作仅对 ADMIN 显示; MEMBER / VIEWER 保持完整只读（成员列表可见）
- Issue UI 权限控制：写操作（创建 / 状态 / 指派 / 评论）对 ADMIN 或项目成员 MEMBER 可见, 非成员访问显示统一 Forbidden 状态; assignee 候选仅来自当前 Project 成员
- Issue 编辑（title / description）UI 约束：详情页内联编辑（Edit 按钮 → IssueEditForm 替换只读标题与描述区, 不新增路由）; 入口权限 ADMIN 任意 Issue、MEMBER 仅自己创建的（canWrite 前置）、VIEWER 无; 初始值来自当前 Issue, 取消丢弃本地修改且不发送请求, 校验错误就地展示并保留输入, 成功后以响应刷新本地 Issue（含最新 updatedAt）; CONFLICT 复用共享 conflict banner, 重载后以新 updatedAt 重试; 编辑不触碰 state / closeReason / assignee
- 评论删除 UI 约束：删除入口按 ADMIN 任意评论、MEMBER 仅自己的（canWrite 前置）、VIEWER 无; 删除走统一 ConfirmDialog（danger, busy 双按钮禁用, 失败错误显示在对话框内且保持打开）; 成功后就地移除评论（mention 级联清理与审计由后端事务保证）; 不提供评论编辑
- Issue 状态 / assignee / title・description / priority 编辑均走乐观锁（expectedUpdatedAt）, 前端收到 CONFLICT 时提示数据已被其他操作更新并提供重新加载（共享 conflict banner）, 不得静默覆盖; 编辑与删除失败保留用户现场（表单输入保留 / 评论保留）
- Issue priority UI 约束：创建表单提供四级 Priority 下拉（默认 Medium, 展示 Urgent/High/Medium/Low, API 发送大写枚举）; 详情页 Details 区块展示 Priority, 可写用户（ADMIN / 项目成员 MEMBER）提供下拉就地修改（submitting 禁用, 成功以响应刷新 priority + updatedAt, CONFLICT 走共享 conflict banner）, VIEWER 只读展示; 列表行以 Badge 展示 priority; 不提供批量修改 priority
- Issue 详情路由 `/issues/:id` 依赖 `?projectId=` 定位（后端无单 ID 查询接口）; 列表筛选状态保存在 URL query, 刷新后可恢复
- 评论权限：ADMIN 可评论任意 Issue 并删除任意评论; MEMBER 可评论所属 Project 的 Issue 并删除自己的评论; VIEWER 只读（Service 层按 role + membership 校验）; UI 展示作者 / 时间 / 内容与 @ mentions（mention 使用 name）, 不做富文本
- 成员管理 UI 仅对 ADMIN 显示（添加 / 移除）; 候选用户来自 GET /api/users（需登录, Service 层剥离 passwordHash, 返回 `{ items, total }` 含 role）; 重复添加 / 未关闭 Issue 阻塞 / 最后 Owner 保护等后端错误必须显式展示, 不得静默失败
- 动态路由 params 在 Next 16 中为 Promise, 所有 route handler 必须使用 `params: Promise<...>` + await（旧式同步解构会得到 undefined 并导致 404）
- 未读数同步策略：不引入全局状态框架, 使用窗口事件（components/notifications/unread-sync.ts）——已读操作成功后派发, UnreadCountBadge 监听并重新拉取后端真实 count; 失败不派发, 计数不会错误减少
- 通知跳转约定：MENTION 通知跳转 `/issues/:issueId?projectId=…#comment-<commentId>`, IssueDetail 评论节点携带 `id="comment-<id>"` 锚点并滚动高亮; 目标资源无权限/不存在由 IssueDetail 统一 Forbidden / Not Found 状态兜底, 通知不绕过权限
- Issue 列表状态唯一来源是 URL query（筛选 + 排序 + 视图模式 view=/sv= + 分页 offset）; priority 筛选（priority=URGENT…）与 priority 排序（sortBy=priority + order）同样保存在 URL query, 刷新后可恢复; 批量选择是仅存的本地状态, 且在 query 变化时清空
- 批量操作约束：后端 `PATCH /api/issues` 事务原子（整体成功/失败）, UI 不得呈现部分成功; 每个批量目标携带独立 `expectedUpdatedAt`（乐观锁, 任一冲突整体 rollback 返回 CONFLICT）, 前端提交用户当前列表所见版本, CONFLICT 后显示统一 conflict 反馈并提供 reload（reload 清空旧 selection）, 不弹成功反馈; 批量关闭固定 closeReason COMPLETED（API 不支持传参, UI 文案明示）; 批量指派要求 assignee 是所有受影响 project 成员, UI 仅在选中项同属单一 project 时提供候选; VIEWER 不显示批量选择（后端同样拒绝）; MEMBER 的批量状态变更逐条校验 assignee 归属
- Saved View 保存的是筛选定义（filters 对象, 含 priority 筛选 / 排序状态）, 不复制 Issue 数据; 使用视图查询时 Issue 权限边界仍然生效
- Dashboard 前端约束：统计数字必须来自 Dashboard Stats API (`GET /api/issues/stats/dashboard`), 禁止前端拉取全部 Issue 自行聚合; 统计范围保存在 URL query `?projectId=`（与 Issue 列表筛选同一约定）, 范围候选仅来自当前用户可访问 Project 列表; 范围失效（失去权限 / 不存在）时显示统一 Not Found 状态, 不以全 0 误导; closeReason 分布按后端枚举固定顺序展示并对缺失项补 0, 后端返回未知枚举值时原样渲染、不静默修正; closeReason 统计项不提供列表跳转（Issue 查询 API 不支持 closeReason 筛选）; Total / Open / Closed 卡片跳转复用 Issue 列表 URL query（state + projectId）
- Issue Activity（审计日志）前端约束：Activity 区块为只读系统记录, 与评论区在结构上明确区分（独立 section / 扁平列表, 无写入口）; 数据来自 `GET /api/projects/:projectId/issues/:issueId/audit-logs`, action 文案映射以 `lib/db/issue-audit-logs.ts` 的 AuditLogAction 为准, 未知 action 原样展示原始名称兜底; 操作人名称复用详情页已加载的 members, 解析不到时退化展示 actorId, 不新增用户信息 API; 时间展示统一使用 `lib/ui/format.ts` 的 `formatTime`; 加载更多以 `offset=items.length` 追加并在 `items.length >= total` 后停止; Issue 切换时清理旧 Activity 状态; Activity 仅在详情 ready 后渲染, 无权限由详情页 FORBIDDEN / NOT_FOUND 整页状态兜底（不发起无效加载）
- 统一交互规范（task-038 收敛, 全站生效）：
  - **错误文案单一来源**：组件不得再本地定义错误码映射; 统一使用 `lib/ui/errors.ts` 的 `friendlyApiError(error, fallback, overrides?)`, 业务语义仅通过 overrides 声明（如 CONFLICT=重名、ProjectMembers 的 VALIDATION_ERROR 透传后端面向用户文案）; 不得渲染内部异常细节
  - **UNAUTHENTICATED 统一处理**：`apiFetch` 在非 `/api/auth/*` 路径收到 401 UNAUTHENTICATED 时派发 `auth:session-expired` 窗口事件, AuthProvider 监听后整体进入 unauthenticated, 由 AuthGate 跳转登录（登录失败的 401 不触发）
  - **Toast 反馈**：唯一反馈机制为 `components/ui/feedback.tsx`（FeedbackProvider + useFeedback, `(app)` layout 挂载, 右下角自动消失）; 弹出范围仅限"就地更新且变化易被忽略"的操作（批量操作 / 成员增删 / 项目归档 / Saved View 增删 / 通知批量已读）; 跳转型创建、评论发表、单条 issue 开关/指派/已读、登出**不弹**（避免提示与刷新叠加干扰）
  - **危险操作确认**：统一使用 `components/ui/ConfirmDialog.tsx`（应用内模态, 禁用 window.confirm）; 覆盖项目归档 / 成员移除 / 批量 Close・Reopen・Assign / Saved View 删除; busy 期间双按钮禁用（禁止重复确认）, 失败时错误显示在对话框内且对话框保持打开（不得制造已成功假状态）
  - **表单约定**：字段统一使用 form.tsx（FormField / FormSelect / FormTextarea, 支持 required 红星与 aria-required、hideLabel、字段级 error）; 表单级 / 区域级错误统一 FormError; 所有提交按钮 submitting 期间 disabled + pending 文案, 防重复提交
  - **状态组件用法**：states.tsx 的 LoadingState / ErrorState / EmptyState 按 `variant="page" | "inline"` 使用 —— 页面级用 page（默认）, section 级（评论 / Activity）用 inline, 避免 40vh 空洞; EmptyState 支持 action 下一步入口
  - **响应式基线**：AppShell header 与 MainNav 允许换行（不横向溢出）; 页面标题行统一 `flex flex-wrap items-center justify-between gap-3`; 长文本容器加 break-words, 行内可变文本加 truncate/max-w; 无固定宽度元素导致横向溢出

认证保护约束：

- `(app)` 路由组由客户端守卫保护：`AuthProvider` 维护 `loading | authenticated | unauthenticated | error` 状态机, `AuthGate` 在未登录时跳转 `/login`
- 认证加载中必须显示明确 loading 状态, 认证失败必须显示可理解错误并可重试
- 登录态数据不得缓存绕过 Auth API 重新校验

## 安全约束

所有 API 端点必须满足以下安全约束：

- 所有写操作必须要求登录（通过 `requireAuthenticatedUser()` 验证）
- 所有资源访问必须在 Service 层完成最终权限校验
- API 层不得直接信任 request 中的 userId / role / projectId
- 禁止在 API 层直接访问数据库（必须通过 Service 层）
- 所有外部输入必须经过 Zod 校验（路径参数、查询参数、请求体）
- 未登录返回 UNAUTHENTICATED (401)
- 权限不足返回 FORBIDDEN (403)
- 非法输入返回 VALIDATION_ERROR (400)
- 不得返回 passwordHash / session token / 内部错误细节 / SQL 细节

## 架构图

C1 System Context:

```mermaid
flowchart LR
    User["用户"]
    System["Issue Tracking System<br/>单体 Web 应用"]
    DB[("SQLite 数据库")]

    User -->|"浏览器访问 / 登录 / 管理 Project 与 Issue"| System
    System -->|"读写业务数据"| DB
```

C2 Container Diagram:

```mermaid
flowchart LR
    User["用户"]

    subgraph System["Issue Tracking System"]
        Web["Web / API 应用<br/>Next.js App Router"]
        Service["领域服务层<br/>lib/services"]
        Auth["认证模块<br/>lib/auth"]
        Validator["输入校验模块<br/>lib/validators"]
        DBAccess["数据访问层<br/>lib/db"]
        Audit["审计能力<br/>lib/audit"]
    end

    SQLite[("SQLite")]

    User -->|"HTTP / Cookie Session"| Web
    Web -->|"调用"| Validator
    Web -->|"调用"| Auth
    Web -->|"调用"| Service

    Service -->|"认证上下文"| Auth
    Service -->|"读写数据"| DBAccess
    Service -->|"写入审计记录"| Audit

    Audit -->|"持久化"| DBAccess
    DBAccess --> SQLite
```

C3 Component Diagram:

```mermaid
flowchart TB
    subgraph Web["Web / API 层"]
        AuthAPI["Auth API<br/>register / login / logout / me"]
        ProjectAPI["Project API<br/>create / list / detail / archive"]
        ProjectMemberAPI["Project Member API<br/>add / remove / list"]
        IssueAPI["Issue API<br/>create / list / detail / batch / views"]
        IssueStatsAPI["Issue Stats API<br/>close reason stats / dashboard"]
        StateAPI["Issue State API<br/>state transition"]
        CommentAPI["Comment API<br/>create / list with mentions"]
        AssigneeAPI["Assignee API<br/>set / change / clear"]
        AuditLogAPI["Audit Log API<br/>get issue audit logs with pagination"]
        NotificationAPI["Notification API<br/>list / unread-count / mark read / batch read"]
        HealthAPI["Health API<br/>GET /api/health (no auth)"]
        UserAPI["User API<br/>GET /api/users (member candidates)"]
        UserRoleAPI["User Role API<br/>PATCH /api/users/:id/role (admin only)"]
    end

    subgraph Validation["校验层"]
        AuthValidator["Auth Validators"]
        UserValidator["User Validators<br/>(role update, uuid params)"]
        ProjectValidator["Project Validators"]
        ProjectMemberValidator["Project Member Validators"]
        IssueValidator["Issue Validators<br/>(preset views, stats)"]
        StateValidator["State Validators"]
        CommentValidator["Comment Validators"]
        CommentMentionParser["Comment Mention Parser<br/>parse @ from content"]
        CommentMentionValidator["Comment Mention Validator<br/>validate project members"]
        AssigneeValidator["Assignee Validators"]
        NotificationValidator["Notification Validators"]
    end

    subgraph Services["服务层"]
        AuthService["Auth Service"]
        ProjectService["Project Service"]
        ProjectMemberService["Project Member Service"]
        IssueService["Issue Service<br/>(preset views, stats)"]
        IssueStateService["Issue State Service"]
        CommentService["Comment Service<br/>with mentions support"]
        AssigneeService["Assignee Service"]
        NotificationService["Notification Service"]
        AuditService["Audit Service"]
        HealthService["Health Service<br/>app/database/migrations checks"]
    end

    subgraph Infra["基础设施层"]
        AuthModule["Auth Context / Session"]
        DBLayer["DB Access Layer"]
        MigrationRunner["Migration Runner<br/>transactional execution"]
        LoggerModule["Logger Module<br/>request context / sanitization"]
    end

    subgraph Data["SQLite"]
        Users[("users")]
        Sessions[("sessions / auth session")]
        Projects[("projects")]
        ProjectMembers[("project_members")]
        Issues[("issues")]
        IssueComments[("issue_comments")]
        IssueCommentMentions[("issue_comment_mentions")]
        IssueAuditLogs[("issue_audit_logs")]
        Notifications[("notifications")]
    end

    AuthAPI --> AuthValidator
    AuthAPI --> AuthService
    UserRoleAPI --> UserValidator

    ProjectAPI --> ProjectValidator
    ProjectAPI --> ProjectService

    ProjectMemberAPI --> ProjectMemberValidator
    ProjectMemberAPI --> ProjectMemberService

    IssueAPI --> IssueValidator
    IssueAPI --> IssueService

    IssueStatsAPI --> IssueValidator
    IssueStatsAPI --> IssueService

    StateAPI --> StateValidator
    StateAPI --> IssueStateService

    CommentAPI --> CommentValidator
    CommentAPI --> CommentService

    AssigneeAPI --> AssigneeValidator
    AssigneeAPI --> AssigneeService

    NotificationAPI --> NotificationValidator
    NotificationAPI --> NotificationService

    AuthService --> AuthModule
    AuthService --> DBLayer

    ProjectService --> AuthModule
    ProjectService --> DBLayer
    ProjectService --> ProjectMemberService

    ProjectMemberService --> AuthModule
    ProjectMemberService --> DBLayer

    IssueService --> AuthModule
    IssueService --> DBLayer
    IssueService --> AuditService
    IssueService --> ProjectMemberService

    IssueStateService --> AuthModule
    IssueStateService --> DBLayer
    IssueStateService --> AuditService

    CommentService --> AuthModule
    CommentService --> DBLayer

    AssigneeService --> AuthModule
    AssigneeService --> DBLayer
    AssigneeService --> ProjectMemberService

    NotificationService --> AuthModule
    NotificationService --> DBLayer
    CommentService --> NotificationService
    AssigneeService --> NotificationService

    AuditService --> DBLayer

    HealthAPI --> HealthService
    UserAPI --> UserService["User Service<br/>list / role management"]
    UserRoleAPI --> UserService
    UserService --> AuthModule
    UserService --> PermissionRules["Permission Helpers<br/>lib/services/permissions.ts"]
    UserService --> DBLayer
    UserService --> AuditService
    HealthService --> DBLayer
    DBLayer --> MigrationRunner
    MigrationRunner --> LoggerModule

    DBLayer --> Users
    DBLayer --> Sessions
    DBLayer --> Projects
    DBLayer --> ProjectMembers
    DBLayer --> Issues
    DBLayer --> IssueComments
    DBLayer --> IssueAuditLogs
    DBLayer --> Notifications
```

## 权限模型

系统级角色（users.role, 固定枚举）：

- ADMIN
- MEMBER
- VIEWER

Project 成员关系（project_members.role）：

- Project Owner（项目所有者）
- Project Member（项目成员）

规则：

- 权限策略为硬编码（`lib/services/permissions.ts` 为唯一权限规则实现, 各 Service 调用）
- 系统级 role 决定能力类型, Project membership 决定 MEMBER / VIEWER 的数据边界, 两者同时生效
- ADMIN 跨 Project 访问全部数据; MEMBER / VIEWER 必须是 Project 成员才能访问该 Project 资源
- 所有写操作必须鉴权; VIEWER 对所有业务写操作返回 FORBIDDEN
- 最终权限校验必须在 services 层执行; API 层不得自行拼接权限规则; 前端权限判断（`lib/ui/permissions.ts`）仅用于 UI 显隐
- 所有认证逻辑必须复用已有认证能力（位于 `./lib/services/auth`）
- 必须通过统一方法获取当前用户信息（如 `getCurrentUser` / `requireAuthenticatedUser`, 返回含 role）. 禁止从 request 中手动解析用户信息或信任请求中的 role

操作边界：

- Project 创建 / 归档：仅 ADMIN
- Project 成员添加 / 移除：仅 ADMIN（保留最后 Owner 保护与未关闭 Issue 阻塞）
- Issue 创建：ADMIN 任意 Project; MEMBER 所属 Project
- Issue 编辑（title / description）：ADMIN 任意; MEMBER 仅自己创建的
- Issue 状态变更：ADMIN 任意; MEMBER 仅自己负责（assignee）的
- Issue priority 变更：ADMIN 任意; MEMBER 所属 Project 内（团队协作属性, 不要求创建者或负责人）; VIEWER 禁止
- Issue 指派：ADMIN 任意; MEMBER 所属 Project 内
- 评论创建：ADMIN 任意; MEMBER 所属 Project 内
- 评论删除：ADMIN 任意; MEMBER 仅自己的
- 批量操作：ADMIN 直接允许; MEMBER 逐条校验（状态变更要求 assignee）; VIEWER 禁止
- 用户角色管理：仅 ADMIN; 系统至少保留一名 ADMIN（降级最后一名 ADMIN 返回 VALIDATION_ERROR）; 角色由服务端控制, 注册不接受 role 字段; bootstrap admin（系统管理员）不可降级
- 用户管理（创建 / 删除 / 重置密码）：仅 ADMIN; 不可删除 bootstrap admin / 登录管理员自己 / 最后一名 ADMIN; bootstrap admin 密码仅其本人可重置
- Profile 读取 / 自助修改密码：仅限 currentUser（requireAuthenticatedUser）, 客户端不可指定目标用户
- 注册引导：全新系统第一个注册用户为 ADMIN, 其后为 MEMBER
- Issue assignee 必须是该 Project 的 Member
- Project 至少需要保留一名 Owner

## 系统初始化（bootstrap admin）

- 启动钩子：`apps/issues-nextjs/instrumentation.ts` 的 `register()`（Next.js instrumentation, 服务就绪前执行一次）→ `initializeDatabase()`（schema + 待执行迁移）→ `ensureBootstrapAdmin()`
- 这同时是"应用启动时自动执行待执行的迁移"架构声明的实际接线点
- bootstrap admin 种子为代码级（非 SQL migration）：初始密码必须经 scrypt hash, SQL 无法完成
- 固定常量标识：`BOOTSTRAP_ADMIN_EMAIL = 'admin@system.internal'`（内部占位 email, 满足 users.email NOT NULL/UNIQUE）+ 登录名 `admin`; 不新增数据库字段（isSuperAdmin 等）
- 幂等语义：账号已存在则直接返回 —— 不重置密码、不覆盖 name / role / deleted_at, 不因重启恢复默认密码
- 登录兼容：login 输入 `admin` 别名解析到占位 email; 普通用户仍走 email; 软删除用户登录失败
- 展示映射：bootstrap admin 的公开表示（/api/auth/me、用户列表）email 显示为 `admin`, 不暴露占位值; 用户管理页显示 `System Admin` 标识
- 保护：bootstrap admin 不可删除（FORBIDDEN）、不可降级（FORBIDDEN）; 可修改自己的密码

## 用户删除的数据一致性

- 采用软删除：`users.deleted_at`（NULL = 活跃）, 加列不重建 users 表（FK CASCADE 子表约束, 与 009/012 同模式）
- 软删除原因：issues.created_by_id / issue_comments.author_id / issue_audit_logs.actor_id 均为 ON DELETE CASCADE, 物理删除会级联销毁业务历史
- 删除时单事务执行：`softDeleteUser` + `purgeDeletedUserData`（删除 project_members / notifications / saved_views; 将 assignee_id 置空并刷新 updated_at）+ USER_DELETED 审计
- 保留不动：其创建的 Issue（created_by_id 不变）、其评论（author_id 不变）、审计历史（actor_id 不变）; 名称解析退化展示 userId
- 已删除用户：登录失败、会话失效（getCurrentUser 查活跃用户）、不出现在用户列表 / 成员候选 / ADMIN 计数; 其 email 仍占用（注册与 ADMIN 创建用户的唯一性检查含软删除行）

## Profile 与密码 API

- `GET /api/me/projects`：当前用户显式 membership 的 Project（ADMIN 不因全局访问权扩大范围）; 严格绑定 currentUser, 无客户端 userId 参数
- Assigned Issues：前端组合现有 `GET /api/issues?assigneeId=<self>`; View all 跳转现有 assignee 筛选
- @我的评论：复用现有 Notification API（数据源含 authorName / commentContent / isRead）, 前端过滤 type=MENTION, 不建第二套 mention 存储; Project access 边界不变
- `PATCH /api/me/password`：requireAuthenticatedUser + 旧密码校验（错误返回 VALIDATION_ERROR 且不修改）+ 新旧相同拒绝 + scrypt hash; 仅作用于 currentUser
- `POST /api/users/:id/reset-password`：ADMIN-only 免旧密码; bootstrap admin 目标仅限本人
- Session 行为：修改 / 重置密码后当前 session 保持有效（系统无 session version / revoke 体系, 不为此扩展）

## 并发控制

- Issue 更新必须使用乐观锁（updatedAt）
  - 所有更新操作（状态、指派、标题、描述、priority）必须提供 `expectedUpdatedAt` 参数
  - 数据库层在更新前校验 `expectedUpdatedAt` 是否与当前记录一致, 且 UPDATE 语句本身携带 `updated_at` 版本条件（原子保护, 不允许"先 SELECT 再无版本条件 UPDATE"）
  - 不一致时抛出 `CONFLICT` 错误，包含当前 issue 数据
  - 状态变更必须原子执行
- 批量操作同样属于乐观锁保护范围
  - `PATCH /api/issues` 的每个批量目标必须独立携带 `expectedUpdatedAt`（请求形状 `{ issues: [{ id, expectedUpdatedAt }], state?, assigneeId? }`）, 不接受仅 `issueIds` 的无版本请求
  - Service 在同一事务中逐条执行真实版本校验; 任意目标冲突立即返回 `CONFLICT`, 整个 batch（含已执行条目及其 AuditLog / Notification 副作用）全部 rollback, 保持 all-or-nothing
  - ADMIN 也不能绕过版本校验; 前端提交用户当前列表所见版本, CONFLICT 后提示重新加载并清除旧 selection
- Issue 状态变更必须通过统一状态机函数, 禁止直接修改状态字段
  - 非法转换必须抛出错误
- 发生冲突必须返回 CONFLICT 错误
- 禁止静默覆盖
- API 端点：`PATCH /api/issues/:id` 支持更新 title 和 description, 响应为更新后的完整 Issue（与 state / assignee 端点一致, 前端以此刷新本地数据与最新 updatedAt）
- API 端点：`PATCH /api/issues/:id/priority` 修改 priority（输入 `{ priority, expectedUpdatedAt }`）, 权限 ADMIN 任意 / MEMBER 所属 Project / VIEWER FORBIDDEN, 事务内更新并写 `ISSUE_PRIORITY_CHANGED` 审计（真实变化才记录, metadata 含 fromPriority / toPriority）, 响应为更新后的完整 Issue

## 审计日志

必须记录：

- 创建 Issue
- 状态变更
- 指派变更
- priority 变更
- 标题修改
- 描述修改
- 删除评论
- 项目归档
- 角色变更
- 添加 Project 成员
- 移除 Project 成员
- 批量 Issue 操作（状态 / 指派）

审计日志支持的操作类型：
- ISSUE_CREATED
- ISSUE_STATUS_CHANGED
- ISSUE_ASSIGNEE_CHANGED
- ISSUE_PRIORITY_CHANGED
- ISSUE_TITLE_CHANGED
- ISSUE_DESCRIPTION_CHANGED
- PROJECT_MEMBER_ADDED
- PROJECT_MEMBER_REMOVED
- ISSUE_COMMENT_DELETED
- PROJECT_ARCHIVED
- USER_ROLE_CHANGED
- ISSUE_PRIORITY_CHANGED
- USER_CREATED
- USER_DELETED
- USER_PASSWORD_RESET
- USER_PASSWORD_CHANGED

规则：

- 主写入与审计写入必须在同一事务; 主操作成功等于审计日志存在; 主操作失败不得写入审计日志
- 审计日志只允许追加
- 审计日志不得修改或删除
- 审计日志必须在 service 层写入; 禁止在 API 层拼接或写入审计数据
- 审计日志支持 issue-level 操作（issue_id 必须存在）、project-level 操作（issue_id 可为空）和 system-level 操作（issue_id 与 project_id 均可为空, 如 USER_ROLE_CHANGED, 记录 from_role / to_role）

## 事务一致性

所有关键写操作必须满足事务一致性要求：

事务覆盖范围：
- 创建 Issue + 审计日志
- 更新 Issue 状态 + 审计日志
- 更新 Issue assignee + 审计日志 + 通知
- 更新 Issue priority + 审计日志
- 创建 Issue 评论 + mention 记录 + mention 通知
- 删除 Issue 评论 + mention 清理（级联）+ 审计日志
- 添加 Project 成员 + 审计日志
- 移除 Project 成员 + 审计日志
- 用户角色变更 + USER_ROLE_CHANGED 审计日志
- 批量更新 Issue + 每条审计记录

事务规则：
- 主业务写入与副作用写入（审计日志、通知、mention）必须在同一事务
- 任意一步失败，整个操作必须回滚
- 事务边界必须清晰集中，避免嵌套事务造成不可预测行为
- 批量操作必须整体成功或整体失败，不允许静默部分成功
- SQLite 不支持嵌套事务，调用 executeInTransaction 会抛出错误

错误处理规则：
- 业务错误应正常回滚并返回对应错误码
- 未预期错误应回滚并返回 INTERNAL
- 不得泄露 SQL 或 stack trace
- 事务失败后必须返回统一错误结构

## 错误模型

所有 API 必须返回统一结构：

{
code: string,
message: string,
details?: object,
requestId?: string
}

必须包含以下错误类型：

- UNAUTHENTICATED
- FORBIDDEN
- VALIDATION_ERROR
- NOT_FOUND
- INVALID_STATE_TRANSITION
- CONFLICT
- INTERNAL

规则：

- 必须使用明确错误码
- 不得泄露内部实现细节
- 错误必须可预测、可测试
- 所有 API 端点必须使用统一的错误处理函数 `handleApiError()`
- 错误处理逻辑集中在 `lib/errors/api-handler.ts`
- HTTP 状态码映射：401（UNAUTHENTICATED）、403（FORBIDDEN）、400（VALIDATION_ERROR/INVALID_STATE_TRANSITION）、404（NOT_FOUND）、409（CONFLICT）、500（INTERNAL）

## 日志与可观测性

### 日志模块

Logger 模块提供结构化日志记录功能，位于 `lib/logger/`：

- `logger.ts`: 核心日志功能
- `request-context.ts`: requestId 生成与传递
- `sanitizer.ts`: 敏感信息脱敏
- `middleware.ts`: API 请求日志中间件

### 日志规则

必须记录：
- 请求方法、路径、状态码
- requestId（用于请求追踪）
- 当前用户 ID（如已登录）
- 关键写操作类型与资源 ID
- 错误信息与上下文

不得记录：
- password、passwordHash
- session token、cookie 原文
- 原始 SQL、stack trace
- 任何敏感认证信息

### requestId 机制

- 每个请求生成唯一 requestId
- 支持从请求头 `x-request-id` 传递
- 使用 AsyncLocalStorage 维护请求上下文
- 错误响应中包含 requestId 用于排查

### 日志级别

- `info`: 正常操作记录
- `warn`: 警告信息
- `error`: 错误信息

### 关键写操作日志

必须记录日志的操作：
- 用户登录/登出
- Project 创建/归档
- Project 成员添加/移除
- Issue 创建/更新/状态变更/批量操作
- assignee 变更
- 评论创建/删除
- 通知生成/标记已读
- SavedView 创建/删除
- 健康检查失败

### 健康检查

系统提供 `GET /api/health` 端点用于运行时健康检查：

- **不要求认证**：允许部署系统直接访问
- **检查项**：
  - app：API 进程可响应性
  - database：SQLite 连接状态（SELECT 1）
  - migrations：数据库迁移版本一致性
- **响应状态**：
  - `ok`：所有检查通过
  - `degraded`：非关键检查失败（当前未使用）
  - `error`：关键检查失败（数据库或迁移异常）
- **安全约束**：
  - 不返回敏感信息（数据库路径、SQL、用户数据）
  - 不修改业务数据
  - 健康检查失败时记录结构化日志
- **用途**：
  - 部署系统健康探测
  - 容器编排 liveness/readiness 探针
  - 运维监控基础
## 数据规则

- SQLite 是唯一数据源
- 所有数据库操作集中在 lib/db
- 禁止在 UI 或 API 中直接执行 SQL
- 数据迁移必须可重复执行
- 迁移版本追踪：
  - 使用 `_migrations` 表记录已应用的迁移版本
  - 迁移文件格式：NNN_description.sql
  - 迁移必须可幂等执行（使用 IF NOT EXISTS）
  - 健康检查会验证迁移状态一致性
  - 应用启动时自动执行待执行的迁移
- 迁移执行规则：
  - 每个迁移必须有唯一版本号
  - 已执行的迁移不得重复执行
  - 迁移执行成功后必须写入 _migrations 表
  - 迁移脚本必须在事务中执行，保证原子性
  - 迁移失败时不得写入成功记录，必须回滚所有变更
  - 迁移失败必须记录结构化日志
- 迁移一致性保证：
  - 单个迁移的结构变更与 _migrations 表写入必须在同一事务
  - 多个迁移按版本顺序执行
  - 不允许跳过中间迁移
  - 不允许出现数据库结构已变更但迁移记录缺失的情况
- 索引策略：
  - Issue 表：projectId, status, assigneeId, createdAt
  - Notification 表：(userId, isRead), createdAt
  - AuditLog 表：issueId, createdAt
- 索引必须通过 migration 创建，使用 IF NOT EXISTS 保证幂等性
- RBAC 相关迁移：
  - 009_add_user_role：users 增加 role（NOT NULL, 默认 MEMBER）; 现有用户按注册时间最早者迁移为 ADMIN, 其余 MEMBER; users 表因多表 FK CASCADE 引用不做重建, 枚举约束由应用层（Zod + Service）保证
  - 010_remove_other_close_reason：历史 closeReason OTHER 迁移为 NOT_PLANNED（幂等 UPDATE）
  - 011_extend_audit_logs_for_role_change：issue_audit_logs 重建, project_id 可空 + from_role/to_role 列 + USER_ROLE_CHANGED 动作
  - 012_add_issue_priority：issues 增加 priority（NOT NULL, 默认 MEDIUM, 历史 Issue 全部迁移为 MEDIUM）; issue_audit_logs 重建增加 from_priority/to_priority 列 + ISSUE_PRIORITY_CHANGED 动作; issues 表与 009 同理不做重建, priority 枚举约束由应用层（issuePrioritySchema + Service）保证
  - 013_user_administration：users 增加 deleted_at（软删除标记, NULL = 活跃）; issue_audit_logs 重建增加 USER_CREATED/USER_DELETED/USER_PASSWORD_RESET/USER_PASSWORD_CHANGED 动作与 target_user_id 列（无 FK, 保证审计历史存活）
  - 全新系统无历史用户时, 由注册服务引导首个用户为 ADMIN

## 核心实体

### User (用户)
- id, email, name, role, createdAt, updatedAt
- 用于系统认证和权限控制; role 为固定枚举 ADMIN / MEMBER / VIEWER, 非空
- 全栈统一使用 name 字段（DB / Service / API / 前端）, 不使用 displayName

### Project (项目)
- id, name, key, description, ownerId, archived
- 组织 Issue 的基本单位
- archived 标记项目归档状态（Project Owner 可归档, 幂等）

### Issue (问题)
- id, title, description, status, closeReason, priority, projectId, createdById, assigneeId
- 核心业务实体
- priority 为固定枚举 URGENT / HIGH / MEDIUM / LOW, 非空, 缺省 MEDIUM; 合法性由 Validator（issuePrioritySchema 唯一枚举来源）与 Service 层强制（issues 表被 FK CASCADE 引用无法安全重建加 CHECK, 与 009 users.role 同模式）

### IssueComment (评论)
- id, content, issueId, projectId, authorId, createdAt
- Issue 的评论内容

### CommentMention (评论提及)
- id, commentId, issueId, projectId, mentionedUserId, createdAt
- 评论中的 @ 提及记录
- 约束: commentId + mentionedUserId 唯一
- 级联删除: 评论删除时自动删除相关提及
- 仅允许提及 Project 成员

### AuditLog (审计日志)
- 记录关键操作行为

### Notification (通知)
- id, userId, type, issueId, commentId, projectId, isRead, createdAt
- 用户通知（提及、指派变更）
- 约束: userId 必须存在，type 为 MENTION 或 ASSIGNEE_CHANGED
- 级联删除: 用户/Issue/评论删除时自动删除通知
- 支持: 未读计数 / 批量标记已读 / 全部标记已读

### SavedView (自定义视图)
- id, userId, name, filtersJson, createdAt
- 用户自定义的 Issue 筛选条件保存
- 约束: userId 必须存在，name 在同一用户下唯一
- 级联删除: 用户删除时自动删除其保存的视图
- 支持: 创建/列表/删除视图，使用视图查询 Issue
