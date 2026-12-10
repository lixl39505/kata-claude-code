import { Hono } from 'hono'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { getDashboard } from '../services/dashboard.ts'
import { requireAuth } from './middleware.ts'
import type { ApiEnv } from './types.ts'

/** dashboard 端点（docs/api-contract.md §6）：全角色只读, 范围受 Project 访问边界限制 */
export function dashboardRoutes(db: NodeSQLiteDatabase) {
  const app = new Hono<ApiEnv>()
  const guard = requireAuth(db)

  app.get('/dashboard', guard, async (c) => {
    const project = c.req.query('project')
    const stats = await getDashboard(db, c.get('user'), project)
    return c.json(stats)
  })

  return app
}
