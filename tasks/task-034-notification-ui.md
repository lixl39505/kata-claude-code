# task-034-notification-ui.md

## 目标

实现: 通知中心前端界面

必须包含:

- 通知列表页面
- 未读 / 已读状态展示
- 标记单条通知为已读
- 批量标记通知为已读
- 一键全部已读
- 从通知跳转到对应 Issue / Comment 上下文
- 与应用主导航中的未读数量保持同步

明确不实现:

- 实时推送
- WebSocket
- 邮件通知
- 桌面通知
- 通知偏好设置
- 通知分组 / 聚合
- 复杂通知筛选

## 变更范围

修改模块:

- Notification UI
- Notification API Client
- App Shell 未读数量展示
- 通用列表 / Empty / Loading / Error 状态

依赖模块:

- App Shell
- Auth UI
- Notification API
- Notification unread-count API
- Issue UI
- Comment / Mention 能力
- 统一错误模型

允许修改目录:

- /app/**
- /components/**
- /lib/api/**
- /lib/ui/**
- /specs/architecture.md
- /specs/progress.md

## API

### 获取通知列表

获取当前用户通知

GET /api/notifications

输入:

{
  limit?: number,
  offset?: number,
  isRead?: boolean
}

默认值:

- limit = 20
- offset = 0

输入约束:

- 必须已登录
- limit / offset 必须符合后端约束

输出:

{
  items: Array<{
    id: string,
    userId: string,
    type: "MENTION" | "ASSIGNEE_CHANGED",
    issueId: string,
    commentId?: string | null,
    isRead: boolean,
    createdAt: string
  }>,
  total: number
}

输出约束:

- 仅返回当前用户通知
- UI 不得依赖他人通知数据

### 获取未读通知数量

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

- 仅返回当前用户未读数量

### 标记单条通知为已读

PATCH /api/notifications/:id/read

输入:

无

默认值:

无

输入约束:

- 仅允许操作当前用户通知

输出:

{
  success: true
}

输出约束:

- 成功后同步更新本地通知状态与未读数量

### 批量标记通知为已读

PATCH /api/notifications/read

输入:

{
  ids?: string[]
}

默认值:

- ids 为空时表示全部标记已读

输入约束:

- 仅允许操作当前用户通知

输出:

{
  success: true,
  updatedCount: number
}

输出约束:

- 成功后刷新通知列表与未读数量

## UI 页面与组件

### 通知中心

路径:

- /notifications

能力:

- 展示通知列表
- 区分未读 / 已读
- 展示通知类型
- 展示创建时间
- 支持分页
- 正确处理 loading / empty / error

### 通知内容展示

MENTION:

- 明确提示“你在评论中被提及”
- 提供进入对应 Issue 的入口
- 如 commentId 可定位，则尽量跳转到对应评论上下文

ASSIGNEE_CHANGED:

- 明确提示“你被指派为 Issue 负责人”
- 提供进入对应 Issue 的入口

约束:

- 不在前端重新推导业务事件
- 以 Notification 返回的 type / issueId / commentId 为准

### 已读操作

能力:

- 单条通知支持标记已读
- 支持勾选多条通知批量已读
- 支持全部标记已读
- 已读操作成功后立即更新视觉状态

约束:

- 重复标记已读应保持幂等体验
- API 失败时不得错误减少未读数量

### 导航未读数量同步

能力:

- 通知页面完成已读操作后，主导航未读数量同步更新
- 从其他页面进入通知中心时，显示后端真实未读数量

约束:

- 不允许仅在 Notification 页面维护一份孤立计数
- 需要复用统一通知状态或统一刷新策略
- 不要求引入新的全局状态管理框架

### 通知跳转

能力:

- 点击通知进入对应 Issue 详情
- mention 通知存在 commentId 时，应尽量定位到对应评论
- 进入目标资源前可先将通知标记已读

约束:

- 若 Issue 已不存在或用户已无权限，应展示统一 Not Found / Forbidden 状态
- 不得因为通知历史记录绕过当前资源权限

## 测试用例

### 通知列表加载

成功展示当前用户通知

### 空通知状态

无通知时显示明确 empty state

### 未读状态

未读与已读通知有明确视觉差异

### 单条已读

标记单条通知后，该通知变为已读且未读计数正确减少

### 批量已读

选中多条未读通知后可一次标记已读

### 全部已读

全部标记已读后未读计数变为 0

### 已读失败

API 失败时通知状态和未读数量不得错误变化

### mention 跳转

MENTION 通知可进入对应 Issue，并在可行时定位对应评论

### assignee 跳转

ASSIGNEE_CHANGED 通知可进入对应 Issue

### 无权限资源

通知指向当前用户已无权限访问的 Issue 时，显示统一权限错误

### 导航计数同步

通知页面修改已读状态后，App Shell 未读数量同步更新

### 权限隔离

不得读取、展示或修改他人的通知

## 完成与交付标准

前置:

修改前先输出变更计划, 用户确认后再执行.

必须交付:

- [ ] Notification 列表页面
- [ ] 未读 / 已读视觉状态
- [ ] 单条已读交互
- [ ] 批量已读交互
- [ ] 全部已读交互
- [ ] Notification API client
- [ ] 通知到 Issue / Comment 的跳转
- [ ] App Shell 未读数量同步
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

- 若新增统一 Notification 状态同步机制, 需要维护前端数据流说明
- 若新增通知列表 / 通知项共享组件, 需要维护共享 UI 组件说明
- 若通知到评论定位需要新增前端约定, 需要同步维护 Issue / Comment 页面说明

还需要更新 `specs/progress.md`, 维护项目开发进度.
