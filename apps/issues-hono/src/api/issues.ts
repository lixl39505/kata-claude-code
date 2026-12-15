import { Hono } from 'hono'
import type { Context } from 'hono'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import {
  addBlockedEdge,
  attachSubIssue,
  batchIssues,
  createIssue,
  deleteIssue,
  detachSubIssue,
  getIssue,
  listBlockedBy,
  listIssues,
  listSubIssues,
  patchIssue,
  removeBlockedEdge,
  type IssueFilters,
} from '../services/issues.ts'
import { AppError } from '../lib/errors.ts'
import {
  AddBlockedByInput,
  AttachSubIssueInput,
  BatchIssuesInput,
  CreateIssueInput,
  IssueListQuery,
  PatchIssueInput,
  normalizeIssueState,
} from '../lib/schemas.ts'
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
    if (query.closeReason !== undefined) filters.closeReason = query.closeReason
    if (query.assignee !== undefined) {
      // 'me' 解析为当前用户; 其余为 user id 或 'none' 无人负责桶
      filters.assignee = query.assignee === 'me' ? c.get('user').id : query.assignee
    }
    if (query.priority !== undefined) filters.priority = query.priority
    // labels 逗号分隔多值交集 / 'none' 无标签桶（合同 §4）
    if (query.labels !== undefined) {
      filters.labels = query.labels === 'none' ? 'none' : query.labels.split(',').map((label) => label.trim()).filter((label) => label !== '')
    }
    if (query.no_open_blockers === 'true') filters.noOpenBlockers = true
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
      ...(input.labels !== undefined && { labels: input.labels }),
      ...(input.parent !== undefined && { parent: input.parent }),
      ...(input.blockedBy !== undefined && { blockedBy: input.blockedBy }),
    })
    return c.json(toIssuePayload(detail), 201)
  })

  app.get('/issues/:number', guard, async (c) => {
    const number = issueNumber(c)
    const detail = await getIssue(db, c.get('user'), number)
    const payload = toIssuePayload(detail) as Record<string, unknown>
    // include 一次取全（docs/api-contract.md §6）
    const includes = (c.req.query('include') ?? '').split(',').map((name) => name.trim())
    if (includes.includes('comments')) {
      const comments = await listComments(db, c.get('user'), number, { page: 1, perPage: 10_000, offset: 0 })
      payload.comments = comments.items.map(toCommentPayload)
    }
    if (includes.includes('blocked_by')) {
      payload.blockedBy = (await listBlockedBy(db, c.get('user'), number)).map(toIssueSummaryPayload)
    }
    if (includes.includes('children')) {
      payload.children = (await listSubIssues(db, c.get('user'), number)).map(toIssueSummaryPayload)
    }
    return c.json(payload)
  })

  app.patch('/issues/:number', guard, validated('json', PatchIssueInput), async (c) => {
    const input = c.req.valid('json')
    const detail = await patchIssue(db, c.get('user'), issueNumber(c), {
      ...(input.title !== undefined && { title: input.title }),
      ...(input.body !== undefined && { body: input.body }),
      ...(input.labels !== undefined && { labels: input.labels }),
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

  // ---- blocked-by（阻塞边, docs/api-contract.md §6）----

  app.get('/issues/:number/blocked-by', guard, async (c) => {
    const blockers = await listBlockedBy(db, c.get('user'), issueNumber(c))
    return c.json(blockers.map(toIssueSummaryPayload))
  })

  app.post('/issues/:number/blocked-by', guard, validated('json', AddBlockedByInput), async (c) => {
    const { blocker } = c.req.valid('json')
    await addBlockedEdge(db, c.get('user'), issueNumber(c), blocker)
    return c.body(null, 201)
  })

  app.delete('/issues/:number/blocked-by/:blockerNumber', guard, async (c) => {
    await removeBlockedEdge(db, c.get('user'), issueNumber(c), pathNumber(c, 'blockerNumber'))
    return c.body(null, 204)
  })

  // ---- sub-issues（子票, 保序）----

  app.get('/issues/:number/sub-issues', guard, async (c) => {
    const children = await listSubIssues(db, c.get('user'), issueNumber(c))
    return c.json(children.map(toIssueSummaryPayload))
  })

  app.post('/issues/:number/sub-issues', guard, validated('json', AttachSubIssueInput), async (c) => {
    const { child } = c.req.valid('json')
    await attachSubIssue(db, c.get('user'), issueNumber(c), child)
    return c.body(null, 201)
  })

  app.delete('/issues/:number/sub-issues/:childNumber', guard, async (c) => {
    await detachSubIssue(db, c.get('user'), issueNumber(c), pathNumber(c, 'childNumber'))
    return c.body(null, 204)
  })

  return app
}

/** 路径参数编号解析：非正整数按 VALIDATION_ERROR（与 issue 编号一致） */
function pathNumber(c: Context<ApiEnv, string>, name: string): number {
  const raw = Number(c.req.param(name))
  if (!Number.isInteger(raw) || raw < 1) {
    throw new AppError('VALIDATION_ERROR', '编号不合法', { [name]: '必须为正整数' })
  }
  return raw
}

function issueNumber(c: Context<ApiEnv, string>): number {
  return pathNumber(c, 'number')
}
