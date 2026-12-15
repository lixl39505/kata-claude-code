import { html } from 'hono/html'
import type { HtmlEscapedString } from 'hono/utils/html'
import { Layout, type PageUserContext } from '../layout.ts'
import { BOOTSTRAP_ADMIN_EMAIL } from '../../services/users.ts'
import type { UserRow } from '../../services/auth.ts'

const ROLES = ['ADMIN', 'MEMBER', 'VIEWER'] as const

/** 用户管理页（requirements「用户管理」）：列表 / 创建 / 角色变更 / 软删除 / 重置密码 */
export function usersPage(props: PageUserContext & { items: UserRow[]; error?: string; notice?: string }) {
  return Layout({
    title: '用户管理',
    user: props.user,
    unreadCount: props.unreadCount,
    children: html`<main class="page">
      <h1>用户管理</h1>
      ${props.error ? html`<p class="alert" role="alert">${props.error}</p>` : ''}
      ${props.notice ? html`<p class="notice" role="status">${props.notice}</p>` : ''}
      <section class="card">
        <h2>创建用户</h2>
        <form class="stack" method="post" action="/users">
          <div class="field">
            <label for="new-name">Name</label>
            <input id="new-name" name="name" required>
          </div>
          <div class="field">
            <label for="new-email">Email</label>
            <input id="new-email" name="email" type="email" required>
          </div>
          <div class="field">
            <label for="new-role">Role</label>
            <select id="new-role" name="role">
              ${ROLES.map((role) => html`<option value="${role}">${role}</option>`)}
            </select>
          </div>
          <div class="field">
            <label for="new-password">密码（不少于 8 字符）</label>
            <input id="new-password" name="password" type="password" minlength="8" required>
          </div>
          <button class="button" type="submit">创建</button>
        </form>
      </section>
      <table class="table">
        <thead>
          <tr><th>Name</th><th>Email</th><th>Role</th><th>创建时间</th><th>操作</th></tr>
        </thead>
        <tbody>
          ${items(props)}
        </tbody>
      </table>
    </main>`,
  })
}

function items(props: { user: UserRow; items: UserRow[] }): HtmlEscapedString | Promise<HtmlEscapedString> {
  return html`${props.items.map((row) => html`<tr>
    <td>${row.name}</td>
    <td>${row.email}</td>
    <td>${row.role}</td>
    <td>${row.createdAt}</td>
    <td class="actions">
      <form method="post" action="/users/${row.id}/role">
        <label class="visually-hidden" for="role-${row.id}">角色</label>
        <select id="role-${row.id}" name="role">
          ${ROLES.map((role) =>
            row.role === role ? html`<option value="${role}" selected>${role}</option>` : html`<option value="${role}">${role}</option>`,
          )}
        </select>
        <button class="button" data-variant="outline" type="submit">改角色</button>
      </form>
      ${row.email === BOOTSTRAP_ADMIN_EMAIL
        ? html`<p class="hint">Bootstrap Admin 不可删除 / 降级, 密码仅本人可改</p>`
        : html`
          <form method="post" action="/users/${row.id}/reset-password">
            <label class="visually-hidden" for="reset-${row.id}">新密码</label>
            <input id="reset-${row.id}" name="newPassword" type="password" minlength="8" placeholder="新密码" required>
            <button class="button" type="submit">重置密码</button>
          </form>
          <form method="post" action="/users/${row.id}/delete">
            <button class="button" data-variant="danger" type="submit">删除</button>
          </form>`}
    </td>
  </tr>`)}`
}
