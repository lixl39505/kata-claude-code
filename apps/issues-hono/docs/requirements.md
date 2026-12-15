# Requirements

本系统为单组织 Issue 管理系统，独立部署、面向其他项目提供追踪器服务：人类经 Web UI 操作，agent 与外部系统经 JSON REST API 接入（接入方式见随产品交付的 Tracker Doc 模板）。

目标：

- 支持基础任务流转
- 支持固定角色权限
- 支持审计记录
- 支持 agent / 外部系统作为追踪器接入
- 范围可控，便于增量修改

不属于项目管理平台。

本文件是本系统唯一的需求依据，自包含；任何其他文档、历史规格不再作为需求来源。

## 双轨接口

同一套业务规则同时经两个接口面暴露，行为不得分叉：

- **Web UI**：面向人类的服务端渲染界面
- **JSON REST API**：面向 agent / 外部系统与 UI 自身的完整接口

两轨共享同一业务规则与同一权限模型；API 的具体端点与格式由 `api-contract.md` 定义，本文只定义行为。

## 范围限制

仅支持：

- 单组织
- 固定 RBAC（系统级 ADMIN / MEMBER / VIEWER + Project 成员关系）
- 基础状态流转
- 多条件组合列表筛选（project / state / closeReason / assignee / priority / labels）与排序（创建时间 / 更新时间 / priority 业务权重）
- 效率型能力：批量操作（状态 / 指派）、预设视图、个人保存视图、Dashboard 统计、通知
- agent 接入：API Token 认证、Frontier 查询、标签、阻塞边与子票
- 追踪器接入面：JSON REST API + Tracker Doc 模板

不支持：

- 多组织
- 自定义角色 / 自定义权限
- 邮件
- 实时协作
- 文件附件
- 富文本（Issue 描述以原文存储与展示，不做格式解析与渲染）
- 搜索引擎
- 看板 / 甘特图
- Sprint / 敏捷统计
- OAuth / SSO
- 本地 markdown 文件适配层（不做仓库文件与追踪器数据之间的投影或双向同步）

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
- 删除任意 Issue
- 修改任意 Issue 状态
- 修改任意 Issue assignee
- 修改任意 Issue priority
- 编辑任意 Issue 标签
- 评论任意 Issue
- 删除任意评论
- 管理 Project 成员（添加 / 移除）
- 查看审计日志
- 使用批量操作
- 使用统计 / Dashboard / Saved View / Preset View / Notification
- 管理自己的 API Token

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
- 管理自己的 API Token
- 不可执行 Admin 专属操作（创建 / 归档 Project、管理成员、管理角色）

### Viewer

只读角色：

- 可查看有权限访问的 Project
- 可查看有权限访问的 Issue（含 priority，可筛选 / 排序）
- 可查看评论
- 可查看审计日志
- 可使用属于自己的个人能力（Notification 已读、Saved View 保存 / 删除、API Token 管理自己的）

明确禁止：

- 创建 Project
- 归档 Project
- 创建 / 编辑 / 删除 Issue
- 修改状态
- 修改 assignee
- 修改 priority
- 编辑标签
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
- name 在组织内唯一，创建重名按唯一性冲突处理（`@提及` 与展示均依赖 name 定位用户）
- 当前用户信息与用户列表返回该模型，不返回密码 hash 与会话内部字段
- 注册不接受 role 字段；首个注册用户引导为 ADMIN，其后注册用户为 MEMBER
- 角色只能由 ADMIN 修改，系统必须至少保留一名 ADMIN

Project

- id
- name
- key
- description
- archived

Issue

- number（对外全局自增编号，跨 Project 唯一且稳定，内部 id 不外露）
- title
- body（描述正文，原文存储与透传，不解析）
- state (OPEN/CLOSED)
- closeReason (COMPLETED/NOT_PLANNED/DUPLICATE)
- priority (URGENT/HIGH/MEDIUM/LOW)
- labels（字符串标签集合）
- createdById（创建者）
- assignee（可为空）
- project
- parent / children（子票关系，子票有序）
- 阻塞边（见下）

priority 规则：

- priority 不可为空，仅允许四个合法枚举值
- 新建 Issue 缺省为 MEDIUM
- priority 是团队协作排序属性：修改权限为 ADMIN 任意 Issue、MEMBER 所属 Project 内任意 Issue（不要求创建者或负责人）、VIEWER 只读
- Issue 列表可按 priority 精确筛选
- Issue 列表可按 priority 业务权重排序（URGENT > HIGH > MEDIUM > LOW，不使用字典序）

labels 规则：

- labels 是字符串集合，不预定义词表、不做枚举校验
- 写入语义为整体替换（以一次提交的集合为准，不做增量增删语义）
- 可按标签筛选；「无标签」是一个可筛选的桶
- 编辑权限与编辑 Issue 标题 / 描述一致（ADMIN 任意 Issue；MEMBER 限自己创建的 Issue；VIEWER 只读）

阻塞边（Blocked-by）

- 一张 Issue 对另一张 Issue 的有向依赖：「A 的阻塞边」指向阻塞 A 的 Issue（blocker）
- 被阻塞的 Issue 在所有 blocker 关闭之前不得视为就绪
- Frontier 语义依赖阻塞边的开闭状态（见 Frontier 一节）

子票关系（Parent / Sub-issues）

- Issue 可挂父票，形成父子关系；同一父票下的子票保持稳定顺序（按挂载顺序）
- 父子关系是组织结构，不隐含状态联动（父票关闭不级联子票）

Comment

- content
- author
- issue

AuditLog

- 记录关键行为（清单见「审计」一节）

API Token

- 归属用户（一个用户可持有多个）
- token 明文仅在创建时返回一次，此后仅以 hash 存储、不可查询
- 可撤销；撤销后立即失效
- 认证方式：HTTP Bearer；权限完全继承所属用户的角色与 Project 成员关系，不引入额外权限
- 经 API Token 执行的操作，操作者记为其归属用户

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
- 传入非法 closeReason（如 OTHER）按校验失败处理

## 功能

认证

- 人类用户可登录，获得会话级认证；agent / 外部系统凭 API Token（Bearer）认证
- 所有写操作必须经认证（人类会话或 API Token），未认证请求一律拒绝
- 权限完全由认证身份对应的用户角色与 Project 成员关系决定

项目

- Admin 创建
- Admin 归档（任意 Project）
- ADMIN 查看所有 Project；MEMBER / VIEWER 查看自己所属 Project

Issue

- Member / Admin 可创建（MEMBER 限自己所属 Project），创建时可设置 priority（缺省 MEDIUM）、assignee、labels、父票与阻塞边
- 创建者或 Admin 可编辑（title / body）
- 可指派负责人（assignee 必须是 Project 成员）
- 状态变更权限：ADMIN 任意 Issue；MEMBER 仅自己负责的 Issue
- priority 变更权限：ADMIN 任意 Issue；MEMBER 所属 Project 内任意 Issue；VIEWER 只读
- 认领语义：将 assignee 设为自己仅在该 Issue 当前无人负责时生效；已被指派时该操作按冲突处理
- 状态变更必须合法（OPEN ↔ CLOSED）
- 可按 project / state / closeReason / assignee / priority / labels 过滤（assignee 支持「无人」桶，labels 支持「无标签」桶；closeReason 精确匹配关闭原因，统计卡片跳转依赖此参数）
- 可按创建时间、更新时间或 priority 业务权重排序
- 批量操作（状态 / 指派）对 ADMIN 开放；MEMBER 逐条校验（状态变更要求为 assignee）；VIEWER 禁止

Frontier

- Frontier 是 open、未指派（assignee 为空）、且所有阻塞边已关闭（无 open blocker）的 Issue 集合
- 取用顺序为编号最小优先（number 升序）
- Frontier 作为一等查询能力提供，全角色可用（数据仍受 Project 访问边界限制）

标签

- 见核心实体 labels 规则；标签随 Issue 编辑接口整体替换

阻塞边与子票

- 可为 Issue 添加 / 移除阻塞边（权限与编辑该 Issue 一致）
- 可为 Issue 挂载 / 移除子票（权限与编辑该 Issue 一致）；子票顺序稳定
- Issue 详情可一次读取评论、阻塞边与子票

评论

- ADMIN 可评论任意 Issue 并删除任意评论
- MEMBER 可评论自己所属 Project 的 Issue，删除自己的评论
- VIEWER 只读

成员管理

- 仅 ADMIN 可添加 / 移除 Project 成员
- 移除保护：不可移除最后一名 Owner；成员存在未关闭 Issue 时不可移除

用户角色管理

- 仅 ADMIN 可修改用户角色
- 不允许通过请求伪造角色
- 角色变更写入审计日志
- 不可降级最后一名 ADMIN
- Bootstrap Admin（系统管理员）不可降级

系统初始化

- 系统首次初始化数据库时自动创建 Bootstrap Admin（系统管理员）：登录名 `admin`、初始密码 `admin123`、名称 Admin、角色 ADMIN
- 初始化幂等：已存在则不重复创建、不重置密码、不覆盖 name / role 与用户后续修改
- Bootstrap Admin 允许使用固定登录名 `admin` 登录；普通用户沿用 email 登录；UI 展示为 `admin` / `Admin`，不暴露内部占位 email
- 初始密码仅以 hash 存储；修改后不因重启恢复
- Bootstrap Admin 不可删除、不可降级（可修改自己的密码）

用户管理（User Management）

ADMIN 可以：

- 查看用户列表（Name / Email / Role / 创建时间）
- 创建用户（含 name / email / role / password）
- 删除普通用户（软删除）
- 修改用户角色
- 重置普通用户密码（不要求旧密码）

规则：

- MEMBER / VIEWER 无任何用户管理权限
- 不可删除：Bootstrap Admin、登录管理员自己、最后一名 ADMIN
- 用户删除不级联删除历史业务数据：其创建的 Issue、评论、审计日志保留；其被指派的 Issue 解除指派；Project 成员关系、通知、Saved View、其名下 API Token 删除
- Bootstrap Admin 密码仅其本人可修改（其他 ADMIN 不可重置）
- 用户管理操作写入审计日志（USER_CREATED / USER_DELETED / USER_PASSWORD_RESET / USER_ROLE_CHANGED）

Profile（个人主页）

所有登录用户（ADMIN / MEMBER / VIEWER）拥有 Profile，包含：

- 基本信息：Name / Email（或登录名）/ Role（只读）
- 我的项目：自己显式加入的 Project（ADMIN 也不因全局访问权而把全部 Project 算作「我的」）
- 分配给我的 Issues（最近若干条，可跳转完整列表筛选）
- @ 我的评论（复用通知数据源，含已读状态与评论锚点跳转）
- 修改自己的密码
- 管理自己的 API Token（创建时明文仅展示一次；可查看自己已有 Token 列表；可撤销）

密码（Password）

- 自助修改密码必须验证旧密码；新旧相同拒绝
- ADMIN 重置密码不要求旧密码
- 密码不少于 8 字符，不能以明文存储或记录
- 修改 / 重置密码写入审计日志，审计内容仅含操作者 / 目标用户 / 操作 / 时间

通知（Notification）

- 评论 @ 提及产生 MENTION 通知；Issue 指派变更产生 ASSIGNEE_CHANGED 通知
- 提及写法 `@<用户名>`：「@」须位于行首或空白之后，取其后到最近空白或行尾为止的片段，与用户名全等匹配（name 唯一，至多命中一人）；匹配仅在活跃用户中进行，自提及不产生通知
- 指派变更含创建 Issue 时直接指派；新负责人即操作者本人（认领 / 自指派）或解除指派时不产生通知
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
- 删除 Issue
- 删除评论
- 项目归档
- 角色变更
- 用户创建 / 删除 / 密码重置 / 密码修改
- 添加 / 移除 Project 成员
- 批量 Issue 操作（状态 / 指派）
- API Token 创建 / 撤销

审计规则：

- 审计日志仅 ADMIN 与 VIEWER 可读；MEMBER 未授予审计日志读取权限
- 经 API Token 执行的操作照常入审计，操作者为其归属用户

## 验收流程

必须支持：

1. Admin 创建项目
2. Member 创建 Issue
3. 指派负责人
4. 状态变更（OPEN → CLOSED）
5. Admin 重新打开 Issue（CLOSED → OPEN）
6. 审计日志可追溯全部过程
