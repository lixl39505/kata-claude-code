# task-037-issue-activity-ui.md

## 目标

实现: Issue 活动记录前端界面

必须包含:

- 在 Issue 详情页展示审计日志 / 活动记录
- 按时间倒序展示 Issue 生命周期中的关键操作
- 展示操作人、操作类型与操作时间
- 支持分页或“加载更多”
- 与 Issue 评论区域明确区分

明确不实现:

- 全局审计日志页面
- 审计日志搜索
- 审计日志导出
- 修改或删除审计日志
- 自定义活动类型
- 将评论与审计日志合并为复杂 Timeline

## 变更范围

修改模块:

- Issue Detail UI
- Issue Activity UI
- AuditLog API Client
- 通用 Timeline / List / Pagination 组件

依赖模块:

- Issue Core UI
- AuditLog API
- Auth UI
- 统一错误模型

允许修改目录:

- /app/**
- /components/**
- /lib/api/**
- /lib/ui/**
- /specs/architecture.md
- /specs/progress.md

## API

### 获取 Issue 审计日志

获取指定 Issue 的活动记录

GET /api/issues/:id/audit-logs

输入:

{
  limit?: number,
  offset?: number
}

默认值:

- limit = 20
- offset = 0

输入约束:

- 必须已登录
- 必须具备 Issue 所属 Project 的访问权限
- limit / offset 必须符合后端约束

输出:

{
  items: Array<{
    id: string,
    action: string,
    actorId: string,
    createdAt: string
  }>,
  total: number
}

输出约束:

- 按 createdAt 倒序返回
- 仅返回当前用户可访问的 Issue 审计记录
- 审计记录为只读数据

## UI 页面与组件

### Issue Activity 区域

位置:

- /issues/:id

能力:

- 在 Issue 详情页提供 Activity / History 区域
- 展示操作类型
- 展示操作人
- 展示操作时间
- 支持分页或加载更多
- 正确处理 loading / empty / error

约束:

- Activity 与 Comment 必须在信息结构上明确区分
- 不允许将审计日志伪装成普通评论
- 不允许前端修改审计日志

### 活动类型展示

能力:

- 将后端 action 转换为可理解的 UI 文案
- 对未知 action 提供安全 fallback

示例:

- ISSUE_CREATED → Created issue
- ISSUE_UPDATED → Updated issue
- ISSUE_STATE_CHANGED → Changed issue state
- ISSUE_ASSIGNEE_CHANGED → Changed assignee
- COMMENT_CREATED → Added comment
- COMMENT_DELETED → Deleted comment
- PROJECT_MEMBER_ADDED → Added project member（仅当该记录实际属于当前 Issue 审计范围）

约束:

- action 常量必须以现有后端定义为准
- 若实际 action 名称与示例不同，应复用真实定义，不得为了 UI 擅自修改后端协议
- 未知 action 至少展示原始安全 action 名称，不得导致页面崩溃

### 操作人展示

能力:

- 优先展示可用的 displayName
- 无 displayName 时可退化展示 actorId

约束:

- 若现有 AuditLog API 仅返回 actorId，优先复用已有用户信息能力
- 不允许为了显示名称直接从前端访问数据库
- 若需要补充最小用户信息 API，应在变更计划中先明确说明

### 时间展示

能力:

- 使用统一时间格式展示 createdAt
- 保留准确时间信息
- 可同时提供相对时间和完整时间 tooltip（如现有 UI 体系适合）

约束:

- 时间格式应与项目其他页面保持一致
- 不在多个组件重复实现时间格式逻辑

### 分页 / 加载更多

能力:

- 初始加载最近记录
- 可继续加载更早记录
- 到达末尾后停止请求

约束:

- 不重复加载已有记录
- Issue 切换时必须清理旧 Activity 状态

## 测试用例

### Activity 加载

进入 Issue 详情后可加载并展示审计记录

### 时间顺序

活动按时间倒序展示

### 操作类型映射

已知 action 显示可理解文案

### 未知操作类型

未知 action 不导致页面崩溃，并提供安全 fallback

### 操作人展示

有用户信息时显示 displayName，无信息时安全退化

### 加载更多

存在超过一页记录时可继续加载更早记录

### 无 Activity

无审计记录时显示明确 empty state

### API 错误

接口失败时显示错误状态，不影响 Issue 详情其他区域正常使用

### 权限控制

无 Issue 访问权限时不得加载或展示 Activity

### Issue 切换

从一个 Issue 切换到另一个 Issue 后，不残留上一 Issue 的活动数据

### 只读约束

Activity UI 不提供编辑或删除审计日志的入口

## 完成与交付标准

前置:

修改前先输出变更计划, 用户确认后再执行.

必须交付:

- [ ] Issue Activity / History 区域
- [ ] AuditLog API client
- [ ] action 到 UI 文案的映射
- [ ] 操作人展示
- [ ] 统一时间展示
- [ ] 分页或加载更多
- [ ] loading / empty / error 状态
- [ ] 测试用例补齐并通过
- [ ] `specs/architecture.md` 更新
- [ ] `specs/progress.md` 更新

完成条件:

- [ ] 功能闭环可用
- [ ] 权限正确
- [ ] 数据边界正确
- [ ] 无越界功能实现
- [ ] 所有逻辑可测试
- [ ] 所有单元测试全部通过

## 后续动作

任务完成后, 根据实际情况更新 `specs/architecture.md`, 比如:

- 若新增 Activity / Timeline 共享组件, 需要维护共享 UI 组件说明
- 若新增用户信息解析能力, 需要维护前端数据依赖说明
- 若 Issue 详情页结构发生变化, 需要同步更新前端模块说明

还需要更新 `specs/progress.md`, 维护项目开发进度.
