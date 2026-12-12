import { html } from 'hono/html'
import { Layout } from '../layout.ts'
import type { UserRow } from '../../services/auth.ts'
import type { ProjectRow } from '../../services/projects.ts'
import type { IssueDetail } from '../../services/issues.ts'
import type { NotificationRow } from '../../services/notifications.ts'
import type { ApiTokenRow } from '../../services/api-tokens.ts'

/** Profile（requirements「Profile」）：基本信息 / 我的项目 / 分配给我的 / @ 我的评论 / 密码 / API Token */
export interface ProfileData {
  user: UserRow
  unreadCount?: number
  error?: string
  notice?: string
  myProjects: ProjectRow[]
  assignedIssues: IssueDetail[]
  mentions: NotificationRow[]
  tokens: ApiTokenRow[]
  /** 创建 Token 后仅本次响应展示的明文（明文仅展示一次） */
  tokenPlaintext?: string
}

export function profilePage(props: ProfileData) {
  return Layout({
    title: 'Profile',
    user: props.user,
    unreadCount: props.unreadCount,
    children: html`<main class="page">
      <h1>Profile</h1>
      ${props.error ? html`<p class="alert" role="alert">${props.error}</p>` : ''}
      ${props.notice ? html`<p class="notice" role="status">${props.notice}</p>` : ''}
      ${props.tokenPlaintext
        ? html`<div class="card">
            <p class="notice" role="status">Token 已创建。明文仅此一次展示，请立即保存：</p>
            <pre class="issue-body"><code>${props.tokenPlaintext}</code></pre>
          </div>`
        : ''}
      <section class="card">
        <h2>基本信息</h2>
        <dl class="meta">
          <dt>Name</dt><dd>${props.user.name}</dd>
          <dt>登录名 / Email</dt><dd>${props.user.email}</dd>
          <dt>Role</dt><dd>${props.user.role}</dd>
        </dl>
      </section>
      <section class="card">
        <h2>我的项目</h2>
        ${props.myProjects.length === 0
          ? html`<p class="hint">尚未加入任何项目。</p>`
          : html`<ul class="stack">
              ${props.myProjects.map(
                (project) => html`<li>
                  <a href="/projects/${project.id}">${project.name}（${project.key}）</a>
                  ${project.archived ? html`<span class="badge" data-tone="muted">已归档</span>` : ''}
                </li>`,
              )}
            </ul>`}
      </section>
      <section class="card">
        <h2>分配给我的 Issues</h2>
        ${props.assignedIssues.length === 0
          ? html`<p class="hint">暂无分配给你的 Issue。</p>`
          : html`<ul class="stack">
              ${props.assignedIssues.map(
                (entry) => html`<li>
                  <a href="/issues/${entry.issue.number}">#${entry.issue.number} ${entry.issue.title}</a>
                  <span class="badge" data-tone="${entry.issue.state === 'OPEN' ? 'primary' : 'muted'}">${entry.issue.state}</span>
                </li>`,
              )}
            </ul>`}
        <p><a href="/issues?assignee=me">查看完整列表 →</a></p>
      </section>
      <section class="card">
        <h2>@ 我的评论</h2>
        ${props.mentions.length === 0
          ? html`<p class="hint">暂无提及。</p>`
          : html`<ul class="stack">
              ${props.mentions.map(
                (row) => html`<li>
                  <a href="/issues/${row.issueNumber}${row.commentId !== null ? `#comment-${row.commentId}` : ''}"
                    >#${row.issueNumber} 的评论${row.commentId !== null ? '锚点' : ''}</a
                  >
                  <span class="badge" data-tone="${row.read ? 'muted' : 'primary'}">${row.read ? '已读' : '未读'}</span>
                  <time>${row.createdAt}</time>
                </li>`,
              )}
            </ul>`}
        <p><a href="/notifications">全部通知 →</a></p>
      </section>
      <section class="card">
        <h2>API Token</h2>
        <p class="hint">Token 明文仅在创建时展示一次，此后不可查询；撤销立即失效。经 Token 执行的操作照常入审计。</p>
        <form class="inline-form" method="post" action="/profile/tokens">
          <label class="check">名称
            <input name="name" placeholder="可选, 如 ci">
          </label>
          <button class="button" type="submit">创建 Token</button>
        </form>
        ${props.tokens.length === 0
          ? html`<p class="hint">尚无 Token。</p>`
          : html`<table class="table">
              <thead><tr><th>名称</th><th>创建时间</th><th>最近使用</th><th>状态</th><th></th></tr></thead>
              <tbody>
                ${props.tokens.map(
                  (row) => html`<tr>
                    <td>${row.name}</td>
                    <td>${row.createdAt}</td>
                    <td>${row.lastUsedAt ?? '—'}</td>
                    <td>${row.revokedAt !== null ? html`<span class="badge" data-tone="muted">已撤销</span>` : html`<span class="badge" data-tone="primary">有效</span>`}</td>
                    <td>
                      ${row.revokedAt === null
                        ? html`<form method="post" action="/profile/tokens/${row.id}/revoke">
                            <button class="button" data-variant="outline" type="submit">撤销</button>
                          </form>`
                        : ''}
                    </td>
                  </tr>`,
                )}
              </tbody>
            </table>`}
      </section>
      <section class="card">
        <h2>修改密码</h2>
        <form class="stack" method="post" action="/profile/password">
          <div class="field">
            <label for="current-password">当前密码</label>
            <input id="current-password" name="currentPassword" type="password" autocomplete="current-password" required>
          </div>
          <div class="field">
            <label for="new-password">新密码（不少于 8 字符）</label>
            <input id="new-password" name="newPassword" type="password" autocomplete="new-password" minlength="8" required>
          </div>
          <button class="button" type="submit">修改密码</button>
        </form>
      </section>
    </main>`,
  })
}
