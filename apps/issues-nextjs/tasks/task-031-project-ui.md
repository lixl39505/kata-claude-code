# task-031-project-ui.md

## 目标

实现: Project 前端管理界面

必须包含:

- Project 列表页面
- Project 创建页面或创建表单
- Project 详情页面
- Project 成员列表展示
- Project 基础归档操作
- 根据当前用户权限控制可见操作

明确不实现:

- Project 编辑复杂表单
- Project 删除
- 成员邀请邮件
- 拖拽排序
- Dashboard 统计展示

## 变更范围

修改模块:

- Project UI
- Project API Client
- Project Member UI
- 通用表单组件
- 通用列表 / Empty / Loading / Error 状态

依赖模块:

- App Shell
- Auth UI
- Project API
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

### 获取 Project 列表

获取当前用户可访问的 Project

GET /api/projects

输入:

无

默认值:

无

输入约束:

- 必须已登录

输出:

{
  items: Array<{
    id: string,
    name: string,
    description: string,
    archived: boolean
  }>,
  total: number
}

输出约束:

- 仅返回当前用户有权限访问的 Project

### 创建 Project

创建新 Project

POST /api/projects

输入:

{
  name: string,
  description?: string
}

默认值:

- description 默认空字符串

输入约束:

- name 不可为空
- 仅允许具备创建权限的用户操作
- 所有输入必须使用现有后端约束

输出:

{
  id: string,
  name: string,
  description: string,
  archived: boolean
}

输出约束:

- 创建成功后返回真实 Project 数据

### 获取 Project 详情

获取 Project 基础信息

GET /api/projects/:id

输入:

- path: id

默认值:

无

输入约束:

- 必须具备 Project 访问权限

输出:

{
  id: string,
  name: string,
  description: string,
  archived: boolean
}

输出约束:

- 不得暴露无权限 Project 数据

### 获取 Project 成员

获取 Project 成员列表

GET /api/projects/:id/members

输入:

- path: id

默认值:

无

输入约束:

- 必须具备 Project 访问权限

输出:

{
  items: Array<{
    userId: string,
    displayName: string,
    email: string,
    role: "OWNER" | "MEMBER"
  }>,
  total: number
}

输出约束:

- 仅返回当前 Project 成员

### 归档 Project

归档指定 Project

PATCH /api/projects/:id/archive

输入:

无

默认值:

无

输入约束:

- 仅允许具备归档权限的用户操作

输出:

{
  id: string,
  archived: true
}

输出约束:

- UI 必须基于真实返回结果更新状态

## UI 页面与组件

### Project 列表页

路径:

- /projects

能力:

- 展示当前用户可访问 Project
- 显示 name / description / archived
- 可进入 Project 详情
- 有权限时显示创建 Project 入口
- 正确处理 loading / empty / error

### Project 创建

能力:

- name 输入
- description 输入
- 提交状态
- Zod / API 错误展示
- 创建成功后进入 Project 详情或刷新列表

约束:

- 不重复实现后端业务规则
- 前端校验用于用户体验，后端仍是最终校验来源

### Project 详情页

路径:

- /projects/:id

能力:

- 展示 Project 基础信息
- 展示成员列表
- 提供进入该 Project Issue 列表的入口
- 有权限时显示归档操作
- archived Project 必须有明确视觉状态

### 权限展示

能力:

- 无创建权限时隐藏或禁用创建入口
- 无归档权限时不展示归档操作
- 无成员管理权限时成员区域只读

约束:

- UI 权限控制仅用于交互体验
- 最终权限仍由 Service / API 决定
- 禁止仅依赖前端隐藏实现安全控制

## 测试用例

### Project 列表加载

成功返回并展示当前用户可访问的 Project

### 空 Project 状态

无 Project 时显示明确 empty state

### 创建 Project 成功

填写合法数据后成功创建并刷新或跳转

### 创建 Project 校验失败

非法输入或 API VALIDATION_ERROR 时显示可理解错误

### Project 详情加载

进入详情页后正确展示 Project 信息

### Project 成员展示

成员列表正确展示用户与角色

### Project 归档

有权限用户可以归档 Project，成功后 UI 状态同步更新

### 权限控制

无权限用户不展示创建 / 归档等操作入口

### API 失败

接口失败时页面显示错误状态，不崩溃

### 无权限访问

访问无权限 Project 时显示统一 Forbidden / Not Found 状态

## 完成与交付标准

前置:

修改前先输出变更计划, 用户确认后再执行.

必须交付:

- [ ] Project 列表页面
- [ ] Project 创建交互
- [ ] Project 详情页面
- [ ] Project 成员列表展示
- [ ] Project 归档交互
- [ ] Project API client
- [ ] 权限相关 UI 控制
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

- 若新增 Project UI 模块, 需要维护前端模块结构
- 若新增通用表单或列表组件, 需要维护共享 UI 组件说明
- 若 Project 页面路由结构发生变化, 需要同步更新前端架构说明

还需要更新 `specs/progress.md`, 维护项目开发进度.
