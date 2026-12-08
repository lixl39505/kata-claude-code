import { html } from 'hono/html'
import { Layout } from '../layout.ts'

/** 登录页（requirements「系统初始化」）：普通用户 email 登录, Bootstrap Admin 用固定登录名 admin */
export function loginPage(props: { error?: string } = {}) {
  return Layout({
    title: '登录',
    children: html`<main class="auth-page">
      <form class="card" method="post" action="/login">
        <h1>登录</h1>
        ${props.error ? html`<p class="alert" role="alert">${props.error}</p>` : ''}
        <div class="field">
          <label for="email">登录名 / Email</label>
          <input id="email" name="email" autocomplete="username" required>
        </div>
        <div class="field">
          <label for="password">密码</label>
          <input id="password" name="password" type="password" autocomplete="current-password" required>
        </div>
        <button class="button" type="submit">登录</button>
        <p class="hint">管理员可使用固定登录名 admin 登录</p>
      </form>
    </main>`,
  })
}
