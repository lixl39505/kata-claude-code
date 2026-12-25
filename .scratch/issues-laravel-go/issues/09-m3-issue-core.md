# M3 — Issue 核心（Go 等效）

Type: task

Blocked by: 08

## Question

按 `apps/issues-laravel-go/docs/roadmap.md` M3 期清单实现：issues CRUD（本期不含 labels / 阻塞边 / 子票字段与端点，M6 补）、状态流转（closeReason 三枚举、缺省 COMPLETED、重开清空、非法流转 409）、认领原子性（`assignee:"me"` 竞态 409）、批量 `POST /issues/batch`（逐条校验语义）、列表筛选 / 排序 / 分页；UI Issue 列表页（单一交换区全套：筛选 / 排序 / 分页 / 批量工具栏）+ 详情页 + 创建表单，预设三视图以列表参数形态可用。

判据（同 hono roadmap M3）：状态机 / 权限矩阵 / 认领竞态 / 批量逐条校验的双层测试绿；验收 6 步第 1–5 步可经 API 全通；M2 成员移除保护补齐依赖 Issue 的用例；根三命令过。

注：本票偏大，开工会话可按地图 fog 约定拆分（如 API 轨 / UI 轨两票）后串行执行，拆分记入本票 Comments。
