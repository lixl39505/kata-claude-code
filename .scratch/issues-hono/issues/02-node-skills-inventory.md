# jasnell/node-skills 技能清单与 skills CLI 安装方式

Type: research
Status: resolved

## Question

1. 列出 https://github.com/jasnell/node-skills 中全部技能：名称、一句话说明、对应的现代 Node 特性主题（node:sqlite、type stripping、node:test、Web API、安全、发布等）。
2. 标注与本项目（hono + htmx + sqlite 零构建 TS 服务）相关的推荐子集及理由；明确不相关的不选。
3. 调查 `skills` CLI（用户指定用它安装）：安装命令、装到仓库根目录时写入哪些目录（`.claude/skills`？codex 对应目录？是否追加 AGENTS.md）、如何做到 claude/codex 双兼容、有无版本锁定与更新机制。
4. 产出：推荐安装清单 + 安装命令草案，供 [node-skills 挑选确认](05-node-skills-selection.md) 确认。

## Answer

完整发现: tmp/research/02-node-skills-inventory.md
发现分支: `research/02-node-skills-inventory`（`.scratch/issues-hono/research/02-node-skills-inventory.md`，一次性分支，不合并）

### 清单核对结论

`skills/` 下已发布 18 个技能（README 表、git tree、skills.sh 注册页三方一致；注册页计入的 19 号是仓库本地维护者技能 node-skills-maintainer，不随插件发布）。技能描述均出自各 SKILL.md frontmatter，每技能带版本下限（Node 24–26.11+ 不等）与可运行 examples。

### 推荐安装清单（7 核心 + 2 可选）

核心（对应锁定栈）:

- node-sqlite — 数据层 node:sqlite；defensive mode/authorizer 关系 SQL 安全，createTagStore 与零构建 tagged template 同构
- node-modules-loading — 零构建核心: type stripping 边界、require(esm)、compile cache，决定代码怎么写才不引入构建步骤
- node-test-runner — 测试 = node:test 集成为主；新标志/断言/mock 用法
- node-crypto — 认证 = SQLite session + httpOnly cookie: Argon2 口令哈希、随机 token、UUIDv7，免 bcrypt/uuid 依赖
- node-networking — 服务端: Node 24+ http 默认值变化、req.signal 请求取消（htmx 中断场景）
- node-utilities — 零依赖取向: URLPattern/Web Locks/Worker、fs.mkdtempDisposable（测试临时目录）等替代 npm 包
- node-experimental-check — 「使用现代 Node 特性」的护栏: 写代码前验证实验 API 在本机 Node 存在

可选（05 票拍板）:

- node-permissions — 仅当要用 `--permission` 沙箱化服务进程时
- node-vfs — 仅当测试要 fs 隔离（替代 mock-fs）时；临时目录方案已够用

明确不选（9）: node-modern-migration（绿地重写，无旧代码迁移）、node-bench、node-histogram-stats、node-diagnostics、node-ffi、node-quic-dtls、node-stream-iter（实验性+标志门控）、node-process-timeout、node-zip。主题缺口确认: 全仓库无 npm 发布与 watch mode 技能。

### skills CLI 安装命令草案

```bash
# 仓库根目录执行; -s 显式点名（勿用 --skill '*'，skills.sh 注册页把非发布的 node-skills-maintainer 也计入）
npx skills add jasnell/node-skills \
  -a claude-code -a codex \
  -s node-sqlite -s node-modules-loading -s node-test-runner \
  -s node-crypto -s node-networking -s node-utilities -s node-experimental-check \
  -y
```

写入产物: `.agents/skills/<name>/`（canonical 本体，codex 原生读取位）、`.claude/skills/<name>` 符号链接、根目录 `skills-lock.json`（记录 commit + SHA-256，提交进版本库）；无 `.codex/` 目录、不追加 AGENTS.md。版本锁定: 锁文件自动记录安装 commit，`skills check` 只读检查可挂 CI，`skills install` 按 commit 恢复。注意: node-skills README 自荐渠道是 Claude Code 插件与 claude/opencode 二选一脚本，均不覆盖 codex；skills CLI 是双兼容要求的正确路径（仓库已被 skills.sh 收录，CLI 支持任意 owner/repo 源）。
