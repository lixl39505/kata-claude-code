import { Hono } from 'hono'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { createComment, listComments, deleteComment } from '../services/comments.ts'
import { CreateCommentInput } from '../lib/schemas.ts'
import { parsePagination } from '../lib/pagination.ts'
import { requireAuth } from './middleware.ts'
import { toCommentPayload } from './serialize.ts'
import { validated } from './validate.ts'
import type { ApiEnv } from './types.ts'

/** comments 端点（docs/api-contract.md §6）：权限矩阵在 service 层裁决 */
export function commentRoutes(db: NodeSQLiteDatabase) {
  const app = new Hono<ApiEnv>()
  const guard = requireAuth(db)

  app.get('/issues/:number/comments', guard, async (c) => {
    const pagination = parsePagination(new URL(c.req.url).searchParams)
    const { items, total } = await listComments(db, c.get('user'), Number(c.req.param('number')), pagination)
    return c.json({
      items: items.map(toCommentPayload),
      page: pagination.page,
      perPage: pagination.perPage,
      total,
    })
  })

  app.post('/issues/:number/comments', guard, validated('json', CreateCommentInput), async (c) => {
    const created = await createComment(db, c.get('user'), Number(c.req.param('number')), c.req.valid('json').content)
    return c.json(toCommentPayload(created), 201)
  })

  app.delete('/issues/:number/comments/:commentId', guard, async (c) => {
    await deleteComment(db, c.get('user'), Number(c.req.param('number')), c.req.param('commentId'))
    return c.body(null, 204)
  })

  return app
}
