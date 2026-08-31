# task-035-issue-productivity-ui.md

## 目标

实现: Issue 效率型前端界面

必须包含:

- Issue 高级筛选 UI
- Issue 批量选择
- Issue 批量修改状态
- Issue 批量修改 assignee
- 预设视图入口
- 用户自定义 Saved View 的创建、使用与删除
- 筛选条件与 URL query 保持同步

明确不实现:

- 看板 / Kanban
- 拖拽排序
- 自定义查询 DSL
- 视图分享
- 团队级共享视图
- Dashboard 图表
- 批量删除 Issue

## 变更范围

修改模块:

- Issue List UI
- Issue Filter UI
- Issue Batch Action UI
- Preset View UI
- Saved View UI
- Issue / View API Client

依赖模块:

- Issue Core UI
- Issue 高级筛选 API
- Issue Batch API
- Preset View API
- Saved View API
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

### Issue 高级查询

GET /api/issues

输入:

{
  projectId?: string,
  state?: "OPEN" | "CLOSED",
  assigneeId?: string,
  limit?: number,
  offset?: number,
  sortBy?: "createdAt",
  order?: "asc" | "desc"
}

默认值:

- limit = 20
- offset = 0
- order = desc

输入约束:

- 参数必须符合现有后端 Validator
- assignee 候选应受 Project 上下文约束

输出:

{
  items: Issue[],
  total: number
}

输出约束:

- 仅返回当前用户可访问数据

### 批量更新 Issue

PATCH /api/issues/batch

输入:

{
  issueIds: string[],
  state?: "OPEN" | "CLOSED",
  assigneeId?: string | null
}

默认值:

无

输入约束:

- issueIds 不可为空
- 至少提供一个更新字段
- assignee 必须符合 Project 成员约束
- 整体成功或整体失败

输出:

{
  success: true,
  updatedCount: number
}

输出约束:

- 成功后 UI 必须刷新真实数据

### 获取预设视图

GET /api/issues/views

输入:

无

默认值:

无

输入约束:

- 必须已登录

输出:

{
  items: Array<{
    key: string,
    name: string,
    description: string
  }>
}

输出约束:

- 仅展示后端支持的预设视图

### 获取预设视图结果

GET /api/issues/views/:key

输入:

{
  limit?: number,
  offset?: number
}

默认值:

- limit = 20
- offset = 0

输入约束:

- key 必须合法

输出:

{
  view: {
    key: string,
    name: string
  },
  items: Issue[],
  total: number
}

输出约束:

- 结果必须遵循当前用户权限

### 创建 Saved View

POST /api/issues/views

输入:

{
  name: string,
  filters: object
}

默认值:

无

输入约束:

- name 不可为空
- filters 必须来自当前支持的筛选结构

输出:

{
  id: string,
  name: string
}

输出约束:

- 创建成功后刷新 Saved View 列表

### 获取 Saved View 列表

GET /api/issues/views

输入:

无

默认值:

无

输入约束:

- 必须已登录

输出:

{
  items: SavedView[],
  total: number
}

输出约束:

- 仅返回当前用户 Saved View

### 使用 Saved View

GET /api/issues/views/:id/issues

输入:

无

默认值:

无

输入约束:

- 仅允许访问自己的 Saved View

输出:

{
  items: Issue[],
  total: number
}

输出约束:

- 仍必须应用当前 Issue 权限边界

### 删除 Saved View

DELETE /api/issues/views/:id

输入:

无

默认值:

无

输入约束:

- 仅允许删除自己的 Saved View

输出:

{
  success: true
}

输出约束:

- 成功后从 UI 中移除该视图

## UI 页面与组件

### 高级筛选栏

位置:

- /issues
- /projects/:projectId/issues

能力:

- Project 筛选
- State 筛选
- Assignee 筛选
- createdAt 排序
- 清空筛选
- 筛选条件变化后刷新列表

约束:

- Project 上下文页面应锁定或默认 projectId
- 筛选状态尽量写入 URL query
- 页面刷新后可恢复筛选状态
- 不引入新的复杂状态管理框架

### 批量选择

能力:

- 单条选择
- 当前页全选
- 清空选择
- 显示已选择数量

约束:

- 翻页或筛选变化时必须有明确选择策略
- 默认建议清空当前选择，避免误操作
- 不允许选择当前用户无权修改的 Issue

### 批量操作栏

能力:

- 批量关闭
- 批量重新打开
- 批量修改 assignee
- 操作前显示影响数量
- 必要时显示确认

约束:

- CLOSED 操作需要遵守现有 closeReason 规则；若当前批量 API 尚不支持 closeReason，必须在变更计划中指出，不得前端伪造
- API 返回失败时不得局部修改 UI
- 成功后重新获取真实列表数据

### 预设视图

必须展示:

- My Issues
- Open Issues
- Closed Issues

能力:

- 点击后切换到对应结果
- 当前视图有 active 状态
- 可从预设视图返回普通筛选模式

### Saved View

能力:

- 将当前筛选条件保存为视图
- 输入视图名称
- 展示当前用户 Saved View
- 点击 Saved View 加载结果
- 删除 Saved View

约束:

- 保存的是筛选定义，不复制 Issue 数据
- Saved View 删除前需要确认
- 无权访问的历史 Issue 不得因 Saved View 被重新暴露

## 测试用例

### 多条件筛选

Project + State + Assignee 组合筛选正确更新列表

### URL 状态恢复

刷新页面后筛选条件可从 URL query 恢复

### 排序

createdAt asc / desc 正确切换

### 批量选择

单选、全选、清空选择行为正确

### 筛选变化清理选择

筛选条件变化后不会保留危险的旧选择状态

### 批量关闭

选中多个 OPEN Issue 后成功批量关闭

### 批量重新打开

选中多个 CLOSED Issue 后成功重新打开

### 批量指派

仅展示合法 Project 成员，并成功更新 assignee

### 批量失败

后端返回错误时列表不出现部分成功的假状态

### 预设 My Issues

正确展示当前用户负责的可访问 Issue

### 预设 Open / Closed

正确展示对应状态数据

### 创建 Saved View

当前筛选条件可保存为个人视图

### 使用 Saved View

点击 Saved View 后加载正确 Issue 结果

### 删除 Saved View

确认后成功删除自己的 Saved View

### Saved View 权限

无法读取或删除他人的 Saved View

### 空状态与错误状态

无结果或 API 失败时有明确 UI 状态

## 完成与交付标准

前置:

修改前先输出变更计划, 用户确认后再执行.

必须交付:

- [ ] Issue 高级筛选 UI
- [ ] 筛选与 URL query 同步
- [ ] Issue 批量选择
- [ ] Issue 批量状态操作
- [ ] Issue 批量 assignee 操作
- [ ] 预设视图 UI
- [ ] Saved View 创建 / 使用 / 删除 UI
- [ ] 相关 API client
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

- 若新增通用 Filter / BatchAction / SavedView 组件, 需要维护共享 UI 模块说明
- 若 URL query 成为 Issue 列表状态来源, 需要维护前端状态管理约束
- 若发现现有 Batch / View API 与 UI 需求不一致, 只允许做满足本任务所需的最小后端调整，并同步记录

还需要更新 `specs/progress.md`, 维护项目开发进度.
