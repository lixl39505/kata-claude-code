import { Hono } from 'hono'
import type { Context } from 'hono'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import {
  batchIssues,
  createIssue,
  deleteIssue,
  getIssue,
  listIssues,
  patchIssue,
  type IssueFilters,
} from '../services/issues.ts'
import { AppError } from '../lib/errors.ts'
import { BatchIssuesInput, CreateIssueInput, IssueListQuery, PatchIssueInput, normalizeIssueState } from '../lib/schemas.ts'
import { parsePagination } from '../lib/pagination.ts'
import { requireAuth } from './middleware.ts'
import { toCommentPayload, toIssuePayload, toIssueSummaryPayload } from './serialize.ts'
import { listComments } from '../services/comments.ts'
import { validated } from './validate.ts'
import type { ApiEnv } from './types.ts'

/** issues 端点（docs/api-contract.md §6）：状态机 / 权限矩阵 / 认领竞态在 service 层裁决 */
export function issueRoutes(db: NodeSQLiteDatabase) {
  const app = new Hono<ApiEnv>()
  const guard = requireAuth(db)

  app.get('/issues', guard, validated('query', IssueListQuery), async (c) => {
    const query = c.req.valid('query')
    const filters: IssueFilters = {}
    if (query.project !== undefined) filters.projectId = query.project
    if (query.state !== undefined) filters.state = normalizeIssueState(query.state)
    if (query.assignee !== undefined) {
      // 'me' 解析为当前用户; 其余为 user id 或 'none' 无人负责桶
      filters.assignee = query.assignee === 'me' ? c.get('user').id : query.assignee
    }
    if (query.priority !== undefined) filters.priority = query.priority
    const pagination = parsePagination(new URL(c.req.url).searchParams)
    const { items, total } = await listIssues(
      db,
      c.get('user'),
      filters,
      query.sort ?? 'number',
      query.order ?? 'asc',
      pagination,
    )
    return c.json({
      items: items.map(toIssueSummaryPayload),
      page: pagination.page,
      perPage: pagination.perPage,
      total,
    })
  })

  app.post('/issues', guard, validated('json', CreateIssueInput), async (c) => {
    const input = c.req.valid('json')
    const detail = await createIssue(db, c.get('user'), {
      projectId: input.project,
      title: input.title,
      body: input.body,
      priority: input.priority ?? 'MEDIUM',
      assignee: input.assignee ?? null,
    })
    return c.json(toIssuePayload(detail), 201)
  })

  app.get('/issues/:number', guard, async (c) => {
    const number = issueNumber(c)
    const detail = await getIssue(db, c.get('user'), number)
    const payload = toIssuePayload(detail) as Record<string, unknown>
    // include=comments 一次取全（docs/api-contract.md §6）; blocked_by / children 自 M6
    const includes = (c.req.query('include') ?? '').split(',').map((name) => name.trim())
    if (includes.includes('comments')) {
      const comments = await listComments(db, c.get('user'), number, { page: 1, perPage: 10_000, offset: 0 })
      payload.comments = comments.items.map(toCommentPayload)
    }
    return c.json(payload)
  })

  app.patch('/issues/:number', guard, validated('json', PatchIssueInput), async (c) => {
    const input = c.req.valid('json')
    const detail = await patchIssue(db, c.get('user'), issueNumber(c), {
      ...(input.title !== undefined && { title: input.title }),
      ...(input.body !== undefined && { body: input.body }),
      ...(input.priority !== undefined && { priority: input.priority }),
      ...('assignee' in input && { assignee: input.assignee }),
      ...('state' in input && { state: normalizeIssueState(input.state!) }),
      ...('closeReason' in input && { closeReason: input.closeReason }),
    })
    return c.json(toIssuePayload(detail))
  })

  app.delete('/issues/:number', guard, async (c) => {
    await deleteIssue(db, c.get('user'), issueNumber(c))
    return c.body(null, 204)
  })

  app.post('/issues/batch', guard, validated('json', BatchIssuesInput), async (c) => {
    const { ids, patch } = c.req.valid('json')
    const supported = ['state', 'closeReason', 'assignee']
    const keys = Object.keys(patch)
    const unsupported = keys.filter((key) => !supported.includes(key))
    if (unsupported.length > 0 || keys.length === 0) {
      throw new AppError('VALIDATION_ERROR', 'patch 为空或含批量不支持的字段', {
        patch: unsupported.length > 0 ? `不支持字段: ${unsupported.join(', ')}` : '至少提供一个字段',
      })
    }
    const results = await batchIssues(db, c.get('user'), ids, {
      ...('state' in patch && { state: normalizeIssueState(patch.state!) }),
      ...('closeReason' in patch && { closeReason: patch.closeReason }),
      ...('assignee' in patch && { assignee: patch.assignee }),
    })
    return c.json({
      results: results.map((item) =>
        item.ok
          ? { number: item.number, ok: true, issue: toIssuePayload(item.issue) }
          : { number: item.number, ok: false, error: { code: item.error.code, message: item.error.message } },
      ),
    })
  })

  return app
}

function issueNumber(c: Context<ApiEnv, string>): number {
  const raw = Number(c.req.param('number'))
  if (!Number.isInteger(raw) || raw < 1) {
    throw new AppError('VALIDATION_ERROR', 'Issue 编号不合法', { number: '必须为正整数' })
  }
  return raw
}
