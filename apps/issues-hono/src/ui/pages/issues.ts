import { html } from 'hono/html'
import type { HtmlEscapedString } from 'hono/utils/html'
import { Layout, type PageUserContext } from '../layout.ts'
import { splitCsv } from '../../lib/csv.ts'
import { CLOSE_REASONS, type CloseReason } from '../../lib/schemas.ts'
import type { UserRow } from '../../services/auth.ts'
import type { ProjectRow } from '../../services/projects.ts'
import { canEditIssue } from '../../services/issues.ts'
import type { IssueDetail, IssueFilters, IssueSummaryDetail, SortField, SortOrder } from '../../services/issues.ts'
import type { CommentDetail } from '../../services/comments.ts'
import type { SavedViewRow } from '../../services/saved-views.ts'

/**
 * Issue 列表页 / 详情页 / 创建表单（roadmap M3 UI, M5 增 Saved View 区块）。
 * 列表遵循 docs/architecture.md §6 八条模式：单一交换区 #issue-region、
 * URL 唯一事实来源（hx-push-url）、服务端钳制分页、批量工具栏同 form;
 * region 目标一律 hx-swap="outerHTML"（响应含 region 根元素, 同评论区 M4 先例）。
 */

export const PRIORITIES = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'] as const

export interface ListQuery {
  project?: string
  state?: 'OPEN' | 'CLOSED'
  /** 关闭原因精确匹配（合同 §4; Dashboard 统计卡片逐卡跳转入口） */
  closeReason?: CloseReason
  assignee?: string
  priority?: string
  /** 逗号分隔标签 / 'none'（合同 §4; M6 起 UI 一等参数） */
  labels?: string
  noOpenBlockers?: boolean
  sort: SortField
  order: SortOrder
  page: number
  perPage: number
}

export interface ListData extends PageUserContext {
  items: IssueDetail[]
  total: number
  query: ListQuery
  projects: ProjectRow[]
  savedViews: SavedViewRow[]
  notice?: string
  error?: string
}

/** 整页骨架；region 部分单独可换（§6 模式 4：片段 vs 整页由请求头判定） */
export function issuesPage(data: ListData): HtmlEscapedString | Promise<HtmlEscapedString> {
  return Layout({
    title: 'Issues',
    user: data.user,
    unreadCount: data.unreadCount,
    children: html`<main class="page">
      <div class="issue-header">
        <h1>Issues</h1>
        ${data.user.role === 'VIEWER' ? '' : html`<a class="button" href="/issues/new">新建 Issue</a>`}
      </div>
      ${issueRegion(data)}
    </main>`,
  })
}

/** 单一交换区（§6 模式 1）：筛选 / 排序 / 分页 / 视图切换 / 批量结果只换这里 */
export function issueRegion(data: ListData): HtmlEscapedString | Promise<HtmlEscapedString> {
  const { query } = data
  const canBatch = data.user.role !== 'VIEWER'
  return html`<div id="issue-region">
    <nav class="presets" aria-label="预设视图">
      ${[
        { label: '全部', href: '/issues' },
        { label: 'My Issues', href: '/issues?assignee=me' },
        { label: 'Open Issues', href: '/issues?state=open' },
        { label: 'Closed Issues', href: '/issues?state=closed' },
      ].map(
        (preset) => html`<a
          href="${preset.href}"
          hx-get="${preset.href}"
          hx-target="#issue-region"
          hx-swap="outerHTML"
          hx-push-url="true"
          >${preset.label}</a
        >`,
      )}
    </nav>
    ${savedViewsBlock(data)}
    ${data.notice ? html`<p class="notice" role="status">${data.notice}</p>` : ''}
    ${data.error ? html`<p class="alert" role="alert">${data.error}</p>` : ''}
    <div class="filters" data-filter-group>
      ${filterSelect('project', '项目', [
        { value: '', label: '全部项目' },
        ...data.projects.map((project) => ({ value: project.id, label: project.name })),
      ], query.project)}
      ${filterSelect('state', '状态', [
        { value: '', label: '全部' },
        { value: 'open', label: 'Open' },
        { value: 'closed', label: 'Closed' },
      ], query.state === 'OPEN' ? 'open' : query.state === 'CLOSED' ? 'closed' : '')}
      ${filterSelect('closeReason', '关闭原因', [
        { value: '', label: '全部' },
        ...CLOSE_REASONS.map((reason) => ({ value: reason, label: reason })),
      ], query.closeReason)}
      ${filterSelect('assignee', '负责人', [
        { value: '', label: '全部' },
        { value: 'me', label: '指派给我' },
        { value: 'none', label: '无人负责' },
      ], query.assignee)}
      ${filterSelect('priority', '优先级', [
        { value: '', label: '全部' },
        ...PRIORITIES.map((priority) => ({ value: priority, label: priority })),
      ], query.priority)}
      ${filterSelect('no_open_blockers', '阻塞', [
        { value: '', label: '全部' },
        { value: 'true', label: '无 open blocker' },
      ], query.noOpenBlockers ? 'true' : '')}
      <label class="filter">
        <span>标签</span>
        <input
          name="labels"
          data-filter
          value="${query.labels ?? ''}"
          placeholder="逗号分隔 / none"
          hx-get="/issues"
          hx-include="[data-filter]"
          hx-target="#issue-region"
          hx-swap="outerHTML"
          hx-push-url="true"
          hx-trigger="change, keyup changed delay:500ms"
        >
      </label>
    </div>
    <form id="batch-form">
      ${canBatch ? batchToolbar(data.user) : ''}
      <table class="table">
        <thead>
          <tr>
            ${canBatch ? html`<th></th>` : ''}
            <th>${sortLink('number', '#', query)}</th>
            <th>标题</th>
            <th>状态</th>
            <th>${sortLink('priority', '优先级', query)}</th>
            <th>负责人</th>
            <th>项目</th>
            <th>${sortLink('updated_at', '更新时间', query)}</th>
          </tr>
        </thead>
        <tbody>
          ${issueRows(data.items, canBatch)}
          ${data.items.length === 0 ? html`<tr><td colspan="${canBatch ? 8 : 7}">暂无 Issue</td></tr>` : ''}
        </tbody>
      </table>
    </form>
    <div class="pagination">
      <span>共 ${data.total} 条 · 第 ${query.page} 页</span>
      ${query.page > 1
        ? pageLink(query, query.page - 1, '上一页')
        : html`<span class="pagination-disabled">上一页</span>`}
      ${query.page * query.perPage < data.total
        ? pageLink(query, query.page + 1, '下一页')
        : html`<span class="pagination-disabled">下一页</span>`}
    </div>
  </div>`
}

/**
 * Saved View 区块（§6 模式 7）：使用 = preset 同机制 + 预填查询参数;
 * 保存 = 表单携带当前筛选, 删除 = 同 region 交换。
 */
function savedViewsBlock(data: ListData): HtmlEscapedString | Promise<HtmlEscapedString> {
  return html`<div class="saved-views">
    ${data.savedViews.map((view) => html`<span class="saved-view">
      <a href="${savedViewHref(view)}"
        hx-get="${savedViewHref(view)}"
        hx-target="#issue-region"
        hx-swap="outerHTML"
        hx-push-url="true"
        >${view.name}</a
      >
      <button
        class="button"
        data-variant="outline"
        type="button"
        hx-post="/saved-views/${view.id}/delete"
        hx-target="#issue-region"
        hx-swap="outerHTML"
        aria-label="删除视图 ${view.name}"
      >删</button>
    </span>`)}
    <form class="inline-form" hx-post="/saved-views" hx-target="#issue-region" hx-swap="outerHTML">
      <input class="input" data-size="sm" name="name" placeholder="保存当前视图为…" aria-label="视图名称" required>
      ${hiddenQueryInputs(data.query)}
      <button class="button" data-variant="outline" type="submit">保存视图</button>
    </form>
  </div>`
}

/** 视图链接：query 对象 → /issues 查询串（缺省键不携带） */
function savedViewHref(view: SavedViewRow): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(view.query as Record<string, unknown>)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  }
  const serialized = params.toString()
  return `/issues${serialized ? `?${serialized}` : ''}`
}

/** 当前筛选 → 隐藏域（与 buildQueryUrl 同一序列化口径; 分页不入视图——QUERY_KEYS 无 page） */
function hiddenQueryInputs(query: ListQuery): HtmlEscapedString | Promise<HtmlEscapedString> {
  const params = new URLSearchParams(serializeQuery(query, { page: undefined }))
  return html`${[...params.entries()].map(
    ([name, value]) => html`<input type="hidden" name="${name}" value="${value}">`,
  )}`
}

/** 筛选控件：change 即整组查询（URL 为唯一事实来源, §6 模式 2） */
function filterSelect(
  name: string,
  label: string,
  options: Array<{ value: string; label: string }>,
  current?: string,
): HtmlEscapedString | Promise<HtmlEscapedString> {
  return html`<label class="filter">
    <span>${label}</span>
    <select name="${name}" data-filter hx-get="/issues" hx-include="[data-filter]" hx-target="#issue-region" hx-swap="outerHTML" hx-push-url="true">
      ${options.map(
        (option) =>
          option.value === current
            ? html`<option value="${option.value}" selected>${option.label}</option>`
            : html`<option value="${option.value}">${option.label}</option>`,
      )}
    </select>
  </label>`
}

/** 排序列头：服务端拼装完整查询串（保留当前筛选） */
function sortLink(field: SortField, label: string, query: ListQuery): HtmlEscapedString | Promise<HtmlEscapedString> {
  const nextOrder: SortOrder = query.sort === field && query.order === 'asc' ? 'desc' : 'asc'
  const href = buildQueryUrl(query, { sort: field, order: nextOrder })
  const indicator = query.sort === field ? (query.order === 'asc' ? ' ↑' : ' ↓') : ''
  return html`<a href="${href}" hx-get="${href}" hx-target="#issue-region" hx-swap="outerHTML" hx-push-url="true">${label}${indicator}</a>`
}

function pageLink(query: ListQuery, page: number, label: string): HtmlEscapedString | Promise<HtmlEscapedString> {
  const href = buildQueryUrl(query, { page: String(page) })
  return html`<a href="${href}" hx-get="${href}" hx-target="#issue-region" hx-swap="outerHTML" hx-push-url="true">${label}</a>`
}

/** 「缺省键不输出」的唯一序列化口径（排序 / 分页链接与 saved-view 隐藏域共用, 勿另维护键表） */
function serializeQuery(query: ListQuery, overrides: Record<string, string | undefined> = {}): string {
  const params = new URLSearchParams()
  const merged: Record<string, string | undefined> = {
    project: query.project,
    state: query.state === 'OPEN' ? 'open' : query.state === 'CLOSED' ? 'closed' : undefined,
    closeReason: query.closeReason,
    assignee: query.assignee,
    priority: query.priority,
    labels: query.labels,
    no_open_blockers: query.noOpenBlockers ? 'true' : undefined,
    sort: query.sort === 'number' ? undefined : query.sort,
    order: query.order === 'asc' && query.sort === 'number' ? undefined : query.order,
    page: query.page > 1 ? String(query.page) : undefined,
    ...overrides,
  }
  for (const [key, value] of Object.entries(merged)) {
    if (value !== undefined && value !== '') params.set(key, value)
  }
  return params.toString()
}

export function buildQueryUrl(query: ListQuery, overrides: Record<string, string | undefined>): string {
  const serialized = serializeQuery(query, overrides)
  return `/issues${serialized ? `?${serialized}` : ''}`
}

function issueRows(items: IssueDetail[], canBatch: boolean): HtmlEscapedString | Promise<HtmlEscapedString> {
  return html`${items.map(
    (entry) => html`<tr>
      ${canBatch ? html`<td><input type="checkbox" name="ids" value="${entry.issue.number}"></td>` : ''}
      <td><a href="/issues/${entry.issue.number}">#${entry.issue.number}</a></td>
      <td><a href="/issues/${entry.issue.number}">${entry.issue.title}</a>
        ${entry.labels.length > 0 ? html`<span class="hint">${entry.labels.join(' · ')}</span>` : ''}</td>
      <td>${entry.issue.state === 'OPEN'
        ? html`<span class="badge" data-tone="primary">OPEN</span>`
        : html`<span class="badge" data-tone="muted">CLOSED</span>`}</td>
      <td>${entry.issue.priority}</td>
      <td>${entry.assignee ? entry.assignee.name : '—'}</td>
      <td>${entry.project.key}</td>
      <td>${entry.issue.updatedAt}</td>
    </tr>`,
  )}`
}

/** 列表批量区（§6 模式 5）：工具栏与表格同处一个 form, 按钮 hx-include 序列化 ids;
 * target 必须显式指回 region（缺省 target 是按钮自身, 服务端 isRegionRequest 判否会整页 redirect） */
export function batchToolbar(user: UserRow): HtmlEscapedString | Promise<HtmlEscapedString> {
  if (user.role === 'VIEWER') return html``
  const batchButton = (action: string, label: string) =>
    html`<button
      class="button"
      data-variant="outline"
      type="button"
      hx-post="/issues/batch"
      hx-include="closest form"
      hx-target="#issue-region"
      hx-swap="outerHTML"
      hx-vals='{"action":"${action}"}'
    >
      ${label}
    </button>`
  return html`<div class="issue-toolbar">
    ${batchButton('close', '关闭所选')}
    ${batchButton('reopen', '重开所选')}
    ${batchButton('assign-me', '指派给我')}
    ${batchButton('unassign', '解除指派')}
  </div>`
}

// ---------- 详情页 ----------

export interface DetailData extends PageUserContext {
  detail: IssueDetail
  members: UserRow[]
  comments: CommentDetail[]
  /** 阻塞边 / 子票（M6: 详情展示与编辑） */
  blockers: IssueSummaryDetail[]
  children: IssueSummaryDetail[]
  error?: string
  notice?: string
}

export function issueDetailPage(data: DetailData): HtmlEscapedString | Promise<HtmlEscapedString> {
  const { user, detail } = data
  const { issue, project, assignee, createdBy } = detail
  const isAdmin = user.role === 'ADMIN'
  const isViewer = user.role === 'VIEWER'
  const isAssignee = assignee?.id === user.id
  const open = issue.state === 'OPEN'
  /** 标签 / 阻塞边 / 子票 / 标题描述编辑权 = 编辑该 Issue（创建者或 ADMIN, VIEWER 只读）,
   * 与 service 层共用单一判定（canEditIssue） */
  const canEditRelations = canEditIssue(user, issue)
  return Layout({
    title: `#${issue.number} ${issue.title}`,
    user,
    unreadCount: data.unreadCount,
    children: html`<main class="page">
      <p><a href="/issues">← Issues</a></p>
      <div class="issue-header">
        <h1>#${issue.number} ${issue.title}</h1>
        ${open ? html`<span class="badge" data-tone="primary">OPEN</span>` : html`<span class="badge" data-tone="muted">CLOSED${issue.closeReason ? ` · ${issue.closeReason}` : ''}</span>`}
      </div>
      ${data.error ? html`<p class="alert" role="alert">${data.error}</p>` : ''}
      ${data.notice ? html`<p class="notice" role="status">${data.notice}</p>` : ''}
      <section class="card">
        <dl class="meta">
          <dt>项目</dt><dd><a href="/projects/${project.id}">${project.name}（${project.key}）</a></dd>
          <dt>优先级</dt><dd>${issue.priority}</dd>
          <dt>负责人</dt><dd>${assignee ? assignee.name : '—'}</dd>
          <dt>创建者</dt><dd>${createdBy.name}</dd>
          <dt>创建时间</dt><dd>${issue.createdAt}</dd>
          <dt>更新时间</dt><dd>${issue.updatedAt}</dd>
          <dt>父票</dt><dd>${detail.parentNumber ? html`<a href="/issues/${detail.parentNumber}">#${detail.parentNumber}</a>` : '—'}</dd>
          <dt>Open Blockers</dt><dd>${detail.openBlockers ?? 0}</dd>
        </dl>
      </section>
      <section class="card">
        <h2>描述</h2>
        <pre class="issue-body">${issue.body || '（无描述）'}</pre>
      </section>
      <section class="card">
        <h2>标签</h2>
        ${detail.labels.length === 0 && !canEditRelations ? html`<p class="hint">无标签。</p>` : ''}
        ${detail.labels.length > 0
          ? html`<p>${detail.labels.map((label) => html`<span class="badge">${label}</span> `)}</p>`
          : ''}
        ${canEditRelations
          ? html`<form class="inline-form" method="post" action="/issues/${issue.number}/labels">
              <label class="check">标签（逗号分隔, 保存即整体替换）
                <input name="labels" value="${detail.labels.join(', ')}" placeholder="如 bug, ui">
              </label>
              <button class="button" data-variant="outline" type="submit">保存标签</button>
            </form>`
          : ''}
      </section>
      <section class="card">
        <h2>阻塞边（被哪些 Issue 阻塞）</h2>
        ${data.blockers.length === 0 ? html`<p class="hint">无阻塞。</p>` : ''}
        <ul class="stack">
          ${data.blockers.map(
            (blocker) => html`<li>
              <a href="/issues/${blocker.issue.number}">#${blocker.issue.number} ${blocker.issue.title}</a>
              <span class="badge" data-tone="${blocker.issue.state === 'OPEN' ? 'primary' : 'muted'}">${blocker.issue.state}</span>
              ${canEditRelations
                ? html`<form class="inline-form" method="post" action="/issues/${issue.number}/blocked-by/${blocker.issue.number}/remove">
                    <button class="button" data-variant="outline" type="submit">移除</button>
                  </form>`
                : ''}
            </li>`,
          )}
        </ul>
        ${canEditRelations
          ? html`<form class="inline-form" method="post" action="/issues/${issue.number}/blocked-by">
              <label class="check">添加阻塞边（blocker 编号）
                <input name="blocker" type="number" min="1" required placeholder="如 42">
              </label>
              <button class="button" data-variant="outline" type="submit">添加</button>
            </form>`
          : ''}
      </section>
      <section class="card">
        <h2>子票（挂载顺序）</h2>
        ${data.children.length === 0 ? html`<p class="hint">无子票。</p>` : ''}
        <ol class="stack">
          ${data.children.map(
            (child) => html`<li>
              <a href="/issues/${child.issue.number}">#${child.issue.number} ${child.issue.title}</a>
              <span class="badge" data-tone="${child.issue.state === 'OPEN' ? 'primary' : 'muted'}">${child.issue.state}</span>
              ${canEditRelations
                ? html`<form class="inline-form" method="post" action="/issues/${issue.number}/sub-issues/${child.issue.number}/remove">
                    <button class="button" data-variant="outline" type="submit">移除</button>
                  </form>`
                : ''}
            </li>`,
          )}
        </ol>
        ${canEditRelations
          ? html`<form class="inline-form" method="post" action="/issues/${issue.number}/sub-issues">
              <label class="check">挂载子票（Issue 编号）
                <input name="child" type="number" min="1" required placeholder="如 43">
              </label>
              <button class="button" data-variant="outline" type="submit">挂载</button>
            </form>`
          : ''}
      </section>
      <section class="card" id="comments">
        <h2>评论</h2>
        ${commentsRegion({ detail, user, comments: data.comments })}
      </section>
      ${isViewer ? '' : html`<section class="card stack">
        <h2>操作</h2>
        ${isAdmin || isAssignee
          ? html`${!open && issue.state === 'CLOSED'
          ? html`<form method="post" action="/issues/${issue.number}/state">
              <input type="hidden" name="state" value="OPEN">
              <button class="button" type="submit">重开</button>
            </form>`
          : open
            ? html`<form method="post" action="/issues/${issue.number}/state" class="inline-form">
                <label class="check">关闭原因
                  <select name="closeReason">
                    ${CLOSE_REASONS.map((reason) => html`<option value="${reason}">${reason}</option>`)}
                  </select>
                </label>
                <input type="hidden" name="state" value="CLOSED">
                <button class="button" data-variant="danger" type="submit">关闭</button>
              </form>`
            : ''}`
          : ''}
        <form method="post" action="/issues/${issue.number}/assign" class="inline-form">
          ${assignee
            ? html`<input type="hidden" name="assignee" value="">
                <button class="button" data-variant="outline" type="submit">解除指派</button>`
            : html`
                <label class="check">指派给
                  <select name="assignee">
                    <option value="me">我（认领）</option>
                    ${data.members.map((mem) => html`<option value="${mem.id}">${mem.name}</option>`)}
                  </select>
                </label>
                <button class="button" type="submit">指派</button>`}
        </form>
        <form method="post" action="/issues/${issue.number}/priority" class="inline-form">
          <label class="check">优先级
            <select name="priority">
              ${PRIORITIES.map((priority) =>
                issue.priority === priority
                  ? html`<option value="${priority}" selected>${priority}</option>`
                  : html`<option value="${priority}">${priority}</option>`,
              )}
            </select>
          </label>
          <button class="button" type="submit">保存</button>
        </form>
        ${canEditRelations
          ? html`<form method="post" action="/issues/${issue.number}/edit" class="stack">
              <div class="field">
                <label for="edit-title">标题</label>
                <input id="edit-title" name="title" value="${issue.title}" required>
              </div>
              <div class="field">
                <label for="edit-body">描述</label>
                <textarea id="edit-body" name="body" rows="5">${issue.body}</textarea>
              </div>
              <button class="button" type="submit">保存标题与描述</button>
            </form>`
          : ''}
        ${isAdmin
          ? html`<form method="post" action="/issues/${issue.number}/delete">
              <button class="button" data-variant="danger" type="submit">删除 Issue（ADMIN）</button>
            </form>`
          : ''}
      </section>`}
    </main>`,
  })
}

// ---------- 评论区（roadmap M4：hx-post 追加 + 评论锚点; §6 模式 6 的锚点即此） ----------

export interface CommentsRegionData {
  detail: IssueDetail
  user: UserRow
  comments: CommentDetail[]
  error?: string
}

/** 评论区独立片段, 追加 / 删除后整体换入（hx-target="#comments-region"） */
export function commentsRegion(props: CommentsRegionData): HtmlEscapedString | Promise<HtmlEscapedString> {
  const { issue } = props.detail
  return html`<div id="comments-region">
    ${props.error ? html`<p class="alert" role="alert">${props.error}</p>` : ''}
    <ol class="comments">
      ${props.comments.length === 0 ? html`<li class="comment-empty">暂无评论</li>` : ''}
      ${props.comments.map((entry) => html`<li class="comment" id="comment-${entry.comment.id}">
        <header>
          <strong>${entry.author.name}</strong>
          <time>${entry.comment.createdAt}</time>
          ${canDeleteComment(props.user, entry)
            ? html`<button
                class="button"
                data-variant="outline"
                type="button"
                hx-delete="/issues/${issue.number}/comments/${entry.comment.id}"
                hx-target="#comments-region"
                hx-swap="outerHTML"
              >
                删除
              </button>`
            : ''}
        </header>
        <p class="comment-content">${entry.comment.content}</p>
      </li>`)}
    </ol>
    ${props.user.role === 'VIEWER'
      ? ''
      : html`<form class="stack" hx-post="/issues/${issue.number}/comments" hx-target="#comments-region" hx-swap="outerHTML">
          <div class="field">
            <label for="comment-content">发表评论</label>
            <textarea id="comment-content" name="content" rows="3" required></textarea>
          </div>
          <button class="button" type="submit">评论</button>
        </form>`}
  </div>`
}

/** 删除评论权限（requirements「评论」）：ADMIN 任意, MEMBER 自己, VIEWER 禁止 */
function canDeleteComment(user: UserRow, entry: CommentDetail): boolean {
  if (user.role === 'ADMIN') return true
  if (user.role === 'MEMBER') return entry.comment.authorId === user.id
  return false
}

// ---------- 创建表单 ----------

export interface NewIssueData extends PageUserContext {
  projects: ProjectRow[]
  selectedProject: ProjectRow | null
  members: UserRow[]
  values?: { title?: string; body?: string; priority?: string }
  error?: string
}

export function newIssuePage(data: NewIssueData): HtmlEscapedString | Promise<HtmlEscapedString> {
  const preselected = data.selectedProject
  return Layout({
    title: '新建 Issue',
    user: data.user,
    unreadCount: data.unreadCount,
    children: html`<main class="page">
      <p><a href="/issues">← Issues</a></p>
      <section class="card">
        <h1>新建 Issue</h1>
        ${data.error ? html`<p class="alert" role="alert">${data.error}</p>` : ''}
        <form class="stack" method="post" action="/issues">
          <div class="field">
            <label for="issue-project">项目</label>
            <select id="issue-project" name="project">
              ${data.projects.map((project) =>
                preselected?.id === project.id
                  ? html`<option value="${project.id}" selected>${project.name}（${project.key}）</option>`
                  : html`<option value="${project.id}">${project.name}（${project.key}）</option>`,
              )}
            </select>
          </div>
          <div class="field">
            <label for="issue-title">标题</label>
            <input id="issue-title" name="title" value="${data.values?.title ?? ''}" required>
          </div>
          <div class="field">
            <label for="issue-body">描述（markdown 原文, 服务端不解析）</label>
            <textarea id="issue-body" name="body" rows="6">${data.values?.body ?? ''}</textarea>
          </div>
          <div class="field">
            <label for="issue-priority">优先级（缺省 MEDIUM）</label>
            <select id="issue-priority" name="priority">
              ${PRIORITIES.map((priority) =>
                (data.values?.priority ?? 'MEDIUM') === priority
                  ? html`<option value="${priority}" selected>${priority}</option>`
                  : html`<option value="${priority}">${priority}</option>`,
              )}
            </select>
          </div>
          ${preselected
            ? html`<div class="field">
                <label for="issue-assignee">负责人（可选, 须为该项目成员）</label>
                <select id="issue-assignee" name="assignee">
                  <option value="">不指派</option>
                  <option value="me">我</option>
                  ${data.members.map((mem) => html`<option value="${mem.id}">${mem.name}</option>`)}
                </select>
              </div>`
            : html`<p class="hint">从项目详情进入可预选项目并指派成员; 也可创建后在详情页指派。</p>`}
          <button class="button" type="submit">创建</button>
        </form>
      </section>
    </main>`,
  })
}

/** 服务端解析后的列表筛选（供路由构造 service 入参） */
export function filtersFromQuery(query: ListQuery, currentUserId: string): IssueFilters {
  const filters: IssueFilters = {}
  if (query.project) filters.projectId = query.project
  if (query.state) filters.state = query.state
  if (query.closeReason) filters.closeReason = query.closeReason
  if (query.assignee === 'me') filters.assignee = currentUserId
  else if (query.assignee) filters.assignee = query.assignee
  if (query.priority) filters.priority = query.priority as IssueFilters['priority']
  if (query.labels === 'none') filters.labels = 'none'
  else if (query.labels) {
    const labels = splitCsv(query.labels)
    if (labels.length > 0) filters.labels = labels
  }
  if (query.noOpenBlockers) filters.noOpenBlockers = true
  return filters
}
