import { Hono } from 'hono'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { changeOwnPassword } from '../services/users.ts'
import { ChangePasswordInput } from '../lib/schemas.ts'
import { requireAuth } from './middleware.ts'
import { validated } from './validate.ts'
import type { ApiEnv } from './types.ts'

/** me 端点（docs/api-contract.md §6）：全角色可用, 仅操作自己 */
export function meRoutes(db: NodeSQLiteDatabase) {
  const app = new Hono<ApiEnv>()

  app.patch('/me/password', requireAuth(db), validated('json', ChangePasswordInput), async (c) => {
    const { currentPassword, newPassword } = c.req.valid('json')
    await changeOwnPassword(db, c.get('user').id, currentPassword, newPassword)
    return c.body(null, 204)
  })

  return app
}
