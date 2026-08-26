# task-033-project-member-ui.md

## 目标

实现: Project 成员管理前端界面

必须包含:

- 在 Project 详情页展示成员管理区域
- 支持添加 Project 成员
- 支持移除 Project 成员
- 展示成员角色
- 根据当前用户权限控制成员管理操作
- 对“仍有未关闭 Issue 指派”的成员给出明确错误提示

明确不实现:

- 邀请邮件
- 成员搜索联想
- 批量添加成员
- 复杂角色编辑
- owner 转移
- 自助申请加入 Project

## 变更范围

修改模块:

- Project Member UI
- Project API Client
- Member Selector
- 通用 Dialog / Form / Error UI

依赖模块:

- Project UI
- Auth UI
- Project Member API
- 用户基础数据查询能力
- 统一错误模型

允许修改目录:

- /app/**
- /components/**
- /lib/api/**
- /lib/ui/**
- /specs/architecture.md
- /specs/progress.md

## API

### 获取 Project 成员列表

获取指定 Project 成员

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

### 添加 Project 成员

向指定 Project 添加成员

POST /api/projects/:id/members

输入:

{
  userId: string,
  role?: "MEMBER"
}

默认值:

- role = MEMBER

输入约束:

- 仅 OWNER 或系统 Admin 可操作
- userId 必须存在
- 用户不得重复加入同一 Project
- 当前任务不支持新增 OWNER

输出:

{
  projectId: string,
  userId: string,
  role: "OWNER" | "MEMBER"
}

输出约束:

- UI 必须基于真实返回结果刷新成员列表

### 移除 Project 成员

从指定 Project 移除成员

DELETE /api/projects/:id/members/:userId

输入:

- path: id, userId

默认值:

无

输入约束:

- 仅 OWNER 或系统 Admin 可操作
- 不允许移除最后一名 OWNER
- 若成员仍有未关闭 Issue 指派，后端必须拒绝

输出:

{
  success: true
}

输出约束:

- 成功后成员列表必须同步刷新

## UI 页面与组件

### Project 成员管理区域

位置:

- /projects/:id

能力:

- 展示成员头像占位 / displayName / email / role
- OWNER 与 MEMBER 有明确视觉区分
- 有权限用户显示添加成员入口
- 可移除成员时显示移除操作
- 当前用户无管理权限时保持只读

### 添加成员交互

能力:

- 打开添加成员 Dialog / Form
- 输入或选择 userId
- 提交添加成员
- 显示 loading / success / error 状态

约束:

- 不允许在前端伪造成员
- 候选用户来源必须使用已有真实用户数据能力
- 如果当前后端不存在“可添加用户列表”接口，本任务不得绕过架构直接访问数据库，应先使用已有 API；若确实缺失，应在变更计划中指出最小补充方案

### 移除成员交互

能力:

- 移除前显示确认
- 显示目标成员信息
- 调用删除接口
- 成功后刷新成员列表

约束:

- OWNER 不应显示不可执行的最后 Owner 移除操作，或在操作时明确提示
- 后端返回成员仍有未关闭 Issue 时，UI 必须展示明确提示
- 不得静默失败

### 权限展示

能力:

- OWNER / Admin 显示成员管理入口
- 普通 MEMBER 仅查看
- Viewer 仅查看（若其 Project 访问权限允许）

约束:

- UI 权限控制仅用于体验
- 后端仍为最终权限来源

## 测试用例

### 成员列表加载

Project 详情页正确展示成员列表与角色

### OWNER 添加成员

有权限用户可以成功添加 MEMBER

### 重复添加

重复添加成员时显示明确错误，不重复展示

### 普通成员无管理入口

MEMBER 不显示添加 / 移除操作

### 移除成员成功

有权限用户可移除无阻塞条件的 MEMBER

### 未关闭 Issue 阻塞移除

成员仍有 OPEN Issue 指派时，UI 展示后端返回的明确错误

### 最后 Owner 保护

不允许移除最后一名 OWNER

### API 错误

FORBIDDEN / VALIDATION_ERROR / NOT_FOUND 等错误均有明确 UI 提示

### 列表同步

添加或移除成功后，成员列表与后端真实数据一致

## 完成与交付标准

前置:

修改前先输出变更计划, 用户确认后再执行.

必须交付:

- [ ] Project 成员管理区域
- [ ] 添加成员交互
- [ ] 移除成员交互
- [ ] 成员角色展示
- [ ] 权限相关 UI 控制
- [ ] 成员管理 API client
- [ ] loading / success / error 状态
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

- 若新增成员选择组件, 需要维护共享 UI 组件说明
- 若新增用户候选查询 API, 需要维护 API / Service 结构
- 若 Project 详情页面职责发生变化, 需要同步更新前端架构说明

还需要更新 `specs/progress.md`, 维护项目开发进度.
