# Roadmap（能力地图）

## Phase 1 · Core Foundation ✅ 已完成

- 用户认证（登录 / 注册 / session）
- Project 管理（创建 / 列表 / 详情）
- Issue 基础能力（创建 / 列表 / 详情）
- Issue 状态流转
- Issue 审计日志
- Issue 评论
- Issue 指派
- Issue 查询与筛选

目标：形成一个"单用户可用"的完整 Issue 管理闭环 ✅

---

## Phase 2 · Collaboration（协作能力）✅ 已完成

- Project 成员管理（加入 / 移除）
- 基础角色模型（owner / member）
- Issue 指派边界（只能指派成员）
- 评论 @ 提及（基础版）
- 通知基础（最小可用）
- 用户级 RBAC（系统级 ADMIN / MEMBER / VIEWER + Project membership, 权限收敛至 Service 层统一实现）

目标：从单人系统 → 多人协作系统 ✅

---

## Phase 3 · Productivity（效率提升）✅ 已完成

- Issue 批量操作（批量状态 / 指派）
- 高级筛选（多条件组合 + 保存）
- 自定义视图（如 backlog / my issues）
- 基础统计（数量 / 状态分布）
- Issue priority（四级优先级标记 / 筛选 / 业务权重排序, 按需迭代阶段补全）

目标：从"能用" → "高效使用" ✅

---

## Phase 4 · Hardening（工程化与稳定性）✅ 已完成

- 数据一致性（事务优化）
- 错误恢复机制
- 基础安全加固（统一认证授权检查 / 输入验证 / 敏感数据保护）
- 性能优化（查询优化 / 索引）
- 日志与监控（结构化日志 / requestId / 健康检查 / 迁移治理）
- 前端交互一致性收敛（错误映射 / Toast / 确认对话框 / 表单规范）

目标：从"产品" → "可长期运行的系统" ✅

---

## 当前状态

Phase 1–4 全部完成, 系统具备完整闭环能力：

- 认证 + 用户级 RBAC + Project 成员双层权限
- Issue 全生命周期（创建 / 编辑 / 状态 / 指派 / priority / 评论 / 批量 / 视图 / 统计）
- 审计与通知
- 完整前端界面（列表 / 详情 / Dashboard / 通知中心 / 用户管理 / Profile）

剩余 UI 功能闭环（Issue title / description 编辑 UI、Comment 删除 UI）与 Issue priority 已完成（priority 于实际使用前按 Task 043 补全纳入产品）; User Administration + Profile（bootstrap 系统管理员 / ADMIN 用户创建・删除・重置密码 / 个人主页 / 自助修改密码）作为实际使用阶段的用户生命周期与 Profile 补全项（Task 045）完成, 不新增超出 Requirements 的业务能力, 后续进入实际使用、Bug Fix 与按需迭代阶段。
