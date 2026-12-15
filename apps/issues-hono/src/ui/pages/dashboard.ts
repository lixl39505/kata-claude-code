import { html } from 'hono/html'
import type { HtmlEscapedString } from 'hono/utils/html'
import { Layout } from '../layout.ts'
import type { CloseReason } from '../../lib/schemas.ts'
import type { UserRow } from '../../services/auth.ts'
import type { ProjectRow } from '../../services/projects.ts'
import type { DashboardStats } from '../../services/dashboard.ts'

/**
 * Dashboard 页（roadmap M5）：总数 / Open / Closed / closeReason 分布卡片,
 * 按可访问 Project 切换; 卡片跳转到带对应筛选的 Issue 列表
 * （closeReason 分布逐卡跳 state=closed&closeReason=<reason>, 合同 §4）。
 */
export function dashboardPage(props: {
  user: UserRow
  stats: DashboardStats
  projects: ProjectRow[]
  selectedProjectId?: string
  unreadCount: number
}): HtmlEscapedString | Promise<HtmlEscapedString> {
  const projectParam = props.selectedProjectId ? `project=${props.selectedProjectId}` : ''
  const listUrl = (state?: 'open' | 'closed', closeReason?: CloseReason) => {
    const params = [projectParam, state ? `state=${state}` : '', closeReason ? `closeReason=${closeReason}` : '']
      .filter(Boolean)
      .join('&')
    return `/issues${params ? `?${params}` : ''}`
  }
  const scopes = [{ id: undefined as string | undefined, name: '全部' }, ...props.projects.map((project) => ({ id: project.id, name: project.name }))]
  return Layout({
    title: 'Dashboard',
    user: props.user,
    unreadCount: props.unreadCount,
    children: html`<main class="page">
      <h1>Dashboard</h1>
      <nav class="presets" aria-label="统计范围">
        ${scopes.map((scope) => {
          const href = scope.id ? `/dashboard?project=${scope.id}` : '/dashboard'
          const active = (scope.id ?? undefined) === props.selectedProjectId
          // aria-current 用整元素两分支: 插值字符串会被 hono/html 转义出非法属性值
          return active
            ? html`<a href="${href}" aria-current="true">${scope.name}</a>`
            : html`<a href="${href}">${scope.name}</a>`
        })}
      </nav>
      <div class="dashboard-grid">
        <a class="card dashboard-card" href="${listUrl()}">
          <span class="dashboard-number">${props.stats.totalIssues}</span><span>总 Issue</span>
        </a>
        <a class="card dashboard-card" href="${listUrl('open')}">
          <span class="dashboard-number">${props.stats.openCount}</span><span>Open</span>
        </a>
        <a class="card dashboard-card" href="${listUrl('closed')}">
          <span class="dashboard-number">${props.stats.closedCount}</span><span>Closed</span>
        </a>
        <div class="card dashboard-card">
          <span class="dashboard-number">${props.stats.closedCount}</span>
          <span class="dashboard-reasons">
            <a href="${listUrl('closed', 'COMPLETED')}">COMPLETED ${props.stats.closeReasons.COMPLETED}</a>
            <a href="${listUrl('closed', 'NOT_PLANNED')}">NOT_PLANNED ${props.stats.closeReasons.NOT_PLANNED}</a>
            <a href="${listUrl('closed', 'DUPLICATE')}">DUPLICATE ${props.stats.closeReasons.DUPLICATE}</a>
          </span>
          <span>closeReason 分布</span>
        </div>
      </div>
    </main>`,
  })
}
