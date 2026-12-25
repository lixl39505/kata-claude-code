# Laravel Go 框架事实核查

Type: research
Status: claimed

## Question

「Laravel Go」（用户所称的纯 Go 后端框架）究竟是什么？以官方文档与发布页为准查明并记录，每条注明版本号与来源链接：

1. **身份**：官方项目名与仓库地址（若「Laravel Go」为俗称 / 别名，钉出官方名与关系）；当前版本线与稳定性（latest release、发布节奏）。
2. **官方实践指南**：官方推荐的工程实践——项目结构约定、路由与中间件、请求校验、错误处理惯例、配置与环境变量管理。
3. **数据层**：官方 ORM / 数据访问设施是什么，对 SQLite 的支持程度（驱动、迁移工具、`:memory:` 可用性）；是否支持「启动时幂等自动迁移」。
4. **模板 / 视图**：服务端渲染的官方方案（模板引擎、布局 / 片段组合能力、HTML 转义语义）——htmx 服务端渲染（片段 + 整页按请求头判定）是否一等支持。
5. **会话与认证**：会话管理官方设施（能否落到 SQLite 会话表 + httpOnly cookie）、密码 hash 官方设施（argon2 / bcrypt?）。
6. **测试**：官方测试惯例（httptest 集成、单测组织、能否不起真端口跑全链路）。
7. **htmx 协作面**：官方是否有 htmx 集成指南 / 辅助件。

结论供 [栈决策锁定](03-stack-decisions.md) 使用；行为基线语境见 `apps/issues-hono/docs/requirements.md` 与 `apps/issues-hono/docs/architecture.md`（双轨分层、会话表 + Bearer 双凭证、7 错误码信封）。
