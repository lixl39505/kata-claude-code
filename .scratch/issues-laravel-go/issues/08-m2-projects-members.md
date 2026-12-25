# M2 — Project 与成员（Go 等效）

Type: task

Blocked by: 07

## Question

按 `apps/issues-laravel-go/docs/roadmap.md` M2 期清单实现：`projects`（创建 / 列表 / 详情 / 归档）与 `projects/:id/members`（增删 + Owner 保护）；UI 项目列表 / 详情 / 成员管理。

判据（同 hono roadmap M2）：双层测试绿（含 key 唯一 409、最后一名 Owner 保护）；「成员存在未关闭 Issue 时不可移除」保护本期立规则并测基础路径，依赖 Issue 数据的用例 M3 补强；根三命令过。
