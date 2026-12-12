import { Hono } from 'hono'
import { setCookie } from 'hono/cookie'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { login, logout } from '../services/auth.ts'
import { LoginInput } from '../lib/schemas.ts'
import { requireAuth, SESSION_COOKIE, sessionCookieOptions } from './middleware.ts'
import { toUserPayload } from './serialize.ts'
import { validated } from './validate.ts'
import type { ApiEnv } from './types.ts'

/** auth 端点（docs/api-contract.md §6）：普通用户 email 登录, Bootstrap Admin 以登录名 admin 登录 */
export function authRoutes(db: NodeSQLiteDatabase) {
  const app = new Hono<ApiEnv>()
  const secure = process.env.NODE_ENV === 'production'

  app.post('/auth/login', validated('json', LoginInput), async (c) => {
    const { user, sessionId } = await login(db, c.req.valid('json'))
    setCookie(c, SESSION_COOKIE, sessionId, sessionCookieOptions(secure))
    return c.json(toUserPayload(user))
  })

  app.post('/auth/logout', requireAuth(db), async (c) => {
    // Bearer Token 轨无会话（sessionId null）→ 登出为无操作, 仅清 cookie
    const sessionId = c.get('sessionId')
    if (sessionId !== null) await logout(db, sessionId)
    setCookie(c, SESSION_COOKIE, '', { ...sessionCookieOptions(secure), maxAge: 0 })
    return c.body(null, 204)
  })

  app.get('/auth/me', requireAuth(db), (c) => c.json(toUserPayload(c.get('user'))))

  return app
}
