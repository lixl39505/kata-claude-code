import { getCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { getSessionUser } from '../services/auth.ts'
import { AppError } from '../lib/errors.ts'
import { SESSION_COOKIE } from '../lib/cookies.ts'
import type { ApiEnv } from './types.ts'

export { SESSION_COOKIE, sessionCookieOptions } from '../lib/cookies.ts'

/** 会话认证中间件：API 轨 M1 只认会话 cookie, Bearer 凭证轨自 M6 起在此等价接入 */
export function requireAuth(db: NodeSQLiteDatabase) {
  return createMiddleware<ApiEnv>(async (c, next) => {
    const sessionId = getCookie(c, SESSION_COOKIE)
    const user = sessionId ? await getSessionUser(db, sessionId) : null
    if (!sessionId || !user) throw new AppError('UNAUTHENTICATED', '未认证')
    c.set('sessionId', sessionId)
    c.set('user', user)
    await next()
  })
}
