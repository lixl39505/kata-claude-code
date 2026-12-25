# 撰写 architecture.md、roadmap.md 与子项目 AGENTS.md

Type: task

Blocked by: 03

## Question

基于 [栈决策锁定](03-stack-decisions.md) 的决策清单，以 `apps/issues-hono/docs/architecture.md` 与 `docs/roadmap.md` 为蓝本撰写：

1. `architecture.md`（Go 版）：红线等价表述（前端零构建）、栈版本表、目录结构（Go 项目结构）、双轨分层链路（api / ui → services → db）、认证与会话、htmx 交互模式（八条，含 htmx 4 研究结论的等效适配注记）、数据层与迁移、测试库策略、workspace shim 映射表。
2. `roadmap.md`（Go 版）：M0–M6 等效七期切片，每期完成判据同构（双层测试绿 + 根命令过；M6 e2e 4 场景 + 验收 6 步 + docs 一致性）。
3. 子项目 `AGENTS.md`：目录摘要、docs 四件套前置阅读顺序、质量控制映射（根命令经 shim 到 go）、栈约束、GLOSSARY / ADR 指针——格式对齐 `apps/issues-hono/AGENTS.md`。

判据：三文件齐备且与决策清单零矛盾；hono 版四件套的每一节在 Go 版有对应或显式声明不适用。
