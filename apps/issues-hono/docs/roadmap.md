# Roadmap

开发里程碑规划。行为依据 `requirements.md`，架构依据 `architecture.md`，接口面依据 `api-contract.md`。

## 总原则

- **双轨节奏**：每期 JSON API 先行，htmx UI 随各期落地；两轨共享 service 层，不允许 UI 等待或绕过 API。
- **每期完成判据**：该期端点的双层测试全绿（services 单测 + `app.request()` API 集成，含正常与关键失败路径），UI 交互按 `architecture.md` §6 模式落地，根 `pnpm lint / typecheck / test` 通过。
- **最终判据**（M6 收官）：e2e 四条场景全绿（登录 / 验收流程 6 步 / 通知流 / 批量操作，对应 `architecture.md` §8）+ 根 `pnpm test:e2e` 通过。
- **验收主干**：`requirements.md` 验收流程 6 步（建项目 → 建 issue → 指派 → 关闭 → 重开 → 审计可溯）是贯穿 M2–M4 的可验收主线，M4 全通。

## M0 — 骨架与数据层

- workspace 接入：`package.json`（含 §9 四脚本）、tsconfig（`erasableSyntaxOnly` 组合）、eslint flat config、根脚本 `test:e2e` 新增
- `src/db/schema.ts` 基础表（users / sessions）+ `drizzle/` 迁移工作流 + `client.ts`（`ISSUES_DB_PATH`）
- 启动链路：migrate → `ensureBootstrapAdmin()` → serve；`src/app.ts` 挂载 `/api/v1` 子应用、ui 子应用与静态资源（htmx + CSS 自托管）
- 测试基建：node:test 同置发现、Playwright 配置（`testDir: e2e/`、`webServer` 零构建直起 + 临时库）

**判据**：迁移幂等与 seed 幂等的集成测试绿；根三命令通过。

## M1 — 认证与用户

- API：`auth`（login / logout / me）、`users`（列表 / 创建 / 角色变更 / 软删除 / 重置密码）、`me/password`
- 权限基建：7 错误码信封、错误码 → HTTP 映射、ADMIN 保护规则（最后一名 ADMIN、Bootstrap Admin 不可降级 / 删除 / 他人重置）
- UI：登录页（email 登录 + Bootstrap Admin 固定登录名）、用户管理页、Profile（基本信息 / 修改密码）

**判据**：用户管理权限矩阵与保护规则的 services 单测 + API 集成（含登录失败路径）绿；e2e「登录」场景自本期起可编写。

## M2 — Project 与成员

- API：`projects`（创建 / 列表 / 详情 / 归档）、`projects/:id/members`（增删 + Owner 保护）
- UI：项目列表 / 详情、成员管理

**判据**：双层测试绿（含 key 唯一 409、最后一名 Owner 保护）；「成员存在未关闭 Issue 时不可移除」保护在本期立规则并测基础路径，依赖 Issue 数据的用例于 M3 补强。

## M3 — Issue 核心

- API：issues CRUD（本期不含 labels / 阻塞边 / 子票字段与端点，M6 以增量迁移补）、状态流转（closeReason 三枚举、缺省 COMPLETED、重开清空、非法流转 409）、认领原子性（`assignee:"me"` 竞态 409）、批量 `POST /issues/batch`（逐条校验语义）、列表筛选 / 排序 / 分页
- UI：Issue 列表页（单一交换区全套：筛选 / 排序 / 分页 / 批量工具栏）、详情页、创建表单；预设三视图先以列表参数形态可用

**判据**：状态机 / 权限矩阵 / 认领竞态 / 批量逐条校验的双层测试绿；验收流程 6 步中的第 1–5 步可经 API 全通；M2 的成员移除保护补齐依赖 Issue 的用例。

## M4 — 评论与审计

- API：`issues/:n/comments`（列表 / 发布 / 删除）；审计基建：`AuditLog` 写入路径贯通 M1–M3 全部写操作（清单见 requirements「审计」），`GET /audit-logs`（ADMIN 与 VIEWER 可读）
- UI：评论区（`hx-post` 追加 + 评论锚点）、审计日志页

**判据**：验收流程 6 步全链路集成测试绿（含第 6 步「审计可溯」）；评论删除权限矩阵（ADMIN 任意 / MEMBER 自己 / VIEWER 禁止）双层测试绿。

## M5 — 通知、视图与 Dashboard

- API：`notifications`（MENTION / ASSIGNEE_CHANGED 产生、列表 / 未读数 / 单条 / 批量 / 全部已读）、预设视图三链接、`saved-views`（CRUD + 按存储参数查询）、`dashboard`（总数 / Open / Closed / closeReason 分布 + 按可访问 Project 切换）
- UI：通知列表与未读角标、@ 提及与评论锚点跳转（MPA + View Transitions + `:target`）、视图切换、Dashboard 卡片（跳转带筛选列表）

**判据**：双层测试绿（通知只操作自己的、Saved View 权限边界仍生效）；e2e「通知流」场景自本期起可编写。

## M6 — aihero 语义与交付收官

- API：labels（增量迁移 + PATCH 整体替换 + `labels=none` 无标签桶）、`blocked-by`（阻塞边 + open blocker 计数）、`sub-issues`（父子保序）、Frontier 一等查询参数组合、`api-tokens`（CRUD + Bearer 凭证轨全 API 生效 + 创建 / 撤销入审计）
- UI：Profile 的 API Token 管理区（明文仅展示一次）；Issue 详情的标签 / 阻塞边 / 子票展示与编辑
- 交付：Tracker Doc 模板（`api-contract.md` 附录 A）与实现一致性核对、消费者接入说明核对

**判据（目的地）**：e2e 四条场景全绿；根 `pnpm lint / typecheck / test / test:e2e` 全部通过；`requirements.md` 验收流程 6 步 + 全部 `api-contract.md` 端点经集成测试覆盖；文档四件套与本实现一致。
