# htmx 4 现状核查

Type: research
Status: resolved

## Question

已知（见 `.scratch/issues-hono/issues/03-zero-build-stack-facts.md` 答案第 6 条）：htmx GitHub 已发布 v4.0.2（2026-11-18），npm latest 仍为 2.0.11（`htmx.org` 包），官方生产建议自托管。本次以官方发布页 / 文档 / 升级指南为准核查（每条注明版本与来源链接）：

1. **版本线**：2.x / 3.x / 4.x 各线的发布状态；v4 当前 latest；2.x 是否仍维护。
2. **破坏性变更清单**：2.x → 4.x 的 breaking changes 全量盘点，重点咬合 hono 版八条交互模式（`apps/issues-hono/docs/architecture.md` §6）：单一交换区 target、`hx-push-url`、`HX-Request` / `HX-Target` 请求头判定、批量 form `hx-include` + `ids[]` 序列化、纯 CSS `tr:has(input:checked)` 高亮、MPA + View Transitions + `:target` 锚点跳转、预设 / Saved View 链接交换、静态自托管。
3. **分发与自托管**：官方分发渠道（GitHub release assets？npm dist-tags？CDN）；生产自托管取用哪个 dist 产物；在无 npm 的 Go 应用中以 vendored 静态文件引入的可行方式与版本钉法。
4. **Go 侧协作**：htmx 4 对服务端的要求（响应头、片段语义、事件负载）相对 2.x 是否有变化，是否影响 Go 模板方案选型。

结论供 [栈决策锁定](03-stack-decisions.md) 与 M0 / M3 执行票使用。

## Answer

研究日期 2026-12-25。证据最高优先级为 `bigskysoftware/htmx` **v4.0.2 tag 原始文件**（官方 `whats-new-in-htmx-4.md` 自称 exhaustive + 官方升级 skill Step 0–13 + `docs.md` + reference 各页 + `src/htmx.js` 源码）+ npm registry + 官方发布产物字节校验。

- 1. **版本线**：v4.0.2（2026-11-18）为 GitHub 最新 release；**3.x 不存在**（开发分支叫 "four"，版本 2 直接跳 4）；2.x 仍维护——v2.0.11（2026-11-01）且公告明言 "supported indefinitely"；npm dist-tags `latest: 2.0.11` / `next: 4.0.2`，公告称 4.x 保持 next 至 2027 初。
- 2. **破坏面要点**：fetch() 取代 XHR（不可回退，60s 默认超时）；**显式继承**（`:inherited` 修饰符，回退开关 `implicitInheritance: true`；动词属性从不隐式继承）；**4xx/5xx 默认会 swap**（回退 `noSwap=[204,304,"4xx","5xx"]`，新 `hx-status` 属性）；history 弃 localStorage 改 re-fetch（带 `HX-History-Restore-Request` 请求头）；OOB 顺序反转 + 仅 OOB 响应不再空主 swap；属性移除 / 换位（`hx-vars` / `hx-params` / `hx-prompt` / `hx-ext` / `hx-request` 移除，`hx-disable` → `hx-ignore` 双重换位顺序敏感）；事件全改 `htmx:phase:action` 命名（27 条映射表见发现文件）；扩展 API 重写（`defineExtension` → `registerExtension`）。新增 morph swap、`<hx-partial>`、`hx-status`、官方 `upgrade-check` CLI。
- 3. **八条模式咬合判定**：**照搬即可 5 条**——#1 单一交换区（显式 `hx-target`）、#2 `hx-push-url` + `HX-Current-URL`（v4 回退改 re-fetch 反而加固「URL 即事实来源」）、#3 服务端钳制分页（纯服务端）、#5 批量 form `hx-include` + `ids[]`（closest 语法与数组序列化不变，v4 还修了 FormData 数组 bug）、#6 MPA + View Transitions + `:target`（纯浏览器特性，v4 自带 VT 默认关闭）。**等效适配 2 条**——#4 片段 / 整页判定（`HX-Target` 格式变 `tag#id`，建议改读新头 `HX-Request-Type: partial|full` 做首要判据）与 #1 / #7 的继承面（v4 不再隐式继承，需逐元素显式 / `:inherited` / 临时 `implicitInheritance: true`）。#8 静态自托管与 htmx 无关天然照搬（官方 v4 仍明确无构建、建议生产自托管）。**无一条模式需要重设计**；新增注意点仅 `HX-History-Restore-Request` 头需按 htmx 片段请求处理。
- 4. **分发与自托管钉法**：npm `htmx.org@4.0.2`（next tag）/ GitHub release assets / jsdelivr + unpkg 三渠道**字节一致实测**（sha256 `fd25ba3fe5e44768756f23862a6daa4f928192199a121e825e882e719bc8aabd`，37,477 bytes；SRI sha384 已算好，见发现文件）；取纯 `dist/htmx.min.js`（`htmax.js` 是 core+11 扩展捆绑包，八条模式用不到）。Go 侧钉法 = dist 文件入库 + 记录 sha256 + URL 带版本 + immutable 缓存（`go:embed` 可选）。live htmx.org/docs 实测仍是 2.x 文档（v4 路由 404）——v4 文档目前只在仓库 v4 tag 内。迁移期可用 `npx htmx.org@4.0.2 upgrade-check -- ./templates`（只扫不改）。
- 5. **Go 侧协作面**：`HX-Request` / `HX-Current-URL` / `HX-Boosted` 不变；`HX-Target` 格式变 `tag#id`；请求头 `HX-Trigger` / `HX-Trigger-Name` 合并为 `HX-Source`；新增 `HX-Request-Type`；响应头全部保留（仅 `HX-Trigger-After-Swap` / `-After-Settle` 并入 `HX-Trigger`）；3xx 上响应头不处理。对 Go 模板选型**无结构性影响**；唯一需进栈决策的是 **4xx/5xx 默认 swap 的错误信封处理**（回退 `noSwap` 或用 `hx-status`）。

供 [栈决策锁定](03-stack-decisions.md) 的决策输入：htmx4 引入 = vendored `dist/htmx.min.js` + sha256 钉版；片段 / 整页判定首选 `HX-Request-Type`；交互属性按显式写法（不依赖隐式继承）；错误响应需显式处理 4xx/5xx swap 语义。

未确认项（不影响结论）：v4 文档站上线时点；npm 4.x 转 latest 确切时点；`HX-Target` 无显式 target 时是否发送（源码显示总发送）；v4 浏览器最低支持矩阵；v4.0.0 "etag support" 落点。

完整发现: tmp/research/02-htmx4-status-facts.md（209 行, 含 27 条事件映射表与全量证据来源清单）
发现分支: `research/02-htmx4-status-facts`（`.scratch/issues-laravel-go/research/02-htmx4-status-facts.md`，一次性分支，不合并、不开 PR；注：本机 22 端口拒连，经 `ssh.github.com:443` 推送）
