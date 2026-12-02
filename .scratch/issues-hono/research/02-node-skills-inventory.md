# 02-node-skills-inventory 研究发现：jasnell/node-skills 全量清单 + skills CLI 安装方式

- 票据: `.scratch/issues-hono/issues/02-node-skills-inventory.md`
- 日期: 2026-12-02
- 方法: 全部事实取自一手来源（api.github.com、raw.githubusercontent.com、CLI 源码 tarball、npm registry、OpenAI Codex 官方文档）；未执行 `skills` CLI 本体（权限拒绝执行第三方 npm 包代码），其写入行为结论来自 CLI 源码（vercel-labs/skills）而非运行观察，属确定性行为。

---

## 1. 仓库概况

来源: <https://api.github.com/repos/jasnell/node-skills>（fetch 于 2026-12-02）

- 所有者: James M Snell（jasnell，Node.js TSC 成员）；license: MIT；default branch: `main`
- created_at / pushed_at 均为 2026-11-16（仓库为 2026-11 单日构建的新仓库）
- 用途（README 原文）: "Agent skills that teach coding agents about Node.js features newer than their training data. The set covers new built-in modules, new APIs and flags, changed defaults, and removals since Node.js 24 LTS."（受众基线: Node 24 LTS 起的新特性，版本下限逐技能标注）
- 内容来源声明（README）: "Every skill is written from the nodejs/node docs at a pinned commit. Its claims are checked by runnable examples on v24 LTS, current, and a build of `main`."
- 结构: `skills/<name>/` 每技能含 `SKILL.md`（正文短）+ `rules/*.md`（按需加载细则）+ `examples/*.mjs`（可运行验证示例）+ `meta.json`（记录来源 pinned commit 与 API 版本区间）
- 质量工具链（README Tools 节，零依赖 Node 24+ 脚本）: `tools/survey.mjs`（新 API 巡检）、`tools/run-examples.mjs`（版本矩阵跑示例）、`tools/check-drift.mjs`（对照 pinned 文档查漂移）、`tools/trigger-eval.mjs`（验证 description 能否触发正确加载）、`tools/skill-budget.mjs`（token 预算: "resident ≤ 200 tokens, activation ≤ 1000"，改编自 mcollina/skills）
- 仓库内另有 `.claude-plugin/marketplace.json` + `.claude-plugin/plugin.json`（Claude Code 插件清单，version 0.1.0）与维护者技能 `.claude/skills/node-skills-maintainer`（README 明确 "isn't shipped with the plugin"）

### 已发布技能数量（三方核对一致）

- `git/trees/main?recursive=1` 中 `skills/*/SKILL.md` 共 **18 个**
- README 技能表 **18 行**，逐一对应
- skills.sh 注册页显示 **19 个**（= 18 个已发布 + 1 个仓库本地维护者技能 `node-skills-maintainer`，注册页把它也计入了）
- 来源: <https://api.github.com/repos/jasnell/node-skills/git/trees/main>、README、<https://skills.sh/jasnell/node-skills>

## 2. 全量技能清单（18 个已发布 + 1 个维护者技能）

描述为各 SKILL.md frontmatter description 原文摘录（中文为概括）；"版本下限"出自 frontmatter/正文。

| # | skill | 一句话说明 | Node 特性主题 | 版本下限 | 来源 |
|---|-------|-----------|---------------|---------|------|
| 1 | node-bench | 内置基准测试运行器 node:bench，替代 benchmark.js/tinybench/mitata 与手写计时循环 | 性能基准（node:bench、`--bench*` 标志） | 26.9+ | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-bench/SKILL.md) |
| 2 | node-crypto | 现代 node:crypto + WebCrypto: Argon2 口令哈希、后量子 ML-KEM/ML-DSA/SLH-DSA、KMAC、SHA-3/SHAKE、AES-SIV/GCM-SIV/OCB、ChaCha20-Poly1305、UUIDv7、X.509 证书生成；替代 bcrypt/argon2/node-forge/selfsigned/uuid 包 | 安全（crypto）、Web API（WebCrypto） | 24.7+ | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-crypto/SKILL.md) |
| 3 | node-diagnostics | Node 24+ 的插桩与剖析: diagnostics_channel boundedChannel/TracingChannel、AsyncLocalStorage withScope、v8.startCpuProfile/startHeapProfile、queryObjects、inspector 探针模式 | 诊断/可观测性 | 24+（部分 26+） | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-diagnostics/SKILL.md) |
| 4 | node-experimental-check | 元技能: 代码依赖实验性/新 API 前先验证其在本机 Node 版本中存在，并定位版本匹配的文档 | 元技能（实验特性/Stability 1.x 探测） | 24（floor） | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-experimental-check/SKILL.md) |
| 5 | node-ffi | 内置 node:ffi 直接从 JS 调用共享库中的 C 函数（无 C++ addon），`--allow-ffi` 权限标志；替代 ffi-napi/node-ffi | FFI 原生互操作 | 26.1+ | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-ffi/SKILL.md) |
| 6 | node-histogram-stats | perf_hooks Histogram 做延迟统计: 显著性检验、效应量、置信区间、分位数、EWMA、SLO 燃烧率；替代 simple-statistics/hdr-histogram-js | 性能统计 | 24.12+（多数 24.21+/26.8+） | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-histogram-stats/SKILL.md) |
| 7 | node-modern-migration | 修复使用 v25–v28 移除/废弃 API 或依赖变更默认值的代码（SlowBuffer、assert.CallTracker、keepAliveTimeout 新默认值等） | 版本迁移（移除 API + 变更默认值） | 24+ | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-modern-migration/SKILL.md) |
| 8 | node-modules-loading | 原生直接跑 TS（type stripping 已 Stable、erasable syntax 边界）、require(esm)、module.registerHooks（取代 module.register/--loader）、compile cache、WASM source phase；替代 tsx/ts-node | **type stripping / 模块加载** | 24+ | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-modules-loading/SKILL.md) |
| 9 | node-networking | Node 24+ 在 net/dgram/tls/http/http2 的 API 与默认值变化: net.BoundSocket、BlockList（SSRF 防护）、req.signal 请求取消、NODE_USE_ENV_PROXY、HTTP/2 http1Options | 网络/HTTP 服务器 | 24+（部分 26/27+） | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-networking/SKILL.md) |
| 10 | node-permissions | 内置权限模型沙箱化进程: `--permission`、`--allow-fs-read/write`、`--allow-net`、`--allow-env`、process.permission.has()、`--permission-audit` | 安全（进程权限沙箱） | 24+（--allow-net 25+、--allow-env 27+） | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-permissions/SKILL.md) |
| 11 | node-process-timeout | `--process-timeout` 限时进程并在超时时打印 JS 栈与保持事件循环存活的 handles（exit code 124）、`--report-on-process-timeout` | 进程生命周期/挂起诊断 | 26.11+ | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-process-timeout/SKILL.md) |
| 12 | node-quic-dtls | node:quic / node:dtls 的 QUIC、HTTP/3 与 DTLS（标准发行版构建不含 QUIC/DTLS 支持） | 传输协议 | 24.16+/26.9+ | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-quic-dtls/SKILL.md) |
| 13 | node-sqlite | 内置 node:sqlite 无 npm 依赖: DatabaseSync/StatementSync、createTagStore tagged-template SQL、setAuthorizer、defensive mode（默认开）；替代 better-sqlite3/sqlite3 | **node:sqlite** | 24+（部分 24.22+/26.x） | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-sqlite/SKILL.md) |
| 14 | node-stream-iter | 实验性迭代式流 API node:stream/iter（需 `--experimental-stream-iter` 标志，仅在用户点名时使用） | 实验性流（标志门控） | 24.20+/25.9+ | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-stream-iter/SKILL.md) |
| 15 | node-test-runner | Node 24+ 的 node:test 新特性: `--test-randomize`、`--test-rerun-failures`、`--test-global-setup`、`--test-forbid-only`、expectFailure、context.log、mock 断言（t.assert.called 等）、jest/vitest 迁移 | **node:test** | 24+ | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-test-runner/SKILL.md) |
| 16 | node-utilities | Node 24+ 替代常见 npm 包的小内建: util.debounce/throttle、fs.mkdtempDisposable、URLPattern、navigator.locks、全局 Worker；替代 lodash.debounce/p-throttle/tmp/urlpattern-polyfill | Web API（URLPattern、Web Locks、Worker）+ util/fs 小工具 | 24+ | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-utilities/SKILL.md) |
| 17 | node-vfs | 内置虚拟文件系统 node:vfs（MemoryProvider/ZipProvider/mount 等）与单可执行应用 `--build-sea`；测试磁盘隔离，替代 memfs/mock-fs | 虚拟文件系统/SEA | 26.4+ | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-vfs/SKILL.md) |
| 18 | node-zip | node:zlib 内建 ZIP 归档（流式大条目、Zip Slip/zip bomb 防护、zlib.crc32c）；替代 adm-zip/jszip/archiver/yauzl/unzipper | 归档（含不可信 zip 安全） | 26.8+ | [SKILL.md](https://github.com/jasnell/node-skills/blob/main/skills/node-zip/SKILL.md) |
| — | node-skills-maintainer | 维护 node-skills 仓库本身（巡检 nodejs/node 新 API、跑示例矩阵等），仅仓库内使用，不随插件发布 | 仓库维护工作流 | — | [.claude/skills/node-skills-maintainer](https://github.com/jasnell/node-skills/blob/main/.claude/skills/node-skills-maintainer) |

### 与票据要求主题的覆盖映射

| 主题 | 覆盖技能 |
|------|---------|
| node:sqlite | node-sqlite |
| type stripping | node-modules-loading（正文含 "Run TypeScript directly" 专节、`--no-strip-types`、`ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`） |
| node:test | node-test-runner |
| Web API | node-utilities（URLPattern、Web Locks、全局 Worker）、node-crypto（WebCrypto） |
| 安全 | node-permissions（进程沙箱）、node-crypto（Argon2/后量子）；另 node-zip（Zip Slip/zip bomb）、node-sqlite（authorizer/defensive mode）、node-ffi（权限标志）各含不可信输入小节 |
| npm 发布 | **无**（全仓库未出现 publishing 主题） |
| watch mode | **无**（未出现） |

### 防护栏机制（README）

> "Skills covering Stability 1.x features start with an **Experimental API** banner. It sends the agent to `node-experimental-check` to verify the details against the installed version before writing code."

## 3. 推荐子集（针对本项目: hono + htmx + node:sqlite 零构建 TS 服务端）

项目锁定栈（`.scratch/issues-hono/map.md`）: 零构建 TS（原生 type stripping、无 JSX、hono/html tagged templates）、arktype + `@hono/standard-validator`、node:sqlite + Drizzle + Drizzle Kit、node:test 集成测试 + Playwright e2e、SQLite session 表 + httpOnly cookie 认证、JSON API + htmx 双轨。

### 推荐安装（7 个核心）

| skill | 理由（对应锁定决策） |
|-------|---------------------|
| node-sqlite | 数据层 = node:sqlite + Drizzle；defensive mode/authorizer 直接关系 SQL 安全，createTagStore 与无 JSX tagged template 风格同构 |
| node-modules-loading | 零构建主张的核心: type stripping 边界（erasable syntax）、require(esm)、compile cache；直接决定代码怎么写才不引入构建步骤 |
| node-test-runner | 测试 = node:test 集成为主；新标志/断言/mock 用法集中在此 |
| node-crypto | 认证 = SQLite session + httpOnly cookie: Argon2 口令哈希、随机 token、UUIDv7 皆出自 node:crypto/WebCrypto，免 bcrypt/uuid 依赖 |
| node-networking | 服务端进程: Node 24+ http 默认值变化、req.signal 请求取消（htmx 中断重复请求场景）、NODE_USE_ENV_PROXY |
| node-utilities | 零依赖取向: URLPattern/Web Locks/Worker、util.debounce/throttle、fs.mkdtempDisposable（测试临时目录）替代多余 npm 包 |
| node-experimental-check | 「使用现代 Node 特性」的护栏: 写代码前验证实验 API 在本机 Node 存在，避免版本漂移 |

### 可选（2 个，供 05 票拍板）

| skill | 理由 / 保留疑问 |
|-------|----------------|
| node-permissions | 若要在 dev/生产用 `--permission` 沙箱化服务进程则有用；否则与 hono 应用构建关系不大 |
| node-vfs | 测试磁盘隔离（替代 mock-fs）与 26.4+ 相关；项目测试走临时目录 + node:test 即可满足，属于锦上添花 |

### 明确不选（9 个）

| skill | 排除理由 |
|-------|---------|
| node-modern-migration | 面向旧代码迁移到 v25–v28；本项目为绿地重写，issues-nextjs 冻结不迁移 |
| node-bench | 无性能基准需求（CRUD 应用） |
| node-histogram-stats | 无延迟统计/SLO 需求 |
| node-diagnostics | profiling/可观测性不在规划目的地内 |
| node-ffi | 无原生库互操作需求 |
| node-quic-dtls | QUIC/HTTP3 需特殊构建的 Node，标准发行版不支持 |
| node-stream-iter | 实验性且标志门控，技能自身声明"仅在用户点名时使用" |
| node-process-timeout | 进程挂起诊断，边缘运维场景 |
| node-zip | 无归档/下载打包需求 |
| node-skills-maintainer | 仓库自身维护工作流，且不在 `skills/` 发布集内（注意: skills.sh 注册页把它计入 19 个，见下文安装注意） |

## 4. skills CLI 调查

### 4.1 身份与来源

- npm 包名 `skills`，latest 1.10.0（time.modified 2026-12-02，活跃维护），description "The open agent skills ecosystem"，repository `vercel-labs/skills`（Vercel Labs，MIT），binaries: `skills` 与旧别名 `add-skill`
  来源: `npm view skills`（registry.npmjs.org，fetch 2026-12-02）
- 站点 <https://skills.sh>（"The Agent Skills Directory"，Made by Vercel）即其注册目录; CLI 文档 <https://skills.sh/docs/cli>
- 运行要求: Node.js 22.20+（README）——本机 Node v26.13.0 满足
- 声明支持 Claude Code、Codex、Cursor 等 75+ agent（README），兼容性基于开放规范 <https://agentskills.io>

### 4.2 安装命令

```bash
npx skills add jasnell/node-skills
```

支持源格式（docs/commands.md）: `owner/repo` 简写、`owner/repo@v1.2.3`（固定 tag/commit）、完整 GitHub/GitLab/Azure/任意 git URL、本地路径。关键选项:

| 选项 | 作用 |
|------|------|
| `-a, --agent <agents...>` | 指定目标 agent（如 `claude-code`、`codex`），省略时自动检测已安装的 agent |
| `-s, --skill <skills...>` | 按名称或 glob 选技能（`'*'` = 全部） |
| `-g, --global` | 装到用户目录（`~/`）而非项目 |
| `--copy` | 复制文件而非符号链接到各 agent 目录 |
| `-y, --yes` | 跳过全部确认提示（CI 友好） |
| `--all` | 全部技能装到全部 agent，无提示 |
| `--bypass-audit` | 跳过 skills.sh 安全审计检查 |

### 4.3 装到仓库根目录时写入哪些目录（project scope, 默认）

来源: CLI 源码 `src/utils/constants.ts`（`AGENTS_DIR = '.agents'`、`SKILLS_SUBDIR = 'skills'`）、`src/agents/installer.ts`、`src/agents/definitions.ts`、`docs/agents.md`、`docs/commands.md`

以 `-a claude-code -a codex` 在仓库根目录安装为例，写入:

| 路径 | 内容 | 说明 |
|------|------|------|
| `.agents/skills/<name>/` | 技能文件本体（canonical copy） | 默认 symlink 模式: 内容唯一副本放这里，codex 直接读此目录 |
| `.claude/skills/<name>` | 指向 canonical 的符号链接 | claude-code 的 project 路径（`createProjectSkillsDirByDefault: true`，即使目录不存在也会创建） |
| `skills-lock.json` | 锁文件（应提交进版本库） | 记录 source、ref、**commit**、computedHash（SHA-256）等 |

- **不写 `.codex/`**: codex 的 project 路径就是 `.agents/skills`（definitions.ts: `codex.skillsDir = '.agents/skills'`; docs/agents.md 表格同）
- **不追加/不创建 AGENTS.md**: 对 CLI 源码 tarball 全文 grep `AGENTS.md` 零命中；源码中的 "AGENTS" 均指 `.agents` 目录（`AGENTS_DIR`），与 AGENTS.md 文件无关
- 安装模式三选: `symlink`（默认/推荐, canonical + 各 agent 软链）、`copy`（`--copy`）、`link`（canonical 直接软链到源）

### 4.4 claude/codex 双兼容机制

- **CLI 侧**: claude-code 与 codex 都在 supported agents 表中; 二进制内容层共享 canonical `.agents/skills/`，`.claude/skills/<name>` 为符号链接，无重复副本
- **Codex 侧（官方文档确认）**（<https://developers.openai.com/codex/skills>）: "For repositories, Codex scans `.agents/skills` in every directory from your current working directory up to the repository root." 且 "**Codex supports symlinked skill folders** and follows the symlink target when scanning these locations." —— 即 canonical 目录就是 codex 原生读取位置
- **Claude Code 侧**: project skills 目录 `.claude/skills/`（docs/agents.md 表格 + CLI definitions.ts; Claude Code 官方文档见 code.claude.com/docs/en/skills）
- **内容兼容**: 双方遵循同一 Agent Skills 规范（agentskills.io）; skills.sh/CLI 兼容性表: 基础 skills 与 `allowed-tools` 两者皆 Yes; `context: fork` 与 hooks 为 Claude Code 专属。jasnell/node-skills 的 SKILL.md 为标准 frontmatter（name/description）+ rules/examples 渐进加载，未使用 Claude 专属特性（据后台代理逐文件核对）
- 注意: node-skills README 只声明 "The skills work in **Claude Code** and **opencode**"，未承诺 codex；codex 兼容性由开放规范 + 上述 CLI/Codex 文档支撑

### 4.5 版本锁定与更新机制

来源: `src/lock/local.ts`、README "Lock File Content Hash"、docs/commands.md

- **锁文件**: 项目级 `skills-lock.json`（version 2，设计为提交进版本库、按技能名字母排序以减少合并冲突）；每条目含 `source`、`ref`（branch/tag）、`commit`（安装时的 git commit）、`sourceType`、`skillPath`、`computedHash`（SHA-256，覆盖写入 `.agents/skills/<name>` 的文件）
- **固定版本**: 安装时 `npx skills add owner/repo@v1.2.3` 可显式固定 tag/commit；即使不显式固定，锁文件也记录实际安装 commit（frozen 恢复按 commit 取，上游变化不破坏）
- **恢复**: `npx skills install` 从锁文件还原（CI 中默认 `--frozen-lockfile`，不匹配即失败）
- **检查更新**: `npx skills check`（只读，发现更新或本地改动时 exit 1，可做 CI 门禁; 输出上游 diff 链接）
- **更新**: `npx skills update [skills...]`（`-y`、`-p/-g`、`--prune` 清理上游已删技能、`--discover` 安装源仓库新增技能）
- **列出**: `npx skills list`（状态: tracked / modified / untracked / missing）
- jasnell/node-skills 仓库是否有 git tag/release: **未确认**（API 元数据未提及；建议依赖锁文件自动记录的 commit 兜底）

### 4.6 安全与遥测

- 安装/更新前默认对照 skills.sh 安全审计（中危以上、Socket 告警会提示并询问）; `--bypass-audit` 跳过
- 匿名遥测默认开启（技能名、时间戳），`DISABLE_TELEMETRY=1` 或 `DO_NOT_TRACK=1` 关闭（docs/commands.md "Telemetry"）

### 4.7 与 node-skills 自带安装渠道的关系（重要）

- node-skills README 推荐渠道是 **Claude Code 插件**: `/plugin marketplace add jasnell/node-skills` + `/plugin install node-skills@node-skills`（"recommended: versioned, updatable, skills namespaced as `node-skills:*`"）
- 仓库自带脚本 `node install/install.mjs` 仅支持 `--target claude`（`~/.claude/skills`）与 `--target opencode`（源码硬校验 `if (!['claude', 'opencode'].includes(values.target))`），**不认 codex**
- README **完全未提及** skills CLI / skills.sh / npx skills / codex；但 skills.sh 注册页已收录该仓库（19 个技能，含安装计数），且 skills CLI 支持任意 `owner/repo` 源 → 走 skills CLI 装 claude/codex 双端可行，只是不属于仓库官方文档的路径
- 若走仓库自荐的插件渠道，则只有 Claude Code 一端，无法满足本项目 codex 兼容要求 → **skills CLI 是双兼容要求的正确选择**（来源: <https://github.com/jasnell/node-skills> README、`install/install.mjs` 源码）

### 4.8 安装命令草案（供 05/10 票确认后执行）

```bash
# 仓库根目录执行; project scope 默认写入当前目录
# -a 指定双端; -s 显式点名技能（勿用 --skill '*'，避免带入 skills/ 之外的 node-skills-maintainer）
npx skills add jasnell/node-skills \
  -a claude-code -a codex \
  -s node-sqlite \
  -s node-modules-loading \
  -s node-test-runner \
  -s node-crypto \
  -s node-networking \
  -s node-utilities \
  -s node-experimental-check \
  -y

# 事后（可选）: 检查与恢复
npx skills list          # 应显示 7 个 tracked 技能
npx skills check         # 更新检查（可挂 CI）
npx skills install       # 新机器从 skills-lock.json 恢复
```

预期产物: `.agents/skills/<7 个技能>/`（本体）、`.claude/skills/<7 个符号链接>`、`skills-lock.json`；无 `.codex/`、无 AGENTS.md 改动。注意 `.gitignore` 需放行这三个产物（若 tmp/ 等被忽略则与本产物无关）。

## 5. 未确认项

- jasnell/node-skills 是否有 git tag / release（API 元数据未列出；锁文件自动记录 commit 可兜底）
- 未实际执行 `skills` CLI 观察运行输出（权限策略不允许执行未审计的第三方 npm 包代码）；4.3–4.5 行为结论均出自 CLI 源码与官方文档，非运行观察
- codex 对 node-skills 全部 19 个 SKILL.md 的逐文件渲染兼容性未实测（规范层兼容依据如 4.4）

## 来源清单

1. <https://api.github.com/repos/jasnell/node-skills> — 仓库元数据
2. <https://github.com/jasnell/node-skills> — README（用途、技能表、安装渠道、Tools）
3. <https://github.com/jasnell/node-skills/blob/main/skills/<name>/SKILL.md> — 各技能 frontmatter（18 + 1 个，见第 2 节表内逐条链接）
4. <https://github.com/jasnell/node-skills/blob/main/install/install.mjs> — 自带安装脚本目标硬校验
5. <https://skills.sh> / <https://skills.sh/docs/cli> / <https://skills.sh/jasnell/node-skills> — 注册目录、CLI 文档、该仓库收录页
6. <https://www.npmjs.com/package/skills>（经 `npm view skills` 核实）— 包身份、版本 1.10.0、binaries
7. <https://github.com/vercel-labs/skills>（main 分支源码 tarball: src/utils/constants.ts、src/agents/installer.ts、src/agents/definitions.ts、src/lock/local.ts、docs/commands.md、docs/agents.md、README.md）— 写入路径、symlink 模式、锁文件格式、AGENTS.md 零引用
8. <https://developers.openai.com/codex/skills> — Codex 官方技能文档（`.agents/skills` 扫描 + 符号链接支持）
9. <https://agentskills.io> — 开放 Agent Skills 规范（兼容性基础）
