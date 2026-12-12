import { getCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { getSessionUser } from '../services/auth.ts'
import { authenticateToken } from '../services/api-tokens.ts'
import { AppError } from '../lib/errors.ts'
import { SESSION_COOKIE } from '../lib/cookies.ts'
import type { ApiEnv } from './types.ts'

export { SESSION_COOKIE, sessionCookieOptions } from '../lib/cookies.ts'

/**
 * API 轨认证：会话 cookie 与 Bearer Token 两类凭证等价接受（docs/api-contract.md §2）。
 * 带 Authorization 头走 Token 轨（无效 / 已撤销 / 归属用户已删除 → 401）,
 * 否则走会话轨。权限完全继承归属用户（requirements「API Token」）。
 */
export function requireAuth(db: NodeSQLiteDatabase) {
  return createMiddleware<ApiEnv>(async (c, next) => {
    const authorization = c.req.header('authorization')
    if (authorization !== undefined) {
      const scheme = authorization.slice(0, 7).toUpperCase()
      const token = scheme === 'BEARER ' ? authorization.slice(7).trim() : ''
      const user = token === '' ? null : await authenticateToken(db, token)
      if (!user) throw new AppError('UNAUTHENTICATED', '未认证')
      c.set('user', user)
      c.set('sessionId', null)
      await next()
      return
    }
    const sessionId = getCookie(c, SESSION_COOKIE)
    const user = sessionId ? await getSessionUser(db, sessionId) : null
    if (!sessionId || !user) throw new AppError('UNAUTHENTICATED', '未认证')
    c.set('sessionId', sessionId)
    c.set('user', user)
    await next()
  })
}
