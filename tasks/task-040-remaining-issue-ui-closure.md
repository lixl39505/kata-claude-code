# task-040-remaining-issue-ui-closure.md

## 目标

实现: Issue 剩余核心 UI 功能闭环

必须包含:

- Issue title / description 编辑 UI
- Comment 删除 UI
- 严格按照 Task 039 的 ADMIN / MEMBER / VIEWER 权限模型控制操作入口
- Issue 编辑接入现有乐观锁机制
- Comment 删除复用现有后端权限、事务与审计能力
- 更新 `specs/architecture.md` 与 `specs/progress.md`

明确不实现:

- 评论编辑
- 富文本编辑器
- 文件附件
- Issue 删除
- 新增角色、权限规则或业务模块

## 变更范围

修改模块:

- Issue Detail UI
- Issue Edit UI
- Comment UI
- Issue / Comment API Client
- 权限相关 UI
- 通用 Dialog / Form / Feedback UI

依赖模块:

- Task 039 RBAC 与核心模型
- Issue Core UI
- Task 038 UI 一致性能力
- Issue Update API
- Comment Delete API
- 统一错误模型
- 乐观锁 / CONFLICT 处理能力

允许修改目录:

- /app/**
- /components/**
- /lib/api/**
- /lib/ui/**
- /specs/architecture.md
- /specs/progress.md

## API

### 编辑 Issue

PATCH /api/issues/:id

输入:

{
  title?: string,
  description?: string,
  expectedUpdatedAt: string
}

默认值:

无

输入约束:

- 至少提供一个可修改字段
- 遵循现有 Validator
- ADMIN 可编辑任意 Issue
- MEMBER 仅可编辑自己创建的 Issue
- VIEWER 不可编辑
- Service 层负责最终鉴权

输出:

{
  id: string,
  title: string,
  description: string,
  updatedAt: string
}

输出约束:

- 返回数据库真实最新数据
- 成功后 UI 必须保存最新 updatedAt
- 并发冲突返回 CONFLICT

### 删除 Comment

DELETE /api/comments/:id

输入:

无

默认值:

无

输入约束:

- ADMIN 可删除任意评论
- MEMBER 仅可删除自己的评论
- VIEWER 不可删除
- Service 层负责最终鉴权

输出:

{
  success: true
}

输出约束:

- 成功后同步评论列表
- mention 清理与 AuditLog 继续由现有后端事务保证

## UI 页面与组件

### Issue 编辑

位置:

- /issues/:id

能力:

- 编辑 title
- 编辑 description
- 保存 / 取消
- submitting 状态
- 字段与 API 错误展示
- 成功后同步最新 Issue 数据

权限:

- ADMIN: 任意 Issue
- MEMBER: 仅自己创建的 Issue
- VIEWER: 无编辑入口

约束:

- 不改变 state / closeReason / assignee
- 初始值来自当前 Issue
- 取消不污染详情数据
- 保存失败保留用户输入
- 请求期间禁止重复提交

### 乐观锁冲突

CONFLICT 时:

- 不覆盖服务端最新数据
- 提示数据已被其他操作修改
- 提供重新加载操作
- 重新加载后更新 expectedUpdatedAt
- 禁止静默覆盖

### Comment 删除

位置:

- Issue 详情页评论区域

能力:

- 可删除评论显示删除入口
- 删除前使用统一 Confirm Dialog
- 成功后移除或刷新评论
- 显示统一成功 / 失败反馈

权限:

- ADMIN: 任意评论
- MEMBER: 仅自己的评论
- VIEWER: 无删除入口

约束:

- UI 判断使用 Task 039 的 CurrentUser.role 与评论作者
- 后端仍为最终权限来源
- 不提供评论编辑

## 测试用例

### ADMIN 编辑任意 Issue

可成功修改 title / description

### MEMBER 编辑自己的 Issue

可成功编辑自己创建的 Issue

### MEMBER 不可编辑他人 Issue

无编辑入口，直接调用 API 也被拒绝

### VIEWER 只读

无 Issue 编辑入口

### 编辑与取消

修改 title / description 可保存；取消不发送请求且不污染数据

### Validation Error

错误正确展示且保留用户输入

### CONFLICT

提示并提供重新加载，不覆盖服务端数据

### updatedAt 更新

成功后使用后端返回的最新 updatedAt

### ADMIN 删除任意评论

可成功删除

### MEMBER 删除自己的评论

可成功删除自己的评论

### MEMBER 不可删除他人评论

无删除入口，直接调用 API 也被拒绝

### VIEWER 不可删除评论

无删除入口

### 删除确认

取消 Confirm 不发送请求

### 删除成功 / 失败

成功后同步列表；失败时评论保持存在并展示错误

### mention 一致性

删除带 mention 评论后，刷新结果与后端事务结果一致

### 回归测试

以下能力保持正常:

- Issue 状态 / closeReason
- assignee
- 评论创建
- Activity
- Notification
- 筛选 / Batch Action / Saved View

## 完成与交付标准

前置:

修改前先输出变更计划, 用户确认后再执行.

必须交付:

- [ ] Issue title / description 编辑 UI
- [ ] Issue 编辑权限控制
- [ ] Issue Update API client 接入
- [ ] expectedUpdatedAt 乐观锁接入
- [ ] CONFLICT UI 处理
- [ ] Comment 删除 UI
- [ ] Comment 删除确认
- [ ] Comment 删除权限控制
- [ ] Comment Delete API client 接入
- [ ] 成功 / 失败反馈
- [ ] 测试用例补齐并通过
- [ ] `specs/architecture.md` 更新
- [ ] `specs/progress.md` 更新

完成条件:

- [ ] Requirements 中 Issue 编辑能力具备完整 UI
- [ ] Requirements 中 Comment 删除能力具备完整 UI
- [ ] ADMIN / MEMBER / VIEWER UI 权限与 Task 039 一致
- [ ] 权限正确
- [ ] 数据边界正确
- [ ] 乐观锁正确
- [ ] 无越界功能实现
- [ ] 所有逻辑可测试
- [ ] 所有单元测试全部通过
- [ ] 现有核心 UI 无回归

## 后续动作

任务完成后:

- 对 `specs/requirements.md`、`specs/architecture.md`、`specs/roadmap.md`、`specs/progress.md` 与实际实现进行最终一致性审计
- 检查 Requirements 中每个用户可操作能力是否都有可达 UI
- 若不存在新的明确缺口，不再继续增加功能型 Task
- 后续进入实际使用、Bug Fix 与按需迭代阶段
