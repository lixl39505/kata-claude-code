# Requirements

本系统为单组织 Issue 管理系统。

目标：

- 支持基础任务流转
- 支持固定角色权限
- 支持审计记录
- 范围可控，便于增量修改

不属于项目管理平台。

## 范围限制

仅支持：

- 单组织
- 固定 RBAC（系统级 ADMIN / MEMBER / VIEWER + Project 成员关系）
- 基础状态流转
- 多条件组合列表筛选（project / state / assignee / priority）与排序（创建时间 / priority 业务权重）
- 效率型能力：批量操作（状态 / 指派）、预设视图、个人保存视图、Dashboard 统计、通知

不支持：

- 多组织
- 自定义角色 / 自定义权限
- 邮件
- 实时协作
- 文件附件
- 富文本
- 搜索引擎
- 看板 / 甘特图
- Sprint / 敏捷统计
- OAuth / SSO

超出以上内容视为越界。

## 角色

系统级角色固定为三种：ADMIN / MEMBER / VIEWER。

### Admin

- 管理用户（含修改用户角色）
- 创建 Project
- 归档任意 Project
- 查看所有 Project 与 Issue（不受 Project 成员关系限制）
- 创建 Issue（任意 Project）
- 编辑任意 Issue
- 修改任意 Issue 状态
- 修改任意 Issue assignee
- 修改任意 Issue priority
- 评论任意 Issue
- 删除任意评论
- 管理 Project 成员（添加 / 移除）
- 查看审计日志
- 使用批量操作
- 使用统计 / Dashboard / Saved View / Preset View / Notification

### Member

- 查看自己可访问的 Project（需为 Project 成员）
- 创建 Issue（在自己所属 Project 内，可设置 priority）
- 编辑自己创建的 Issue
- 修改自己负责（assignee）的 Issue 状态
- 指派负责人
- 修改所属 Project 内 Issue 的 priority（不要求是创建者或负责人）
- 评论（自己所属 Project 的 Issue）
- 删除自己的评论
- 使用筛选 / 批量操作 / Saved View / Preset View / Notification
- 不可执行 Admin 专属操作（创建 / 归档 Project、管理成员、管理角色）

### Viewer

只读角色：

- 可查看有权限访问的 Project
- 可查看有权限访问的 Issue（含 priority，可筛选 / 排序）
- 可查看评论
- 可查看审计日志
- 可使用属于自己的个人能力（Notification 已读、Saved View 保存 / 删除）

明确禁止：

- 创建 Project
- 归档 Project
- 创建 / 编辑 Issue
- 修改状态
- 修改 assignee
- 修改 priority
- 评论
- 删除评论
- 添加 / 移除 Project 成员
- 批量写操作

### 角色与 Project 成员关系

系统级 role 与 Project membership 同时生效：

- role 决定用户具备哪类系统能力
- Project membership 决定 MEMBER / VIEWER 能访问哪些 Project 数据
- ADMIN 可跨 Project 访问所有数据
- MEMBER / VIEWER 必须是 Project 成员才能访问该 Project 下资源（非成员不可访问）

## 核心实体

User

- id
- email
- name
- role (ADMIN/MEMBER/VIEWER)
- createdAt
- updatedAt

规则：

- role 不可为空，仅允许三个合法枚举值
- 统一使用 name，不使用 displayName
- `/api/auth/me` 与 `/api/users` 返回该模型，不返回 passwordHash 与 session 内部字段
- 注册不接受 role 字段；首个注册用户引导为 ADMIN，其后注册用户为 MEMBER
- 角色只能由 ADMIN 修改，系统必须至少保留一名 ADMIN

Project

- name
- key
- description
- archived

Issue

- title
- description
- state (OPEN/CLOSED)
- closeReason (COMPLETED/NOT_PLANNED/DUPLICATE)
- priority (URGENT/HIGH/MEDIUM/LOW)
- createdById（创建者）
- assignee
- project

priority 规则：

- priority 不可为空，仅允许四个合法枚举值
- 新建 Issue 缺省为 MEDIUM
- priority 是团队协作排序属性：修改权限为 ADMIN 任意 Issue、MEMBER 所属 Project 内任意 Issue（不要求创建者或负责人）、VIEWER 只读
- Issue 列表可按 priority 精确筛选
- Issue 列表可按 priority 业务权重排序（URGENT > HIGH > MEDIUM > LOW，不使用字典序）

Comment

- content
- author
- issue

AuditLog

- 记录关键行为

## Issue 状态

状态模型采用 GitHub 风格的二态模型：

状态：

OPEN  
CLOSED

关闭原因：

COMPLETED  
NOT_PLANNED  
DUPLICATE

（OTHER 不是合法值，历史数据已迁移为 NOT_PLANNED）

允许转换：

OPEN → CLOSED  
CLOSED → OPEN

规则：

- OPEN 状态下 closeReason 必须为空
- CLOSED 状态下 closeReason 必须有值
- 关闭 Issue 时未指定 closeReason，默认为 COMPLETED
- 重新打开 Issue 时，closeReason 自动清空
- 传入非法 closeReason（如 OTHER）返回 VALIDATION_ERROR

## 功能

认证

- 用户可登录
- 所有写操作必须登录

项目

- Admin 创建
- Admin 归档（任意 Project）
- ADMIN 查看所有 Project；MEMBER / VIEWER 查看自己所属 Project

Issue

- Member / Admin 可创建（MEMBER 限自己所属 Project），创建时可设置 priority（缺省 MEDIUM）
- 创建者或 Admin 可编辑（title / description）
- 可指派负责人（assignee 必须是 Project 成员）
- 状态变更权限：ADMIN 任意 Issue；MEMBER 仅自己负责的 Issue
- priority 变更权限：ADMIN 任意 Issue；MEMBER 所属 Project 内任意 Issue；VIEWER 只读
- 状态变更必须合法（OPEN ↔ CLOSED）
- 可按 project / state / assignee / priority 过滤
- 可按创建时间或 priority 业务权重排序
- 批量操作（状态 / 指派）对 ADMIN 开放；MEMBER 逐条校验（状态变更要求为 assignee）；VIEWER 禁止

评论

- ADMIN 可评论任意 Issue 并删除任意评论
- MEMBER 可评论自己所属 Project 的 Issue，删除自己的评论
- VIEWER 只读

成员管理

- 仅 ADMIN 可添加 / 移除 Project 成员
- 移除保护：不可移除最后一名 Owner；成员存在未关闭 Issue 时不可移除

用户角色管理

- 仅 ADMIN 可修改用户角色（PATCH /api/users/:id/role）
- 不允许通过请求伪造角色
- 角色变更写入审计日志
- 不可降级最后一名 ADMIN
- 系统管理员（bootstrap admin）不可降级

系统初始化

- 系统首次初始化数据库时自动创建默认系统管理员：登录名 `admin`、初始密码 `admin123`、名称 Admin、角色 ADMIN
- 初始化幂等：已存在则不重复创建、不重置密码、不覆盖 name / role 与用户后续修改
- 默认管理员允许使用固定登录名 `admin` 登录；普通用户沿用 email 登录；UI 展示为 `admin` / `Admin`，不暴露内部占位 email
- 初始密码仅以 hash 存储；修改后不因重启恢复
- 默认管理员不可删除、不可降级（可修改自己的密码）

用户管理（User Management）

ADMIN 可以：

- 查看用户列表（Name / Email / Role / 创建时间）
- 创建用户（POST /api/users，含 name / email / role / password）
- 删除普通用户（软删除，DELETE /api/users/:id）
- 修改用户角色
- 重置普通用户密码（POST /api/users/:id/reset-password，不要求旧密码）

规则：

- MEMBER / VIEWER 无任何用户管理权限
- 不可删除：默认管理员、登录管理员自己、最后一名 ADMIN
- 用户删除不级联删除历史业务数据：其创建的 Issue、评论、审计日志保留；其被指派的 Issue 解除指派；Project 成员关系、通知、Saved View 删除
- 系统管理员密码仅其本人可修改（其他 ADMIN 不可重置）
- 用户管理操作写入审计日志（USER_CREATED / USER_DELETED / USER_PASSWORD_RESET / USER_ROLE_CHANGED）

Profile（个人主页）

所有登录用户（ADMIN / MEMBER / VIEWER）拥有 Profile（/profile），包含：

- 基本信息：Name / Email（或登录名）/ Role（只读）
- 我的项目：自己显式加入的 Project（ADMIN 也不因全局访问权而把全部 Project 算作"我的"）
- 分配给我的 Issues（最近若干条，可跳转完整列表筛选）
- @ 我的评论（复用通知数据源，含已读状态与评论锚点跳转）
- 修改自己的密码

密码（Password）

- 自助修改密码必须验证旧密码（PATCH /api/me/password）；新旧相同拒绝
- ADMIN 重置密码不要求旧密码
- 密码不少于 8 字符，不能以明文存储或记录
- 修改 / 重置密码写入审计日志，审计内容仅含操作者 / 目标用户 / 操作 / 时间

通知（Notification）

- 评论 @ 提及产生 MENTION 通知；Issue 指派变更产生 ASSIGNEE_CHANGED 通知
- 用户可查看自己的通知列表与未读数量
- 支持单条已读、批量已读、全部标记已读
- 用户只能操作自己的通知
- MENTION 通知可跳转到对应 Issue 的评论锚点；目标无权限 / 不存在时按 Issue 详情统一状态兜底

预设视图（Preset View）

- 提供固定预设视图：My Issues（指派给自己的）、Open Issues、Closed Issues
- 全角色可用（数据仍受 Project 访问边界限制）

自定义视图（Saved View）

- 用户可将当前筛选 / 排序条件（含 priority 筛选与排序）保存为命名的个人视图
- 用户只能查看 / 使用 / 删除自己的 Saved View
- 使用视图查询时 Issue 权限边界仍然生效

Dashboard 统计

- 展示 Issue 总数、Open / Closed 数量、closeReason 分布
- 支持按可访问 Project 切换统计范围
- 统计卡片可跳转到带对应筛选的 Issue 列表
- 全角色只读可用

审计  
必须记录：

- 创建 Issue
- 状态变更
- 指派变更
- priority 变更
- 标题或描述修改
- 删除评论
- 项目归档
- 角色变更
- 用户创建 / 删除 / 密码重置 / 密码修改
- 添加 / 移除 Project 成员
- 批量 Issue 操作（状态 / 指派）

## 验收流程

必须支持：

1. Admin 创建项目
2. Member 创建 Issue
3. 指派负责人
4. 状态变更（OPEN → CLOSED）
5. Admin 重新打开 Issue（CLOSED → OPEN）
6. 审计日志可追溯全部过程
