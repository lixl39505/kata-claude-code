import { Hono } from 'hono'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { type } from 'arktype'
import { createApiToken, listApiTokens, revokeApiToken } from '../services/api-tokens.ts'
import { requireAuth } from './middleware.ts'
import { toApiTokenViewPayload } from './serialize.ts'
import { validated } from './validate.ts'
import type { ApiEnv } from './types.ts'

const CreateApiTokenInput = type({ 'name?': 'string' })

/** api-tokens 端点（docs/api-contract.md §6）：明文仅创建响应出现一次; 全角色可管理自己的 */
export function apiTokenRoutes(db: NodeSQLiteDatabase) {
  const app = new Hono<ApiEnv>()
  const guard = requireAuth(db)

  app.get('/api-tokens', guard, async (c) => {
    const { items } = await listApiTokens(db, c.get('user'))
    return c.json(items.map(toApiTokenViewPayload))
  })

  app.post('/api-tokens', guard, validated('json', CreateApiTokenInput), async (c) => {
    const { token, row } = await createApiToken(db, c.get('user'), c.req.valid('json').name)
    return c.json({ token, tokenView: toApiTokenViewPayload(row) }, 201)
  })

  app.delete('/api-tokens/:id', guard, async (c) => {
    await revokeApiToken(db, c.get('user'), c.req.param('id'))
    return c.body(null, 204)
  })

  return app
}
