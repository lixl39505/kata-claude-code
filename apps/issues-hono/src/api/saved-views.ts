import { Hono } from 'hono'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { createSavedView, deleteSavedView, listSavedViews, parseSavedViewQuery } from '../services/saved-views.ts'
import { CreateSavedViewInput } from '../lib/schemas.ts'
import { parsePagination } from '../lib/pagination.ts'
import { requireAuth } from './middleware.ts'
import { toSavedViewPayload } from './serialize.ts'
import { validated } from './validate.ts'
import type { ApiEnv } from './types.ts'

/** saved-views 端点（docs/api-contract.md §6）：仅自己的视图; 使用 = 客户端以 query 请求 GET /issues */
export function savedViewRoutes(db: NodeSQLiteDatabase) {
  const app = new Hono<ApiEnv>()
  const guard = requireAuth(db)

  app.get('/saved-views', guard, async (c) => {
    const pagination = parsePagination(new URL(c.req.url).searchParams)
    const { items, total } = await listSavedViews(db, c.get('user'), pagination)
    return c.json({
      items: items.map(toSavedViewPayload),
      page: pagination.page,
      perPage: pagination.perPage,
      total,
    })
  })

  app.post('/saved-views', guard, validated('json', CreateSavedViewInput), async (c) => {
    const input = c.req.valid('json')
    // 白名单外的键（含分页参数 / M6 才有的 labels 等）由 service 统一 400
    const view = await createSavedView(db, c.get('user'), input.name, parseSavedViewQuery(input.query))
    return c.json(toSavedViewPayload(view), 201)
  })

  app.delete('/saved-views/:id', guard, async (c) => {
    await deleteSavedView(db, c.get('user'), c.req.param('id'))
    return c.body(null, 204)
  })

  return app
}
