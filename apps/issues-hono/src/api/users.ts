import { Hono } from 'hono'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { changeUserRole, createUser, listUsers, resetUserPassword, softDeleteUser } from '../services/users.ts'
import { CreateUserInput, ResetPasswordInput, RoleChangeInput } from '../lib/schemas.ts'
import { parsePagination } from '../lib/pagination.ts'
import { requireAuth } from './middleware.ts'
import { toUserPayload } from './serialize.ts'
import { validated } from './validate.ts'
import type { ApiEnv } from './types.ts'

/** users 端点（docs/api-contract.md §6, ADMIN 专属）；权限与保护规则在 service 层裁决 */
export function userRoutes(db: NodeSQLiteDatabase) {
  const app = new Hono<ApiEnv>()
  const guard = requireAuth(db)

  app.get('/users', guard, async (c) => {
    const pagination = parsePagination(new URL(c.req.url).searchParams)
    const { items, total } = await listUsers(db, c.get('user'), pagination)
    return c.json({
      items: items.map(toUserPayload),
      page: pagination.page,
      perPage: pagination.perPage,
      total,
    })
  })

  app.post('/users', guard, validated('json', CreateUserInput), async (c) => {
    const created = await createUser(db, c.get('user'), c.req.valid('json'))
    return c.json(toUserPayload(created), 201)
  })

  app.patch('/users/:id/role', guard, validated('json', RoleChangeInput), async (c) => {
    const updated = await changeUserRole(db, c.get('user'), c.req.param('id'), c.req.valid('json').role)
    return c.json(toUserPayload(updated))
  })

  app.delete('/users/:id', guard, async (c) => {
    await softDeleteUser(db, c.get('user'), c.req.param('id'))
    return c.body(null, 204)
  })

  app.post('/users/:id/reset-password', guard, validated('json', ResetPasswordInput), async (c) => {
    await resetUserPassword(db, c.get('user'), c.req.param('id'), c.req.valid('json').newPassword)
    return c.body(null, 204)
  })

  return app
}
