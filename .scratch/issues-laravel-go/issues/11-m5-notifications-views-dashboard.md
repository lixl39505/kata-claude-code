# M5 — 通知、视图与 Dashboard（Go 等效）

Type: task

Blocked by: 10

## Question

按 `apps/issues-laravel-go/docs/roadmap.md` M5 期清单实现：`notifications`（MENTION / ASSIGNEE_CHANGED 产生、列表 / 未读数 / 单条 / 批量 / 全部已读）；预设三视图链接；`saved-views`（CRUD + 按存储参数查询）；`dashboard`（总数 / Open / Closed / closeReason 分布 + 按可访问 Project 切换）；UI 通知列表与未读角标、@ 提及与评论锚点跳转（MPA + View Transitions + `:target`）、视图切换、Dashboard 卡片（跳转带筛选列表）。

判据（同 hono roadmap M5）：双层测试绿（通知只操作自己的、Saved View 权限边界仍生效）；e2e「通知流」场景自本期起可编写；根三命令过。
