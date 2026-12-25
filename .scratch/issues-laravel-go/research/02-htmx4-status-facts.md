# Research: htmx 4 现状核查（版本线 / 2→4 breaking changes / 分发自托管 / Go 侧协作面）

- 研究票据: `.scratch/issues-laravel-go/issues/02-htmx4-status-facts.md`（Type: research）
- 完成日期: 2026-12-25
- 证据最高优先级: GitHub 仓库 `bigskysoftware/htmx` **v4.0.2 tag** 原始文件（release notes、`www/src/content/docs/whats-new-in-htmx-4.md`、`src/skills/htmx-upgrade-from-htmx2.md`、`www/src/content/docs.md`、reference 各页、`src/htmx.js` 源码）+ npm registry 结构化数据 + 官方发布产物字节校验；其次 live htmx.org 站点实测。
- 上游背景复核: hono 票 `03-zero-build-stack-facts.md` 答案第 6 条（htmx GitHub v4.0.2 / npm latest 2.0.11）——本次复核**属实**并补充了大量细节。

---

## 问题重述

1. 版本线：2.x / 3.x / 4.x 各线发布状态；v4 当前 latest；2.x 是否仍维护。
2. 2.x → 4.x breaking changes 全量盘点，逐一对照 hono 版八条交互模式（`apps/issues-hono/docs/architecture.md` §6）评估咬合面。
3. 官方分发渠道与生产自托管 dist 产物；无 npm 的 Go 应用中以 vendored 静态文件引入的方式与版本钉法。
4. 服务端协作面（响应头 / 片段语义 / 事件负载）相对 2.x 的变化，是否影响 Go 模板方案选型。

结论供 [栈决策锁定](../../.scratch/issues-laravel-go/issues/03-stack-decisions.md) 与 M0 / M3 执行票使用。

---

## 证据来源清单

| # | 来源 | 访问方式 | 访问日期 | 结果 |
|---|------|----------|----------|------|
| 1 | GitHub API `repos/bigskysoftware/htmx/releases`（30 条）、`/tags`（100 条）、`/releases/tags/v4.0.0 / v4.0.1 / v4.0.2`（body + assets） | `gh api` | 2026-12-25 | 全部成功；v4.0.0 body 全文（约 200 个 PR 条目）与 v4.0.1 / v4.0.2 body 全文到手 |
| 2 | raw.githubusercontent.com **v4.0.2 tag**: `www/src/content/docs/whats-new-in-htmx-4.md`（459 行，官方自称 "An exhaustive catalog of everything that changed in htmx 4.0"） | curl | 2026-12-25 | 成功，全文逐条读毕 |
| 3 | v4.0.2 tag: `src/skills/htmx-upgrade-from-htmx2.md`（364 行官方升级 agent skill，Step 0–13） | curl | 2026-12-25 | 成功 |
| 4 | v4.0.2 tag: `www/src/content/docs.md`（2031 行，htmx.org /docs 的 v4 单页文档源）、`www/src/content/announcements/2026-08-28-htmx-4.0.0-is-released.md`（229 行发布公告） | curl | 2026-12-25 | 成功 |
| 5 | v4.0.2 tag reference 各页: `02-headers/01-HX-Request / 02-HX-Request-Type / 03-HX-Current-URL / 04-HX-Source / 05-HX-Target / 10-HX-Trigger / 18-HX-Push / 19-HX-Push-Url`、`01-attributes/01-hx-get / 02-hx-post / 08-hx-swap / 09-hx-target / 13-hx-include / 16-hx-push-url` | curl | 2026-12-25 | 全部成功 |
| 6 | v4.0.2 tag `src/htmx.js`（核心源码，验证请求头发射逻辑 `__buildIdentifier` / HX-Request-Type 计算） | curl | 2026-12-25 | 成功，`this.version = '4.0.2'` |
| 7 | npm registry: `htmx.org` packument（dist-tags、全部 versions、time）、`htmx.org/4.0.2` 版本元数据（main / bin / scripts）、tarball `htmx.org-4.0.2.tgz`（实下载解包核对文件清单） | curl + node | 2026-12-25 | 成功；tarball sha256 `4364721f369c5addcd305bb74f3ae48147e688cdcb02b004e0f9289abce5d1ae`，npm shasum `ee51297b9b701ad929d8ce602c4b91f8f54bcfa0` |
| 8 | 发布产物字节校验: GitHub release asset `htmx.min.js`（v4.0.2）vs npm tarball `dist/htmx.min.js` vs jsdelivr `htmx.org@4.0.2/dist/htmx.min.js` | curl + shasum | 2026-12-25 | 三者 **sha256 逐字节一致** `fd25ba3fe5e44768756f23862a6daa4f928192199a121e825e882e719bc8aabd`（37,477 bytes）；unpkg 同样可取（HTTP 200） |
| 9 | live 站点实测: `https://htmx.org/`、`/docs/`（含 cache-bust 与响应头复核）、`/docs/whats-new-in-htmx-4/`、`/migration-guide/` 等路由探测 | curl | 2026-12-25 | live /docs 仍是 **2.x 文档**（CDN 示例引 `htmx.org@2.0.11`）；v4 文档路由 404 |
| 10 | 本仓库 `apps/issues-hono/docs/architecture.md` §6、`.scratch/issues-hono/issues/03-zero-build-stack-facts.md` | 本地读 | 2026-12-25 | 成功 |

失败/受限记录: 未逐条抓取 jsdelivr data API 的 SRI 清单（改为本地对下载产物自行计算 sha256 / SRI-sha384，更可靠）。v4 文档的 `/reference/...`、`/extensions/...` live 路由未逐一探测（live 站仍 2.x，探测无意义，原文已从仓库 tag 取得）。

---

## 发现 1: 版本线

**结论**：v4.0.2 是 GitHub 上最新 release；**3.x 这条线不存在**（版本号直接从 2 跳到 4，开发分支名为 "four"）；2.x 仍在维护且官方承诺无限期支持；npm 上 4.x 走 `next` tag，`latest` 仍是 2.0.11，预计 2027 年初某个时点换防。

| 线 | 状态 | 版本轨迹 | 备注 |
|---|---|---|---|
| 1.x | 停更 | 最后一版 v1.9.12（2024-04-25） | 无维护承诺说明 |
| 2.x | **维护中，`latest`** | v2.0.0（2024-06-17）→ v2.0.11（2026-11-01） | 发布公告原文："htmx 2 will continue to be **supported indefinitely** so don't feel any pressure to upgrade"；npm dist-tag `latest: 2.0.11` |
| 3.x | **不存在** | git tags / releases 全程无 v3.x（已核 100 tag 清单） | 开发分支叫 `four`（PR #3917 "Merge four into four-dev"）；版本号 2 → 4 |
| 4.x | **活跃，GitHub 最新** | alpha1（2025-11-03）→ beta6（2026-07-23）→ **v4.0.0**（2026-08-28）→ v4.0.1（2026-11-01）→ **v4.0.2**（2026-11-18） | npm dist-tag `next: 4.0.2`；公告原文："2.x will remain `latest` and the 4.0 line will remain `next` until **some point in early 2027**" |

- v4.0.1（2026-11-01）与 2.0.11 同日发布——两条线并行出补丁，佐证 2.x 活维护。
- v4.0.2（2026-11-18）内容：修 Chrome 124–145 swap 失败（回退 4.0.1 对 Chrome 150–156 的 workaround）、Firefox 159+ fragment navigation 假 history restore、Chrome<88 `makeFragment`、`hx-sse`/`hx-ws` 移除 legacy `sse-*`/`ws-*` 属性（改 `hx-sse:*`/`hx-ws:*`）、`htmx.live` API 仅在扩展加载后注册。纯补丁版。
- npm 上 4.x 全部历史版本可装：4.0.0-alpha1…beta6、4.0.0、4.0.1、4.0.2（time 戳已核）。
- 来源: GitHub releases API（#1）、npm packument dist-tags（#7）、发布公告 L29-33/L211（#4）。

---

## 发现 2: 2.x → 4.x breaking changes 全量盘点

官方结构化清单是 `whats-new-in-htmx-4.md`（自称 exhaustive catalog）+ 升级 skill `htmx-upgrade-from-htmx2.md`（Step 0–13 工作流）。发布公告把用户可见差异收敛为三句话："htmx 4, from a user's viewpoint, is almost identical to htmx 2"，三大变化：**显式继承、事件名标准化、history 弃用 localStorage**。

### 2.1 五个行为级 breaking change（含官方回退开关）

1. **`fetch()` 取代 `XMLHttpRequest`**：所有请求走原生 fetch。"This cannot be reverted." `htmx:xhr:*` 事件全删。副作用：60 秒默认超时（`defaultTimeout: 0` → `60000`，可 `htmx.config.defaultTimeout = 0` 回退）。
2. **显式继承**（最大升级负担）：2.x 所有属性默认向 DOM 子树隐式继承；4.x 只有带 `:inherited` 修饰符的属性才继承（`hx-confirm:inherited="..."`），`:append` 可在继承值上追加。回退开关：`htmx.config.implicitInheritance = true`（且注意：动词属性 `hx-get`/`hx-post`、`hx-action`、`hx-trigger` **从不**隐式继承，与 2.x 一致）。`hx-disinherit` / `hx-inherit` 属性被移除（不再需要）。
3. **4xx/5xx 响应默认会 swap**：2.x 不换 4xx/5xx；4.x 除 `204`/`304` 外全部换入 target。新属性 `hx-status:422="target:#errors"`（支持 `50x`、`5xx` 通配）可按状态码定制 swap/target/push。回退开关：`htmx.config.noSwap = [204, 304, "4xx", "5xx"]`。相应事件 `htmx:response:error`。
4. **History 弃用 localStorage 快照**：回退导航改为**重新 GET 该 URL** 并 swap 进 `<body>`（或 `[hx-history-elt]`），恢复请求带 `HX-History-Restore-Request` 头。`htmx.config.history`：`true`（默认）/`"reload"`（整页刷新）/`false`。想要本地缓存用 `hx-history-cache` 扩展（sessionStorage）。`hx-history` 属性移除。
5. **OOB swap 顺序反转**：2.x 先换 OOB 再换主内容；4.x 主内容先换，OOB / `<hx-partial>` 按文档顺序在后换。另外**仅含 OOB 的响应默认不再触发主 target 的空 swap**（2.x 会）；需要旧行为用 `htmx.config.allowEmptySwapAfterOOB = true` 或 `hx-swap="... swapEmpty:true"`。

### 2.2 属性更名与移除（重点：`hx-disable` 双重换位，顺序不能反）

| 2.x | 4.x | 说明 |
|---|---|---|
| `hx-disable`（跳过 htmx 处理） | **`hx-ignore`** | **先改这个**——`hx-disable` 在 4.x 变成了 `hx-disabled-elt` 的语义 |
| `hx-disabled-elt`（请求期间禁用元素） | **`hx-disable`** | 后改这个（换位完成） |
| `hx-vars` | 移除 | 用 `hx-vals` 的 `js:` 前缀 |
| `hx-params` | 移除 | 用 `htmx:config:request` 事件过滤参数 |
| `hx-prompt` | 移出 core | `hx-prompt` 扩展恢复同样语法（并恢复 `HX-Prompt` 请求头） |
| `hx-ext` | 移除 | 直接 `<script src="ext/sse.js">` 引入即注册，配 `htmx.config.extensions` 白名单 |
| `hx-request` | 移除 | 用 `hx-config`（HCON 语法，兼容旧 JSON） |
| `hx-trigger` 的 `queue` 修饰符 | 移除 | 统一用 `hx-sync` |
| `hx-trigger` 的 `from:(selector)` / `target:` 含空格/逗号选择器 | **语法变更** | 括号改单引号：`from:'closest form'`、`target:'.a, .b'`（HCON 解析） |
| `hx-preload` | 移入扩展 | 属性名有变（迁移指南专门有注） |
| （未更名）`hx-boost` | 保留 | 4.x 文档示例改写为 `hx-boost:inherited="true"`（2.x 里 boost 常靠父级隐式继承生效） |
| `hx-swap` 的 `show:#sel:top` / `scroll:#sel:bottom` 组合语法 | **拆开** | `show:top showTarget:#sel` / `scroll:bottom scrollTarget:#sel` |

保留未动（逐项对照过 reference 页）：`hx-get` / `hx-post` / `hx-put` / `hx-patch` / `hx-delete` / `hx-trigger` / `hx-swap` / `hx-target` / `hx-select` / `hx-vals` / `hx-include`（含 `closest`/`find`/`next`/`previous` 扩展选择器）/ `hx-swap-oob` / `hx-push-url`（true/false/URL 三种取值不变）/ `hx-replace-url` / `hx-headers` / `hx-encoding` / `hx-indicator` / `hx-sync` / `hx-confirm` / `hx-preserve` / `hx-boost` / `hx-history-elt`（曾被删后加回）。`data-hx-*` 前缀照常工作（4.x `prefix` 默认 `"data-hx-"`，与 `hx-` 并存）。

### 2.3 事件全面改名（`htmx:phase:action[:sub-action]`）

常用映射（官方升级 skill Step 5 全表 27 条）：`htmx:beforeRequest→htmx:before:request`、`htmx:afterRequest→htmx:after:request`、`htmx:beforeSwap→htmx:before:swap`、`htmx:afterSwap→htmx:after:swap`、`htmx:afterSettle→htmx:after:settle`、`htmx:configRequest→htmx:config:request`、`htmx:load→htmx:after:process`、`htmx:beforeOnLoad→htmx:before:response`、`htmx:beforeProcessNode→htmx:before:init`、`htmx:afterProcessNode→htmx:after:init`、`htmx:oobBeforeSwap/oobAfterSwap→htmx:before:swap / htmx:after:swap`、`htmx:responseError→htmx:response:error`、`htmx:sendError/sendAbort/swapError/targetError/timeout→htmx:error`（收敛）、`htmx:pushedIntoHistory→htmx:after:history:push`、`htmx:historyCacheMiss/historyRestore→htmx:before:history:restore`。移除：`htmx:xhr:*`（fetch 化）、`htmx:validation:*`（改原生表单校验）。`hx-on:` 属性与 `hx-trigger` 里引用的事件名同步改。事件负载变化：`detail.headers/parameters/path` → `detail.ctx.request.{headers,body,action}`。

### 2.4 Config 更名/移除（要点）

更名：`defaultSwapStyle→defaultSwap`、`globalViewTransitions→transitions`（且默认 `false`）、`historyEnabled→history`、`includeIndicatorStyles→includeIndicatorCSS`、`timeout→defaultTimeout`（默认 0→60000）。新默认值：`defaultSettleDelay` 20→**1** ms；`noSwap` 默认 `[204, 304]`；`prefix` 默认 `"data-hx-"`（新）；`mode` 默认 `'same-origin'`（替代 `selfRequestsOnly`）。移除（无等价物或换机制）：`historyCacheSize`、`refreshOnHistoryMiss`、`defaultSwapDelay`、`addedClass`/`settlingClass`/`swappingClass`（CSS 类 `htmx-added` 等仍会打）、`allowEval`、`allowScriptTags`、`useTemplateFragments`、`withCredentials`、`getCacheBusterParam`、`methodsThatUseUrlParams`、`scrollBehavior`、`scrollIntoViewOnBoost`、`triggerSpecsCache`、`allowNestedOobSwaps`、`responseHandling`（改 `hx-status` + `noSwap`）、`inlineStyleNonce`（indicator CSS 改 Constructable Stylesheets）、`wsReconnectDelay`/`wsBinaryType`。配置可经 `<meta name="htmx-config" content='{...}'>`（HCON 或 JSON）注入；`prefix`/`extensions`/`metaCharacter` 只能 meta 期设定。

### 2.5 JavaScript API 面收缩

移除：`htmx.addClass/removeClass/toggleClass/closest/remove/off`（改原生 DOM）、`htmx.location()`（并入 `htmx.ajax()`）、`htmx.logAll()/logNone()/logger`（改 `htmx.config.logAll` + console）、`htmx.takeClass`（改 `hx-live` 扩展的 `htmx.live.take`）、`htmx.values()`（改 `new FormData(elt)`）。更名：`htmx.defineExtension→htmx.registerExtension`（扩展 API 从回调式改事件钩子式，**扩展需整体重写**，见官方 extension 迁移指南）。保留：`htmx.ajax()`、`htmx.config`、`htmx.find()/findAll()`、`htmx.on()`、`htmx.onLoad()`（现监听 `htmx:after:process`）、`htmx.parseInterval()`、`htmx.process()`、`htmx.swap()`、`htmx.trigger()`。新增：`htmx.timeout(time)`、`htmx.config.metaCharacter`（`:` 换字符，JSX 兼容）。

### 2.6 新东西（对八条模式有潜在价值的）

- **morph swap 进 core**：`hx-swap="innerMorph"` / `outerMorph`（idiomorph 算法改进版）+ `textContent` + `delete` swap 样式；`before`/`after`/`prepend`/`append` 作为旧四种方位的新别名。
- **`<hx-partial>`**：一个响应内多 target 显式分发（`<hx-partial hx-target="#count"><span>5</span></hx-partial>`），比 `hx-swap-oob` 直白。
- **`hx-status`** 按状态码定制；**`hx-action`/`hx-method`** 渐进增强（回落到原生 form action/method）；**`hx-query`** 发 RFC QUERY 方法。
- core 扩展化：`hx-sse`、`hx-ws`、`hx-preload`、`hx-head` 等从 core/外部迁为随包扩展（npm 包 `dist/ext/*.min.js`，17 个）。
- 官方 LLM/agent 资产：npm 包内 `dist/skills/` 有 4 个 agent skill（`htmx-guidance`、`htmx-debugging`、`htmx-extension-authoring`、`htmx-upgrade-from-htmx2`）+ `dist/scripts/upgrade-check.{js,py}`（bin `upgrade-check`，只扫不改）。
- 来源: #2、#3、#4、#5、#6、#1。

---

## 发现 3: 八条交互模式逐条咬合判定（hono 版 §6 → Go 版）

总判定：**8 条里 5 条照搬即可，2 条需等效适配（解析逻辑/继承写法），1 条与 htmx 无关天然照搬**。没有一条被 v4 破坏到需要重新设计；v4 反而给 2 条（分页钳制、片段判定）送了改进空间。

| # | 模式 | 判定 | 依据与适配手法 |
|---|---|---|---|
| 1 | 单一交换区 `hx-target="#issue-region"` | **照搬（附一条继承注意）** | `hx-target` 属性在 v4 原样保留，reference 页未改语义。唯一咬合点：2.x 的隐式继承没了——只要**每个触发元素各自带 `hx-target`**（hono 模式的写法）就不受影响；若模板里曾把 `hx-target` 放父容器靠继承生效，三选一：(a) 逐元素显式写（模板函数化后是单点常量，推荐）；(b) 父容器 `hx-target:inherited="#issue-region"`；(c) meta config `implicitInheritance: true`（官方兼容开关，仅过渡用） |
| 2 | `hx-push-url="true"` + `HX-Current-URL` 恢复状态 | **照搬** | `hx-push-url` 取值 true/false/URL 不变（reference 页逐字核对）；响应头 `HX-Push-Url`/`HX-Replace-Url` 官方标注 unchanged，且明确"overrides any behavior defined with attributes"。请求头 `HX-Current-URL` 原样保留（源码 L440：`"HX-Current-URL": location.href`），批量 POST 从中恢复完整查询状态的套路不变。附带利好：v4 回退导航改为**重新 GET 该 URL**，URL-as-truth 的主张被官方机制加固；服务端钳制分页（模式 3）在恢复路径同样生效。注意新请求头 `HX-History-Restore-Request`（见发现 5） |
| 3 | 服务端钳制分页 | **照搬**（服务端逻辑，htmx 版本无关） | 纯服务端逻辑；v4 的 history re-fetch 恰好让"恢复页"也走同一钳制路径 |
| 4 | `HX-Request: true` + `HX-Target` 判定片段 vs 整页 | **等效适配（必须改）** | `HX-Request: true` 不变（"always true"）。**`HX-Target` 格式从裸 id 变为 `tag#id`**（如 `div#issue-region`；无 id 时裸 tag；id 经 encodeURI）。Go 侧判定从 `hxTarget == "issue-region"` 改为解析 `#` 后缀（`strings.HasSuffix` / `strings.SplitN`）。**建议升级判定方式**：v4 新增 `HX-Request-Type: partial\|full`（源码 L585：target 为 body 或用了 `hx-select` 时 `full`，否则 `partial`），语义上直接就是"片段 vs 整页"，比 2.x 的双头拼判定更干净——Go 侧可改读它做首要判据，`HX-Target` 降为辅助。另注意 2.x 的 `HX-Trigger`/`HX-Trigger-Name` 请求头已合并为 `HX-Source`（同 tag#id 格式），若有按来源元素分流的逻辑需同步改 |
| 5 | 批量 form `hx-include="closest form"` + `ids[]` 序列化 | **照搬** | `hx-include` 语法与 `closest` 扩展选择器原样（reference 页含 `closest <selector>` 条目）；表单值语义不变：发 body 的方法（非 GET/DELETE）仍自动带入关联 form 全部 inputs，`hx-include` 额外并入；**数组逐项序列化保留**（`ids[]=1&ids[]=2`，v4.0.0 还专门修了 FormData 数组逐项 append 的 bug，PR #3965）；disabled inputs 被忽略。checkbox 处理在 v4 有专门改进（PR #3797）。继承注意同模式 1（hono 模式每按钮自带 `hx-include`，无咬合） |
| 6 | MPA + CSS `@view-transition` + `:target` 锚点 + `scroll-margin-top` | **照搬**（htmx 不介入的部分不受任何影响） | 全部是浏览器原生 MPA 特性，htmx 不劫持普通锚点导航。v4 自己的 View Transitions 支持只作用于 htmx swap 且**默认关闭**（`htmx.config.transitions`，原 `globalViewTransitions` 改名），与跨文档 CSS `@view-transition` 互不相干。文档另佐证方向一致："browsers … making View Transitions work for full-page navigation"，并称 boosting 的跨页动画优势已被原生能力削减 |
| 7 | 预设 / Saved View 链接交换（同 target + 预填查询参数） | **照搬（同模式 1 的继承注意）** | 机制 = 模式 1 + 2 的组合（`hx-get` + `hx-target` + `hx-push-url`），三件属性全部保留。唯一咬合点：若 2.x 原型把 `hx-target`/`hx-push-url` 放在一组链接的公共父级上靠隐式继承，v4 需逐链接显式或加 `:inherited`（`hx-push-url` 的 false 取值文档明确提到"if it would otherwise be pushed due to inheritance or hx-boost"，证明继承机制仍在，只是改为显式声明） |
| 8 | htmx 与 CSS 静态自托管 | **照搬（换产物版本即可）** | v4 仍是"single JavaScript file with no dependencies. No build step is required"，官方明确 "you should consider self-hosting in production"。产物与钉法见发现 4 |

**Go 版选型建议（非咬合但顺手）**：v4 的 `<hx-partial>` 与 morph swap 对"列表页多区域同时更新"（如批量操作后 region + 计数徽标）是比 OOB 更显式的方案，M3 实现时可作为备选；不改变现有八条模式结构。

---

## 发现 4: 分发渠道、自托管产物与 Go 版本钉法

### 4.1 官方分发渠道（三渠道字节一致，已实测）

1. **npm 包 `htmx.org`**（官方包名；npm 上另有 `htmx` 0.0.2 占位包勿装）：4.0.0 / 4.0.1 / 4.0.2 均已发布，dist-tag `next`；`latest` 仍 2.0.11。`npm install htmx.org@4.0.2` 可直接装（装的是精确版本，不随 dist-tag 漂移）。
2. **GitHub release assets**：v4.0.0 附 `htmx-4.0.0-dist.zip`（单 zip）；v4.0.1 / v4.0.2 改为逐文件发布：`htmx.js` / `htmx.min.js` / `htmx.esm.js` / `htmx.esm.min.js` / `htmx.d.ts` / `htmx-2-compat(.min).js` / 17 个 `hx-*.min.js` 扩展 / `htmax(.min).js` 捆绑包 / 各自的 `.map` 与 `.br`（brotli）副本。直链形如 `https://github.com/bigskysoftware/htmx/releases/download/v4.0.2/htmx.min.js`（实测 302 → release-assets，HTTP 200）。
3. **CDN**：jsdelivr / unpkg 均可取任意已发布版本（版本化 URL `htmx.org@4.0.2`，不依赖 dist-tag）。v4 文档源码的 CDN 示例用 jsdelivr + `integrity` SRI + `crossorigin`，版本位是构建期占位符 `__VERSION__`。

**live 站点实测（2026-12-25）**：`htmx.org/docs/` 仍渲染 **2.x 文档**（CDN 示例引 `htmx.org@2.0.11`，cache-bust 与响应头复核 `cf-cache-status: DYNAMIC` 非缓存问题）；`/docs/whats-new-in-htmx-4/` 等路由 **404**。即 **v4 的文档/升级指南目前只存在于仓库 v4 tag 内**（`www/src/content/...`），生产站点尚未挂 v4 文档。这与发布公告 "The website, however, will reference 4.0" 的说法暂不符（见未确认项 1）。研究本票所引 v4 文档一律以 **v4.0.2 tag 源文件** 为准。

**`htmax.js` 说明**：不是拼写错误——发布公告明确它是一个"core + 最常用扩展"的单文件捆绑包（构建脚本实证：htmx.js + hx-sse/hx-ws/hx-preload/hx-browser-indicator/hx-download/hx-pending/hx-targets/hx-live/hx-history-cache/hx-upsert/hx-alpine-compat 十一个扩展，并置 `htmx.config.historyCache ??= { disable: true }`）。八条模式用不到任何扩展，Go 版应取纯 `htmx.min.js`。

### 4.2 Go 应用 vendored 静态文件引入（无 npm）与版本钉法

产物事实（本次实测）：
- `htmx.min.js`（v4.0.2）**37,477 bytes**，IIFE（`var htmx=(()=>{...}`），非 module，`<script src>` 即用；内容自证 `version = '4.0.2'`。
- **三个渠道同一文件逐字节一致**：GitHub release asset = npm tarball `dist/htmx.min.js` = jsdelivr `htmx.org@4.0.2/dist/htmx.min.js`，sha256 均为 `fd25ba3fe5e44768756f23862a6daa4f928192199a121e825e882e719bc8aabd`。
- 本地另算的完整性锚点（供入库记录）：sha256 `fd25ba3f…`；SRI 用 sha384（base64）`6NzMyCdh08UZ4b4M17SJJKQLdDijx4z2IqqKLKD0Q/PzCFQLpFuk3konY0WgqbTy`。

钉法（任选其一或叠加，与 hono 版 readFileSync 自托管思路同构）：
1. **文件入库 + 校验和钉版**：把 `dist/htmx.min.js` 以固定路径入库（如 `web/static/vendor/htmx/htmx.min.js`），旁边记一行版本与 sha256（手工或 CI 校验脚本）。取用渠道建议 GitHub release asset 直链（一等发布物）或 npm tarball，两者字节一致已证。
2. **URL 带版本 + 缓存策略**：静态路由按 `/assets/vendor/htmx-4.0.2.min.js` 这类带版本路径分发 + `Cache-Control: public, max-age=31536000, immutable`；升级 = 换文件 + 改引用路径，天然破缓存。
3. **`go:embed`**：嵌入 `vendor/` 目录，单二进制分发（Go 应用特有优势，hono 版要 readFileSync，Go 版 embed 更干净）。
4. **升级期工具**：迁移已有模板时可用 `npx htmx.org@4.0.2 upgrade-check -- ./templates`（官方升级检查器，扫描移除属性/旧事件名/继承模式，只报不改；支持 `--ext` 追加扩展名；默认扫 .html/.js/.ts 等）。Go 模板文件是 `.html`/`.templ`，`.templ` 需 `--ext .templ`。
5. 如需 SRI：`<script integrity="sha384-6NzMyCdh…" crossorigin="anonymous">`（自托管也可加，防构建产物被污染）。

---

## 发现 5: 服务端协作面（相对 2.x 的变化）与 Go 侧影响

### 5.1 请求头（htmx → Go 方向）

| 头 | 2.x | 4.x | Go 侧动作 |
|---|---|---|---|
| `HX-Request` | `true` | `true`，**不变** | 判定逻辑保留 |
| `HX-Target` | 目标元素裸 id | **`tag#id`**（`div#issue-region`；无 id 裸 tag；id encodeURI；源码 `__buildIdentifier` L432-434） | 解析逻辑改（发现 3 模式 4） |
| `HX-Trigger`（请求头） | 触发元素 id | **移除**，由 `HX-Source` 接替 | 改名 |
| `HX-Trigger-Name` | 元素 name | **移除**（并入 HX-Source 概念） | 删除读取 |
| `HX-Source` | — | **新增**，`tag#id` 格式触发元素标识 | 如需来源分流改读它 |
| `HX-Request-Type` | — | **新增**：`partial`（默认元素级 target）/ `full`（target 为 body、boost、或用 `hx-select`） | **建议作为片段/整页首要判据** |
| `HX-Current-URL` | 请求发起时浏览器 URL | **不变**（`location.href` 全值） | 保留（模式 2 依赖） |
| `HX-Boosted` | `true`/`1` | 保留 | 保留 |
| `HX-History-Restore-Request` | 有（缓存 miss 时） | 保留且**更常见**（v4 每次回退都 re-fetch） | 服务端应把它当 htmx 片段请求处理 |
| `HX-Prompt` | core 发送 | 移出 core（`hx-prompt` 扩展恢复） | 不用 prompt 则无关 |
| `Accept` | — | core 请求发 `text/html`（SSE 扩展加 `text/event-stream`） | 内容协商可选用 |

### 5.2 响应头（Go → htmx 方向）

**全部保留、语义不变**：`HX-Trigger`（客户端事件，JSON detail 语法同 2.x）、`HX-Push-Url`、`HX-Replace-Url`、`HX-Redirect`、`HX-Refresh`、`HX-Location`、`HX-Retarget`、`HX-Reswap`、`HX-Reselect`。**移除**：`HX-Trigger-After-Swap`、`HX-Trigger-After-Settle`（统一并入 `HX-Trigger`，触发时机改在 swap 完成后）。共性规则：响应头**不在 3xx 上处理**（要用重定向语义请回 2xx + `HX-Redirect`/`HX-Location`）。

### 5.3 片段语义变化（对 Go 错误处理与模板的影响）

1. **4xx/5xx 会 swap**（2.x 不会）：Go 侧若沿用「错误回 4xx + HTML 错误信封」的 API 风格，UI 片段路径上错误 HTML 会被直接换进 target。三个选择：meta config `noSwap=[204,304,"4xx","5xx"]` 恢复 2.x 行为（一劳永逸但全局）；或 `hx-status:4xx="swap:none"` 逐元素；或 UI 请求错误也回 2xx + 错误片段。**这是 Go 版错误信封设计必须显式决策的一点**。
2. **304/204 不 swap**：不变。轮询防抖可配 `hx-ptag` 扩展（服务端内容未变时回 304，`HX-PTag` 头携带版本串）——对列表页轮询是可选增强。
3. **OOB 顺序反转 + 仅 OOB 响应不再空主 swap**：八条模式未用 OOB（单交换区），无咬合；若未来用 OOB 更新计数徽标需知道顺序差。
4. **HTTP 缓存**：`HX-Request` 区分片段/整页时服务端仍需 `Vary: HX-Request`（文档原文），Go 侧同。
5. **事件负载**：`detail.ctx` 结构（对 Go 无影响，只影响页面内 JS）。

### 5.4 对 Go 模板方案选型的影响

**无结构性影响**。v4 的服务端契约仍是「同一 URL，按请求头选择渲染整页或片段」，没有引入新的服务端必需能力（无 JSON 片段协议、无必须的模板语法）。html/template、templ、或手拼均可；判别头从 `HX-Target` 裸 id 换成 `HX-Request-Type` + `tag#id` 解析即可。`HX-Trigger` JSON detail 语法未变，Go 侧拼该头的方式可原样沿用。选型差异点只剩错误响应 swap 行为（5.3.1）一项需要写进架构决策。

---

## 结论速览（供栈决策锁定）

1. **版本钉 v4.0.2**：GitHub 最新 release（2026-11-18），npm 有精确版本可引（dist-tag `next` 不影响 `@4.0.2` 精确安装）。不追 2.x 的理由：v4 是官方主推线（网站/文档/扩展/agent 工具全在 v4），2.x 只是维护线；Go 版是全新代码库，不存在迁移包袱，直接按 4.x 语义写（显式继承、新事件名、`HX-Request-Type` 判定）比先写 2.x 再迁划算。
2. **不想升级派的对冲**：官方明说 2.x 无限期支持，且 2.x 仍是 npm latest——若栈决策要保守，钉 2.0.11 也站得住。差异成本清单见发现 2。
3. **分发**：`dist/htmx.min.js` 单文件入库，sha256 `fd25ba3f…`（37,477 bytes，三渠道字节一致已验证），URL 带版本 + immutable 缓存，`go:embed` 可选。
4. **八条模式**：5 照搬、2 适配（HX-Target 解析 / 显式继承写法）、1 无关；无模式需要重设计。适配点全部有官方等效手法。

## 未确认项

1. **v4 文档站上线时点**：发布公告称 "The website, however, will reference 4.0"，但 2026-12-25 实测 live htmx.org/docs 仍是 2.x 文档、v4 文档路由 404。是尚未部署还是回滚，无法从公开渠道判断。
2. **npm 4.x 转 `latest` 的确切时点**：公告只说 "until some point in early 2027"，无具体日期/版本。
3. **`HX-Target` 无显式 target 时是否发送**：源码显示总是以 `__buildIdentifier(实际 target)` 发送（默认 target = 触发元素自身），但 4.x 文档页措辞 "This header is only included when a target is specified" 与之有出入；按源码采信「总发送」，未做浏览器实测复核（对八条模式无影响——模式里 target 恒显式）。
4. **v4 官方浏览器支持下限**：未找到官方声明的最低浏览器版本（发布 note 提到 Chrome<88 `makeFragment` 修复、Chrome 124-156 / Firefox 159+ 相关修复，暗示支持面很宽但无正式矩阵）。
5. **v4.0.0 "etag support"（PR #3498）的具体落点**：core `src/htmx.js` 中无 `ETag`/`If-None-Match` 字样；最接近的实现是 `hx-ptag` 扩展（服务端 304 跳过）与文档的 304-no-swap 语义，该 PR 的确切机制未逐行确认（对本票结论无影响：Go 侧只需知道 304 不 swap 这一已确认行为）。
6. **2.x 各 release 的 published_at 存在两次重排痕迹**（v2.0.8 与 v2.0.10 均显示 2026-09-06），疑似 tag 重发布，不影响「2.x latest = 2.0.11」结论，未深究。
