# 测试策略分界（集成 / e2e 边界与基础设施）

Type: grilling
Status: resolved

## Question

方向已定：node:test 集成测试为主 + Playwright 覆盖核心流程 e2e。本票决定分界与基础设施：

- 集成测试边界：测到哪一层（handler 层 via `app.request`？经过 @hono/node-server 起真服务？）；数据库用内存 sqlite 还是临时文件库；每个用例的建库 / 迁移 / 种子成本。
- 「核心流程」e2e 清单：是否就是旧 requirements 的验收流程 6 步（建项目 → 建 issue → 指派 → 关闭 → 重开 → 审计可溯）+ 登录？要不要加通知 / 批量操作？
- Playwright 如何纳入根 workspace `test` 脚本（独立 script？聚合方式？），与 node:test 互不拖累。
- 零构建下的测试加载：node:test 跑 `.ts` 的方式与 03 号票结论对齐。

## Answer

用户拍板（2026-12-03）：

1. **集成测试 = 双层**：
   - **services 单测**：`src/services/*` 纯函数级直测——权限矩阵、状态流转、审计写入的正常与**失败路径**在此层打（最便宜、最精确）；
   - **API 集成**：hono 官方 `app.request()` 内存调用全链路（路由 → arktype 校验 → service → db），`:memory:` 库每用例程序化迁移（07 号票约定），**不起真端口**——真端口留给 e2e。
2. **e2e 清单 = 4 条场景**（Playwright 只测浏览器端才成立的东西）：
   1. 登录（bootstrap admin 首启 + 普通用户 email 登录失败路径）；
   2. 验收流程 6 步，逐字钉死旧基线（admin 建项目 → member 建 issue → 指派 → OPEN→CLOSED → admin 重开 → 审计可查）；
   3. 通知流（@mention → 通知列表 → 评论锚点跳转）；
   4. 批量操作（勾选 → 批量改状态）。
   API 专属语义（API token 认证、blocked-by / sub-issues / frontier 查询、labels）**不进 e2e**，在 API 集成层必测。
3. **接线**：子项目 `"test": "node --test"`、`"test:e2e": "playwright test"`；根 `"test": "pnpm -r test"` 不含 e2e，新增根 `"test:e2e": "pnpm -r test:e2e"` 显式触发；CI 分两条 job。Playwright `webServer` 零构建直起 `node src/main.ts`，环境变量指向 `fs.mkdtempDisposable` 临时库（07 号票的 e2e 初始化方式）。
4. **零构建加载对齐（事实推导，无需决策）**：tsconfig 设 `erasableSyntaxOnly: true`（把 Node strip-only 的运行时约束提前到 typecheck 期报错）+ `verbatimModuleSyntax` + `allowImportingTsExtensions` + `noEmit` + `strict`；import 显式 `.ts` 扩展名；不用 paths 别名（需别名时用 package.json `imports` 子路径）；`node --test` 零旗标匹配 `**/*.test.ts`（03 号票本地实测通过）。
