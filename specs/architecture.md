# Architecture

本文件定义实现约束。

## 系统形态

- 单体应用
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
- **SQLite** (via better-sqlite3): 11.x

要求:

- 严格遵循框架版本约束. 如果需要升级, 需同时修改本文档
- 不得引入新的后端框架
- 不得引入新的 ORM 框架
- 不得引入新的数据库系统
- 不得引入额外验证库（统一使用 Zod）

## 分层结构

目录结构必须包含：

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
    /auth              # AuthProvider / AuthGate / LoginForm
    /layout            # AppShell / MainNav
    /dashboard         # DashboardView / StatCard / CloseReasonBreakdown
    /notifications     # UnreadCountBadge / NotificationList / unread-sync(窗口事件)
    /projects          # ProjectList / CreateProjectForm / ProjectDetail / ProjectMembers
    /issues            # IssueList / CreateIssueForm / IssueDetail / IssueActivity / IssueViewTabs / IssueBatchBar
    /ui                # 共享交互层: states(loading/error/empty, page/inline) / ConfirmDialog / feedback(Toast) / form(FormField・FormSelect・FormTextarea・FormError・required・hideLabel)
/lib/api
    client.ts          # apiFetch 基础封装 + ApiClientError
    auth.ts            # fetchCurrentUser / loginUser / logoutUser
    notifications.ts   # fetchUnreadCount / fetchNotifications / markNotificationRead / markNotificationsRead
    projects.ts        # fetchProjects / createProject / fetchProject / fetchProjectMembers / archiveProject / addProjectMember / removeProjectMember
    issues.ts          # fetchIssues / createIssue / fetchIssue / updateIssueState / updateIssueAssignee / fetchComments / createComment / batchUpdateIssues / fetchDashboardStats / fetchIssueAuditLogs / preset・saved view 函数
    users.ts           # fetchUsers（成员候选来源, 不含 passwordHash）
/lib/ui
    format.ts          # formatTime 等共享展示格式化工具（单一实现, 组件不得重复定义）
    errors.ts          # friendlyApiError: ApiError code → 用户文案统一映射（基础映射 + 业务 override）
```

前端调用边界：

- UI 组件只能通过 `lib/api` 的 client 访问后端 API, 禁止在组件内直接 fetch
- 当前用户信息必须来自 Auth API (`/api/auth/me`), 禁止硬编码用户或绕过 Auth API 获取用户数据
- `lib/api/client.ts` 消费后端统一错误结构 `{ code, message, details?, requestId? }`, 非 2xx 一律转为 `ApiClientError`（含 code/status）, 网络失败兜底为 `NETWORK_ERROR`
- 前端错误展示按 code 映射友好文案, 不得渲染内部错误细节
- `CurrentUser` 类型与 `/api/auth/me` 实际返回对齐：`{ id, email, name, createdAt, updatedAt }`. 用户级 role（Admin/Member/Viewer）尚未在后端实现, 前端不得虚构；待 RBAC 后端落地后再扩展该类型
- Project UI 权限控制仅用于交互体验：创建入口对已登录用户可见（后端允许所有已登录用户创建）, 归档操作仅对 Project Owner 可见（由 members 列表推导）, 最终权限由 Service 层校验
- Issue UI 权限控制同样仅用于体验：写操作（创建 / 状态 / 指派 / 评论）对项目成员可见（由 members 列表推导当前用户成员身份）, 非成员访问显示统一 Forbidden 状态; assignee 候选仅来自当前 Project 成员
- Issue 状态 / assignee 更新走乐观锁（expectedUpdatedAt）, 前端收到 CONFLICT 时提示数据已被其他操作更新并提供重新加载, 不得静默覆盖
- Issue 详情路由 `/issues/:id` 依赖 `?projectId=` 定位（后端无单 ID 查询接口）; 列表筛选状态保存在 URL query, 刷新后可恢复
- 评论权限为项目成员可读写（Service 层校验 isProjectMember）; UI 展示作者 / 时间 / 内容与 @ mentions, 不做富文本
- 成员管理 UI 仅对 Project Owner 显示（添加 / 移除）; 候选用户来自 GET /api/users（需登录, Service 层剥离 passwordHash）; 重复添加 / 未关闭 Issue 阻塞 / 最后 Owner 保护等后端错误必须显式展示, 不得静默失败
- 动态路由 params 在 Next 16 中为 Promise, 所有 route handler 必须使用 `params: Promise<...>` + await（旧式同步解构会得到 undefined 并导致 404）
- 未读数同步策略：不引入全局状态框架, 使用窗口事件（components/notifications/unread-sync.ts）——已读操作成功后派发, UnreadCountBadge 监听并重新拉取后端真实 count; 失败不派发, 计数不会错误减少
- 通知跳转约定：MENTION 通知跳转 `/issues/:issueId?projectId=…#comment-<commentId>`, IssueDetail 评论节点携带 `id="comment-<id>"` 锚点并滚动高亮; 目标资源无权限/不存在由 IssueDetail 统一 Forbidden / Not Found 状态兜底, 通知不绕过权限
- Issue 列表状态唯一来源是 URL query（筛选 + 排序 + 视图模式 view=/sv= + 分页 offset）; 批量选择是仅存的本地状态, 且在 query 变化时清空
- 批量操作约束：后端 `PATCH /api/issues` 事务原子（整体成功/失败）, UI 不得呈现部分成功; 批量关闭固定 closeReason COMPLETED（API 不支持传参, UI 文案明示）; 批量指派要求 assignee 是所有受影响 project 成员, UI 仅在选中项同属单一 project 时提供候选
- Saved View 保存的是筛选定义（filters 对象）, 不复制 Issue 数据; 使用视图查询时 Issue 权限边界仍然生效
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
    end

    subgraph Validation["校验层"]
        AuthValidator["Auth Validators"]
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

    ProjectAPI --> ProjectValidator
    ProjectAPI --> ProjectService

    ProjectMemberAPI --> ProjectMemberValidator
    ProjectMemberAPI --> ProjectMemberService

    IssueAPI --> IssueValidator
    IssueAPI --> IssueService

    IssueStatsAPI --> IssueValidator
    IssueStatsAPI --> IssueService

    StatusAPI --> StatusValidator
    StatusAPI --> IssueStatusService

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
    UserAPI --> UserService["User Service"]
    UserService --> AuthModule
    UserService --> DBLayer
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

角色：

- Admin
- Member
- Viewer
- Project Owner（项目所有者）
- Project Member（项目成员）

规则：

- 权限策略为硬编码
- 所有写操作必须鉴权
- 最终权限校验必须在 services 层执行
- 所有认证逻辑必须复用已有认证能力（位于 `./lib/service/auth）
- 必须通过统一方法获取当前用户信息（如 `getCurrentUser`）. 禁止从 request 中手动解析用户信息

项目访问控制：

- Project 创建者自动成为 Project Owner
- Project Owner 可添加/移除 Project Member
- Project Owner 可归档 Project（幂等, 归档写入审计日志）
- Project Owner 和 Project Member 可访问该 Project 下的所有资源
- Project Member 可创建 Issue / 变更状态 / 修改 assignee / 读写评论
- 非 Project 成员不可访问 Project 下的任何资源
- Issue assignee 必须是该 Project 的 Member
- Project 至少需要保留一名 Owner

## 并发控制

- Issue 更新必须使用乐观锁（updatedAt）
  - 所有更新操作（状态、指派、标题、描述）必须提供 `expectedUpdatedAt` 参数
  - 数据库层在更新前校验 `expectedUpdatedAt` 是否与当前记录一致
  - 不一致时抛出 `CONFLICT` 错误，包含当前 issue 数据
  - 状态变更必须原子执行
- Issue 状态变更必须通过统一状态机函数, 禁止直接修改状态字段
  - 非法转换必须抛出错误
- 发生冲突必须返回 CONFLICT 错误
- 禁止静默覆盖
- API 端点：`PATCH /api/issues/:id` 支持更新 title 和 description

## 审计日志

必须记录：

- 创建 Issue
- 状态变更
- 指派变更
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
- ISSUE_TITLE_CHANGED
- ISSUE_DESCRIPTION_CHANGED
- PROJECT_MEMBER_ADDED
- PROJECT_MEMBER_REMOVED
- ISSUE_COMMENT_DELETED
- PROJECT_ARCHIVED

规则：

- 主写入与审计写入必须在同一事务; 主操作成功等于审计日志存在; 主操作失败不得写入审计日志
- 审计日志只允许追加
- 审计日志不得修改或删除
- 审计日志必须在 service 层写入; 禁止在 API 层拼接或写入审计数据
- 审计日志支持 project-level 操作（issue_id 可为空）和 issue-level 操作（issue_id 必须存在）

## 事务一致性

所有关键写操作必须满足事务一致性要求：

事务覆盖范围：
- 创建 Issue + 审计日志
- 更新 Issue 状态 + 审计日志
- 更新 Issue assignee + 审计日志 + 通知
- 创建 Issue 评论 + mention 记录 + mention 通知
- 删除 Issue 评论 + mention 清理（级联）+ 审计日志
- 添加 Project 成员 + 审计日志
- 移除 Project 成员 + 审计日志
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

## 核心实体

### User (用户)
- id, email, name, role
- 用于系统认证和权限控制

### Project (项目)
- id, name, key, description, ownerId, archived
- 组织 Issue 的基本单位
- archived 标记项目归档状态（Project Owner 可归档, 幂等）

### Issue (问题)
- id, title, description, status, closeReason, projectId, createdById, assigneeId
- 核心业务实体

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
