import { randomUUID } from 'node:crypto'
import { Hono } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { AppError, ERROR_STATUS, errorBody } from '../lib/errors.ts'
import { apiTokenRoutes } from './api-tokens.ts'
import { auditRoutes } from './audit.ts'
import { authRoutes } from './auth.ts'
import { commentRoutes } from './comments.ts'
import { dashboardRoutes } from './dashboard.ts'
import { issueRoutes } from './issues.ts'
import { meRoutes } from './me.ts'
import { notificationRoutes } from './notifications.ts'
import { projectRoutes } from './projects.ts'
import { savedViewRoutes } from './saved-views.ts'
import { userRoutes } from './users.ts'
import type { ApiEnv } from './types.ts'

/** JSON 子应用：挂载于 /api/v1, 实现docs/api-contract.md；错误统一走 7 错误码信封 */
export function createApiApp(db: NodeSQLiteDatabase) {
  const api = new Hono<ApiEnv>()

  api.use(async (c, next) => {
    c.set('requestId', randomUUID())
    await next()
  })

  api.onError((error, c) => {
    const requestId = c.get('requestId')
    if (error instanceof AppError) {
      return c.json(
        errorBody(error.code, error.message, error.details, requestId),
        ERROR_STATUS[error.code] as ContentfulStatusCode,
      )
    }
    console.error(error)
    return c.json(errorBody('INTERNAL', '内部错误', undefined, requestId), 500)
  })

  api.route('/', authRoutes(db))
  api.route('/', userRoutes(db))
  api.route('/', meRoutes(db))
  api.route('/', projectRoutes(db))
  api.route('/', issueRoutes(db))
  api.route('/', commentRoutes(db))
  api.route('/', auditRoutes(db))
  api.route('/', notificationRoutes(db))
  api.route('/', savedViewRoutes(db))
  api.route('/', dashboardRoutes(db))
  api.route('/', apiTokenRoutes(db))
  return api
}
