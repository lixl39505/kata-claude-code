# 迁移与种子策略（drizzle-kit × bootstrap admin）

Type: grilling
Status: resolved
Blocked by: 03

## Question

基于 [零构建栈事实核查](03-zero-build-stack-facts.md) 对 drizzle-orm / drizzle-kit + node:sqlite 的结论，决定：

- **迁移工作流**：drizzle-kit generate 产出的 SQL 如何应用——启动时自动 migrate 还是独立 migrate 命令？零构建主张下 drizzle-kit 仅作 devDependency 的边界是否成立？
- **版本线拍板**（研究新增决策点）：`drizzle-orm/node-sqlite` 驱动与 drizzle-kit 的 node:sqlite 支持仅存在于 1.0 预发布线（当前 1.0.0-rc.6；稳定版 0.45.x / 0.31.x 无此导出）。坚持 node:sqlite 组合就必须钉 `drizzle-orm@rc` / `drizzle-kit@rc` 并接受 RC 成熟度，否则退回 better-sqlite3 + 稳定线——与地图已锁定的「node:sqlite 内置模块」要求冲突，需拍板。另：迁移 / 种子脚本须用 `new Database(path)`（`DatabaseSync` 自 Node 26.11.0 起为弃用别名）；node:sqlite 本身是 RC 而非 Stable。
- **种子策略**：bootstrap admin（`admin` / `admin123`，幂等、已存在则不重置、不可降级删除）在迁移后如何 seeding——迁移内嵌种子还是应用启动逻辑？与「修改后不因重启恢复」规则如何配合？
- **数据库文件**位置与环境变量约定（开发 / 测试 / e2e 各用什么库）。

## Answer

用户拍板（2026-12-03；注：Q2 最初误选 B，本人更正为 A，派生的 seed 挂载点问题随之消解）：

1. **版本线 = 钉 RC，坚持 node:sqlite**：`drizzle-orm@1.0.0-rc.6` + `drizzle-kit@1.0.0-rc.6` **精确版本锁定**（不用 `^`，防 RC 漂移）。数据访问保持 node:sqlite 内置模块（要求 2 的硬约束）；拒绝 better-sqlite3 稳定线——原生编译依赖与零构建精神相悖。RC 风险由「精确 pin + 迁移路径集成测试」对冲。取舍记录：ADR 0002。注意迁移/种子脚本一律 `new Database(path)`（`DatabaseSync` 自 Node 26.11.0 为弃用别名）。
2. **迁移应用 = 启动时自动**：应用启动 → `new Database(ISSUES_DB_PATH)` → drizzle migrator 幂等应用（`__drizzle_migrations` 记账）→ seed → 监听端口。迁移文件夹（drizzle-kit generate 产物）随仓库分发；drizzle-kit 仅 devDependency（生成期），运行时零构建主张不破。
3. **种子 = 应用启动逻辑**：迁移只管 schema；启动时迁移完成后运行 `ensureBootstrapAdmin()`——查无登录名 `admin` 的用户则 INSERT（name=Admin、role=ADMIN、argon2 hash），已存在则完全跳过（不重置密码、不覆盖 name/role）。hash 与应用共用同一 argon2 代码路径；「修改后不因重启恢复」自动成立。
4. **环境约定**：`ISSUES_DB_PATH` 一套变量贯穿——开发默认 `./data/issues.db`（根 `.gitignore` 已忽略 `apps/*/data`，无需改）；单元/集成测试 `:memory:` + 每用例程序化跑迁移；e2e 用 `fs.mkdtempDisposable` 临时文件库 + 程序化初始化（同一迁移与 seed 函数，不经 CLI）+ 随机端口 + 自动清理；生产显式设 `ISSUES_DB_PATH`。
