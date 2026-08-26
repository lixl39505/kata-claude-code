# task-030-app-shell-and-navigation.md

## 目标

实现: 前端应用壳与主导航

必须包含:

- 建立登录后应用主布局
- 提供 Project / Issue / Notification / Dashboard 的主导航入口
- 显示当前登录用户基础信息
- 支持退出登录入口
- 为后续页面提供统一布局容器

明确不实现:

- 完整 Project 管理 UI
- 完整 Issue 管理 UI
- 通知详情交互
- Dashboard 图表
- 复杂主题系统

## 变更范围

修改模块:

- App Layout
- Auth UI
- Navigation UI
- Header / Sidebar 组件
- 前端 API client 基础封装

依赖模块:

- Auth API
- Notification unread-count API
- Health / Error 模型（仅用于前端基础错误处理）

允许修改目录:

- /app/**
- /components/**
- /lib/api/**
- /lib/auth/**
- /lib/ui/**
- /specs/architecture.md
- /specs/progress.md

## API

### 获取当前用户

获取当前登录用户信息，用于应用壳展示

GET /api/auth/me

输入:

无

默认值:

无

输入约束:

- 必须携带有效登录态

输出:

{
  id: string,
  email: string,
  displayName: string,
  role: "Admin" | "Member" | "Viewer"
}

输出约束:

- 不得返回 passwordHash / session token / 内部字段

### 获取未读通知数量

获取当前用户未读通知数量，用于导航提示

GET /api/notifications/unread-count

输入:

无

默认值:

无

输入约束:

- 必须已登录

输出:

{
  count: number
}

输出约束:

- 仅返回当前用户通知数量

### 退出登录

用户退出登录

POST /api/auth/logout

输入:

无

默认值:

无

输入约束:

- 已登录或未登录均应安全处理

输出:

{
  success: true
}

输出约束:

- 退出后前端应回到登录页或未登录状态

## UI 页面与组件

### 应用主布局

路径:

- /app

能力:

- 顶部或侧边导航
- 当前用户展示
- 退出登录按钮
- 未读通知数量入口
- 页面内容插槽

### 登录态保护

能力:

- 未登录访问受保护页面时跳转登录页
- 已登录后进入默认首页
- 认证加载中显示明确 loading 状态
- 认证失败时显示可理解错误

### 主导航

必须包含入口:

- Projects
- Issues
- Notifications
- Dashboard

约束:

- 当前页面导航项应有 active 状态
- 导航不得依赖硬编码假用户
- 导航数据不得绕过 Auth API

## 测试用例

### 未登录访问保护页面

未登录访问应用页面时跳转登录页或显示登录入口

### 已登录显示应用壳

登录后显示主布局、导航和当前用户信息

### 退出登录

点击退出后调用 logout API，并回到未登录状态

### 通知数量展示

导航中正确显示未读通知数量

### API 错误处理

获取当前用户失败时，前端显示可理解状态，不崩溃

### 敏感信息不展示

页面不得展示 passwordHash、session token 或内部错误细节

### 导航可用

Projects / Issues / Notifications / Dashboard 导航入口可点击并跳转

## 完成与交付标准

前置:

修改前先输出变更计划, 用户确认后再执行.

必须交付:

- [ ] 应用主布局
- [ ] Header 或 Sidebar 导航组件
- [ ] 当前用户信息展示
- [ ] 退出登录入口
- [ ] 未读通知数量展示
- [ ] 登录态保护逻辑
- [ ] 前端 API client 基础封装
- [ ] 基础 UI 状态处理（loading / error / empty）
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

- 若新增前端 API client, 需要维护前端调用边界
- 若新增通用 UI 布局模块, 需要维护应用层结构说明
- 若调整认证保护方式, 需要同步更新 Auth 相关约束

还需要更新 `specs/progress.md`, 维护项目开发进度.
