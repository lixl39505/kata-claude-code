# 开发进度（Progress）

## 当前阶段

- Phase: 全部 Phase 1–4 已完成（Core Foundation / Collaboration / Productivity / Hardening）
- 剩余 UI 功能闭环（Issue 编辑 / 评论删除）已完成, 进入实际使用、Bug Fix 与按需迭代阶段

## 已完成能力

- 用户认证（register / login / session）
- Project 基础能力（创建 / 列表 / 访问控制）
- Issue 基础能力（创建 / 列表 / 详情）
- Issue 状态流转（GitHub 风格二态模型 + 关闭原因）
- Issue 审计日志（创建 / 状态变更记录 / 分页查询）
- Issue 评论（创建 / 列表）
- Issue 评论 @ 提及（识别 / 验证 / 保存）
- Issue 指派（assignee）
- Project 成员管理（添加 / 移除 / 列表）
- Project 访问边界（成员可见 / 非成员不可访问）
- Issue assignee 约束（必须是 Project 成员）
- Issue 批量操作（状态 / 指派）
- Issue 预设视图（My Issues / Open Issues / Closed Issues）
- Issue 关闭原因统计（按 closeReason 统计 CLOSED Issue 数量）
- Issue Dashboard 统计（总数 / 状态分布 / 关闭原因统计）
- 基础通知能力（mention / assignee 变更通知 / 已读标记）
- 通知未读计数与批量已读（未读数量查询 / 批量标记已读 / 全部标记已读）
- 用户自定义视图（保存筛选条件 / 创建视图 / 列表视图 / 删除视图 / 使用视图查询 Issue）
- 数据库索引优化（Issue 查询索引 / Notification 查询索引 / AuditLog 查询索引 / 查询路径验证）
- API 统一错误处理（统一错误响应结构 / 错误码映射 / 错误信息脱敏 / 完整测试覆盖）
- 基础安全加固（统一认证授权检查 / 输入验证覆盖 / 敏感数据保护 / 架构规范修复）
- 事务一致性收敛（关键写操作事务保护 / 审计日志扩展 / 删除评论功能 / 事务回滚测试）
- 运行时日志与基础可观测性（Logger 模块 / requestId 机制 / 敏感信息脱敏 / 关键写操作日志 / 错误日志记录）
- 健康检查与迁移版本追踪（GET /api/health / 迁移状态检查 / 数据库连接验证 / 无认证访问）
- 数据库迁移治理（统一 migration 记录表 / 可重复执行机制 / 启动时自动执行 / 事务一致性保护 / 失败回滚与日志）
- 前端应用壳与主导航（登录后主布局 / Projects·Issues·Notifications·Dashboard 导航 / 当前用户展示 / 退出登录 / 未读通知徽标 / 登录态保护 / 最小登录表单 / 前端 API client 基础封装）
- Project 归档后端能力（projects.archived 列 / PATCH /api/projects/:id/archive / PROJECT_ARCHIVED 审计 / 幂等归档 / 仅 Project Owner 可归档）
- Project 前端管理界面（列表 / 创建 / 详情 / 成员展示 / 归档交互 / 权限控制可见操作 / loading / empty / error 状态 / 通用表单组件）
- 评论权限修正（项目成员可读写评论, 对齐 requirements 权限模型）
- Issue 核心前端界面（列表 / 筛选 / 分页 / 创建 / 详情 / 状态切换与 closeReason / assignee 修改 / 评论列表与发表 / 乐观锁 CONFLICT 处理 / URL query 筛选保持）
- 用户列表 API（GET /api/users / Service 层 passwordHash 脱敏 / 成员候选来源）
- members 路由 Next 16 params 修复（Promise params + 路径参数校验）
- 前端路由 slug 冲突修复（projects/[id] 与 projects/[projectId] 冲突导致 dev server 无法启动）
- Project 成员管理前端界面（成员列表 / Owner 添加与移除 / 候选用户下拉 / 重复添加・未关闭 Issue 阻塞・最后 Owner 保护错误提示 / 非 Owner 只读）
- 通知中心前端界面（通知列表 / 未读已读视觉状态 / 单条・批量・全部已读 / mention 评论锚点跳转 / 窗口事件同步导航未读徽标）
- Issue 效率型前端界面（高级筛选与排序 / URL query 状态恢复 / 批量选择・关闭・重开・指派 / 预设视图 / Saved View 创建・使用・删除）
- Issue Dashboard 前端界面（Total / Open / Closed 统计卡片 / closeReason 分布 / Project 范围切换 / 统计到 Issue 列表跳转 / loading・empty・error 状态）
- Issue 活动记录前端界面（详情页只读 Activity 区块 / 真实 action 枚举文案映射 / 操作人名称解析与 actorId 退化 / 加载更多 / 共享 formatTime）
- 前端 UI 一致性与交互反馈收敛（共享错误映射 friendlyApiError / Toast 反馈机制 / ConfirmDialog 替代 window.confirm / 表单 required・字段错误・FormSelect・FormError 统一 / 401 会话过期统一登录处理 / 状态组件 page・inline 变体 / 响应式修复 / 重复提交保护）
- 用户级 RBAC 正式落地（系统级 ADMIN / MEMBER / VIEWER 三角色 / 权限规则收敛至 lib/services/permissions.ts 并在 Service 层统一执行 / ADMIN 跨 Project 访问 / MEMBER 项目边界 + assignee 状态变更 + 创建者编辑边界 / VIEWER 全业务写禁止 / 最小角色管理 API PATCH /api/users/:id/role + 最后一名 ADMIN 保护 + USER_ROLE_CHANGED 审计 / 前端 role 接入与权限显隐 / 最小角色管理 UI /admin/users）
- User 模型统一（id / email / name / role / createdAt / updatedAt; displayName 全链路移除, members・mentions・通知作者统一 name; /api/auth/me 与 /api/users 返回统一模型, /api/users 改为 { items, total } 并包含 role）
- closeReason 枚举收敛确认（合法值固定 COMPLETED / NOT_PLANNED / DUPLICATE; 历史 OTHER 数据经 migration 010 迁移为 NOT_PLANNED; Zod / TypeScript / API / UI / 测试全部无 OTHER）
- Issue 剩余核心 UI 功能闭环（title / description 详情页内联编辑 IssueEditForm・权限入口 ADMIN 任意 / MEMBER 创建者 / VIEWER 无・乐观锁与 CONFLICT 共享 banner 重载重试・校验错误保留输入; 评论删除 UI・ConfirmDialog 确认・权限入口 ADMIN 任意 / MEMBER 自己的 / VIEWER 无・失败评论保留; PATCH /api/issues/:id 响应修正为返回完整 Issue）
- Issue 批量操作乐观锁对齐（task-042-batch-optimistic-locking, 关闭 Task 041 审计 F-003 HIGH）: 批量请求改为 `issues: [{ id, expectedUpdatedAt }]` 逐目标携带版本, Validator 强制版本字段与 id 去重并拒绝旧 issueIds 形状; Service 在同一事务内逐条真实版本校验, 任一 CONFLICT 整体 rollback（含 AuditLog 等同事务副作用）, ADMIN 不绕过; DB 层 UPDATE 语句携带 updated_at 版本条件（原子保护）; 修复批量事务 Promise 未 await 导致失败仍返回 success 的缺陷; 前端提交列表所见版本, CONFLICT 显示统一 conflict 反馈并提供 reload（清空旧 selection）
- Issue priority 全链路与需求定义收敛（task-043-issue-priority-and-requirements-alignment, 关闭 Task 041 审计 F-001 MEDIUM / F-002・F-004・F-005・F-008 LOW）: migration 012（issues.priority NOT NULL 默认 MEDIUM・历史数据回填・审计表重建增加 from_priority/to_priority + ISSUE_PRIORITY_CHANGED）; issuePrioritySchema 唯一枚举来源; 创建可设置 priority（缺省 MEDIUM）; PATCH /api/issues/:id/priority（ADMIN 任意 / MEMBER 所属 Project / VIEWER 拒绝, 乐观锁, 真实变化才写审计）; 列表 priority 筛选 + 业务权重排序（CASE 权重 + updatedAt DESC 次级稳定排序, 非字典序）; 前端创建下拉 / 详情就地修改（CONFLICT 共享 banner）/ 列表 Badge・筛选・排序 URL 同步 / Saved View 保存恢复 priority 状态; requirements 正式定义 priority・reporter 收敛为 createdById・补 Notification / Preset View / Saved View / Dashboard 功能章节・Scope 措辞对齐; 清理测试 displayName 残留
- 用户生命周期与 Profile 补全（task-045-user-administration-and-profile）: 根目录 instrumentation.ts 启动钩子（initializeDatabase + ensureBootstrapAdmin, 顺带接线"启动自动迁移"）; bootstrap 系统管理员 admin/admin123（scrypt hash 存储・幂等种子不重置已改密码・登录别名 admin・UI 展示 admin 不暴露占位 email・不可删除不可降级）; migration 013（users.deleted_at 软删除 + 审计表 USER_CREATED/USER_DELETED/USER_PASSWORD_RESET/USER_PASSWORD_CHANGED 动作与 target_user_id 列）; ADMIN 用户管理（POST /api/users 创建・DELETE /api/users/:id 软删除（历史 Issue/评论/审计保留, 指派解除, 个人数据清理, 单事务）・POST /api/users/:id/reset-password（bootstrap admin 密码仅本人可改）; UserAdmin UI 扩展 System Admin 标识・创建表单・删除确认・重置密码对话框）; Profile 页 /profile（基本信息・我的项目（显式 membership, ADMIN 不越界）・分配给我的 Issues（复用 assignee 筛选 + View all）・@我的评论（复用 Notification 数据源过滤 MENTION）・修改自己的密码 PATCH /api/me/password（旧密码校验・新旧相同拒绝・session 保持））; AppShell 全角色 Profile 入口; 密码审计仅记录 actor/target/action/timestamp

- 仓库 monorepo 化（pnpm workspace）: 应用整体迁移至 apps/issues-nextjs（app / components / lib / __tests__ / instrumentation / 各配置原样随迁; DB 路径与迁移、测试均基于应用根 cwd 解析, 行为不变）; 根 pnpm-workspace.yaml 声明 apps/* 与 packages/* 两个 workspace 目录; 根 package.json 仅保留 workspace 分发脚本（dev/build/start 定向 issues-nextjs, lint/typecheck/test 递归全部包）; pnpm 严格依赖解析下显式声明被直接引用的依赖（@next/eslint-plugin-next / @typescript-eslint/eslint-plugin / @typescript-eslint/parser / @jest/globals）; 移除过期 package-lock.json; next dev 管理的 agent-rules block 迁移至 apps/issues-nextjs/CLAUDE.md; CLAUDE.md / README / architecture 路径约定同步更新

- 迁移与 schema 打包环境路径修复: Next.js 打包服务端（Turbopack dev/prod）将 __dirname 改写为虚拟根（/ROOT/...）, 迁移文件发现失效导致 /api/health migrations 检查误报 error、全新安装 schema.sql 被静默跳过、data 目录未建先开库导致全新安装启动崩溃; getMigrationsDir 重构为候选目录解析（源码 __dirname → process.cwd() 项目根, 按实际含 .sql 文件判定, resolveMigrationsDir 导出可测）; runner 复用同一解析并修正 executed/skipped 计数（已应用迁移被误计为 executed 的死分支）; initializeDatabase 先建 data 目录再打开数据库文件; 打包环境全新库端到端验证通过（health ok + schema/13 条迁移/bootstrap admin 落库 + admin/admin123 登录成功）

## 当前任务

- 迁移与 schema 打包环境路径修复 - 已完成

## 近期待办候选

- 无新增功能型任务计划：Requirements 中的用户可操作能力均已具备可达 UI
- 进入实际使用、Bug Fix 与按需迭代阶段
- 可选增强（按需评估）：Issue 批量删除、外部监控平台接入（Prometheus / Grafana 等）、实时告警系统、性能 profiling（APM 集成）

## 当前决策

- 使用 SQLite 作为唯一数据源
- 使用 Zod 做输入校验
- 不使用 ORM
- task 必须为功能闭环
- 通用约束统一维护在 AGENT.md
- task 禁止引用历史 task 编号

## 风险与待决问题

- 是否需要多用户协作（成员系统）✅ 已实现
- 是否需要权限模型（RBAC 或简化版）✅ 用户级 RBAC（ADMIN / MEMBER / VIEWER）已正式实现
- 是否需要通知系统 ✅ 已实现（mention / assignee 变更 / 未读计数 / 批量已读）
- 批量操作绕过乐观锁的并发覆盖风险（Task 041 审计 F-003, HIGH）✅ Task 042 已关闭（每目标 expectedUpdatedAt + 事务内逐条校验 + 任一冲突整体 rollback）
- Task 041 审计 Findings 状态：F-001（priority 声明未实现）✅ Task 043 关闭; F-002（reporter/createdById 命名漂移）✅ Task 043 关闭; F-003 ✅ Task 042 关闭; F-004（Preset View 未入 Requirements）✅ Task 043 关闭; F-005（Notification/SavedView/Dashboard 定义不足）✅ Task 043 关闭; F-008（测试 displayName 残留）✅ Task 043 关闭; F-006（注册仅 API 无 UI）✅ 不再以原问题形式跟踪 —— Task 045 提供 bootstrap 系统管理员与 ADMIN 创建用户能力, 正常用户创建流程不依赖公开 Register UI; 公开 `/api/auth/register` 按现有产品策略保留, 本任务不强制删除; F-007（部分薄路由无 handler 测试）与 F-009（测试 reporter 措辞 cosmetic）保持 LOW 观察

## 完成判断（MVP）

当满足以下条件时，视为 MVP 完成：

- 用户可以注册 / 登录
- 用户可以创建 Project
- 用户可以创建 / 查看 / 更新 Issue
- 用户可以评论 Issue
- 用户可以指派 Issue
- 用户可以筛选 Issue
- 用户可以管理 Project 成员 ✅
- 用户可以批量操作 Issue ✅
- 用户可以使用预设视图查看 Issue ✅
- 用户可以保存和使用自定义视图 ✅
- 用户可以通过 UI 登录 / 退出并使用应用壳导航 ✅
- 用户可以通过 UI 创建 / 查看 / 归档 Project ✅
- 用户可以通过 UI 创建 / 查看 / 关闭 / 重开 / 指派 / 评论 Issue ✅
- 用户可以通过 Dashboard 查看 Issue 统计与 closeReason 分布 ✅
- 用户可以通过 UI 查看 Issue 操作记录（审计日志 Activity）✅
- 系统按 ADMIN / MEMBER / VIEWER 执行权限边界（后端 Service 层统一鉴权 + 前端权限显隐）✅
- ADMIN 可以通过 UI 管理用户角色 ✅
- 用户可以通过 UI 编辑 Issue 的 title / description（含乐观锁冲突处理）✅
- ADMIN / 评论作者可以通过 UI 删除评论 ✅
- 用户可以创建时设置 Issue priority、在详情页修改 priority（ADMIN 任意 / MEMBER 所属 Project / VIEWER 只读）、在列表按 priority 筛选与排序 ✅
- 新安装系统无需手工调用 API 即存在可登录的 bootstrap ADMIN（admin / admin123）, 默认密码修改后不因重启恢复 ✅
- ADMIN 可以通过 UI 完成用户生命周期管理（创建 / 删除 / 重置密码 / 改角色）, 删除不破坏 Issue / 评论 / 审计历史 ✅
- 所有登录用户都有可达 Profile（基本信息 / 我的项目 / 分配给我的 Issues / @我的评论 / 修改自己的密码）, 数据严格绑定 currentUser ✅
