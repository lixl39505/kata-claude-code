# M1 — 认证与用户（Go 等效）

Type: task

Blocked by: 06

## Question

按 `apps/issues-laravel-go/docs/roadmap.md` M1 期清单实现：`auth`（login / logout / me）、`users`（列表 / 创建 / 角色变更 / 软删除 / 重置密码）、`me/password`；7 错误码信封与 ADMIN 保护规则（最后一名 ADMIN、Bootstrap Admin 不可降级 / 删除 / 他人重置）；UI 登录页 / 用户管理页 / Profile（基本信息与改密）。

判据（同 hono roadmap M1）：用户管理权限矩阵与保护规则的双层测试绿（含登录失败路径）；e2e「登录」场景自本期起可编写；根三命令过。
