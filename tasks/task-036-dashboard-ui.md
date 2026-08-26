# task-036-dashboard-ui.md

## 目标

实现: Issue Dashboard 前端界面

必须包含:

- 展示 Issue 总数
- 展示 OPEN / CLOSED 数量
- 展示 closeReason 分布
- 支持按 Project 切换统计范围
- 提供从统计结果进入对应 Issue 列表的快捷入口
- 正确处理 loading / empty / error 状态

明确不实现:

- 时间趋势图
- 自定义 Dashboard
- 拖拽布局
- BI 报表
- 数据导出
- 实时刷新
- 新增后端统计维度

## 变更范围

修改模块:

- Dashboard UI
- Dashboard API Client
- Project Selector
- 统计卡片 / 分布展示组件

依赖模块:

- App Shell
- Project UI
- Issue Core UI
- Issue Dashboard API
- Issue closeReason 统计能力
- 统一错误模型

允许修改目录:

- /app/**
- /components/**
- /lib/api/**
- /lib/ui/**
- /specs/architecture.md
- /specs/progress.md

## API

### 获取 Dashboard 数据

获取当前用户可访问范围内的 Issue 汇总统计

GET /api/issues/stats/dashboard

输入:

{
  projectId?: string
}

默认值:

- 不传 projectId 时返回当前用户可访问范围内的全局统计

输入约束:

- 必须已登录
- projectId 如提供，必须是当前用户可访问的 Project

输出:

{
  total: number,
  openCount: number,
  closedCount: number,
  closeReasonStats: Array<{
    closeReason: "COMPLETED" | "NOT_PLANNED" | "DUPLICATE" | "OTHER",
    count: number
  }>
}

输出约束:

- total = openCount + closedCount
- 仅返回当前用户有权限访问的数据
- 不得因统计接口泄露无权限 Project 数据

### 获取 Project 列表

用于 Dashboard Project 范围选择

GET /api/projects

输入:

无

默认值:

无

输入约束:

- 必须已登录

输出:

{
  items: Project[],
  total: number
}

输出约束:

- 仅返回当前用户可访问 Project

## UI 页面与组件

### Dashboard 页面

路径:

- /dashboard

能力:

- 展示当前统计范围
- 展示 Total Issues
- 展示 Open Issues
- 展示 Closed Issues
- 展示 Close Reason 分布
- 支持选择 Project
- 支持切回全部可访问 Project

### 核心统计卡片

必须包含:

- Total
- Open
- Closed

约束:

- 数字必须来自 Dashboard API
- 不允许前端通过加载全部 Issue 后自行聚合
- 无数据时显示 0，不显示错误占位数字

### Close Reason 分布

必须展示:

- COMPLETED
- NOT_PLANNED
- DUPLICATE
- OTHER

展示方式:

- 可使用简单列表、进度条或轻量图形
- 重点是清晰表达数量与占比
- 不要求引入重量级图表库

约束:

- count 为 0 的 closeReason 可以展示为 0
- closeReason 总数应与 closedCount 保持可解释的一致性
- 若后端数据异常，不允许前端静默修正，应按真实数据展示并记录/显示错误状态

### Project 范围选择

能力:

- 默认查看全部可访问 Project
- 可切换指定 Project
- 切换后重新请求 Dashboard API
- 当前 Project 选择应有明确展示

约束:

- Project 候选只能来自当前用户可访问列表
- 不允许通过手工输入 projectId 绕过 UI 数据边界

### 统计到 Issue 列表跳转

能力:

- 点击 Total 进入 Issue 列表
- 点击 Open 进入 state=OPEN 的 Issue 列表
- 点击 Closed 进入 state=CLOSED 的 Issue 列表
- 当前选择 Project 时，跳转后保留 projectId
- 点击 closeReason 统计项时，如现有 Issue 查询 API 尚不支持 closeReason 筛选，不新增虚假跳转能力

约束:

- 跳转尽量复用 Issue 列表 URL query
- 不重复实现 Issue 列表筛选逻辑

## 测试用例

### Dashboard 加载

成功展示 total / openCount / closedCount

### 数据一致性

正常数据下 total = openCount + closedCount

### 全局统计

默认展示当前用户全部可访问 Project 的统计

### Project 切换

选择 Project 后重新加载该 Project 的统计数据

### Project 权限边界

Project 选择器不展示无权限 Project

### Close Reason 展示

正确展示 COMPLETED / NOT_PLANNED / DUPLICATE / OTHER 数量

### 空数据

无 Issue 时所有核心统计显示 0，并提供合理 empty state

### API 错误

Dashboard API 失败时显示错误状态，不展示过期或伪造统计

### Open 跳转

点击 Open 后进入 Issue 列表，并带 state=OPEN

### Closed 跳转

点击 Closed 后进入 Issue 列表，并带 state=CLOSED

### Project 上下文跳转

选择 Project 后点击统计卡片，Issue 列表保留 projectId

### 权限错误

访问已失去权限的 Project 统计时显示统一 Forbidden / Not Found 状态

## 完成与交付标准

前置:

修改前先输出变更计划, 用户确认后再执行.

必须交付:

- [ ] Dashboard 页面
- [ ] Total / Open / Closed 统计卡片
- [ ] Close Reason 分布展示
- [ ] Project 范围选择
- [ ] Dashboard API client
- [ ] 统计结果到 Issue 列表的快捷跳转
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

- 若新增 Dashboard 前端模块, 需要维护前端模块结构
- 若新增统计卡片 / 分布展示共享组件, 需要维护共享 UI 组件说明
- 若 Dashboard 与 Issue URL query 建立导航约定, 需要同步记录前端路由约束

还需要更新 `specs/progress.md`, 维护项目开发进度.
