# Research: aihero.dev/skills（mattpocock/skills）对 issues 追踪器的期望接口

- 研究票据: `.scratch/issues-hono/issues/01-aihero-skills-interface.md`（Type: research）
- 完成日期: 2026-12-02
- 证据最高优先级: GitHub 仓库 `mattpocock/skills` 源码（main 分支, pushed_at 2026-11-30）原始文件, 其次 aihero.dev/skills 页面, 再次本仓库 vendor 副本。

---

## 问题重述

https://www.aihero.dev/skills 是 Matt Pocock 的 agent skills 集合（27 个技能, MIT, 安装命令 `npx skills@latest add mattpocock/skills`）。其中 to-spec / to-tickets / triage / wayfinder / implement / implement-spec / code-review 等技能都会读写某种「issue tracker」。本文回答:

1. 这些技能假定追踪器是什么形态（本地 markdown 约定 / HTTP API / CLI）? 哪些是写死在技能 prompt 里的硬约定, 哪些可配置?
2. 一个 hono + htmx + sqlite、提供 JSON REST API 的服务端系统, 要作为这些技能的后端追踪器, 需要暴露哪些资源与操作?
3. 产出接口合同草案, 供 [aihero 集成合同决策票](../../.scratch/issues-hono/issues/04-aihero-integration-contract.md) 使用。

**先澄清一个前提**: 上游技能集中**不存在名为 `issue-tracker` 的技能**（27 技能清单与本仓库 `grep` 均可证, 见来源 1/2）。「issue tracker」是 `/setup-matt-pocock-skills` 写入 `docs/agents/issue-tracker.md` 的一份**每仓库配置文档**（后端选择 + 操作手册）, 各技能按约定去读它。本仓库 `AGENTS.md` 的「### Issue tracker」小节指向的正是这份配置, 不是某个技能。

---

## 证据来源清单

| # | 来源 | 访问方式 | 访问日期 | 结果 |
|---|------|----------|----------|------|
| 1 | https://www.aihero.dev/skills | web_reader 抓取 | 2026-12-02 | 成功, 27 技能清单 + 安装方式 + changelog 摘要 |
| 2 | https://github.com/mattpocock/skills （GitHub API: repos/mattpocock/skills, git/trees/HEAD?recursive=1） | `gh api` | 2026-12-02 | 成功; default_branch=main, pushed_at=2026-11-30T22:42:24Z |
| 3 | 上游 raw 源码（raw.githubusercontent.com/mattpocock/skills/main/...）: setup-matt-pocock-skills 的 SKILL.md 与 5 个种子模板; to-spec / to-tickets / wayfinder / triage（含 AGENT-BRIEF.md、OUT-OF-SCOPE.md）/ implement / implement-spec / code-review / ask-matt 的 SKILL.md; `.out-of-scope/mainstream-issue-trackers-only.md`; `GLOSSARY.md`; 全部 40 个 SKILL.md（grep 用） | curl | 2026-12-02 | 全部成功 |
| 4 | 本仓库 vendor 副本 `/Users/july/workspace/github/kata-claude-code/.claude/skills/`（26 个技能目录） | 本地 diff | 2026-12-02 | 8 个追踪器相关技能中 7 个与上游 main **字节一致**（wayfinder、triage、to-spec、to-tickets、implement、grill-with-docs、retro、setup-matt-pocock-skills 含全部种子模板）; 唯 `implement-spec/SKILL.md` 为本仓库改写版（改用 `reference/orchestration.md` 等本地编排约定, 追踪器语义未变） |
| 5 | 本仓库 `docs/agents/issue-tracker.md`、`docs/agents/triage-labels.md`、`docs/agents/domain.md` | 本地读 + 与上游对照 | 2026-12-02 | issue-tracker.md 与上游种子模板字节一致; triage-labels.md 比上游少一行（上游多「Judge every issue against SCOPE.md...」——那是上游仓库自身 SCOPE.md 的引用, 本仓库合理删除） |
| 6 | 本仓库实际用例 `.scratch/issues-hono/`（map.md + issues/01~10） | 本地读 | 2026-12-02 | 成功 |

失败/受限记录: aihero.dev 的每个技能详情页（如 `/skills/wayfinder`）未逐一抓取（列表页已含描述与安装方式, 详情页预期只是营销文案; 如需可后补）。`npx skills` 安装器行为未实测（本地副本与上游字节比对已覆盖其产物）。上游安装时的具体 commit SHA 未记录（本次禁止 git 操作）, 但 vendor 文件与 2026-12-02 抓取的 main 字节一致, 可视为同一版本。

---

## 发现 1: 技能假定的追踪器形态（逐技能）

### 1.0 总体形态: 不是 HTTP API, 也不是单一 CLI —— 是「配置文档驱动的三选一 + 自由 prose」

上游明确声明只对三种追踪器给出一等支持（`.out-of-scope/mainstream-issue-trackers-only.md` L3-5）:

> `setup-matt-pocock-skills` offers first-class support for exactly three issue trackers, one per seed template in `skills/engineering/setup-matt-pocock-skills/`:
> - **GitHub** (`issue-tracker-github.md`, via `gh`)
> - **GitLab** (`issue-tracker-gitlab.md`, via `glab`)
> - **Local markdown** (`issue-tracker-local.md`, files under `.scratch/`)

拒绝第四种一等后端的原因直接写明了接口本质（同文件 L13）:

> Every issue-tracker backend hard-codes a CLI shape into the skills (commands, flags, output parsing).

即: **技能对追踪器的全部期待 = 一组可被 agent 用 Bash/文件工具执行的「操作指令」**。GitHub/GitLab 后端的指令形态是 CLI 命令（`gh` / `glab`）, 本地 markdown 后端的指令形态是文件读写约定。没有 HTTP API 后端; 其他一切追踪器（Jira、Linear、自建系统）走 setup 技能 Section A 的 **Other** 选项, 以一段自由 prose 写进 `docs/agents/issue-tracker.md`（setup SKILL.md L47: "**Other** (Jira, Linear, etc.): ask the user to describe the workflow in one paragraph; the skill will record it as freeform prose"; mainstream-issue-trackers-only.md L17: "Every other tracker goes through the **Other** option ... That file is yours."）。ask-matt SKILL.md L97 亦确认: "Custom issue trackers also work."

**配置文档的调度点**: 各技能 prompt 不直接写死「用 gh」, 而是写「追踪器配置应已提供」并按 `docs/agents/issue-tracker.md` 的分节（Conventions / "When a skill says publish to the issue tracker" / "When a skill says fetch the relevant ticket" / "Wayfinding operations"）执行。例: wayfinder SKILL.md L25:

> **Where the map, its child tickets, blocking, and frontier queries physically live is tracker-specific.** The issue tracker should have been provided to you. If not, tell the user to run `/setup-matt-pocock-skills`. Consult the tracker doc's "Wayfinding operations" section for how _this_ repo expresses them. If no tracker has been provided, default to the local-markdown tracker.

注意兜底: **未配置时默认 local-markdown**。

### 1.1 setup-matt-pocock-skills（配置生成器, 决定一切可配置面）

- 假定: 追踪器 = GitHub（默认姿态, L42 "these skills were designed for GitHub"）/ GitLab / 本地 markdown / Other 四选一; 选择记录进 `docs/agents/issue-tracker.md`（L49 "Record the choice in `docs/agents/issue-tracker.md`"）。
- 硬编码（prompt 内）: 输出文件路径 `docs/agents/issue-tracker.md`、`docs/agents/triage-labels.md`、`docs/agents/domain.md`; `AGENTS.md`/`CLAUDE.md` 中 `## Agent skills` 块的三个小节标题（`### Issue tracker` / `### Triage labels` / `### Domain docs`）; 五个默认标签字符串 `needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human`、`wontfix`（Section B: "The defaults are the five canonical roles, each label string equal to its name"）。
- 可配置: 后端种类; 标签字符串覆盖（"Only if the user says no, usually because their tracker already uses other names (e.g. `bug:triage` for `needs-triage`), collect the overrides"）; GitHub/GitLab 模板里的 "PRs as a request surface" 旗标（默认 off, L49）; domain docs 的 single-context / multi-context 布局。

### 1.2 to-spec

- 假定: 追踪器是一个能「发布 spec」的地方——GitHub 后端即创建一个 issue（spec 就是 issue body, 套 spec 模板）, 本地后端即 `.scratch/<feature-slug>/spec.md` 文件（issue-tracker-local.md L8）。
- 前置: L9 "The issue tracker and triage label vocabulary should have been provided to you. If not, tell the user to run `/setup-matt-pocock-skills`."
- 硬编码: 发布后必须打 `ready-for-agent` 标签（L19 "Apply the `ready-for-agent` triage label - no need for additional triage"）; spec body 的七段模板（`## Problem Statement` / `## Solution` / `## User Stories` / `## Implementation Decisions` / `## Testing Decisions` / `## Out of Scope` / `## Further Notes`）。
- 可配置: 发布目的地的物理形态（完全交给 tracker doc）。

### 1.3 to-tickets

- 假定: 一张票 = 一个带阻塞边的垂直切片; 阻塞边的物理表达随追踪器而变（description 字段原文: "edges as text in one file per ticket locally, or native blocking links on a real tracker"）。
- 硬编码（本地分支写死在技能 prompt 里, L62）:

> **Local files** → write one file per ticket under `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` in dependency order (blockers first). Each file's "Blocked by" lists the numbers/titles it depends on. Use the per-ticket file template below: one ticket per file, never a single combined file.

- 真追踪器分支（L63）交给 tracker doc: "publish one issue per ticket in dependency order ... Use the platform's native blocking relationship where it has one ... If the source was an existing issue, make each ticket its sub-issue (tracker doc's operation). Apply the `ready-for-agent` triage label unless instructed otherwise".
- 硬编码字面量: 本地票模板含 `**Status:** ready-for-agent` 一行（L77）与 `- [ ]` 复选框验收标准; "Do NOT close or modify any parent issue."（L67）。
- 可配置: 目的地; 标签默认 `ready-for-agent` 但 "unless instructed otherwise"。

### 1.4 wayfinder

- 假定: 地图 = 单个 issue, 打 `wayfinder:map` 标签（L21: "The map is a single issue on this repo's issue tracker, labelled `wayfinder:map`, the canonical artifact. Its tickets are child issues of the map."）; 票 = 地图的 child issue; 阻塞 = 追踪器原生依赖关系, 没有才退化为 body 里的文字约定; 认领 = assign（L67: "A session **claims** a ticket by assigning it to the dev driving the map, **first**, before any work ... That assignee _is_ the claim: an open, unassigned ticket is unclaimed."）; 解决 = 「resolution comment + close + 把指针追加进地图 Decisions-so-far」。
- 硬编码: 标签词表 `wayfinder:map` 与 `wayfinder:<type>`（type ∈ `research` / `prototype` / `grilling` / `task`, L65）; 地图 body 五段结构 `## Destination` / `## Notes` / `## Decisions so far` / `## Not yet specified` / `## Out of scope`; 票 body 为 `## Question`; "never resolve more than one ticket per session"（research 票除外）; "Refer by name"（引用用标题而非裸编号）。
- 明确不可用 triage 标签: L65 "`wayfinder:` labels are the only labels a map and its tickets carry, never a triage label like `ready-for-agent`".
- 可配置: 地图/票/阻塞/frontier 的物理位置（全部 "tracker-specific", 见 1.0 的 L25 引文）; 未配置时默认 local-markdown。

### 1.5 triage

- 假定: 追踪器上有可打标签、可评论、可关票的 issue; 外部 PR 可选地作为同一台状态机的输入（读 tracker doc 的 "PRs as a request surface" 旗标, SKILL.md 开头）。
- 硬编码: 两个分类角色 `bug` / `enhancement` + 五个状态角色的**规范名**（"These are canonical role names. The actual label strings used in the issue tracker may differ. The mapping should have been provided to you." L43）; 状态机（unlabeled → `needs-triage` → `needs-info` / `ready-for-agent` / `ready-for-human` / `wontfix`; `needs-info` 在报告者回复后回到 `needs-triage`）; 每条 triage 评论/issue 必须以此免责声明开头（L13-16）:

```
> *This was generated by AI during triage.*
```

- 硬编码的**文件系统**依赖（不属于追踪器但属于同一技能）: `.out-of-scope/` 知识库（被拒的 enhancement 写入 `.out-of-scope/<concept>.md`, triage 时全量读取做概念匹配——这是仓库文件, API 追踪器替代不了）。
- 可配置: 标签实际字符串（经 `docs/agents/triage-labels.md` 映射表）; 外部 PR 是否入队。
- 产出模板硬编码: `## Agent Brief` 评论模板（AGENT-BRIEF.md: Category/Summary/Current behavior/Desired behavior/Key interfaces/Acceptance criteria/Out of scope）与 `## Triage Notes` needs-info 模板。

### 1.6 implement

- 假定: 能按引用取票（L9: "If the user passes a ticket reference, fetch it from the issue tracker and state its title before starting. If the reference is ambiguous, ask."）。
- 硬编码: 无路径; 其余是 TDD/commit/code-review 流程。

### 1.7 implement-spec

- 假定: 能读 spec + 全部票, 能算 frontier（task graph 上「阻塞已清、未认领」的票集）, 能「以追踪器关闭工作的方式」逐票销项（L: "resolve each ticket the way the issue tracker closes work"）。
- 本仓库 vendor 版为改写版（编排走 `reference/orchestration.md` 等）, 但上述追踪器语义保留。
- 需要的追踪器能力与 wayfinder 重叠: 列 open+unblocked+unclaimed、认领、关闭、评论。

### 1.8 code-review

- 假定: 能从 commit 消息里的 issue 引用（`#123`、`Closes #45`、GitLab `!67`）经 tracker doc 的流程取回 spec（L29: "Issue references in the commit messages ..., fetched via the workflow in the tracker doc."）; 兜底是文件扫描——L31: "A spec file under `docs/`, `specs/`, or `.scratch/` matching the branch name or feature."
- 注意: 这个兜底是**文件系统**约定; 若 spec 只存在于 API 追踪器中, 只能靠 commit 消息引用 + API 取回, 或丢失 Spec 轴。

### 1.9 不依赖追踪器的技能

grill-with-docs、grill-me、grilling、handoff、retro、research、prototype、teach、to-questionnaire、wait-what、writing-for-agents、domain-modeling、codebase-design、tdd、pr、diagnosing-bugs、improve-codebase-architecture、wizard 等, 对 40 个上游 SKILL.md 全文 grep「issue tracker / .scratch / triage label / tracker」, 除上列技能与两个 in-progress 技能（chief-of-staff、software-factory）外无命中。in-progress 技能（`skills/in-progress/`）未随安装分发, 不构成约定。

---

## 发现 2: 本地 markdown 后端的具体约定（精确到字面量）

以下为 `issue-tracker-local.md` 种子模板（本仓库 `docs/agents/issue-tracker.md` 与其字节一致）+ to-tickets/wayfinder 技能内模板的全部字面约定。

### 2.1 目录布局与文件命名（issue-tracker-local.md L7-11）

- 一 feature 一目录: `.scratch/<feature-slug>/`
- spec 固定文件名: `.scratch/<feature-slug>/spec.md`
- 实现票一票一文件: `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, 编号自 `01` 起, **禁止**合并成单一 tickets 文件（"never a single combined tickets file"）; to-tickets 进一步要求按依赖序编号（blockers 在前）
- 评论追加到文件底部 `## Comments` 标题之下

### 2.2 「行约定」而非 frontmatter

**没有任何 YAML frontmatter 约定。** 全部状态以 body 顶部的纯文本行表达（issue-tracker-local.md L10、L26-27）:

- `Status:` 行, 位于文件顶部附近（"near the top"）——普通票记录 triage 角色字符串（默认即 `ready-for-agent` 等, 见 triage-labels.md 映射表）; wayfinder 票记录 `claimed` / `resolved` 两个值
- `Type:` 行 —— wayfinder 票类型: `research` / `prototype` / `grilling` / `task`
- `Blocked by: NN, NN` 行, 位于顶部附近 —— 阻塞边; 括号内所有文件都 `resolved` 才算 unblocked（上游 GitHub 模板的退化形态为 body 顶部 `Blocked by: #<n>, #<n>` 行）
- 本仓库实例补充: `.scratch/issues-hono/issues/04` 首部为 `Type: grilling` / `Status: open` / `Blocked by: 01`; map.md 首部为 `Labels: wayfinder:map`。注意 `Status: open` 这个取值是本地实践对上游的隐性扩展——上游只枚举了 `claimed`/`resolved`, 「open」是未写 Status 行时的隐含默认; map.md 的 `Labels:` 行是把 GitHub 标签约定翻译成文件行的本地做法。属合理自适应, 但非上游字面文本。

### 2.3 wayfinder 本地操作（issue-tracker-local.md L25-30）

- Map: `.scratch/<effort>/map.md`（Notes / Decisions-so-far / Fog body）
- Child ticket: `.scratch/<effort>/issues/NN-<slug>.md`, 自 `01` 起, 问题写在 body
- Frontier: **扫描目录** `.scratch/<effort>/issues/`, 取 open + unblocked + unclaimed, 编号最小者胜（"first by number wins"）
- Claim: 把 `Status:` 改为 `claimed` 并保存, 动工前完成
- Resolve: 在 `## Answer` 标题下追加答案, `Status:` 置 `resolved`, 再把上下文指针（gist + link）追加进 map.md 的 Decisions-so-far

### 2.4 票 body 模板（to-tickets SKILL.md 本地模板, L70-80 附近）

```markdown
# <NN>: <Ticket title>

**What to build:** ...

**Blocked by:** ...

**Status:** ready-for-agent

- [ ] Acceptance criterion 1
```

（注意此处模板写的是粗体 `**Status:**`, 而 issue-tracker-local.md 写裸 `Status:` —— 上游自身就有这一处轻微不一致; 本仓库 `.scratch` 实例用的是裸 `Status:`, 以 tracker doc 为准即可。）

### 2.5 规范角色 → 本仓库标签串映射（docs/agents/triage-labels.md）

`needs-triage` / `needs-info` / `ready-for-agent` / `ready-for-human` / `wontfix` 五个角色, 默认「标签串 = 角色名」, 右列可改成本仓库自有词表。

### 2.6 这些约定里哪些是技能 prompt 写死的, 哪些在 tracker doc（用户可改）里

| 约定 | 所在层 | 性质 |
|---|---|---|
| `.scratch/<feature-slug>/issues/<NN>-<slug>.md` 一票一文件、自 01 编号、`Blocked by` 文本边 | to-tickets SKILL.md L62（技能 prompt） | **写死**（本地分支） |
| `Status:` / `Type:` / `Blocked by:` / `## Comments` / `## Answer` 具体行与标题 | issue-tracker-local.md（tracker doc） | 用户可改, 但改了就偏离上游默认模板 |
| `wayfinder:map`、`wayfinder:<type>` 标签词、地图五段 body、`## Question` | wayfinder SKILL.md | **写死**（技能 prompt, L21/L65/L113） |
| 五个 triage 角色**名**、状态机、AI 免责声明字面量 | triage SKILL.md | **写死**（角色名; 标签串可经映射表改） |
| 目的地（GitHub/GitLab/local/Other）、`gh`/`glab` 命令面、PR 旗标 | tracker doc | 可配置 |
| spec 七段模板、票模板、Agent Brief 模板 | 各技能 SKILL.md / 引用文件 | **写死**（内容模板, 与存储无关） |

---

## 发现 3: 接口合同草案 —— hono+htmx+sqlite JSON REST 后端

### 3.1 先回答定性问题

这些技能**没有 HTTP API 后端, 也不会为一个 API 生成一等模板**（mainstream-issue-trackers-only.md 明确拒绝, 含「agent-focused trackers」）。因此本系统接入的正道是 setup 的 **Other** 路径: 在 `docs/agents/issue-tracker.md` 里以一段 prose 描述「用 `curl` 调以下 REST 端点」——即把我们自己写成**第四种 tracker doc**, 操作清单对齐 GitHub 模板的结构（Conventions / publish / fetch / Wayfinding operations）。技能侧不需要任何代码改动; 代价是失去一等模板的维护保证, 且 agent 须经 Bash+curl 而非 Read/Edit 操作数据。

另一个可行选项是**文件适配层**: 系统把 `.scratch/<feature>/` 看作投影, 双向同步 markdown 文件 ↔ sqlite（或由 API 直接渲染出这些文件）。这样上游 local-markdown 默认路径原样可用, 但要解决并发写、编号分配与 `Status:` 行原子性。此为票据 04 的决策点, 本文只给出两种路径的接口事实。

### 3.2 技能真正需要的语义资源（与存储无关的最小集）

从四个种子模板 + 技能 prompt 提炼, 追踪器必须提供（括号内为需求方）:

1. **Issue 实体**: 稳定编号（wayfinder "Refer by name"、票的 identity）、标题、markdown body、`state: open|closed`（+关闭原因, 上游 GitHub 用 "not planned"）、时间戳、稳定排序键
2. **评论**: 有序、追加式（triage 的 Agent Brief / Triage Notes、wayfinder 的 resolution comment）; 「读一张票」必须能一次取回 body + comments + labels（GitHub 模板 L7: `gh issue view <number> --json number,title,body,labels,comments`）
3. **标签**: 字符串集合, 增删（triage 角色 + `wayfinder:*`; wayfinder 票上只有 `wayfinder:` 系标签）
4. **认领/assignee**: 写入 `@me` 即 claim, 语义是「open 且无 assignee = 未认领」; **需要原子性**（wayfinder 明示预期多 session 并发: "expect other sessions to be editing the tracker concurrently"）
5. **阻塞边（依赖）**: 有向边 blocker→blocked, 带状态; 查询「open blocker 计数」与「unblocked 判定 = 所有 blocker 已 closed」; 无原生边时退化到 body 文本 `Blocked by:` 行
6. **父子关系（sub-issue）**: map→children; 列 children 且保持顺序（"in map order"、"first by number wins"）
7. **列表查询（frontier 查询的原型, GitHub 模板 L48）**: `state=open AND assignees 为空 AND open_blockers==0`（可再加 label 过滤）, 按 map 序/编号序返回第一条
8. **创建**: 带标题+body（+labels +parent +blocked_by 一步到位更好; to-tickets 是先建票后补边的 second pass——GitHub 后端因「需要 id 才能互相引用」也是两段式）
9. **关闭**: 先评论后关（或带评论关闭一体）; wayfinder resolve = comment + close + 更新 map
10. **更新 body**: map 的 Notes / Decisions-so-far / Not yet specified / Out of scope 会随解题被改写、雾区 graduate 成新票（"update or delete those tickets"）

### 3.3 建议 REST 面（映射到 hono 路由）

| 操作（来源模板） | HTTP | 路径草案 | 备注 |
|---|---|---|---|
| 列 issue（triage 三桶 / frontier） | GET | `/api/issues?state=open&labels=&assignee=none&no_open_blockers=true&parent=<n>&sort=number&order=asc` | frontier 需要 `assignee=none` + `no_open_blockers=true` + 稳定排序; triage 需要 `labels=`（含「无标签」桶 = unlabeled） |
| 建 issue（to-spec / to-tickets / 地图与票） | POST | `/api/issues` `{title, body, labels?, parent?, blocked_by?}` | 服务端分配单调递增 `number`; 返回完整实体 |
| 读单票（implement / wayfinder zoom / triage gather） | GET | `/api/issues/:number`（`?include=comments,dependencies,children`）或拆分子资源 | 必须含 body 原文 markdown + comments + labels |
| 改 issue（认领、关票、改 map body、graduate 雾区） | PATCH | `/api/issues/:number` `{assignee?, state?, state_reason?, title?, body?, labels?}` | 认领须条件并发安全: `If-Match: <etag>` 或 `PATCH {assignee:"me"}` 仅当当前为空, 冲突返回 409 |
| 加/删标签（triage, to-tickets 打 ready-for-agent） | POST/DELETE | `/api/issues/:number/labels` `{name}` | 或并入 PATCH |
| 评论（Agent Brief / Triage Notes / resolution） | GET/POST | `/api/issues/:number/comments` `{body}` | 追加式; 列表按时间升序 |
| 阻塞边（to-tickets second pass / wayfinder wiring） | POST | `/api/issues/:number/blocked-by` `{blocker: <number>}` | GET `/api/issues/:number/blocked-by` → `[{number, title, state}]` + `open_count`; 语义: 全部 closed 才 unblocked |
| 关闭（wayfinder resolve、triage wontfix） | PATCH | `/api/issues/:number` `{state:"closed", state_reason?}` | 支持「先评论后关」两步; 关闭原因枚举建议含 `not planned`（上游 SCOPE 语境: "Rejections close as \"not planned\""） |
| 子票列表（地图 frontier） | GET | `/api/issues/:number/sub-issues?state=open&assignee=none&no_open_blockers=true` | 保持 map 序（建议暴露 `position` 或按 `number`） |

### 3.4 数据形状要点

- **body 永远是 markdown 字符串**, 技能会按模板读/写其中段落（地图五段、`## Question`、`## Answer` 的本地对应物、验收复选框）。API 不解析模板, 只透传。
- 状态不要只塞在 body 里: API 后端应把 `Status:`/标签提升为结构化字段（labels + assignee + state）, 否则 frontier 查询退化成正则扫 body。这正是 API 形态相对文件形态的增益点。
- 编号空间: 上游 GitHub 是 issue/PR 共用一个 number 空间（tracker doc 因此写了 `#42` 歧义消解）; 若本系统不做 PR, 单一 issue 编号空间即可, 但必须**跨 feature 全局唯一且稳定**（引用发生在 commit 消息里）。
- 鉴权: agent 以 Bash+curl 走 API; 具体用 API token 还是复用 session 是票据 04 的决策点, 本文不预设（未确认项见下）。
- 免责声明与模板是**内容约定**, API 照存即可: triage 写入的评论必须以 `> *This was generated by AI during triage.*` 开头——后端不应清洗或改写。

### 3.5 「纯本地文件才能满足」的硬约束（API 替代不了的伴随面）

即使追踪器走 API, 下列仍是 agent 直接用文件工具读写的仓库文件, 本系统若想全流程兼容须原样保留或另行投影:

1. **local-markdown 后端本身**: frontier = 目录扫描 + 逐文件读 `Status:`/`Blocked by:` 行, claim = 编辑文件。要支持「零配置默认路径」, 就得有真实文件。
2. `code-review` 的 spec 兜底搜索: `docs/`、`specs/`、`.scratch/` 下的文件（SKILL.md L31）。
3. `triage` 的 `.out-of-scope/*.md` 知识库（读全部文件做概念匹配、被拒 enhancement 写文件）。
4. `setup-matt-pocock-skills` 的产物: `docs/agents/issue-tracker.md` 等 + `AGENTS.md`/`CLAUDE.md` 的 `## Agent skills` 块。
5. domain docs: 根 `GLOSSARY.md`（或 `GLOSSARY-MAP.md`）+ `docs/adr/`（各技能「explore 前先读」; to-tickets/triage/to-spec 都被要求用 glossary 词表、尊重 ADR）。
6. 技能自身的调用机制是 prompt 文件 + Bash/文件工具; 技能集内**没有**任何 MCP 或 HTTP 客户端假设——API 后端意味着 agent 用 `curl`（Bash 权限）而非 Read/Edit。这是行为模式的实质差异, 需在 tracker doc 的 prose 里写清命令形态（对齐 GitHub 模板逐操作给命令的写法）。

### 3.6 与 markdown 约定的映射表

| markdown 字面约定 | API 结构化对应 |
|---|---|
| `Status: ready-for-agent` 等角色行 | `labels[]` 含对应标签串（经 triage-labels.md 映射） |
| `Status: claimed` / `resolved`（wayfinder） | `assignee` 非空（claimed）; `state=closed` + resolution comment（resolved） |
| 隐含 open（无 Status 行 / `Status: open` 本地扩展） | `state=open AND assignee IS NULL` |
| `Type: research|prototype|grilling|task` | `labels[]` 含 `wayfinder:<type>` |
| `Blocked by: NN, NN` 行 | 依赖边资源（blocked-by）, open blocker 计数可查询 |
| `Labels: wayfinder:map`（map.md 首行, 本地实践） | map issue 的 `labels` 含 `wayfinder:map` |
| `## Comments` 追加段 | comments 子资源 |
| `## Answer` 段 + `Status: resolved` | resolution comment + close（GitHub/GitLab 后端已是此形态） |
| `.scratch/<feature>/spec.md` | spec 作为一个 issue（GitHub 后端形态）, body 套七段模板 |
| `<NN>-<slug>.md` 编号文件名 | 稳定 `number` + `title`（`# <NN>: <title>` 的两段） |

---

## 未确认事项

1. **HTTP/REST 后端作为「Other」prose 配置时的实际可靠性未确认**: 源码只能证明机制上允许（setup L47、mainstream-issue-trackers-only.md L17、ask-matt L97）; agent 面对自拟 curl 指令的遵从度是行为问题, 无源码可证。
2. **`npx skills` 安装器是否原样复制文件未实测**; 以 vendor 副本与上游 main 字节比对（2026-12-02）作为替代证据, 安装时点的上游 commit SHA 未记录。
3. **aihero.dev 各技能详情页内容未逐一抓取**（列表页已覆盖描述/分组/安装; 详情页预期无增量规范文本）。
4. **上游 `docs/engineering/*.md`（changelog 文章, 如 multi-tracker support 条目）未逐篇核对**; 判定为宣传/changelog 文本, 未作为规范证据。
5. **`skills/in-progress/software-factory`（含 TICKET-TRACKERS.md）未读全文**: 该目录上游标注 in-progress、不随安装分发, 不影响结论; 若未来转正需重查。
6. **apihero 技能对「 reopened / 重开票」语义未定义**: 四模板均未提及 reopen; GitHub 模板只有 close 流程。若本系统需要 reopen, 属超出上游合同的自由度（未确认上游是否在任何文档里定义）。

## 来源链接汇总

上游（main 分支, 2026-11-30 推送; raw 均于 2026-12-02 抓取）:

- 页面: https://www.aihero.dev/skills
- 仓库: https://github.com/mattpocock/skills
- `skills/engineering/setup-matt-pocock-skills/SKILL.md` 及同目录 `issue-tracker-local.md` / `issue-tracker-github.md` / `issue-tracker-gitlab.md` / `triage-labels.md` / `domain.md`
- `skills/engineering/to-spec/SKILL.md`、`to-tickets/SKILL.md`、`wayfinder/SKILL.md`、`triage/SKILL.md`（+ `AGENT-BRIEF.md`、`OUT-OF-SCOPE.md`）、`implement/SKILL.md`、`implement-spec/SKILL.md`、`code-review/SKILL.md`、`ask-matt/SKILL.md`
- `.out-of-scope/mainstream-issue-trackers-only.md`、`GLOSSARY.md`

本地（vendor 与用例, 2026-12-02 对照）:

- `/Users/july/workspace/github/kata-claude-code/.claude/skills/`（wayfinder、triage、to-tickets、to-spec、implement、implement-spec、setup-matt-pocock-skills 等; implement-spec 为本地改写版, 其余对照字节一致）
- `/Users/july/workspace/github/kata-claude-code/docs/agents/issue-tracker.md`、`docs/agents/triage-labels.md`、`docs/agents/domain.md`
- `/Users/july/workspace/github/kata-claude-code/.scratch/issues-hono/map.md` 与 `issues/01-10`（`01-aihero-skills-interface.md`、`04-aihero-integration-contract.md`、`08-api-contract-design.md` 为直接相关票据）
