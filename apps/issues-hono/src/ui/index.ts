import { getCookie, setCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import { Hono } from 'hono'
import type { Context } from 'hono'
import type { StatusCode } from 'hono/utils/http-status'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { ArkErrors } from 'arktype'
import { html } from 'hono/html'
import { getSessionUser, login, logout } from '../services/auth.ts'
import type { UserRow } from '../services/auth.ts'
import { changeOwnPassword, changeUserRole, createUser, listUsers, resetUserPassword, softDeleteUser } from '../services/users.ts'
import {
  addMember,
  archiveProject,
  createProject,
  getProject,
  listMembers,
  listProjects,
  removeMember,
} from '../services/projects.ts'
import {
  addBlockedEdge,
  attachSubIssue,
  batchIssues,
  createIssue,
  deleteIssue,
  detachSubIssue,
  getIssue,
  listBlockedBy,
  listIssues,
  listSubIssues,
  patchIssue,
  removeBlockedEdge,
  type BatchPatch,
  type SortField,
} from '../services/issues.ts'
import { AppError, ERROR_STATUS } from '../lib/errors.ts'
import { SESSION_COOKIE, sessionCookieOptions } from '../lib/cookies.ts'
import {
  ChangePasswordInput,
  CloseReason,
  CreateIssueInput,
  CreateProjectInput,
  CreateUserInput,
  IssueEditInput,
  LoginInput,
  Priority,
  ResetPasswordInput,
  RoleChangeInput,
  normalizeIssueState,
  validationDetails,
} from '../lib/schemas.ts'
import { Layout } from './layout.ts'
import { loginPage } from './pages/login.ts'
import { profilePage } from './pages/profile.ts'
import { projectDetailPage, projectsPage } from './pages/projects.ts'
import { usersPage } from './pages/users.ts'
import { CLOSE_REASONS, commentsRegion, filtersFromQuery, issueDetailPage, issueRegion, issuesPage, newIssuePage } from './pages/issues.ts'
import { auditLogsPage } from './pages/audit.ts'
import { createComment, deleteComment, listComments } from '../services/comments.ts'
import { listAuditLogs } from '../services/audit.ts'
import { CreateCommentInput } from '../lib/schemas.ts'
import {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notifications.ts'
import { QUERY_KEYS, createSavedView, deleteSavedView, listSavedViews, parseSavedViewQuery } from '../services/saved-views.ts'
import { createApiToken, listApiTokens, revokeApiToken } from '../services/api-tokens.ts'
import { listOwnProjects } from '../services/projects.ts'
import { getDashboard } from '../services/dashboard.ts'
import { CreateSavedViewInput } from '../lib/schemas.ts'
import { notificationsPage } from './pages/notifications.ts'
import { dashboardPage } from './pages/dashboard.ts'

/** htmx 服务端渲染子应用（docs/architecture.md §3–§4）：只认会话 cookie, 表单服务端校验 */
export function createUiApp(db: NodeSQLiteDatabase) {
  const app = new Hono<UiEnv>()
  const secure = process.env.NODE_ENV === 'production'
  const perPage = 100 // 用户管理页一屏全量展示; 分页语义由 API 端点承担

  const requireSession = createMiddleware<UiEnv>(async (c, next) => {
    const sessionId = getCookie(c, SESSION_COOKIE)
    const user = sessionId ? await getSessionUser(db, sessionId) : null
    if (!user) return c.redirect('/login')
    c.set('user', user)
    // 顶部导航未读角标（roadmap M5）：一次 COUNT, 各页面数据带入 Layout
    c.set('unreadCount', await countUnreadNotifications(db, user.id))
    await next()
  })

  const requireAdmin = createMiddleware<UiEnv>(async (c, next) => {
    if (c.get('user').role !== 'ADMIN') {
      return c.html(Layout({ title: '无权访问', user: c.get('user'), unreadCount: c.get('unreadCount'), children: html`<main class="page"><p class="alert" role="alert">仅 ADMIN 可访问用户管理。</p></main>` }), 403)
    }
    await next()
  })

  // ---- 登录 / 登出 ----

  app.get('/login', (c) => c.html(loginPage()))

  app.post('/login', async (c) => {
    const form = await c.req.parseBody()
    const parsed = LoginInput({ email: String(form.email ?? ''), password: String(form.password ?? '') })
    if (parsed instanceof ArkErrors) return renderLogin(c, '请输入登录名与密码', 400)
    try {
      const { sessionId } = await login(db, parsed)
      setCookie(c, SESSION_COOKIE, sessionId, sessionCookieOptions(secure))
      return c.redirect('/')
    } catch (error) {
      // 仅认证类失败按凭证错误回显; 服务端故障不伪装成密码错误
      if (!(error instanceof AppError)) throw error
      return renderLogin(c, '登录名或密码错误', 401)
    }
  })

  app.post('/logout', async (c) => {
    const sessionId = getCookie(c, SESSION_COOKIE)
    if (sessionId) await logout(db, sessionId)
    setCookie(c, SESSION_COOKIE, '', { ...sessionCookieOptions(secure), maxAge: 0 })
    return c.redirect('/login')
  })

  // ---- 首页分流到项目列表（验收主线第一步：Admin 创建项目）----

  app.get('/', requireSession, (c) => c.redirect('/projects'))

  // ---- 用户管理（ADMIN）----

  app.get('/users', requireSession, requireAdmin, async (c) => renderUsers(c))

  app.post('/users', requireSession, requireAdmin, async (c) => {
    const form = await c.req.parseBody()
    try {
      const parsed = CreateUserInput({
        name: String(form.name ?? ''),
        email: String(form.email ?? ''),
        role: String(form.role ?? 'MEMBER'),
        password: String(form.password ?? ''),
      })
      if (parsed instanceof ArkErrors) throw new AppError('VALIDATION_ERROR', '输入不合法', validationDetails(parsed))
      await createUser(db, c.get('user'), parsed)
      return c.redirect('/users')
    } catch (error) {
      return renderAppError(c, error, (banner) => renderUsers(c, banner))
    }
  })

  app.post('/users/:id/role', requireSession, requireAdmin, async (c) => {
    const form = await c.req.parseBody()
    try {
      const parsed = RoleChangeInput({ role: String(form.role ?? '') })
      if (parsed instanceof ArkErrors) throw new AppError('VALIDATION_ERROR', '角色不合法', validationDetails(parsed))
      await changeUserRole(db, c.get('user'), c.req.param('id'), parsed.role)
      return c.redirect('/users')
    } catch (error) {
      return renderAppError(c, error, (banner) => renderUsers(c, banner))
    }
  })

  app.post('/users/:id/reset-password', requireSession, requireAdmin, async (c) => {
    const form = await c.req.parseBody()
    try {
      const parsed = ResetPasswordInput({ newPassword: String(form.newPassword ?? '') })
      if (parsed instanceof ArkErrors) throw new AppError('VALIDATION_ERROR', '密码不少于 8 字符', validationDetails(parsed))
      await resetUserPassword(db, c.get('user'), c.req.param('id'), parsed.newPassword)
      return c.redirect('/users')
    } catch (error) {
      return renderAppError(c, error, (banner) => renderUsers(c, banner))
    }
  })

  app.post('/users/:id/delete', requireSession, requireAdmin, async (c) => {
    try {
      await softDeleteUser(db, c.get('user'), c.req.param('id'))
      return c.redirect('/users')
    } catch (error) {
      return renderAppError(c, error, (banner) => renderUsers(c, banner))
    }
  })

  // ---- 项目（可见性全角色; 管理 ADMIN）----

  app.get('/projects', requireSession, async (c) => {
    const { items } = await listProjects(db, c.get('user'), { page: 1, perPage, offset: 0 }, false)
    return c.html(projectsPage({ user: c.get('user'), items }))
  })

  app.post('/projects', requireSession, requireAdmin, async (c) => {
    const form = await c.req.parseBody()
    try {
      const description = String(form.description ?? '')
      const parsed = CreateProjectInput({
        name: String(form.name ?? ''),
        key: String(form.key ?? ''),
        ...(description !== '' ? { description } : {}),
      })
      if (parsed instanceof ArkErrors) throw new AppError('VALIDATION_ERROR', '输入不合法', validationDetails(parsed))
      await createProject(db, c.get('user'), parsed)
      return c.redirect('/projects')
    } catch (error) {
      return renderAppError(c, error, (banner) => renderProjects(c, banner))
    }
  })

  app.get('/projects/:id', requireSession, async (c) => {
    try {
      return await renderProjectDetail(c, c.req.param('id'))
    } catch (error) {
      return renderProjectNotFound(c, error)
    }
  })

  app.post('/projects/:id/archive', requireSession, requireAdmin, async (c) => {
    const projectId = c.req.param('id')
    try {
      await archiveProject(db, c.get('user'), projectId)
      return c.redirect(`/projects/${projectId}`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderProjectNotFound(c, error)
      return renderAppError(c, error, (banner) => renderProjectDetail(c, projectId, banner))
    }
  })

  app.post('/projects/:id/members', requireSession, requireAdmin, async (c) => {
    const projectId = c.req.param('id')
    const form = await c.req.parseBody()
    try {
      await addMember(db, c.get('user'), projectId, String(form.userId ?? ''), form.owner === 'true')
      return c.redirect(`/projects/${projectId}`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderProjectNotFound(c, error)
      return renderAppError(c, error, (banner) => renderProjectDetail(c, projectId, banner))
    }
  })

  app.post('/projects/:id/members/:userId/remove', requireSession, requireAdmin, async (c) => {
    const projectId = c.req.param('id')
    try {
      await removeMember(db, c.get('user'), projectId, c.req.param('userId'))
      return c.redirect(`/projects/${projectId}`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderProjectNotFound(c, error)
      return renderAppError(c, error, (banner) => renderProjectDetail(c, projectId, banner))
    }
  })

  // ---- Issues（roadmap M3 UI：htmx 单一交换区全套）----

  const ISSUE_SORTS: SortField[] = ['number', 'created_at', 'updated_at', 'priority']

  /** 服务端钳制分页（§6 模式 3）+ 查询参数归一化; URL 为唯一事实来源（§6 模式 2）。
   * 非法值宽容降级（非法 sort 归 number, 非法 closeReason 丢弃）, 不像 API 轨 400 */
  function listQueryFrom(c: Context<UiEnv, string>) {
    const params = new URL(c.req.url).searchParams
    const sortRaw = params.get('sort') ?? 'number'
    const orderRaw = params.get('order') ?? 'asc'
    const stateRaw = params.get('state')
    const closeReasonRaw = (params.get('closeReason') ?? '').toUpperCase()
    const pageRaw = Number(params.get('page'))
    const perPageRaw = Number(params.get('per_page'))
    const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1
    const perPage = Number.isInteger(perPageRaw) && perPageRaw >= 1 ? Math.min(perPageRaw, 100) : 20
    return {
      project: params.get('project') ?? undefined,
      state:
        stateRaw === 'open' || stateRaw === 'OPEN'
          ? ('OPEN' as const)
          : stateRaw === 'closed' || stateRaw === 'CLOSED'
            ? ('CLOSED' as const)
            : undefined,
      closeReason: (CLOSE_REASONS as readonly string[]).includes(closeReasonRaw)
        ? (closeReasonRaw as CloseReason)
        : undefined,
      assignee: params.get('assignee') ?? undefined,
      priority: params.get('priority') ?? undefined,
      labels: params.get('labels') ?? undefined,
      noOpenBlockers: params.get('no_open_blockers') === 'true',
      sort: (ISSUE_SORTS as string[]).includes(sortRaw) ? (sortRaw as SortField) : ('number' as SortField),
      order: orderRaw === 'desc' ? ('desc' as const) : ('asc' as const),
      page,
      perPage,
    }
  }

  /** 片段 vs 整页（§6 模式 4）：HX-Request + HX-Target 判定, URL 保持干净 */
  function isRegionRequest(c: Context<UiEnv, string>): boolean {
    return c.req.header('HX-Request') === 'true' && c.req.header('HX-Target') === 'issue-region'
  }

  async function issueListData(c: Context<UiEnv, string>, banner?: { notice?: string; error?: string }) {
    const query = listQueryFrom(c)
    const user = c.get('user')
    const fetchPage = (page: number) =>
      listIssues(db, user, filtersFromQuery(query, user.id), query.sort, query.order, {
        page,
        perPage: query.perPage,
        offset: (page - 1) * query.perPage,
      })
    let { items, total } = await fetchPage(query.page)
    // 服务端钳制页码上界（§6 模式 3：数据变更使总页数缩小时防落空页）
    const pages = Math.max(1, Math.ceil(total / query.perPage))
    if (query.page > pages) {
      query.page = pages
      ;({ items, total } = await fetchPage(pages))
    }
    const projects = (await listProjects(db, user, { page: 1, perPage, offset: 0 }, 'all')).items
    const savedViews = (await listSavedViews(db, user, { page: 1, perPage, offset: 0 })).items
    return {
      user,
      items,
      total,
      query,
      projects,
      savedViews,
      unreadCount: c.get('unreadCount'),
      notice: banner?.notice,
      error: banner?.error,
    }
  }

  app.get('/issues', requireSession, async (c) => {
    const data = await issueListData(c)
    if (isRegionRequest(c)) return c.html(issueRegion(data))
    return c.html(issuesPage(data))
  })

  /** 批量结果回到当前查询状态（§6 模式 2：从 HX-Current-URL 恢复） */
  app.post('/issues/batch', requireSession, async (c) => {
    const user = c.get('user')
    const form = await c.req.parseBody({ all: true })
    const rawIds = form['ids']
    const ids = (Array.isArray(rawIds) ? rawIds : rawIds === undefined ? [] : [rawIds])
      .map((value) => Number(value))
      .filter((value) => Number.isInteger(value) && value >= 1)
    const actionRaw = form['action']
    const action = Array.isArray(actionRaw) ? String(actionRaw[0]) : String(actionRaw ?? '')
    const patchTable: Record<string, BatchPatch> = {
      close: { state: 'CLOSED' },
      reopen: { state: 'OPEN' },
      'assign-me': { assignee: 'me' },
      unassign: { assignee: null },
    }
    const patch = patchTable[action]
    let notice: string
    try {
      if (!patch) notice = `未知批量操作: ${action}`
      else if (ids.length === 0) notice = '未选择任何 Issue'
      else {
        const results = await batchIssues(db, user, ids, patch)
        const failed = results.filter((item) => !item.ok)
        notice =
          `批量操作完成：成功 ${results.length - failed.length} 条` +
          (failed.length > 0
            ? `，失败 ${failed.length} 条（${failed.map((item) => `#${item.number} ${item.error.code}`).join('、')}）`
            : '')
      }
    } catch (error) {
      // 批量整体拒绝（如 VIEWER 403）→ 横幅回显, 状态码按信封映射
      if (!(error instanceof AppError)) throw error
      c.status(ERROR_STATUS[error.code] as StatusCode)
      if (isRegionRequest(c)) return c.html(issueRegion(await issueListData(c, { error: error.message })))
      return renderForbidden(c, error.message)
    }
    if (isRegionRequest(c)) return c.html(issueRegion(await issueListData(c, { notice })))
    return c.redirect('/issues')
  })

  /** VIEWER 只读, 不提供创建入口 */
  function renderForbidden(c: Context<UiEnv, string>, message: string): Response | Promise<Response> {
    c.status(403)
    return c.html(Layout({ title: '无权访问', user: c.get('user'), unreadCount: c.get('unreadCount'), children: html`<main class="page"><p class="alert" role="alert">${message}</p></main>` }))
  }

  app.get('/issues/new', requireSession, async (c) => {
    const user = c.get('user')
    if (user.role === 'VIEWER') return renderForbidden(c, 'VIEWER 不可创建 Issue。')
    const projects = (await listProjects(db, user, { page: 1, perPage, offset: 0 }, false)).items
    const selected = projects.find((project) => project.id === c.req.query('project')) ?? null
    const members = selected
      ? (await listMembers(db, user, selected.id, { page: 1, perPage, offset: 0 })).items.map((entry) => entry.user)
      : []
    return c.html(newIssuePage({ user, projects, selectedProject: selected, members, unreadCount: c.get('unreadCount') }))
  })

  app.post('/issues', requireSession, async (c) => {
    const user = c.get('user')
    const form = await c.req.parseBody()
    const values = { title: String(form.title ?? ''), body: String(form.body ?? ''), priority: String(form.priority ?? 'MEDIUM') }
    try {
      const assignee = String(form.assignee ?? '')
      const parsed = CreateIssueInput({
        project: String(form.project ?? ''),
        title: values.title,
        body: values.body,
        priority: values.priority,
        ...(assignee !== '' ? { assignee } : {}),
      })
      if (parsed instanceof ArkErrors) throw new AppError('VALIDATION_ERROR', '输入不合法', validationDetails(parsed))
      const detail = await createIssue(db, user, {
        projectId: parsed.project,
        title: parsed.title,
        body: parsed.body,
        priority: parsed.priority ?? 'MEDIUM',
        assignee: parsed.assignee ?? null,
      })
      return c.redirect(`/issues/${detail.issue.number}`)
    } catch (error) {
      if (!(error instanceof AppError)) throw error
      const projects = (await listProjects(db, user, { page: 1, perPage, offset: 0 }, false)).items
      c.status(ERROR_STATUS[error.code] as StatusCode)
      return c.html(
        newIssuePage({
          user,
          projects,
          selectedProject: projects.find((project) => project.id === String(form.project)) ?? null,
          members: [],
          unreadCount: c.get('unreadCount'),
          values,
          error: error.message,
        }),
      )
    }
  })

  async function renderIssueDetail(c: Context<UiEnv, string>, number: number, banner?: { error?: string; notice?: string }) {
    const detail = await getIssue(db, c.get('user'), number)
    const members = (await listMembers(db, c.get('user'), detail.project.id, { page: 1, perPage, offset: 0 })).items.map(
      (entry) => entry.user,
    )
    const comments = (await listComments(db, c.get('user'), number, { page: 1, perPage, offset: 0 })).items
    const blockers = await listBlockedBy(db, c.get('user'), number)
    const children = await listSubIssues(db, c.get('user'), number)
    return c.html(
      issueDetailPage({
        user: c.get('user'),
        detail,
        members,
        comments,
        blockers,
        children,
        unreadCount: c.get('unreadCount'),
        error: banner?.error,
        notice: banner?.notice,
      }),
    )
  }

  /** 评论区片段请求（§6 模式 4 变体：target 为 comments-region） */
  function isCommentsRequest(c: Context<UiEnv, string>): boolean {
    return c.req.header('HX-Request') === 'true' && c.req.header('HX-Target') === 'comments-region'
  }

  async function renderCommentsRegion(c: Context<UiEnv, string>, number: number, banner?: { error?: string }) {
    const detail = await getIssue(db, c.get('user'), number)
    const comments = (await listComments(db, c.get('user'), number, { page: 1, perPage, offset: 0 })).items
    return c.html(commentsRegion({ detail, user: c.get('user'), comments, error: banner?.error }))
  }

  app.post('/issues/:number/comments', requireSession, async (c) => {
    const number = Number(c.req.param('number'))
    const form = await c.req.parseBody()
    try {
      const parsed = CreateCommentInput({ content: String(form.content ?? '') })
      if (parsed instanceof ArkErrors) throw new AppError('VALIDATION_ERROR', '评论不能为空', validationDetails(parsed))
      await createComment(db, c.get('user'), number, parsed.content)
      if (isCommentsRequest(c)) return await renderCommentsRegion(c, number)
      return c.redirect(`/issues/${number}#comments`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderIssueNotFound(c, error)
      return renderAppError(c, error, (banner) =>
        isCommentsRequest(c) ? renderCommentsRegion(c, number, banner) : renderIssueDetail(c, number, banner),
      )
    }
  })

  app.delete('/issues/:number/comments/:commentId', requireSession, async (c) => {
    const number = Number(c.req.param('number'))
    try {
      await deleteComment(db, c.get('user'), number, c.req.param('commentId'))
      if (isCommentsRequest(c)) return await renderCommentsRegion(c, number)
      return c.redirect(`/issues/${number}#comments`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderIssueNotFound(c, error)
      return renderAppError(c, error, (banner) =>
        isCommentsRequest(c) ? renderCommentsRegion(c, number, banner) : renderIssueDetail(c, number, banner),
      )
    }
  })

  // ---- 审计日志（ADMIN / VIEWER）----

  app.get('/audit-logs', requireSession, async (c) => {
    const params = new URL(c.req.url).searchParams
    const pageRaw = Number(params.get('page'))
    const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1
    try {
      const { items, total } = await listAuditLogs(db, c.get('user'), { page, perPage, offset: (page - 1) * perPage })
      return c.html(auditLogsPage({ user: c.get('user'), items, total, page, perPage, unreadCount: c.get('unreadCount') }))
    } catch (error) {
      return renderAppError(c, error, () =>
        c.html(Layout({ title: '审计日志', user: c.get('user'), children: html`<main class="page"><p class="alert" role="alert">仅 ADMIN 与 VIEWER 可查看审计日志。</p></main>` })),
      )
    }
  })

  // ---- 通知（roadmap M5 UI：列表 + 角标 + 已读, MPA 导航不涉 htmx）----

  app.get('/notifications', requireSession, async (c) => {
    const params = new URL(c.req.url).searchParams
    const pageRaw = Number(params.get('page'))
    const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1
    const { items, total } = await listNotifications(db, c.get('user'), { page, perPage: 20, offset: (page - 1) * 20 })
    return c.html(
      notificationsPage({ user: c.get('user'), items, total, unreadCount: c.get('unreadCount'), page, perPage: 20 }),
    )
  })

  app.post('/notifications/:id/read', requireSession, async (c) => {
    try {
      await markNotificationRead(db, c.get('user'), c.req.param('id'))
      return c.redirect('/notifications')
    } catch (error) {
      if (!(error instanceof AppError)) throw error
      c.status(ERROR_STATUS[error.code] as StatusCode)
      return c.html(
        Layout({
          title: '通知不存在',
          user: c.get('user'),
          unreadCount: c.get('unreadCount'),
          children: html`<main class="page"><p class="alert" role="alert">通知不存在或无权访问。</p></main>`,
        }),
      )
    }
  })

  app.post('/notifications/read-all', requireSession, async (c) => {
    await markAllNotificationsRead(db, c.get('user'))
    return c.redirect('/notifications')
  })

  // ---- Dashboard（roadmap M5 UI：统计卡片 + 范围切换）----

  app.get('/dashboard', requireSession, async (c) => {
    const user = c.get('user')
    const projectId = c.req.query('project') || undefined
    try {
      const stats = await getDashboard(db, user, projectId)
      const projects = (await listProjects(db, user, { page: 1, perPage, offset: 0 }, 'all')).items
      return c.html(dashboardPage({ user, stats, projects, selectedProjectId: projectId, unreadCount: c.get('unreadCount') }))
    } catch (error) {
      if (!(error instanceof AppError) || error.code !== 'NOT_FOUND') throw error
      c.status(404)
      return c.html(
        Layout({
          title: '项目不存在',
          user,
          unreadCount: c.get('unreadCount'),
          children: html`<main class="page"><p class="alert" role="alert">项目不存在或无权访问。</p></main>`,
        }),
      )
    }
  })

  // ---- Saved Views（roadmap M5 UI：保存当前筛选 / 删除, region 交换）----

  app.post('/saved-views', requireSession, async (c) => {
    const user = c.get('user')
    const form = await c.req.parseBody()
    let notice: string | undefined
    let error: string | undefined
    try {
      // raw 键表复用 services QUERY_KEYS 白名单（键面与 API 轨同源, 勿另维护一份）
      const raw: Record<string, unknown> = {}
      for (const key of QUERY_KEYS) {
        const value = form[key]
        if (value !== undefined && String(value) !== '') raw[key] = String(value)
      }
      // 两轨同一校验（API 走 validated, UI 表单服务端校验同一 schema）
      const parsed = CreateSavedViewInput({ name: String(form.name ?? '').trim(), query: raw })
      if (parsed instanceof ArkErrors) throw new AppError('VALIDATION_ERROR', '输入不合法', validationDetails(parsed))
      const view = await createSavedView(db, user, parsed.name, parseSavedViewQuery(parsed.query))
      notice = `视图「${view.name}」已保存`
    } catch (e) {
      if (!(e instanceof AppError)) throw e
      c.status(ERROR_STATUS[e.code] as StatusCode)
      error = e.message
    }
    if (isRegionRequest(c)) return c.html(issueRegion(await issueListData(c, { notice, error })))
    return c.redirect('/issues')
  })

  app.post('/saved-views/:id/delete', requireSession, async (c) => {
    let notice: string | undefined
    let error: string | undefined
    try {
      await deleteSavedView(db, c.get('user'), c.req.param('id'))
      notice = '视图已删除'
    } catch (error) {
      if (!(error instanceof AppError)) throw error
      c.status(ERROR_STATUS[error.code] as StatusCode)
      error = error.message
    }
    if (isRegionRequest(c)) return c.html(issueRegion(await issueListData(c, { notice, error })))
    return c.redirect('/issues')
  })

  function renderIssueNotFound(c: Context<UiEnv, string>, error: unknown): Response | Promise<Response> {
    if (!(error instanceof AppError) || error.code !== 'NOT_FOUND') throw error
    c.status(404)
    return c.html(
      Layout({
        title: 'Issue 不存在',
        user: c.get('user'),
        unreadCount: c.get('unreadCount'),
        children: html`<main class="page"><p class="alert" role="alert">Issue 不存在或无权访问。</p></main>`,
      }),
    )
  }

  app.get('/issues/:number', requireSession, async (c) => {
    try {
      return await renderIssueDetail(c, Number(c.req.param('number')))
    } catch (error) {
      return renderIssueNotFound(c, error)
    }
  })

  app.post('/issues/:number/state', requireSession, async (c) => {
    const number = Number(c.req.param('number'))
    const form = await c.req.parseBody()
    try {
      const stateRaw = String(form.state ?? '')
      let closeReason: CloseReason | undefined
      if (stateRaw.toUpperCase() === 'CLOSED' && form.closeReason !== undefined) {
        const parsedReason = CloseReason(String(form.closeReason))
        if (parsedReason instanceof ArkErrors) {
          throw new AppError('VALIDATION_ERROR', '关闭原因不合法', validationDetails(parsedReason))
        }
        closeReason = parsedReason
      }
      await patchIssue(db, c.get('user'), number, { state: normalizeIssueState(stateRaw as 'OPEN' | 'CLOSED'), ...(closeReason !== undefined ? { closeReason } : {}) })
      return c.redirect(`/issues/${number}`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderIssueNotFound(c, error)
      return renderAppError(c, error, (banner) => renderIssueDetail(c, number, banner))
    }
  })

  app.post('/issues/:number/assign', requireSession, async (c) => {
    const number = Number(c.req.param('number'))
    const form = await c.req.parseBody()
    try {
      const raw = String(form.assignee ?? '')
      await patchIssue(db, c.get('user'), number, { assignee: raw === '' ? null : raw })
      return c.redirect(`/issues/${number}`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderIssueNotFound(c, error)
      return renderAppError(c, error, (banner) => renderIssueDetail(c, number, banner))
    }
  })

  app.post('/issues/:number/priority', requireSession, async (c) => {
    const number = Number(c.req.param('number'))
    const form = await c.req.parseBody()
    try {
      const parsed = Priority(String(form.priority ?? ''))
      if (parsed instanceof ArkErrors) throw new AppError('VALIDATION_ERROR', '优先级不合法', validationDetails(parsed))
      await patchIssue(db, c.get('user'), number, { priority: parsed })
      return c.redirect(`/issues/${number}`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderIssueNotFound(c, error)
      return renderAppError(c, error, (banner) => renderIssueDetail(c, number, banner))
    }
  })

  /** 标签整体替换（两轨同语义; UI 表单逗号分隔 → 集合, 校验在 service 层权限裁决） */
  app.post('/issues/:number/labels', requireSession, async (c) => {
    const number = Number(c.req.param('number'))
    const form = await c.req.parseBody()
    try {
      const labels = String(form.labels ?? '')
        .split(',')
        .map((label) => label.trim())
        .filter((label) => label !== '')
      await patchIssue(db, c.get('user'), number, { labels })
      return c.redirect(`/issues/${number}`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderIssueNotFound(c, error)
      return renderAppError(c, error, (banner) => renderIssueDetail(c, number, banner))
    }
  })

  app.post('/issues/:number/blocked-by', requireSession, async (c) => {
    const number = Number(c.req.param('number'))
    const form = await c.req.parseBody()
    try {
      const blocker = Number(form.blocker)
      if (!Number.isInteger(blocker) || blocker < 1) {
        throw new AppError('VALIDATION_ERROR', 'blocker 编号不合法', { blocker: '必须为正整数' })
      }
      await addBlockedEdge(db, c.get('user'), number, blocker)
      return c.redirect(`/issues/${number}`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderIssueNotFound(c, error)
      return renderAppError(c, error, (banner) => renderIssueDetail(c, number, banner))
    }
  })

  app.post('/issues/:number/blocked-by/:blockerNumber/remove', requireSession, async (c) => {
    const number = Number(c.req.param('number'))
    const blockerNumber = Number(c.req.param('blockerNumber'))
    try {
      await removeBlockedEdge(db, c.get('user'), number, blockerNumber)
      return c.redirect(`/issues/${number}`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderIssueNotFound(c, error)
      return renderAppError(c, error, (banner) => renderIssueDetail(c, number, banner))
    }
  })

  app.post('/issues/:number/sub-issues', requireSession, async (c) => {
    const number = Number(c.req.param('number'))
    const form = await c.req.parseBody()
    try {
      const child = Number(form.child)
      if (!Number.isInteger(child) || child < 1) {
        throw new AppError('VALIDATION_ERROR', 'child 编号不合法', { child: '必须为正整数' })
      }
      await attachSubIssue(db, c.get('user'), number, child)
      return c.redirect(`/issues/${number}`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderIssueNotFound(c, error)
      return renderAppError(c, error, (banner) => renderIssueDetail(c, number, banner))
    }
  })

  app.post('/issues/:number/sub-issues/:childNumber/remove', requireSession, async (c) => {
    const number = Number(c.req.param('number'))
    const childNumber = Number(c.req.param('childNumber'))
    try {
      await detachSubIssue(db, c.get('user'), number, childNumber)
      return c.redirect(`/issues/${number}`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderIssueNotFound(c, error)
      return renderAppError(c, error, (banner) => renderIssueDetail(c, number, banner))
    }
  })

  app.post('/issues/:number/edit', requireSession, async (c) => {
    const number = Number(c.req.param('number'))
    const form = await c.req.parseBody()
    try {
      const parsed = IssueEditInput({ title: String(form.title ?? ''), body: String(form.body ?? '') })
      if (parsed instanceof ArkErrors) throw new AppError('VALIDATION_ERROR', '输入不合法', validationDetails(parsed))
      await patchIssue(db, c.get('user'), number, parsed)
      return c.redirect(`/issues/${number}`)
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderIssueNotFound(c, error)
      return renderAppError(c, error, (banner) => renderIssueDetail(c, number, banner))
    }
  })

  app.post('/issues/:number/delete', requireSession, async (c) => {
    const number = Number(c.req.param('number'))
    try {
      await deleteIssue(db, c.get('user'), number)
      return c.redirect('/issues')
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') return renderIssueNotFound(c, error)
      return renderAppError(c, error, (banner) => renderIssueDetail(c, number, banner))
    }
  })

  // ---- Profile（全角色: 五区块, requirements「Profile」）----

  async function renderProfile(c: Context<UiEnv, string>, banner?: { error?: string; notice?: string; tokenPlaintext?: string }): Promise<Response> {
    const user = c.get('user')
    const myProjects = await listOwnProjects(db, user.id)
    // 分配给我的（最近 5 条, 按更新时间倒序）; @ 我的评论（复用通知数据源的 MENTION）
    const assigned = await listIssues(db, user, { assignee: user.id }, 'updated_at', 'desc', { page: 1, perPage: 5, offset: 0 })
    const mentions = (await listNotifications(db, user, { page: 1, perPage: 5, offset: 0 }, 'MENTION')).items
    const { items: tokens } = await listApiTokens(db, user)
    return c.html(
      profilePage({
        user,
        unreadCount: c.get('unreadCount'),
        myProjects,
        assignedIssues: assigned.items,
        mentions,
        tokens,
        error: banner?.error,
        notice: banner?.notice,
        tokenPlaintext: banner?.tokenPlaintext,
      }),
    )
  }

  app.get('/profile', requireSession, (c) => renderProfile(c))

  app.post('/profile/tokens', requireSession, async (c) => {
    const form = await c.req.parseBody()
    const name = String(form.name ?? '')
    try {
      const { token } = await createApiToken(db, c.get('user'), name !== '' ? name : undefined)
      return await renderProfile(c, { notice: 'Token 已创建', tokenPlaintext: token })
    } catch (error) {
      return renderAppError(c, error, (banner) => renderProfile(c, banner))
    }
  })

  app.post('/profile/tokens/:id/revoke', requireSession, async (c) => {
    try {
      await revokeApiToken(db, c.get('user'), c.req.param('id'))
      return await renderProfile(c, { notice: 'Token 已撤销' })
    } catch (error) {
      return renderAppError(c, error, (banner) => renderProfile(c, banner))
    }
  })

  app.post('/profile/password', requireSession, async (c) => {
    const form = await c.req.parseBody()
    const user = c.get('user')
    try {
      const parsed = ChangePasswordInput({
        currentPassword: String(form.currentPassword ?? ''),
        newPassword: String(form.newPassword ?? ''),
      })
      if (parsed instanceof ArkErrors) throw new AppError('VALIDATION_ERROR', '输入不合法', validationDetails(parsed))
      await changeOwnPassword(db, user.id, parsed.currentPassword, parsed.newPassword)
      return await renderProfile(c, { notice: '密码已修改' })
    } catch (error) {
      if (error instanceof AppError) {
        c.status(ERROR_STATUS[error.code] as StatusCode)
        return await renderProfile(c, { error: error.message })
      }
      throw error
    }
  })

  async function renderUsers(c: Context<UiEnv, string>, banner?: { error?: string }) {
    const { items } = await listUsers(db, c.get('user'), { page: 1, perPage, offset: 0 })
    return c.html(usersPage({ user: c.get('user'), items, unreadCount: c.get('unreadCount'), error: banner?.error }))
  }

  async function renderProjects(c: Context<UiEnv, string>, banner?: { error?: string }) {
    const { items } = await listProjects(db, c.get('user'), { page: 1, perPage, offset: 0 }, false)
    return c.html(projectsPage({ user: c.get('user'), items, unreadCount: c.get('unreadCount'), error: banner?.error }))
  }

  async function renderProjectDetail(c: Context<UiEnv, string>, projectId: string, banner?: { error?: string; notice?: string }) {
    const project = await getProject(db, c.get('user'), projectId)
    const { items: members } = await listMembers(db, c.get('user'), projectId, { page: 1, perPage, offset: 0 })
    const memberIds = new Set(members.map((entry) => entry.user.id))
    const candidates =
      c.get('user').role === 'ADMIN'
        ? (await listUsers(db, c.get('user'), { page: 1, perPage, offset: 0 })).items.filter((candidate) => !memberIds.has(candidate.id))
        : []
    return c.html(projectDetailPage({ user: c.get('user'), project, members, candidates, unreadCount: c.get('unreadCount'), error: banner?.error, notice: banner?.notice }))
  }

  /** 项目对当前用户不可见或不存在：统一 404 页（不泄露存在性） */
  function renderProjectNotFound(c: Context<UiEnv, string>, error: unknown): Response | Promise<Response> {
    if (!(error instanceof AppError) || error.code !== 'NOT_FOUND') throw error
    c.status(404)
    return c.html(
      Layout({
        title: '项目不存在',
        user: c.get('user'),
        unreadCount: c.get('unreadCount'),
        children: html`<main class="page"><p class="alert" role="alert">项目不存在或无权访问。</p></main>`,
      }),
    )
  }

  /** AppError → 错误横幅回显当前页; 状态码按信封映射 */
  function renderAppError(
    c: Context<UiEnv, string>,
    error: unknown,
    render: (banner: { error: string }) => Response | Promise<Response>,
  ): Response | Promise<Response> {
    if (!(error instanceof AppError)) throw error
    c.status(ERROR_STATUS[error.code] as StatusCode)
    return render({ error: error.message })
  }

  function renderLogin(c: Context<UiEnv, string>, error: string, status: 400 | 401) {
    c.status(status)
    return c.html(loginPage({ error }))
  }

  return app
}

interface UiEnv {
  Variables: { user: UserRow; unreadCount: number }
}
