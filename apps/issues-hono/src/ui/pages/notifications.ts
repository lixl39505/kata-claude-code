import { html } from 'hono/html'
import type { HtmlEscapedString } from 'hono/utils/html'
import { Layout } from '../layout.ts'
import type { UserRow } from '../../services/auth.ts'
import type { NotificationRow } from '../../services/notifications.ts'

/**
 * 通知页（roadmap M5）：仅自己的通知, 时间倒序; MPA + 评论锚点跳转
 * （§6 模式 6：普通导航 + @view-transition + :target, htmx 不介入）。
 */
export function notificationsPage(props: {
  user: UserRow
  items: NotificationRow[]
  total: number
  unreadCount: number
  page: number
  perPage: number
  error?: string
}): HtmlEscapedString | Promise<HtmlEscapedString> {
  const pages = Math.max(1, Math.ceil(props.total / props.perPage))
  const pageLink = (page: number, label: string) =>
    page >= 1 && page <= pages
      ? html`<a href="/notifications?page=${page}">${label}</a>`
      : html`<span class="pagination-disabled">${label}</span>`
  return Layout({
    title: '通知',
    user: props.user,
    unreadCount: props.unreadCount,
    children: html`<main class="page">
      <div class="issue-header">
        <h1>通知</h1>
        ${props.unreadCount > 0
          ? html`<form method="post" action="/notifications/read-all">
              <button class="button" data-variant="outline" type="submit">全部标为已读（${props.unreadCount}）</button>
            </form>`
          : ''}
      </div>
      ${props.error ? html`<p class="alert" role="alert">${props.error}</p>` : ''}
      <table class="table">
        <thead>
          <tr><th>状态</th><th>类型</th><th>Issue</th><th>时间</th><th></th></tr>
        </thead>
        <tbody>
          ${props.items.length === 0 ? html`<tr><td colspan="5">暂无通知</td></tr>` : ''}
          ${props.items.map((notification) => html`<tr>
            <td>${notification.read
              ? html`<span class="badge" data-tone="muted">已读</span>`
              : html`<span class="badge" data-tone="primary">未读</span>`}</td>
            <td>${notification.type === 'MENTION' ? '评论提及' : '指派变更'}</td>
            <td><a href="${notificationHref(notification)}">#${notification.issueNumber}</a></td>
            <td>${notification.createdAt}</td>
            <td>${notification.read
              ? ''
              : html`<form method="post" action="/notifications/${notification.id}/read">
                  <button class="button" data-variant="outline" type="submit">标为已读</button>
                </form>`}</td>
          </tr>`)}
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

/** MENTION → 评论锚点; ASSIGNEE_CHANGED → Issue 详情; 目标无权限 / 不存在按详情页统一兜底 */
function notificationHref(notification: NotificationRow): string {
  return notification.commentId
    ? `/issues/${notification.issueNumber}#comment-${notification.commentId}`
    : `/issues/${notification.issueNumber}`
}
