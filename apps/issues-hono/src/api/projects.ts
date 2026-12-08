import { Hono } from 'hono'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import {
  addMember,
  archiveProject,
  createProject,
  getProject,
  listMembers,
  listProjects,
  removeMember,
  type ArchivedFilter,
} from '../services/projects.ts'
import { AddMemberInput, CreateProjectInput, ProjectListQuery } from '../lib/schemas.ts'
import { parsePagination } from '../lib/pagination.ts'
import { requireAuth } from './middleware.ts'
import { toProjectPayload, toUserPayload } from './serialize.ts'
import { validated } from './validate.ts'
import type { ApiEnv } from './types.ts'

/** projects 端点（docs/api-contract.md §6）；可见性与成员保护规则在 service 层裁决 */
export function projectRoutes(db: NodeSQLiteDatabase) {
  const app = new Hono<ApiEnv>()
  const guard = requireAuth(db)

  app.get('/projects', guard, validated('query', ProjectListQuery), async (c) => {
    const archived = toArchivedFilter(c.req.valid('query').archived)
    const pagination = parsePagination(new URL(c.req.url).searchParams)
    const { items, total } = await listProjects(db, c.get('user'), pagination, archived)
    return c.json({
      items: items.map(toProjectPayload),
      page: pagination.page,
      perPage: pagination.perPage,
      total,
    })
  })

  app.post('/projects', guard, validated('json', CreateProjectInput), async (c) => {
    const created = await createProject(db, c.get('user'), c.req.valid('json'))
    return c.json(toProjectPayload(created), 201)
  })

  app.get('/projects/:id', guard, async (c) => {
    const project = await getProject(db, c.get('user'), c.req.param('id'))
    return c.json(toProjectPayload(project))
  })

  app.post('/projects/:id/archive', guard, async (c) => {
    const archived = await archiveProject(db, c.get('user'), c.req.param('id'))
    return c.json(toProjectPayload(archived))
  })

  app.get('/projects/:id/members', guard, async (c) => {
    const pagination = parsePagination(new URL(c.req.url).searchParams)
    const { items, total } = await listMembers(db, c.get('user'), c.req.param('id'), pagination)
    return c.json({
      items: items.map((entry) => toUserPayload(entry.user)),
      page: pagination.page,
      perPage: pagination.perPage,
      total,
    })
  })

  app.post('/projects/:id/members', guard, validated('json', AddMemberInput), async (c) => {
    const { userId, owner } = c.req.valid('json')
    const added = await addMember(db, c.get('user'), c.req.param('id'), userId, owner ?? false)
    return c.json(toUserPayload(added), 201)
  })

  app.delete('/projects/:id/members/:userId', guard, async (c) => {
    await removeMember(db, c.get('user'), c.req.param('id'), c.req.param('userId'))
    return c.body(null, 204)
  })

  return app
}

function toArchivedFilter(value: 'true' | 'false' | 'all' | undefined): ArchivedFilter {
  if (value === 'true') return true
  if (value === 'all') return 'all'
  return false
}
