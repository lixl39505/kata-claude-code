import { html } from 'hono/html'
import type { HtmlEscapedString } from 'hono/utils/html'
import { Layout } from '../layout.ts'
import type { UserRow } from '../../services/auth.ts'
import type { ProjectRow } from '../../services/projects.ts'

/** 项目列表（requirements「项目」）：ADMIN 见全部, MEMBER / VIEWER 仅所属; ADMIN 可创建 */
export function projectsPage(props: { user: UserRow; unreadCount?: number; items: ProjectRow[]; error?: string; notice?: string }) {
  return Layout({
    title: '项目',
    user: props.user,
    unreadCount: props.unreadCount,
    children: html`<main class="page">
      <h1>项目</h1>
      ${props.error ? html`<p class="alert" role="alert">${props.error}</p>` : ''}
      ${props.notice ? html`<p class="notice" role="status">${props.notice}</p>` : ''}
      ${props.user.role === 'ADMIN'
        ? html`<section class="card">
            <h2>创建项目</h2>
            <form class="stack" method="post" action="/projects">
              <div class="field">
                <label for="new-name">Name</label>
                <input id="new-name" name="name" required>
              </div>
              <div class="field">
                <label for="new-key">Key（唯一标识）</label>
                <input id="new-key" name="key" required>
              </div>
              <div class="field">
                <label for="new-description">Description</label>
                <input id="new-description" name="description">
              </div>
              <button class="button" type="submit">创建</button>
            </form>
          </section>`
        : ''}
      <table class="table">
        <thead>
          <tr><th>Name</th><th>Key</th><th>描述</th><th>状态</th><th>创建时间</th></tr>
        </thead>
        <tbody>
          ${rows(props.items)}
        </tbody>
      </table>
    </main>`,
  })
}

function rows(items: ProjectRow[]): HtmlEscapedString | Promise<HtmlEscapedString> {
  if (items.length === 0) return html`<tr><td colspan="5">暂无项目</td></tr>`
  return html`${items.map(
    (project) => html`<tr>
      <td><a href="/projects/${project.id}">${project.name}</a></td>
      <td>${project.key}</td>
      <td>${project.description ?? ''}</td>
      <td>${project.archived ? html`<span class="badge" data-tone="danger">已归档</span>` : html`<span class="badge" data-tone="primary">活跃</span>`}</td>
      <td>${project.createdAt}</td>
    </tr>`,
  )}`
}

/** 项目详情 + 成员管理（requirements「成员管理」）：仅 ADMIN 可增删成员 */
export function projectDetailPage(props: {
  user: UserRow
  project: ProjectRow
  members: Array<{ user: UserRow; owner: boolean }>
  candidates: UserRow[]
  unreadCount?: number
  error?: string
  notice?: string
}) {
  const { user, project } = props
  const isAdmin = user.role === 'ADMIN'
  return Layout({
    title: project.name,
    user,
    unreadCount: props.unreadCount,
    children: html`<main class="page">
      <p><a href="/projects">← 项目列表</a></p>
      <h1>${project.name} ${project.archived ? html`<span class="badge" data-tone="danger">已归档</span>` : ''}</h1>
      ${props.error ? html`<p class="alert" role="alert">${props.error}</p>` : ''}
      ${props.notice ? html`<p class="notice" role="status">${props.notice}</p>` : ''}
      <section class="card">
        <h2>基本信息</h2>
        <dl class="meta">
          <dt>Key</dt><dd>${project.key}</dd>
          <dt>描述</dt><dd>${project.description ?? ''}</dd>
          <dt>创建时间</dt><dd>${project.createdAt}</dd>
        </dl>
        ${isAdmin && !project.archived
          ? html`<form method="post" action="/projects/${project.id}/archive">
              <button class="button" data-variant="danger" type="submit">归档（单向）</button>
            </form>`
          : ''}
      </section>
      <section class="card">
        <h2>成员</h2>
        ${isAdmin
          ? html`<form method="post" action="/projects/${project.id}/members" class="stack">
              <div class="field">
                <label for="member-user">添加成员</label>
                <select id="member-user" name="userId">
                  ${props.candidates.map((candidate) => html`<option value="${candidate.id}">${candidate.name}（${candidate.email}）</option>`)}
                </select>
              </div>
              <label class="check">
                <input type="checkbox" name="owner" value="true"> 设为 Owner
              </label>
              <button class="button" type="submit">添加成员</button>
            </form>`
          : ''}
        <table class="table">
          <thead>
            <tr><th>Name</th><th>Email</th><th>系统角色</th><th>项目角色</th>${isAdmin ? html`<th>操作</th>` : ''}</tr>
          </thead>
          <tbody>
            ${memberRows(project, props.members, isAdmin)}
          </tbody>
        </table>
      </section>
    </main>`,
  })
}

function memberRows(
  project: ProjectRow,
  members: Array<{ user: UserRow; owner: boolean }>,
  isAdmin: boolean,
): HtmlEscapedString | Promise<HtmlEscapedString> {
  return html`${members.map(
    (entry) => html`<tr>
      <td>${entry.user.name}</td>
      <td>${entry.user.email}</td>
      <td>${entry.user.role}</td>
      <td>${entry.owner ? html`<span class="badge" data-tone="primary">Owner</span>` : html`<span class="badge" data-tone="muted">成员</span>`}</td>
      ${isAdmin
        ? html`<td>
            <form method="post" action="/projects/${project.id}/members/${entry.user.id}/remove">
              <button class="button" data-variant="danger" type="submit">移除</button>
            </form>
          </td>`
        : ''}
    </tr>`,
  )}`
}
