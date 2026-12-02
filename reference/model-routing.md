# 模型路由

使用内置 Subagents，创建时显式指定模型和推理等级。

| 任务 | 模型 | 推理等级 |
|---|---|---|
| 架构设计与重大技术决策 | opus | high |
| Standards Review 与 Spec Review | opus | high |
| 其他任务 | sonnet | high |

- 主 Agent 使用 sonnet 时，将重大架构决策委派给 opus（high）。
- 模型不可用或运行时不支持动态覆盖时，报告阻塞原因，不得静默替换或降级。
