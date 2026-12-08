import { Hono } from 'hono'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { listAuditLogs } from '../services/audit.ts'
import { parsePagination } from '../lib/pagination.ts'
import { requireAuth } from './middleware.ts'
import { toAuditEntryPayload } from './serialize.ts'
import type { ApiEnv } from './types.ts'

/** audit-logs 端点（docs/api-contract.md §6）：ADMIN 与 VIEWER 可读, MEMBER 403（service 层裁决） */
export function auditRoutes(db: NodeSQLiteDatabase) {
  const app = new Hono<ApiEnv>()

  app.get('/audit-logs', requireAuth(db), async (c) => {
    const pagination = parsePagination(new URL(c.req.url).searchParams)
    const { items, total } = await listAuditLogs(db, c.get('user'), pagination)
    return c.json({
      items: items.map(toAuditEntryPayload),
      page: pagination.page,
      perPage: pagination.perPage,
      total,
    })
  })

  return app
}
