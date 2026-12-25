# 落地 requirements.md 与 api-contract.md

Type: task

## Question

把行为基线落进 `apps/issues-laravel-go/docs/`：

1. `requirements.md`：自 `apps/issues-hono/docs/requirements.md` **原样照搬**（该文件已技术中立，不改动语义）。
2. `api-contract.md`：端点 / 语义 / 错误模型 / 列表约定 / 共享数据形状 / Tracker Doc 模板 / 伴随面**零漂移照搬**；仅把 arktype schema 表述改为栈中立写法（数据形状、字段命名、枚举值逐字保留）。

判据：两文件与 hono 版逐节语义 diff 为零（除表述层）；requirements 无技术栈痕迹；api-contract 的 schema 段落自洽（无 arktype 残留引用）。
