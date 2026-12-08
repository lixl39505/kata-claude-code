import { html } from 'hono/html'
import type { HtmlEscapedString } from 'hono/utils/html'
import type { UserRow } from '../services/auth.ts'

/** 自定义 Layout（docs/architecture.md §2）：整页骨架 + 登录后的顶部导航 */
export function Layout(props: { title: string; user?: UserRow; children?: HtmlEscapedString | Promise<HtmlEscapedString> }) {
  return html`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${props.title} · Issue 追踪</title>
  <link rel="stylesheet" href="/css/app.css">
</head>
<body>
  ${props.user
    ? html`<header class="app-header">
        <strong>Issue 追踪</strong>
        <nav class="app-nav">
          <a href="/projects">项目</a>
          <a href="/issues">Issues</a>
          ${props.user.role === 'ADMIN' ? html`<a href="/users">用户管理</a>` : ''}
          ${props.user.role !== 'MEMBER' ? html`<a href="/audit-logs">审计</a>` : ''}
          <a href="/profile">${props.user.name}</a>
          <form method="post" action="/logout">
            <button class="button" data-variant="outline" type="submit">登出</button>
          </form>
        </nav>
      </header>`
    : ''}
  ${props.children}
</body>
</html>`
}
