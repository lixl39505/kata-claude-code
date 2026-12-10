import { Hono } from 'hono'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationsRead,
} from '../services/notifications.ts'
import { BatchReadNotificationsInput } from '../lib/schemas.ts'
import { parsePagination } from '../lib/pagination.ts'
import { requireAuth } from './middleware.ts'
import { toNotificationPayload } from './serialize.ts'
import { validated } from './validate.ts'
import type { ApiEnv } from './types.ts'

/** notifications 端点（docs/api-contract.md §6）：只能操作自己的通知, 权限在 service 层裁决 */
export function notificationRoutes(db: NodeSQLiteDatabase) {
  const app = new Hono<ApiEnv>()
  const guard = requireAuth(db)

  app.get('/notifications', guard, async (c) => {
    const pagination = parsePagination(new URL(c.req.url).searchParams)
    const { items, total } = await listNotifications(db, c.get('user'), pagination)
    return c.json({
      items: items.map(toNotificationPayload),
      page: pagination.page,
      perPage: pagination.perPage,
      total,
    })
  })

  app.get('/notifications/unread-count', guard, async (c) =>
    c.json({ count: await countUnreadNotifications(db, c.get('user').id) }),
  )

  app.post('/notifications/batch-read', guard, validated('json', BatchReadNotificationsInput), async (c) => {
    await markNotificationsRead(db, c.get('user'), c.req.valid('json').ids)
    return c.body(null, 204)
  })

  app.post('/notifications/read-all', guard, async (c) => {
    await markAllNotificationsRead(db, c.get('user'))
    return c.body(null, 204)
  })

  app.post('/notifications/:id/read', guard, async (c) => {
    await markNotificationRead(db, c.get('user'), c.req.param('id'))
    return c.body(null, 204)
  })

  return app
}
