# task-039-rbac-and-core-model-alignment.md

## 目标

实现: 用户级 RBAC 与核心模型一致性修复

必须包含:

- 实现系统级用户角色:
  - ADMIN
  - MEMBER
  - VIEWER
- User 模型统一为:
  - id
  - email
  - name
  - role
  - createdAt
  - updatedAt
- 将 closeReason 统一为:
  - COMPLETED
  - NOT_PLANNED
  - DUPLICATE
- 移除 OTHER closeReason
- 将现有权限规则全面对齐 `specs/requirements.md`
- 修复数据库、Service、Validator、API、前端类型与权限展示
- 更新 `specs/requirements.md`
- 更新 `specs/architecture.md`
- 更新 `specs/roadmap.md`
- 更新 `specs/progress.md`

明确不实现:

- 自定义角色
- 自定义权限
- 多组织 RBAC
- Project 级自定义角色体系
- 权限配置后台
- OAuth / SSO
- Issue title / description 编辑 UI
- Comment 删除 UI

## 变更范围

修改模块:

- User 数据模型
- Auth Service
- User Service
- Project Service
- Project Member Service
- Issue Service
- Issue State Service
- Assignee Service
- Comment Service
- Audit Service
- Notification Service
- Validator
- API
- 前端 Auth / 权限判断
- 数据迁移
- Requirements / Architecture / Roadmap / Progress 文档

依赖模块:

- SQLite
- Auth 模块
- 统一错误模型
- Project 成员模型
- 事务一致性能力
- 前端 API Client

允许修改目录:

- /app/api/**
- /app/**
- /components/**
- /lib/auth/**
- /lib/services/**
- /lib/validators/**
- /lib/db/**
- /lib/errors/**
- /lib/api/**
- /lib/ui/**
- /specs/requirements.md
- /specs/architecture.md
- /specs/roadmap.md
- /specs/progress.md

## 核心模型

### User

统一为:

{
  id: string,
  email: string,
  name: string,
  role: "ADMIN" | "MEMBER" | "VIEWER",
  createdAt: string,
  updatedAt: string
}

规则:

- role 不可为空
- role 仅允许 ADMIN / MEMBER / VIEWER
- 不再使用 displayName
- API / 前端 / Service / DB 类型必须统一使用 name
- `/api/auth/me` 返回结构必须与该模型一致
- `/api/users` 不得返回 passwordHash 或 session 信息

### closeReason

统一为:

{
  closeReason: "COMPLETED" | "NOT_PLANNED" | "DUPLICATE" | null
}

规则:

- OPEN 状态下 closeReason 必须为 null
- CLOSED 状态下 closeReason 必须有值
- 关闭 Issue 时未指定 closeReason，默认 COMPLETED
- CLOSED → OPEN 时自动清空 closeReason
- OTHER 不再是合法值
- 数据库、Zod、TypeScript 类型、API、UI、测试、文档中必须全部移除 OTHER

## RBAC 规则

### ADMIN

权限:

- 管理用户
- 创建 Project
- 归档任意 Project
- 查看所有 Project
- 查看所有 Issue
- 创建 Issue
- 编辑任意 Issue
- 修改任意 Issue 状态
- 修改任意 Issue assignee
- 评论任意可访问 Issue
- 删除任意评论
- 管理 Project 成员
- 查看审计日志
- 使用批量操作
- 使用统计 / Dashboard / Saved View / Notification

### MEMBER

权限:

- 查看自己可访问的 Project
- 创建 Issue
- 编辑自己创建的 Issue
- 修改自己负责的 Issue 状态
- 指派负责人
- 评论
- 删除自己的评论
- 使用筛选 / 批量操作 / Saved View / Notification
- 不可执行 Admin 专属操作

Project 访问边界:

- MEMBER 仍需要是 Project 成员，才能访问该 Project 下资源
- 非 Project 成员不得访问 Project 下数据

### VIEWER

权限:

- 只读
- 可查看有权限访问的 Project
- 可查看有权限访问的 Issue
- 可查看评论
- 可查看审计日志
- 不得执行任何业务写操作

明确禁止:

- 创建 Project
- 归档 Project
- 创建 / 编辑 Issue
- 修改状态
- 修改 assignee
- 评论
- 删除评论
- 添加 / 移除 Project 成员
- 批量写操作

## 权限模型关系

系统级 role 与 Project 成员关系同时生效:

- role 决定用户具备哪类系统能力
- Project membership 决定用户能访问哪些 Project 数据
- ADMIN 可跨 Project 访问所有数据
- MEMBER / VIEWER 仍受 Project membership 约束

最终权限校验:

- 必须在 Service 层执行
- API 层不得自行拼接权限规则
- 前端权限判断仅用于 UI 展示，不得替代后端鉴权

## API

### 获取当前用户

GET /api/auth/me

输入:

无

默认值:

无

输入约束:

- 必须已登录

输出:

{
  id: string,
  email: string,
  name: string,
  role: "ADMIN" | "MEMBER" | "VIEWER",
  createdAt: string,
  updatedAt: string
}

输出约束:

- 不得返回 passwordHash / token / session 内部字段

### 获取用户列表

GET /api/users

输入:

无

默认值:

无

输入约束:

- 必须已登录
- 具体可见范围按现有系统约束处理

输出:

{
  items: Array<{
    id: string,
    email: string,
    name: string,
    role: "ADMIN" | "MEMBER" | "VIEWER",
    createdAt: string,
    updatedAt: string
  }>,
  total: number
}

输出约束:

- 不得返回 passwordHash

### 用户角色管理

若现有后端尚不存在角色更新入口，本任务需要补充最小角色管理 API。

建议:

PATCH /api/users/:id/role

输入:

{
  role: "ADMIN" | "MEMBER" | "VIEWER"
}

默认值:

无

输入约束:

- 仅 ADMIN 可修改用户角色
- 不得提交非法 role
- 不允许通过 request 中伪造当前用户角色绕过权限
- 若系统需要至少保留一名 ADMIN，应在变更计划中确认并实现保护

输出:

{
  id: string,
  role: "ADMIN" | "MEMBER" | "VIEWER",
  updatedAt: string
}

输出约束:

- 返回数据库真实结果
- 角色变更必须写入审计日志

### Issue 状态更新

PATCH /api/issues/:id/state

输入:

{
  state: "OPEN" | "CLOSED",
  closeReason?: "COMPLETED" | "NOT_PLANNED" | "DUPLICATE",
  expectedUpdatedAt: string
}

默认值:

- CLOSED 且未提供 closeReason 时默认为 COMPLETED

输入约束:

- OPEN 时不得提供 closeReason
- CLOSED 时 closeReason 必须属于合法枚举
- OTHER 必须返回 VALIDATION_ERROR
- 状态权限必须按 ADMIN / MEMBER / VIEWER 规则执行

输出:

{
  id: string,
  state: "OPEN" | "CLOSED",
  closeReason: "COMPLETED" | "NOT_PLANNED" | "DUPLICATE" | null,
  updatedAt: string
}

输出约束:

- 返回真实最新数据

## 数据迁移

必须包含:

### User role migration

- 为 users 增加 role 字段（如尚不存在）
- role 必须非空
- role 必须满足合法枚举
- 现有用户必须有明确迁移策略
- 不允许迁移后存在 role = null

默认迁移策略:

- 若当前系统无法区分历史用户角色:
  - 第一个或现有系统管理员账号迁移为 ADMIN
  - 其余历史用户迁移为 MEMBER
- 若已有可推导角色信息，应优先按真实数据迁移
- 具体执行方案必须在变更计划中说明

### User name migration

- 若数据库当前使用 displayName，统一迁移到 name
- 保证数据不丢失
- 迁移后代码不得继续依赖 displayName

### closeReason migration

- 现有 OTHER 数据必须迁移为合法值
- 默认迁移为 NOT_PLANNED
- migration 后不得存在 OTHER
- migration 必须可重复执行
- migration 必须在事务中执行

## 前端调整

### Auth / CurrentUser

必须:

- CurrentUser 类型增加 role
- 统一 displayName → name
- App Shell 显示 name
- 不再保留“role 尚未实现”的兼容逻辑

### 权限 UI

必须按 role + Project membership 调整:

ADMIN:

- 展示 Admin 可执行操作

MEMBER:

- 仅展示自身权限允许的写操作

VIEWER:

- 所有业务写操作入口隐藏或禁用
- 页面保持完整只读能力

至少覆盖:

- Project 创建
- Project 归档
- Project 成员管理
- Issue 创建
- Issue 状态修改
- Issue assignee 修改
- 评论创建
- 评论删除（具体 UI 在下一任务完成，但权限基础必须在本任务提供）
- 批量操作
- 用户角色管理入口（如实现最小 UI）

### closeReason UI

必须:

- 删除 OTHER 选项
- 仅显示:
  - COMPLETED
  - NOT_PLANNED
  - DUPLICATE

## 文档修订要求

### specs/requirements.md

必须修正:

- User 模型统一为 id / email / name / role / createdAt / updatedAt
- role 统一为 ADMIN / MEMBER / VIEWER
- closeReason 删除 OTHER
- 权限规则与最终实现保持一致
- Project membership 与系统级 role 的关系明确
- Admin / Member / Viewer 的写操作边界明确

### specs/architecture.md

必须修正:

- 删除“用户级 role 尚未实现”的描述
- CurrentUser 类型加入 role
- User 实体统一使用 name
- closeReason 删除 OTHER
- 权限模型统一为系统 role + Project membership
- 修正所有旧权限约束
- 更新架构图 / Service 依赖（如角色管理新增 User API）
- 修正与实际实现不一致的状态 / API 命名

### specs/roadmap.md

必须修正:

- 去除过期“当前阶段”描述
- 根据实际完成情况标记 Phase 1–4 状态
- RBAC 应视为正式完成能力
- 不增加超出 Requirements 的新路线

### specs/progress.md

必须修正:

- 当前阶段改为真实状态
- 增加 RBAC 完成记录
- 增加 User 模型统一记录
- 增加 closeReason 枚举收敛记录
- 清理已完成但仍列为风险 / 待决的问题

## 测试用例

### User 模型一致

`/api/auth/me` 与 `/api/users` 使用 id / email / name / role / createdAt / updatedAt

### displayName 移除

代码、API 类型与主要 UI 不再依赖 displayName

### ADMIN 创建 / 归档 Project

ADMIN 可创建与归档 Project

### MEMBER Project 权限

MEMBER 仅能访问自己所属 Project

### VIEWER 只读

VIEWER 对所有业务写接口返回 FORBIDDEN

### ADMIN 跨 Project 访问

ADMIN 可访问全部 Project 与 Issue

### MEMBER 创建 Issue

MEMBER 在自己所属 Project 可创建 Issue

### MEMBER 编辑自己 Issue

MEMBER 可编辑自己创建的 Issue，不可编辑其他 MEMBER 创建的 Issue

### MEMBER 状态变更

MEMBER 仅可修改自己负责 Issue 的状态

### ADMIN 状态变更

ADMIN 可修改任意 Issue 状态

### 评论权限

MEMBER 可发表评论与删除自己的评论

### ADMIN 删除评论

ADMIN 可删除任意评论

### VIEWER 评论限制

VIEWER 不可发表评论或删除评论

### Project 成员管理

仅符合权限规则的用户可添加 / 移除 Project 成员

### 角色修改权限

非 ADMIN 修改 role 必须返回 FORBIDDEN

### closeReason 合法值

COMPLETED / NOT_PLANNED / DUPLICATE 均可正常使用

### OTHER 被拒绝

传入 OTHER 必须返回 VALIDATION_ERROR

### closeReason migration

历史 OTHER 数据迁移后不再存在

### UI VIEWER 只读

VIEWER 登录后所有写操作入口均不可用，但读取功能正常

### UI ADMIN 权限

ADMIN 登录后可看到对应管理操作

### 回归测试

现有 Project / Issue / Notification / Saved View / Dashboard / Activity 能力均保持正常

## 完成与交付标准

前置:

修改前先输出变更计划, 用户确认后再执行.

必须交付:

- [ ] users.role 数据模型与 migration
- [ ] User name 字段统一
- [ ] ADMIN / MEMBER / VIEWER 后端权限实现
- [ ] Service 层权限规则全面收敛
- [ ] 最小角色管理 API
- [ ] 角色变更审计日志
- [ ] closeReason OTHER 移除
- [ ] closeReason 数据 migration
- [ ] Zod / TypeScript / API 类型同步
- [ ] 前端 CurrentUser role 接入
- [ ] 前端权限展示逻辑修复
- [ ] 前端 closeReason 选项修复
- [ ] `specs/requirements.md` 更新
- [ ] `specs/architecture.md` 更新
- [ ] `specs/roadmap.md` 更新
- [ ] `specs/progress.md` 更新
- [ ] 测试用例补齐并通过

完成条件:

- [ ] 功能闭环可用
- [ ] 权限正确
- [ ] 数据边界正确
- [ ] 无越界功能实现
- [ ] 所有逻辑可测试
- [ ] 所有单元测试全部通过
- [ ] Requirements / Architecture / Roadmap / Progress 与实现一致
- [ ] 现有核心功能无回归

## 后续动作

任务完成后:

- 重新审计 `specs/requirements.md` 与实际实现的一致性
- 下一任务只处理剩余 UI 功能闭环:
  - Issue title / description 编辑 UI
  - Comment 删除 UI
- 不在本任务继续扩展新的业务能力
