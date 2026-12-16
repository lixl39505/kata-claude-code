import { html } from 'hono/html'
import type { HtmlEscapedString } from 'hono/utils/html'
import type { UserRow } from '../services/auth.ts'

/** 登录后页面的布局上下文（Data Clump 收拢: user 与未读角标恒成对, 各页面 props 复用本类型; 登录页两者皆缺不经此类型） */
export interface PageUserContext {
  user: UserRow
  unreadCount: number
}

/**
 * 自定义 Layout（docs/architecture.md §2）：整页骨架 + 登录后的顶部导航。
 * user 与 unreadCount 恒成对传入（登录页两者皆缺）; 未读数 > 0 显示角标。
 */
export function Layout(props: {
  title: string
  user?: UserRow
  unreadCount?: number
  children?: HtmlEscapedString | Promise<HtmlEscapedString>
}) {
  const badge =
    props.unreadCount !== undefined && props.unreadCount > 0
      ? html`<span class="badge" data-tone="danger">${props.unreadCount}</span>`
      : ''
  return html`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${props.title} · Issue 追踪</title>
  <link rel="stylesheet" href="/css/app.css">
  <script src="/assets/htmx.min.js" defer></script>
</head>
<body>
  ${props.user
    ? html`<header class="app-header">
        <strong>Issue 追踪</strong>
        <nav class="app-nav">
          <a href="/projects">项目</a>
          <a href="/issues">Issues</a>
          <a href="/dashboard">Dashboard</a>
          <a href="/notifications">通知${badge}</a>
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
