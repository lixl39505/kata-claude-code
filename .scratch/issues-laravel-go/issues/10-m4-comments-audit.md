# M4 — 评论与审计（Go 等效）

Type: task

Blocked by: 09

## Question

按 `apps/issues-laravel-go/docs/roadmap.md` M4 期清单实现：`issues/:n/comments`（列表 / 发布 / 删除）；审计基建贯通 M1–M3 全部写操作（清单见 requirements「审计」）；`GET /audit-logs`（ADMIN 与 VIEWER 可读，MEMBER 未授予）；UI 评论区（追加 + 评论锚点）与审计日志页。

判据（同 hono roadmap M4）：验收 6 步全链路集成测试绿（含第 6 步「审计可溯」）；评论删除权限矩阵（ADMIN 任意 / MEMBER 自己 / VIEWER 禁止）双层测试绿；根三命令过。
