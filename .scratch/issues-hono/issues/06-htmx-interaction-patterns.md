# htmx 交互模式与页面骨架

Type: prototype
Status: resolved

## Question

用最小可抛弃原型回答：零构建（tagged templates + 原生 CSS + htmx）下，本系统的 UI 交互模式怎么组织才对？

- 列表页的筛选 / 排序 / 分页如何用 htmx 局部替换（target 什么、swap 什么）？
- 批量操作（勾选行 + 批量状态 / 指派）的 htmx 模式（表单序列化、hx-include）？
- 布局骨架：布局模板、Preset / Saved View 切换、Dashboard 的组织方式。
- 通知（@提及）与评论锚点跳转的处理。

产出：粗糙但可跑的原型（放 `tmp/`，不进 apps/issues-hono），结论写回本票供 architecture.md 引用。

## Answer

原型已建成并经用户实测（`tmp/htmx-proto/`，运行 `node main.ts` → :5175；捕获分支 `research/06-htmx-proto`）。用户实测结论：Q1 局部替换不整页刷新 ✓、Q3 视图切换符合 ✓、Q4 通知锚点跳转 + `:target` 高亮正确 ✓；Q2 批量抓出一个真 bug（翻页后批量丢分页），已修复并由 curl 复现场景验证。

**架构结论（供 architecture.md 引用）**：

1. **单一交换区**：列表页所有动态（筛选 / 排序 / 分页 / 视图切换 / 批量结果）只替换 `#issue-region` 一个片段——target 永远不变，心智成本最低。
2. **URL 是视图状态的唯一事实来源**：每个触发片段交换的元素（视图链接 / 排序表头 / 分页 / 筛选 select）都 `hx-push-url="true"`；批量 POST 从 `HX-Current-URL` 请求头恢复完整查询状态。用户抓到的丢分页 bug 即此规则的违规实例。
3. **服务端钳制分页**：变更使总页数缩小时（如批量关闭导致 view=open 从 6 条变 5 条），旧 `page` 会落空页——服务端 `page = min(max(1, page), pages)`，不信任客户端页码（curl 验证出「第 2/1 页」空页后修复）。
4. **片段 vs 整页由请求头判定**：`HX-Request: true` + `HX-Target` 决定返回片段还是整页，URL 保持干净（无 partial 参数）。
5. **批量操作形态**：工具栏（action select + 按钮）与表格同处 `<form id="batch-form">`，按钮 `hx-include="closest form"` 序列化 `ids[]` + `action`；服务端返回整块 region（toast 提示 + 行更新）；勾选行高亮用纯 CSS `tr:has(input:checked)`。样式（用户输入）：工具栏渲染为表头延续条、操作靠右。
6. **评论与锚点**：评论表单 `hx-post → #comments beforeend` + `hx-on::after-request` 复位；锚点跳转（通知 → `#c-<id>`）走普通 MPA 导航 + CSS `@view-transition` 平滑 + `:target` 高亮 + `scroll-margin-top`——htmx 不介入。
7. **零构建全链路成立**：hono/html tagged templates + readFileSync 自托管 htmx/CSS + Node 直跑 `.ts`，无任何构建步骤；CSS 按 `reference/css.md` 分层（@layer + tokens + light-dark + :has + View Transitions），改样式刷新即生效。
8. **Saved View 衍生**：Preset 视图 = 一组链接同 target 交换；Saved View 未来 = 同机制 + 预填查询参数，无新模式。

边界说明：mcp 浏览器工具未共享到页面，验证靠用户本机实测 + curl 场景复现，两者结论一致。
