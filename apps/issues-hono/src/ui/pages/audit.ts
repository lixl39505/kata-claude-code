import { html } from 'hono/html'
import type { HtmlEscapedString } from 'hono/utils/html'
import { Layout } from '../layout.ts'
import type { UserRow } from '../../services/auth.ts'
import type { AuditEntryDetail } from '../../services/audit.ts'

/** 审计日志页（roadmap M4）：ADMIN 与 VIEWER 可读, 稳定序时间倒序 */
export function auditLogsPage(props: {
  user: UserRow
  items: AuditEntryDetail[]
  total: number
  page: number
  perPage: number
  unreadCount?: number
  error?: string
}): HtmlEscapedString | Promise<HtmlEscapedString> {
  const pages = Math.max(1, Math.ceil(props.total / props.perPage))
  const pageLink = (page: number, label: string) =>
    page >= 1 && page <= pages ? html`<a href="/audit-logs?page=${page}">${label}</a>` : html`<span class="pagination-disabled">${label}</span>`
  return Layout({
    title: '审计日志',
    user: props.user,
    unreadCount: props.unreadCount,
    children: html`<main class="page">
      <h1>审计日志</h1>
      ${props.error ? html`<p class="alert" role="alert">${props.error}</p>` : ''}
      <table class="table">
        <thead>
          <tr><th>时间</th><th>操作</th><th>操作者</th><th>目标</th><th>详情</th></tr>
        </thead>
        <tbody>
          ${props.items.length === 0 ? html`<tr><td colspan="5">暂无记录</td></tr>` : ''}
          ${props.items.map(
            (entry) => html`<tr>
              <td>${entry.createdAt}</td>
              <td>${entry.action}</td>
              <td>${entry.actor.name}</td>
              <td>${entry.targetType ? html`${entry.targetType}#${entry.targetId}` : '—'}</td>
              <td>${entry.details !== null && entry.details !== undefined ? html`<code>${JSON.stringify(entry.details)}</code>` : '—'}</td>
            </tr>`,
          )}
        </tbody>
      </table>
      <div class="pagination">
        <span>共 ${props.total} 条 · 第 ${props.page} / ${pages} 页</span>
        ${pageLink(props.page - 1, '上一页')}
        ${pageLink(props.page + 1, '下一页')}
      </div>
    </main>`,
  })
}
