# task-045-user-administration-and-profile.md

## 目标

补齐系统初始化用户、管理员用户管理与个人 Profile 能力，并同步收敛 Requirements / Architecture / Roadmap / Progress。

本任务包含三个部分:

1. 系统初始化时自动创建一个默认超级管理员账号
2. 扩展 ADMIN 用户管理能力
3. 增加登录用户 Profile 页面

明确不新增第四种角色。

继续沿用:

- `ADMIN`
- `MEMBER`
- `VIEWER`

本任务中的“超级管理员”指系统初始化时创建的第一个受保护 `ADMIN` 账号，而不是新的 `SUPER_ADMIN` Role。

## 一、系统初始化默认管理员

### 默认账号

系统首次初始化数据库时自动确保存在一个默认管理员:

```text
Username: admin
Password: admin123
Name: Admin
Role: ADMIN
```

说明:

- 默认管理员允许使用固定登录名 `admin`，登录凭据为 `admin / admin123`
- 不要求普通用户全面切换到 username 登录；普通用户仍沿用现有 email 身份模型
- 登录接口必须兼容 bootstrap admin 的 `admin` 登录，以及普通用户现有的 email 登录
- bootstrap admin 的内部 email 如现有 User Schema 强制要求 email，可使用系统内部占位值，但不得要求用户输入或记忆该值
- UI 上 bootstrap admin 的身份应展示为 `admin` / `Admin`，而不是暴露内部占位 email
- 密码必须按现有密码 hash 机制存储
- 数据库中不得存储明文 `admin123`

### 初始化语义

初始化必须幂等。

每次启动 / migration / seed 时:

- 如果 bootstrap admin `admin` 不存在:
  - 创建默认 ADMIN
- 如果已存在:
  - 不重复创建
  - 不自动重置密码
  - 不覆盖 name
  - 不覆盖 role
  - 不覆盖用户后续主动修改的数据

不得因为应用重启把管理员密码再次改回 `admin123`。

### Bootstrap Admin 保护

默认 bootstrap admin 必须受到最低限度保护:

- 不允许删除 bootstrap admin `admin`
- 不允许将其 role 从 ADMIN 降级
- 允许其修改自己的密码
- 允许其修改自己的 name（如果 Profile 当前支持 name 编辑；本任务不强制新增 name 编辑）

这样避免系统因为管理员误操作失去最终管理入口。

不新增数据库级 `SUPER_ADMIN` enum。

若当前 User Model 需要标识受保护账号，可以使用明确且最小的系统机制，例如:

- 固定 bootstrap admin 标识判断
- 或现有配置常量

除非代码结构确实需要，不建议新增 `isSuperAdmin` 数据库字段。

## 二、ADMIN 用户管理

### 用户管理页面

如果当前已经存在 ADMIN User Management 页面:

- 直接扩展现有页面
- 不新建第二套用户管理 UI

如果不存在:

新增:

`/admin/users`

仅 ADMIN 可访问。

MEMBER / VIEWER:

- 前端导航不可见
- 直接访问返回 FORBIDDEN / 重定向至无权限页面
- 后端用户管理 API 必须独立执行 ADMIN 权限校验

### 用户列表

显示至少:

- Name
- Email
- Role
- Created At

可保留现有其他字段。

默认 bootstrap admin 应有明确但不过度突出的标识，例如:

`System Admin`

### 添加用户

ADMIN 可以创建用户。

建议 API:

`POST /api/users`

输入:

```ts
{
  name: string
  email: string
  role: "ADMIN" | "MEMBER" | "VIEWER"
  password: string
}
```

如果当前已有注册 API:

- 不应让 ADMIN UI 直接复用“公开注册”语义
- 可以复用底层 create-user Service
- 管理员创建用户仍应通过 ADMIN-only API

校验:

- email 格式合法
- email 唯一
- name 非空
- role 合法
- password 满足当前密码规则

如果当前没有明确密码复杂度规则:

本任务最低要求:

- password 非空
- 最少 8 个字符

默认密码 `admin123` 正好为 8 个字符。

### 删除用户

ADMIN 可以删除普通用户。

建议:

`DELETE /api/users/:id`

必须阻止:

- 删除 bootstrap admin
- 删除当前登录 ADMIN 自己
- 删除不存在用户

用户被删除时必须评估关联数据:

- created Issue
- assigned Issue
- Comments
- AuditLog
- Notifications
- Project membership
- Saved Views

原则:

**不得级联删除历史业务数据。**

推荐处理:

- Project membership 删除
- Saved View 删除或按现有用户删除策略处理
- Notifications 删除或按现有策略处理
- assigned Issue 的 `assigneeId` 置空
- created Issue 的 `createdById` 历史关系必须保留可解释性
- Comments / AuditLog 历史必须保留

如果当前 DB 外键使 `createdById` / comment author 无法在删除 User 后保留历史，则优先采用现有软删除机制。

如果当前没有软删除:

允许在本任务中为 User 增加最小软删除能力，例如:

```ts
deletedAt: string | null
```

但仅当实际 FK / 历史数据约束需要。

不得为了“删除用户”直接 cascade delete Issue / Comment / AuditLog。

删除方案必须在修改前计划中明确说明。

### 重置用户密码

ADMIN 可以重置其他用户密码。

建议:

`POST /api/users/:id/reset-password`

输入:

```ts
{
  newPassword: string
}
```

规则:

- ADMIN-only
- 不要求旧密码
- 新密码使用当前 password hashing
- 不返回 hash
- 不写明文日志
- bootstrap admin 也可以由其本人在 Profile 修改密码

最简单安全规则:

- bootstrap admin 密码只能由 bootstrap admin 自己修改
- 其他用户密码可由任意 ADMIN 重置

### 修改用户 Role

如果当前用户管理页已经支持 Role 修改:

继续保留。

必须保持:

- ADMIN / MEMBER / VIEWER
- bootstrap admin 不允许降级
- 不允许通过 Role 修改破坏最后一个 ADMIN 保护

如果 Task 039 已经实现“最后一个 ADMIN 不可降级”，继续复用，不重复实现新规则。

### AuditLog

管理员操作应记录 AuditLog。

至少:

- USER_CREATED
- USER_DELETED
- USER_PASSWORD_RESET
- USER_ROLE_CHANGED（若现有已支持则复用）

密码相关 AuditLog:

只能记录:

- target user id
- actor user id
- action
- timestamp

不得记录:

- old password
- new password
- password hash

## 三、Profile 页面

### 路由

如果当前已有 Profile 页面:

- 扩展现有 Profile
- 不重复创建

如果不存在:

新增:

`/profile`

登录后的 ADMIN / MEMBER / VIEWER 均可访问。

App Shell 增加 Profile 入口。

推荐入口:

- 用户头像 / 用户名菜单
- 或主导航中的 Profile

不要求引入复杂用户菜单系统。

## Profile 内容

Profile 至少包含五个区域:

1. 基本信息
2. 我的项目
3. 分配给我的 Issues
4. @ 我的评论
5. 修改密码

### 基本信息

显示:

- Name
- Email
- Role

本任务不强制支持修改 email / role。

Role 只读。

### 我的项目

展示当前用户所属的 Project。

ADMIN:

- Profile 的“我的项目”仍表示自己显式加入的 Project membership
- 不因为 ADMIN 全局可访问所有 Project 就把所有 Project 都算作“我的项目”

MEMBER / VIEWER:

- 展示所属 Project

每个 Project 至少显示:

- Project Name
- Status / archived state（如果当前模型已有）
- 可点击进入 Project Detail

支持基本空状态。

本任务不要求在 Profile 中编辑 Project membership。

### 分配给我的 Issues

显示:

`assigneeId === currentUser.id`

至少显示:

- Issue title
- Project
- State
- Priority
- Updated At

可以点击进入 Issue Detail。

建议:

- 只展示最近若干条，例如 10 / 20 条
- 提供 `View all` 跳转到 Issue List 的 existing assignee filter

优先复用现有 Issue List filter。

不要为 Profile 重复实现完整 Issue Table。

### @ 我的评论

这里定义为:

**评论内容中 mention 当前用户而产生的 mention 记录 / 通知。**

优先复用现有 Notification / Mention 数据源，而不是重新全文扫描所有 Comments。

Profile 中展示最近 @ 当前用户的评论。

至少显示:

- 谁 @ 了我
- 评论摘要
- Issue
- 时间
- read / unread（如果现有 Notification 模型可直接提供）
- 点击跳转到对应 Issue + comment anchor/context

规则:

- 只能看到 @ 当前用户的内容
- 不得通过 Profile 暴露无权访问 Project 的评论
- 数据边界继续遵守 Project access

建议直接复用现有 mention notification 查询。

不得新增第二套 mention 存储。

### 修改自己的密码

所有登录用户:

- ADMIN
- MEMBER
- VIEWER

都可以修改自己的密码。

建议 API:

`PATCH /api/me/password`

输入:

```ts
{
  oldPassword: string
  newPassword: string
}
```

必须:

1. requireAuthenticatedUser
2. 校验 oldPassword
3. newPassword 满足密码规则
4. hash newPassword
5. 更新数据库
6. 不返回密码 hash
7. 成功后给出明确 UI feedback

旧密码错误:

- 返回明确业务错误
- 不修改密码

新旧密码相同:

建议拒绝:

`VALIDATION_ERROR`

最低密码规则:

- 至少 8 字符

如果系统已有更严格密码策略，继续沿用更严格规则。

### Session 行为

修改密码后:

优先保持当前 session 继续有效，避免本任务扩展 session invalidation 体系。

如果当前 Auth 架构已经支持 session version / revoke:

可以按现有架构使其他 session 失效。

不得为了本 Task 新建完整 Session Management 功能。

### Password UI

Profile 增加:

- Current password
- New password
- Confirm new password
- Save

要求:

- 所有 password input 为 password 类型
- 不保存到前端持久化状态
- 不写入 URL
- 不写入 client log
- submit 中防重复
- 成功后清空输入框
- 失败时保留合理反馈

## API 汇总

### ADMIN Create User

`POST /api/users`

```ts
{
  name,
  email,
  role,
  password
}
```

### ADMIN Delete User

`DELETE /api/users/:id`

### ADMIN Reset Password

`POST /api/users/:id/reset-password`

```ts
{
  newPassword
}
```

### Current User Profile

可复用:

`GET /api/auth/me`

如果现有 `/api/auth/me` 只返回基础身份，不要塞入 projects/issues/mentions 大聚合数据。

建议 Profile 独立查询:

- Projects 使用 membership 查询
- Issues 使用 assignee filter
- Mentions 使用 Notification API

如果现有 API 已支持上述查询，前端直接组合现有 APIs，不强制新增 Route。

原则:

- 优先复用现有 API
- 不创建重复 API
- `/api/auth/me` 保持轻量

### Change Password

`PATCH /api/me/password`

```ts
{
  oldPassword,
  newPassword
}
```

## Service 权限

### ADMIN User Management

所有写操作必须:

- requireAuthenticatedUser
- requireRole(ADMIN)

Frontend guard 不是安全边界。

### Profile

Profile 读取:

- requireAuthenticatedUser

数据查询必须自动绑定:

`currentUser.id`

不得允许客户端传任意 userId 来读取“我的项目 / 我的 Issues / @我的评论”。

例如不要设计:

`GET /api/profile?userId=xxx`

### Change Own Password

只能修改:

`currentUser.id`

客户端不得指定 target user id。

## 前端导航

App Shell 增加 / 确认:

### ADMIN

- User Management
- Profile

### MEMBER

- Profile

### VIEWER

- Profile

User Management 仅 ADMIN 可见。

Profile 所有登录用户可见。

## 测试用例

### Bootstrap Admin

首次初始化:

- 创建 bootstrap admin `admin`
- role = ADMIN
- name = Admin
- password `admin123` 可登录
- DB 不存明文密码

重复初始化:

- 不重复创建
- 不重置已修改密码
- 不覆盖 name
- 不覆盖 role

### Bootstrap Admin Protection

- 删除 bootstrap admin -> FORBIDDEN
- 降级 bootstrap admin -> FORBIDDEN
- bootstrap admin 可修改自己的密码

### Create User

ADMIN:

- 成功创建 MEMBER
- 成功创建 VIEWER
- 可创建 ADMIN
- email 重复 -> CONFLICT / VALIDATION_ERROR 按现有错误模型
- 非法 role -> VALIDATION_ERROR
- 密码不足 8 字符 -> VALIDATION_ERROR

MEMBER / VIEWER:

- FORBIDDEN

### Delete User

- ADMIN 删除普通用户成功
- MEMBER / VIEWER 被拒
- 不能删除自己
- 不能删除 bootstrap admin
- 删除后历史 Issue / Comment / AuditLog 不丢失
- assigned Issue 按确定方案正确解绑
- Project membership 正确清理

### Reset Password

- ADMIN 重置普通用户密码成功
- 新密码可以登录
- 旧密码不能继续登录
- MEMBER / VIEWER 无权重置
- AuditLog 不含明文密码 / hash
- bootstrap admin 密码保护规则生效

### Profile Access

ADMIN / MEMBER / VIEWER:

- 均能访问自己的 Profile

未登录:

- UNAUTHORIZED

### My Projects

- 只返回 current user membership
- MEMBER / VIEWER 不看到未加入 Project
- ADMIN 不因为全局权限而把所有 Project 都算作“我的项目”

### Assigned Issues

- 仅返回 assigneeId=currentUser.id
- 包含 project/state/priority
- View all 跳转 filter 正确

### Mentions

- 仅返回 mention 当前用户的评论 / notification
- 不返回 mention 其他用户
- 点击跳转 Issue / comment context 正确
- 不绕过 Project access

### Change Own Password

正确旧密码:

- 更新成功
- 新密码可登录

旧密码错误:

- 返回错误
- 密码不变

新旧相同:

- VALIDATION_ERROR

新密码过短:

- VALIDATION_ERROR

用户 A:

- 无法通过该 API 修改用户 B 密码

### Profile Password UI

- Confirm mismatch 不提交
- submitting 防重复
- 成功清空密码字段
- 错误反馈可见

### Regression

必须继续通过:

- Login
- `/api/auth/me`
- ADMIN / MEMBER / VIEWER RBAC
- Task 042 batch optimistic locking
- Task 043 priority
- Project membership
- Issue assignment
- Comments / mentions
- Notification
- AuditLog
- Saved View
- Dashboard

## Requirements 更新

`specs/requirements.md` 必须正式增加 / 调整:

### 系统初始化

- 首次初始化创建默认 bootstrap ADMIN
- 登录名: admin
- 初始密码: admin123
- 初始化幂等
- bootstrap admin 不可删除 / 降级

### User Management

ADMIN 可以:

- 查看用户
- 创建用户
- 删除普通用户
- 修改 role
- 重置普通用户密码

明确:

- MEMBER / VIEWER 无用户管理权限

### Profile

所有登录用户拥有 Profile。

正式定义:

- 基本信息
- 我的项目
- 分配给我的 Issues
- @ 我的评论
- 修改自己的密码

### Password

定义:

- 自助修改密码必须验证旧密码
- ADMIN reset password 不要求旧密码
- 密码不能以明文存储

## Architecture 更新

`specs/architecture.md` 必须描述:

- bootstrap admin 初始化机制
- 幂等规则
- bootstrap admin protection
- password hashing
- ADMIN User Management API / Service
- User 删除的数据一致性策略
- Password Reset
- Profile 页面数据来源
- My Projects 查询边界
- Assigned Issues 查询边界
- Mention / Notification 复用
- Change Own Password API
- AuditLog
- 权限边界
- Session 行为

如果为用户删除增加 soft delete:

必须同步 User entity / DB schema / query semantics。

## Roadmap 更新

`specs/roadmap.md`:

- 将 Task 045 作为实际使用阶段发现的用户生命周期 / Profile 补全
- 不重新开启新的大 Phase
- 保持主阶段:
  - 实际使用
  - Bug Fix
  - 按需迭代

记录:

User Administration + Profile

为按需产品补全项。

## Progress 更新

`specs/progress.md`:

Task 045 完成后记录:

- bootstrap admin
- ADMIN 用户添加 / 删除 / reset password
- Profile
- My Projects
- Assigned Issues
- Mentions
- Change Own Password

更新当前产品能力清单。

如果 Task 044 Final Verdict 为 READY_WITH_OBSERVATIONS:

记录:

- F-006“注册仅 API 无 UI”不再需要以原问题形式跟踪
- 因本 Task 提供 ADMIN 创建用户能力，系统不依赖公开 Register UI 完成正常用户创建流程
- 是否保留公开 `/api/auth/register` 应按现有产品策略记录，不在本 Task 强制删除

F-007 / F-009 继续保持 LOW observation。

## 完成与交付标准

前置:

修改前先输出变更计划，用户确认后再执行。

变更计划必须特别说明:

- bootstrap admin 初始化落点
- 删除用户的数据一致性策略
- 是否需要 soft delete
- 复用哪些现有 Profile / Notification / Issue API
- Password reset 与 own-password 两套权限边界

必须交付:

- [ ] 默认管理员登录名 admin
- [ ] 初始密码 admin123
- [ ] 密码仅 hash 存储
- [ ] 初始化幂等
- [ ] 不自动重置已修改密码
- [ ] bootstrap admin 不可删除
- [ ] bootstrap admin 不可降级
- [ ] ADMIN User Management 页面
- [ ] ADMIN 添加用户
- [ ] ADMIN 删除普通用户
- [ ] ADMIN 重置普通用户密码
- [ ] Role 管理无回归
- [ ] 用户删除不破坏业务历史
- [ ] User Management AuditLog
- [ ] Profile 页面
- [ ] Profile 基本信息
- [ ] My Projects
- [ ] Assigned Issues
- [ ] @ Mentions
- [ ] 修改自己的密码
- [ ] old password 校验
- [ ] 新密码 hash
- [ ] Profile 导航入口
- [ ] ADMIN-only 管理导航
- [ ] Requirements 更新
- [ ] Architecture 更新
- [ ] Roadmap 更新
- [ ] Progress 更新
- [ ] bootstrap tests
- [ ] user management tests
- [ ] profile tests
- [ ] password tests
- [ ] RBAC regression
- [ ] typecheck 通过
- [ ] lint 通过
- [ ] 全量 tests 通过
- [ ] 不执行 E2E

完成条件:

- [ ] 新安装系统无需手工调用 API 即存在可登录 ADMIN
- [ ] admin / admin123 可以完成首次登录
- [ ] 默认密码修改后不会因重启恢复
- [ ] ADMIN 可以完成用户生命周期管理
- [ ] 用户删除不会误删 Issue / Comment / AuditLog 历史
- [ ] 所有登录用户都有可达 Profile
- [ ] Profile 数据严格绑定 currentUser
- [ ] 用户可以安全修改自己的密码
- [ ] MEMBER / VIEWER 无管理员用户写权限
- [ ] Specs 与实现一致
- [ ] 所有相关测试通过

## 后续动作

Task 045 完成后:

不自动创建 Task 046。

继续进入:

- 实际使用
- Bug Fix
- 按需迭代

如果实际使用发现:

- 公开注册是否应该删除
- 邀请用户
- 邮件重置密码
- 忘记密码
- Session Management
- 用户头像
- Profile 编辑 name/email
- User soft delete / restore 管理
- 用户搜索 / 分页

再分别建立后续需求。

以上能力均不应在 Task 045 中顺手扩展。
