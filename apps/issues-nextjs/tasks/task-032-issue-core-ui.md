# task-032-issue-core-ui.md

## 目标

实现: Issue 核心前端界面

必须包含:

- Issue 列表页面
- Issue 创建页面或创建表单
- Issue 详情页面
- Issue 状态切换
- Issue assignee 修改
- Issue 评论列表与发表评论
- Project 上下文下的 Issue 入口
- 根据当前用户权限控制可见操作

明确不实现:

- 批量操作 UI
- Saved View UI
- Dashboard 图表
- 高级筛选面板
- 评论富文本
- 文件附件

## 变更范围

修改模块:

- Issue UI
- Issue API Client
- Comment UI
- Assignee UI
- Issue State UI
- 通用表单 / 列表 / 状态组件

依赖模块:

- App Shell
- Project UI
- Issue API
- Comment API
- Assignee API
- Project Member API
- 统一错误模型

允许修改目录:

- /app/**
- /components/**
- /lib/api/**
- /lib/ui/**
- /specs/architecture.md
- /specs/progress.md

## API

### 获取 Issue 列表

获取当前用户可访问的 Issue

GET /api/issues

输入:

{
  projectId?: string,
  state?: "OPEN" | "CLOSED",
  assigneeId?: string,
  limit?: number,
  offset?: number
}

默认值:

- limit = 20
- offset = 0

输入约束:

- 必须已登录
- projectId / assigneeId 必须为合法 ID
- state 仅允许 OPEN / CLOSED

输出:

{
  items: Issue[],
  total: number
}

输出约束:

- 仅返回当前用户有权限访问的数据

### 创建 Issue

在指定 Project 下创建 Issue

POST /api/issues

输入:

{
  projectId: string,
  title: string,
  description?: string,
  priority?: string,
  assigneeId?: string | null
}

默认值:

- description 默认空字符串
- assigneeId 默认 null

输入约束:

- projectId 必须可访问
- title 不可为空
- assigneeId 如提供，必须是当前 Project 成员
- 输入规则必须与现有后端 Validator 保持一致

输出:

Issue

输出约束:

- 创建成功后返回真实 Issue 数据

### 获取 Issue 详情

获取 Issue 详情

GET /api/issues/:id

输入:

- path: id

默认值:

无

输入约束:

- 必须具备 Issue 所属 Project 的访问权限

输出:

Issue

输出约束:

- 不得暴露无权限 Issue

### 更新 Issue 状态

OPEN / CLOSED 状态切换

PATCH /api/issues/:id/state

输入:

{
  state: "OPEN" | "CLOSED",
  closeReason?: "COMPLETED" | "NOT_PLANNED" | "DUPLICATE" | "OTHER"
}

默认值:

- CLOSED 且未传 closeReason 时沿用后端默认规则

输入约束:

- OPEN 时不得保留 closeReason
- CLOSED 时需按后端规则处理 closeReason
- 最终权限由 Service 层决定

输出:

{
  id: string,
  state: "OPEN" | "CLOSED",
  closeReason: "COMPLETED" | "NOT_PLANNED" | "DUPLICATE" | "OTHER" | null
}

输出约束:

- UI 必须基于真实返回结果更新

### 更新 assignee

修改 Issue assignee

PATCH /api/issues/:id/assignee

输入:

{
  assigneeId: string | null
}

默认值:

- null 表示清空负责人

输入约束:

- assignee 必须是当前 Project 成员
- 最终权限由 Service 层决定

输出:

Issue

输出约束:

- UI 必须同步最新 assignee

### 获取评论列表

GET /api/issues/:id/comments

输入:

无

默认值:

无

输入约束:

- 必须具备 Issue 访问权限

输出:

{
  items: Comment[],
  total: number
}

输出约束:

- 包含 mentions（如已有）

### 创建评论

POST /api/issues/:id/comments

输入:

{
  content: string
}

默认值:

无

输入约束:

- content 不可为空
- mention 语法沿用既有后端规则

输出:

Comment

输出约束:

- 创建成功后立即出现在评论列表中

## UI 页面与组件

### Issue 列表页

路径:

- /issues
- /projects/:projectId/issues

能力:

- 展示 title / state / priority / assignee / project
- 支持基础筛选:
  - project
  - state
  - assignee
- 支持分页
- 点击进入 Issue 详情
- 有权限时显示创建 Issue 入口
- 正确处理 loading / empty / error

约束:

- 不重复实现后端筛选逻辑
- URL query 应尽量反映当前筛选状态，便于刷新后保持上下文

### Issue 创建

能力:

- 选择或继承 Project
- 输入 title
- 输入 description
- 设置 priority（如后端已有）
- 选择 assignee（仅当前 Project 成员）
- 提交 loading / success / error 状态

约束:

- 从 Project 详情进入创建时，应默认带入 projectId
- 前端校验用于体验，后端仍为最终校验来源

### Issue 详情页

路径:

- /issues/:id

能力:

- 展示 title / description / state / closeReason / priority
- 展示 reporter / assignee / project
- 状态变更
- assignee 修改
- 评论列表
- 发表评论
- 返回所属 Project 的入口

### 状态变更 UI

能力:

- OPEN Issue 提供关闭操作
- CLOSED Issue 提供重新打开操作
- 关闭时可选择 closeReason:
  - COMPLETED
  - NOT_PLANNED
  - DUPLICATE
  - OTHER

约束:

- 不展示旧状态 IN_PROGRESS / RESOLVED / DONE
- 状态变更失败时保持原 UI 状态并展示错误

### Assignee UI

能力:

- 从当前 Project 成员中选择负责人
- 支持清空负责人
- 当前负责人有明确展示

约束:

- 不允许展示其他 Project 用户作为候选 assignee

### 评论 UI

能力:

- 展示作者、时间、内容
- 展示 mention 信息
- 支持发表评论
- 发送后刷新或局部更新列表

明确不实现:

- 富文本
- 评论编辑
- 复杂 mention 自动补全

### 权限展示

能力:

- Viewer 不显示写操作入口
- 无 Issue 编辑权限时不显示状态 / assignee 修改入口
- 无评论权限时评论区域只读
- UI 权限控制必须与后端权限结果保持一致

约束:

- UI 权限控制仅用于体验
- 不得以隐藏按钮代替后端鉴权

## 测试用例

### Issue 列表加载

成功展示当前用户可访问的 Issue

### Project 上下文列表

从 Project 详情进入时，仅展示该 Project Issue

### Issue 创建成功

合法输入创建成功并进入详情页或刷新列表

### assignee 候选边界

只展示当前 Project 成员

### Issue 详情加载

正确展示 Issue 基础信息与关联数据

### 关闭 Issue

OPEN → CLOSED 成功，并正确展示 closeReason

### 重新打开 Issue

CLOSED → OPEN 成功，closeReason 清空

### 修改 assignee

成功更新负责人并同步 UI

### 创建评论

评论发送成功后出现在评论列表

### Viewer 只读

Viewer 不展示创建、状态变更、指派、评论等写操作入口

### API 错误

VALIDATION_ERROR / FORBIDDEN / CONFLICT 等错误均有明确 UI 提示且页面不崩溃

### 并发冲突

若后端返回 CONFLICT，提示数据已被其他操作更新，并提供重新加载方式

### 空状态

无 Issue / 无评论时显示明确 empty state

## 完成与交付标准

前置:

修改前先输出变更计划, 用户确认后再执行.

必须交付:

- [ ] Issue 列表页面
- [ ] Issue 创建交互
- [ ] Issue 详情页面
- [ ] 基础筛选与分页 UI
- [ ] 状态变更 UI
- [ ] closeReason 选择 UI
- [ ] assignee 修改 UI
- [ ] 评论列表与创建 UI
- [ ] Issue API client
- [ ] 权限相关 UI 控制
- [ ] loading / empty / error / conflict 状态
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

- 若新增 Issue 前端模块, 需要维护前端模块结构
- 若新增通用筛选、状态、用户选择组件, 需要维护共享 UI 组件说明
- 若 Issue 页面路由或前端数据流发生变化, 需要同步更新架构说明

还需要更新 `specs/progress.md`, 维护项目开发进度.
