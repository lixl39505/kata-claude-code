# Issue 追踪系统

单组织 issue 管理系统（`apps/issues-hono`）：固定 RBAC、审计、双轨接口（人类 htmx UI + agent JSON API），可被 aihero/mattpocock 类 agent skills 作为追踪器接入。

## Language

**Tracker Doc**:
消费者项目仓库中的接入配置文档，以自由 prose 逐操作声明如何调用本系统 API；源自 aihero/mattpocock skills 的 Other-prose 接入机制，由本系统随产品文档交付模板。
_Avoid_: 接入文档、issue-tracker 配置

**API Token**:
归属用户的长期 API 凭证，供 agent（经 **Tracker Doc** 的指引）以 Bearer 方式调用本系统；可撤销，操作入审计日志。
_Avoid_: session-for-agents、PAT

**阻塞边（Blocked-by）**:
一张 issue 对另一张 issue 的有向依赖；被阻塞的 issue 在所有 blocker 关闭前不得进入 **Frontier**。
_Avoid_: 依赖关系、blocked

**Frontier**:
open、未认领、且无未关闭 **阻塞边** 的 issue 集合；取用顺序为编号最小优先。
_Avoid_: 待办队列、ready 列表

**Bootstrap Admin（系统管理员）**:
系统首次初始化时幂等创建的内置 ADMIN 用户（固定登录名 `admin`）；已存在则不重置，不可删除与降级，密码仅本人可改。
_Avoid_: 超级管理员、root
