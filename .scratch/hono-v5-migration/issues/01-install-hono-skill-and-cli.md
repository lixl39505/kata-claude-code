# 安装 hono skill 与 Hono CLI

Type: task
Status: resolved

## Question

按用户指定的两条命令安装官方 Hono skill 与 Hono CLI，并摸清能力面，供后续执行票使用：

- `skills add honojs/skills --skill hono -a codex`（全局 `skills` 命令，非 npx）——装到哪、落点形态（`.agents/skills/` 本体 / `.claude/skills/` 符号链接 / `skills-lock.json`，沿 issues-hono 图谱 10 号票先例）、对 Claude Code 会话是否可见；`-a codex` 是用户指定字面量，原样执行并记录实际落点。
- `npx @hono/cli agent-init`——它初始化什么（agent 说明文件？落点？）、`@hono/cli` 还提供哪些可用于「关键接口行为验证」的命令面。
- 若命令报错，原样记录错误与版本，不自行换命令。

产出：安装落点清单 + CLI 能力摘要，写入本票 `## Answer`。AFK：主代理可独自完成。

## Answer

两件安装均完成（2026-12-21），落点与能力面如下。

**hono skill（`skills add honojs/skills --skill hono -a codex`）**：

- 落点：`.agents/skills/hono/SKILL.md`（单文件 19KB，copied 非 symlink），登记 `skills-lock.json`（source: honojs/skills）
- `-a codex` 按用户指定字面量执行：产物仅 `.agents/skills/` canonical 本体；未见 `~/.codex/` 写点，也未建 `.claude/skills/` 符号链接——本会话的 Skill 列表不可见该技能，按文件内容直读使用

**Hono CLI（`npx @hono/cli agent-init`）**：

- 首跑在仓库根：被 pnpm workspace 根守卫拒绝（`pnpm add -D` 需 `-w`），但已先写了带 `<!-- hono-cli:start/end -->` 标记块的根 AGENTS.md——按仓库层级约定回滚根文件，改在 `apps/issues-hono` 重跑成功：块落 `apps/issues-hono/AGENTS.md`，`@hono/cli@^1.0.1` 入应用 devDependencies
- 副作用清理：CLI 内部走 npm 装包，落下 `package-lock.json`（pnpm 仓库异物，已删）且 pnpm-lock 未同步（已 `pnpm install` 补齐）；pnpm 在 `pnpm-workspace.yaml` 的 `allowBuilds` 留 `esbuild: set this to true or false` 占位，按 better-sqlite3/unrs-resolver 先例置 `true`，esbuild postinstall 已跑通
- 兼容事实：@hono/cli@1.0.1 engines `>=22.15`（本机 26.13 满足），自身依赖 hono `^4.9.12 || ^5.0.0-0`——**升级前后均可驱动本应用**

**CLI 能力面（04 号票验证方案输入）**：

- 命令：`routes` / `request` / `batch -` / `diff` / `browse` / `snapshot` / `benchmark` / `ssg` / `init`；全命令 JSON 契约 `{ok, data | error{code,message,suggestions}}`，stdout JSON、stderr 日志
- `batch -` 单实例多步流：字符串体走 form、对象体走 JSON、cookie 跨步携带、`save` 抽 JSON 字段、`expect` 断言（无 expect 的步 4xx/5xx 即败）——适配「POST /login → 303 → 带 cookie 访问页面 + `/api/v1` 抽样」整流冒烟
- `diff` 对照上一 commit 列出应答有变的路由；`browse` 需 happy-dom（本应用未装，浏览器面归 e2e 覆盖，不用）
- 应用侧注意：CLI 从文件加载 app（默认 `src/index.ts`，可用参数传文件）；本应用导出 `createApp(db)` 工厂，需薄包装文件构造默认库后导出实例供 CLI 驱动（验证脚手架，不入 `src/`）
