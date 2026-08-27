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
- 基础列表筛选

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
- 评论任意 Issue
- 删除任意评论
- 管理 Project 成员（添加 / 移除）
- 查看审计日志
- 使用批量操作
- 使用统计 / Dashboard / Saved View / Notification

### Member

- 查看自己可访问的 Project（需为 Project 成员）
- 创建 Issue（在自己所属 Project 内）
- 编辑自己创建的 Issue
- 修改自己负责（assignee）的 Issue 状态
- 指派负责人
- 评论（自己所属 Project 的 Issue）
- 删除自己的评论
- 使用筛选 / 批量操作 / Saved View / Notification
- 不可执行 Admin 专属操作（创建 / 归档 Project、管理成员、管理角色）

### Viewer

只读角色：

- 可查看有权限访问的 Project
- 可查看有权限访问的 Issue
- 可查看评论
- 可查看审计日志
- 可使用属于自己的个人能力（Notification 已读、Saved View 保存 / 删除）

明确禁止：

- 创建 Project
- 归档 Project
- 创建 / 编辑 Issue
- 修改状态
- 修改 assignee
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
- priority
- reporter
- assignee
- project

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

- Member / Admin 可创建（MEMBER 限自己所属 Project）
- 创建者或 Admin 可编辑（title / description）
- 可指派负责人（assignee 必须是 Project 成员）
- 状态变更权限：ADMIN 任意 Issue；MEMBER 仅自己负责的 Issue
- 状态变更必须合法（OPEN ↔ CLOSED）
- 可按 project / state / assignee 过滤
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

审计  
必须记录：

- 创建 Issue
- 状态变更
- 指派变更
- 标题或描述修改
- 删除评论
- 项目归档
- 角色变更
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
