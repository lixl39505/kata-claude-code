# task-038-ui-consistency-and-feedback.md

## 目标

实现: 前端 UI 一致性与基础交互反馈收敛

必须包含:

- 统一 loading / empty / error 状态
- 统一成功 / 失败反馈
- 统一危险操作确认交互
- 统一表单提交状态与字段错误展示
- 统一页面级与局部刷新体验
- 统一基础响应式布局
- 检查并收敛 Task 030–037 已实现页面的交互一致性

明确不实现:

- 全新视觉品牌设计
- Design System 大规模重构
- Dark Mode
- 动画系统
- 移动端原生适配
- 新增业务功能
- 重写已有页面

## 变更范围

修改模块:

- Shared UI Components
- App Shell
- Project UI
- Project Member UI
- Issue UI
- Notification UI
- Dashboard UI
- Issue Activity UI

依赖模块:

- Task 030–037 已完成前端能力
- 统一错误模型
- 前端 API Client

允许修改目录:

- /app/**
- /components/**
- /lib/ui/**
- /lib/api/**
- /specs/architecture.md
- /specs/progress.md

## API

### API 约束

本任务原则上不新增后端 API。

输入:

- 沿用现有 API 输入

默认值:

- 沿用现有 API 默认值

输入约束:

- 不得为了 UI 一致性绕过现有 API / Service 业务规则
- 若发现现有 API 缺少完成统一反馈所必需的信息，应在变更计划中说明，并仅做最小调整

输出:

- 沿用现有 API 输出

输出约束:

- 前端统一处理现有错误结构
- 不得依赖内部异常文本判断业务状态

## UI 规范

### Loading

统一提供:

- 页面首次加载状态
- 局部数据加载状态
- 表单提交状态
- 按钮提交中状态

约束:

- 请求进行中不得重复提交
- 页面已有内容时，局部刷新不得无必要清空整个页面
- 不允许不同页面使用完全不同的 loading 表达方式

### Empty

统一覆盖:

- 无 Project
- 无 Project Member
- 无 Issue
- 无 Comment
- 无 Notification
- 无 Saved View
- 无 Activity
- Dashboard 无数据

约束:

- Empty 状态必须说明“当前没有什么”
- 如用户具备创建权限，可提供合理下一步入口
- 不得把空数据展示成错误

### Error

统一覆盖:

- VALIDATION_ERROR
- UNAUTHENTICATED
- FORBIDDEN
- NOT_FOUND
- CONFLICT
- INTERNAL

约束:

- 用户可理解
- 不泄露内部异常
- CONFLICT 应提供重新加载入口
- UNAUTHENTICATED 应进入统一登录处理
- 页面级错误与局部操作错误应明确区分

### Toast / Feedback

能力:

- 创建成功反馈
- 更新成功反馈
- 删除 / 移除成功反馈
- 批量操作成功反馈
- 操作失败反馈

约束:

- 不允许每个页面自行实现不同通知机制
- 避免成功后既弹多个提示又重复刷新造成干扰
- 反馈文案保持简洁

### Confirm Dialog

必须覆盖危险操作:

- Project 归档
- Project Member 移除
- Saved View 删除
- 其他现有不可逆或高影响操作

约束:

- 明确说明操作对象
- 明确主操作与取消操作
- 提交中禁止重复确认
- API 失败后 Dialog 不得制造“已成功”的假状态

### Form

统一:

- label
- required 状态
- field error
- form error
- submitting
- disabled
- cancel / submit 操作布局

覆盖:

- Project 创建
- Project Member 添加
- Issue 创建
- Comment 创建
- Saved View 创建
- 其他 Task 030–037 已存在表单

约束:

- 字段错误尽量展示在字段附近
- API 业务错误展示在合理位置
- 不重复提交

### 响应式布局

至少支持:

- 常见桌面宽度
- 窄桌面 / 平板宽度

重点检查:

- App Shell 导航
- Project 列表
- Project 详情
- Issue 列表
- Issue 详情
- Filter / Batch Action 区域
- Notification 列表
- Dashboard

约束:

- 不要求完整手机端产品体验
- 不允许出现关键按钮不可访问
- 不允许核心内容因固定宽度产生明显横向溢出
- 表格类内容可采用合理横向滚动或响应式降级

## 共享组件

优先复用或收敛以下组件:

- PageLoading
- EmptyState
- ErrorState
- ButtonLoadingState
- ConfirmDialog
- Toast / Feedback
- FormField
- Pagination / LoadMore

约束:

- 若项目已有对应组件，应优先整理复用，不重复创建
- 不要求为了“组件化”拆分没有复用价值的小组件
- 共享组件 API 应保持简单稳定

## 测试用例

### 页面 Loading

主要页面首次请求期间显示统一 loading 状态

### 局部 Loading

局部操作不会导致整个页面无必要闪烁或清空

### Empty State

各主要资源无数据时展示正确 empty 状态

### Validation Error

表单校验失败时错误展示位置合理

### Forbidden

FORBIDDEN 使用统一权限错误 UI

### Not Found

NOT_FOUND 使用统一资源不存在 UI

### Conflict

CONFLICT 提示数据已变化，并提供重新加载方式

### Internal Error

INTERNAL 不泄露 stack trace / SQL / 内部异常文本

### Success Feedback

创建、更新、删除类成功操作有统一反馈

### Confirm

危险操作必须经过确认，取消后不发送请求

### Duplicate Submit

提交过程中重复点击不会产生重复请求

### Responsive Layout

核心页面在常见桌面与窄桌面宽度下保持可操作

### Existing Features Regression

Task 030–037 已实现功能在 UI 收敛后保持正常

## 完成与交付标准

前置:

修改前先输出变更计划, 用户确认后再执行.

必须交付:

- [ ] loading 状态统一
- [ ] empty 状态统一
- [ ] error 状态统一
- [ ] success / failure feedback 统一
- [ ] Confirm Dialog 统一
- [ ] Form 状态与错误展示统一
- [ ] 重复提交保护
- [ ] 基础响应式布局检查与修复
- [ ] Task 030–037 页面交互一致性检查
- [ ] 共享 UI 组件适度收敛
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
- [ ] Task 030–037 已有核心功能无回归

## 后续动作

任务完成后, 根据实际情况更新 `specs/architecture.md`, 比如:

- 若形成共享 UI 基础组件层, 需要维护前端模块结构
- 若统一 API Error → UI State 映射, 需要记录前端错误处理约定
- 若形成统一 Feedback / Confirm 机制, 需要维护共享交互规范
- 若调整 App Shell 响应式结构, 需要同步更新布局说明

还需要更新 `specs/progress.md`, 维护项目开发进度.
