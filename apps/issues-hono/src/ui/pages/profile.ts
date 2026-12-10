import { html } from 'hono/html'
import { Layout } from '../layout.ts'
import type { UserRow } from '../../services/auth.ts'

/** Profile（requirements「Profile」）：基本信息只读 + 修改自己的密码 */
export function profilePage(props: { user: UserRow; unreadCount?: number; error?: string; notice?: string }) {
  return Layout({
    title: 'Profile',
    user: props.user,
    unreadCount: props.unreadCount,
    children: html`<main class="page">
      <h1>Profile</h1>
      ${props.error ? html`<p class="alert" role="alert">${props.error}</p>` : ''}
      ${props.notice ? html`<p class="notice" role="status">${props.notice}</p>` : ''}
      <section class="card">
        <h2>基本信息</h2>
        <dl class="meta">
          <dt>Name</dt><dd>${props.user.name}</dd>
          <dt>登录名 / Email</dt><dd>${props.user.email}</dd>
          <dt>Role</dt><dd>${props.user.role}</dd>
        </dl>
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
