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
import { AppError, ERROR_STATUS } from '../lib/errors.ts'
import { SESSION_COOKIE, sessionCookieOptions } from '../lib/cookies.ts'
import { ChangePasswordInput, CreateProjectInput, CreateUserInput, LoginInput, ResetPasswordInput, RoleChangeInput, validationDetails } from '../lib/schemas.ts'
import { Layout } from './layout.ts'
import { loginPage } from './pages/login.ts'
import { profilePage } from './pages/profile.ts'
import { projectDetailPage, projectsPage } from './pages/projects.ts'
import { usersPage } from './pages/users.ts'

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
    await next()
  })

  const requireAdmin = createMiddleware<UiEnv>(async (c, next) => {
    if (c.get('user').role !== 'ADMIN') {
      return c.html(Layout({ title: '无权访问', user: c.get('user'), children: html`<main class="page"><p class="alert" role="alert">仅 ADMIN 可访问用户管理。</p></main>` }), 403)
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

  // ---- Profile（全角色）----

  app.get('/profile', requireSession, (c) => c.html(profilePage({ user: c.get('user') })))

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
      return c.html(profilePage({ user, notice: '密码已修改' }))
    } catch (error) {
      if (error instanceof AppError) {
        c.status(ERROR_STATUS[error.code] as StatusCode)
        return c.html(profilePage({ user, error: error.message }))
      }
      throw error
    }
  })

  async function renderUsers(c: Context<UiEnv, string>, banner?: { error?: string }) {
    const { items } = await listUsers(db, c.get('user'), { page: 1, perPage, offset: 0 })
    return c.html(usersPage({ user: c.get('user'), items, error: banner?.error }))
  }

  async function renderProjects(c: Context<UiEnv, string>, banner?: { error?: string }) {
    const { items } = await listProjects(db, c.get('user'), { page: 1, perPage, offset: 0 }, false)
    return c.html(projectsPage({ user: c.get('user'), items, error: banner?.error }))
  }

  async function renderProjectDetail(c: Context<UiEnv, string>, projectId: string, banner?: { error?: string; notice?: string }) {
    const project = await getProject(db, c.get('user'), projectId)
    const { items: members } = await listMembers(db, c.get('user'), projectId, { page: 1, perPage, offset: 0 })
    const memberIds = new Set(members.map((entry) => entry.user.id))
    const candidates =
      c.get('user').role === 'ADMIN'
        ? (await listUsers(db, c.get('user'), { page: 1, perPage, offset: 0 })).items.filter((candidate) => !memberIds.has(candidate.id))
        : []
    return c.html(projectDetailPage({ user: c.get('user'), project, members, candidates, error: banner?.error, notice: banner?.notice }))
  }

  /** 项目对当前用户不可见或不存在：统一 404 页（不泄露存在性） */
  function renderProjectNotFound(c: Context<UiEnv, string>, error: unknown): Response | Promise<Response> {
    if (!(error instanceof AppError) || error.code !== 'NOT_FOUND') throw error
    c.status(404)
    return c.html(
      Layout({
        title: '项目不存在',
        user: c.get('user'),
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
  Variables: { user: UserRow }
}
