import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createApp } from '../app.ts'
import { insertUser, setupDb } from '../db/testing.ts'
import { users } from '../db/schema.ts'
import { login } from '../services/auth.ts'
import type { UserRow } from '../services/auth.ts'
import { addMember, createProject } from '../services/projects.ts'
import { createIssue } from '../services/issues.ts'

interface Fixture {
  db: Awaited<ReturnType<typeof setupDb>>
  app: ReturnType<typeof createApp>
  adminCookie: string
  admin: UserRow
  member: UserRow
  memberCookie: string
  viewer: UserRow
  project: { id: string; key: string }
  issueNumber: number
}

async function setup(): Promise<Fixture> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { role: 'MEMBER', name: 'Member' })
  const viewer = await insertUser(db, { role: 'VIEWER', name: 'Viewer' })
  const project = await createProject(db, admin, { name: 'Alpha', key: 'alpha5' })
  await addMember(db, admin, project.id, member.id)
  await addMember(db, admin, project.id, viewer.id)
  const adminLogin = await login(db, { email: 'admin', password: 'admin123' })
  const memberLogin = await login(db, { email: member.email, password: 'password-8a' })
  const app = createApp(db)
  const created = await app.request('/api/v1/issues', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: `issues_session=${adminLogin.sessionId}` },
    body: JSON.stringify({ project: project.id, title: 'M5 票', body: '正文' }),
  })
  const issueNumber = ((await created.json()) as { number: number }).number
  return {
    db,
    app,
    adminCookie: `issues_session=${adminLogin.sessionId}`,
    admin,
    member,
    memberCookie: `issues_session=${memberLogin.sessionId}`,
    viewer,
    project: { id: project.id, key: project.key },
    issueNumber,
  }
}

async function cookieOf(fixture: Fixture, user: UserRow): Promise<string> {
  const { sessionId } = await login(fixture.db, { email: user.email, password: 'password-8a' })
  return `issues_session=${sessionId}`
}

// ---------- notifications ----------

test('notifications: 评论 @ 提及与改派产生通知, 列表 / 未读数 / 形状符合合同', async () => {
  const fx = await setup()
  // member 评论 @Admin → admin 得 MENTION
  const comment = await fx.app.request(`/api/v1/issues/${fx.issueNumber}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
    body: JSON.stringify({ content: '@Admin 请看' }),
  })
  const commentId = ((await comment.json()) as { id: string }).id
  // admin 把票改派给 member → member 得 ASSIGNEE_CHANGED
  await fx.app.request(`/api/v1/issues/${fx.issueNumber}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ assignee: fx.member.id }),
  })

  const adminList = await fx.app.request('/api/v1/notifications', { headers: { cookie: fx.adminCookie } })
  assert.equal(adminList.status, 200)
  const adminPage = (await adminList.json()) as { items: Record<string, unknown>[]; page: number; perPage: number; total: number }
  assert.equal(adminPage.total, 1)
  const mention = adminPage.items[0]!
  assert.equal(mention.type, 'MENTION')
  assert.equal(mention.issueNumber, fx.issueNumber)
  assert.equal(mention.commentId, commentId, 'MENTION 携带评论锚点')
  assert.equal(mention.read, false)
  assert.equal(JSON.stringify(adminPage).includes('userId'), false, '内部归属字段不外露')

  const memberList = await fx.app.request('/api/v1/notifications', { headers: { cookie: fx.memberCookie } })
  const memberPage = (await memberList.json()) as { items: Record<string, unknown>[]; total: number }
  assert.equal(memberPage.total, 1, '通知互相隔离')
  assert.equal((memberPage.items[0]!).type, 'ASSIGNEE_CHANGED')
  assert.equal('commentId' in (memberPage.items[0]!), false, 'ASSIGNEE_CHANGED 无 commentId')

  const unread = await fx.app.request('/api/v1/notifications/unread-count', { headers: { cookie: fx.adminCookie } })
  assert.equal(((await unread.json()) as { count: number }).count, 1)
})

test('notifications: 单条已读 204 / 他人 404 / 幂等; 批量与全部已读; 401 与 400', async () => {
  const fx = await setup()
  const other = await insertUser(fx.db, { name: 'Other' })
  const otherCookie = await cookieOf(fx, other)
  // 造一条 admin 通知（member @Admin）; 无关用户无通知
  await fx.app.request(`/api/v1/issues/${fx.issueNumber}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
    body: JSON.stringify({ content: '@Admin ping' }),
  })
  const others = await fx.app.request('/api/v1/notifications', { headers: { cookie: otherCookie } })
  assert.equal(((await others.json()) as { total: number }).total, 0, '无关用户无通知')

  const mine = await fx.app.request('/api/v1/notifications', { headers: { cookie: fx.adminCookie } })
  const id = (((await mine.json()) as { items: Record<string, unknown>[] }).items[0]!).id as string

  assert.equal(
    (await fx.app.request(`/api/v1/notifications/${id}/read`, { method: 'POST', headers: { cookie: fx.adminCookie } })).status,
    204,
  )
  assert.equal(
    (await fx.app.request(`/api/v1/notifications/${id}/read`, { method: 'POST', headers: { cookie: fx.adminCookie } })).status,
    204,
    '重复已读幂等',
  )
  const unread = await fx.app.request('/api/v1/notifications/unread-count', { headers: { cookie: fx.adminCookie } })
  assert.equal(((await unread.json()) as { count: number }).count, 0)
  assert.equal(
    (await fx.app.request(`/api/v1/notifications/${id}/read`, { method: 'POST', headers: { cookie: otherCookie } })).status,
    404,
    '他人通知不泄露存在性',
  )
  assert.equal(
    (await fx.app.request('/api/v1/notifications/no-such/read', { method: 'POST', headers: { cookie: fx.adminCookie } })).status,
    404,
  )

  // batch-read：幽灵 / 不存在 id 静默跳过, 不触碰他人通知
  await fx.app.request(`/api/v1/issues/${fx.issueNumber}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ content: '@Member 与 @Other 都收到' }),
  })
  const batch = await fx.app.request('/api/v1/notifications/batch-read', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ ids: ['ghost', 'no-such'] }),
  })
  assert.equal(batch.status, 204)
  const otherUnread = await fx.app.request('/api/v1/notifications/unread-count', { headers: { cookie: otherCookie } })
  assert.equal(((await otherUnread.json()) as { count: number }).count, 1, 'admin 的 batch-read 不触碰他人通知')
  const adminUnread = await fx.app.request('/api/v1/notifications/unread-count', { headers: { cookie: fx.adminCookie } })
  assert.equal(((await adminUnread.json()) as { count: number }).count, 0)

  assert.equal(
    (
      await fx.app.request('/api/v1/notifications/batch-read', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
        body: JSON.stringify({ ids: [] }),
      })
    ).status,
    400,
    '空 ids 校验失败',
  )
  assert.equal(
    (
      await fx.app.request('/api/v1/notifications/batch-read', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
        body: JSON.stringify({}),
      })
    ).status,
    400,
  )

  // read-all：admin 再得一条后全读, 他人的不受影响
  await fx.app.request(`/api/v1/issues/${fx.issueNumber}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
    body: JSON.stringify({ content: '@Admin again' }),
  })
  const beforeAll = await fx.app.request('/api/v1/notifications/unread-count', { headers: { cookie: fx.adminCookie } })
  assert.equal(((await beforeAll.json()) as { count: number }).count, 1)
  assert.equal((await fx.app.request('/api/v1/notifications/read-all', { method: 'POST', headers: { cookie: fx.adminCookie } })).status, 204)
  const afterAll = await fx.app.request('/api/v1/notifications/unread-count', { headers: { cookie: fx.adminCookie } })
  assert.equal(((await afterAll.json()) as { count: number }).count, 0)
  const otherAfter = await fx.app.request('/api/v1/notifications/unread-count', { headers: { cookie: otherCookie } })
  assert.equal(((await otherAfter.json()) as { count: number }).count, 1, 'read-all 仅自己')

  assert.equal((await fx.app.request('/api/v1/notifications')).status, 401)
})

// ---------- saved-views ----------

test('saved-views: CRUD + 仅自己 + query 校验（未知键 400, 非法值 400）', async () => {
  const fx = await setup()
  const created = await fx.app.request('/api/v1/saved-views', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ name: '高优待办', query: { priority: 'HIGH', sort: 'priority', order: 'desc' } }),
  })
  assert.equal(created.status, 201)
  const view = (await created.json()) as Record<string, unknown>
  assert.equal(view.name, '高优待办')
  assert.deepEqual(view.query, { priority: 'HIGH', sort: 'priority', order: 'desc' })
  assert.equal(typeof view.id, 'string')
  const viewId = view.id as string

  const list = await fx.app.request('/api/v1/saved-views', { headers: { cookie: fx.adminCookie } })
  const page = (await list.json()) as { items: Record<string, unknown>[]; total: number }
  assert.equal(page.total, 1)

  // 未知键整体拒绝（M6 起 labels / no_open_blockers 为合法视图参数, 分页参数仍不入视图）
  assert.equal(
    (
      await fx.app.request('/api/v1/saved-views', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
        body: JSON.stringify({ name: 'x', query: { bogus_key: 'x' } }),
      })
    ).status,
    400,
  )
  // 非法值走 arktype 校验
  assert.equal(
    (
      await fx.app.request('/api/v1/saved-views', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
        body: JSON.stringify({ name: 'x', query: { state: 'bogus' } }),
      })
    ).status,
    400,
  )
  // closeReason 非法枚举（OTHER 不是合同枚举值）同样拒绝（smell 7 直接用例）
  assert.equal(
    (
      await fx.app.request('/api/v1/saved-views', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
        body: JSON.stringify({ name: 'x', query: { closeReason: 'OTHER' } }),
      })
    ).status,
    400,
  )
  assert.equal(
    (
      await fx.app.request('/api/v1/saved-views', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
        body: JSON.stringify({ name: '', query: {} }),
      })
    ).status,
    400,
    'name 必填',
  )

  // 保存的 query 可直接用于 GET /issues（使用视图 = 以 query 请求列表）
  await createIssue(fx.db, fx.admin, { projectId: fx.project.id, title: '高优票', body: '', priority: 'HIGH', assignee: null })
  const query = view.query as Record<string, string>
  const search = new URLSearchParams(query).toString()
  const applied = await fx.app.request(`/api/v1/issues?${search}`, { headers: { cookie: fx.adminCookie } })
  assert.equal(((await applied.json()) as { total: number }).total, 1, '按存储参数查询')

  // closeReason 已入视图白名单（合同 §4 列表参数）: 存取往返
  const reasonView = await fx.app.request('/api/v1/saved-views', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ name: '弃置票', query: { state: 'closed', closeReason: 'NOT_PLANNED' } }),
  })
  assert.equal(reasonView.status, 201)
  const reasonQuery = ((await reasonView.json()) as { query: Record<string, string> }).query
  assert.deepEqual(reasonQuery, { state: 'closed', closeReason: 'NOT_PLANNED' })
  await fx.app.request(`/api/v1/issues/${fx.issueNumber}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ state: 'CLOSED', closeReason: 'NOT_PLANNED' }),
  })
  const reasonApplied = await fx.app.request(`/api/v1/issues?${new URLSearchParams(reasonQuery).toString()}`, {
    headers: { cookie: fx.adminCookie },
  })
  const reasonPage = (await reasonApplied.json()) as { items: { number: number }[]; total: number }
  assert.equal(reasonPage.total, 1)
  assert.equal(reasonPage.items[0]!.number, fx.issueNumber, '按 closeReason 视图查询命中')

  // 仅自己可见 / 可删
  const memberList = await fx.app.request('/api/v1/saved-views', { headers: { cookie: fx.memberCookie } })
  assert.equal(((await memberList.json()) as { total: number }).total, 0)
  assert.equal(
    (await fx.app.request(`/api/v1/saved-views/${viewId}`, { method: 'DELETE', headers: { cookie: fx.memberCookie } })).status,
    404,
    '他人视图 404',
  )
  assert.equal(
    (await fx.app.request(`/api/v1/saved-views/no-such`, { method: 'DELETE', headers: { cookie: fx.adminCookie } })).status,
    404,
  )
  assert.equal((await fx.app.request(`/api/v1/saved-views/${viewId}`, { method: 'DELETE', headers: { cookie: fx.adminCookie } })).status, 204)
  assert.equal((await fx.app.request('/api/v1/saved-views')).status, 401)
})

// ---------- dashboard ----------

test('dashboard: 形状与统计正确, 访问边界收敛, 指定不可访问 project → 404', async () => {
  const fx = await setup()
  const high = await createIssue(fx.db, fx.admin, { projectId: fx.project.id, title: '高优', body: '', priority: 'HIGH', assignee: null })
  const closedOne = await fx.app.request(`/api/v1/issues/${high.issue.number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ state: 'CLOSED', closeReason: 'NOT_PLANNED' }),
  })
  assert.equal(closedOne.status, 200)

  // 第二个 project（member 无成员关系）造一张 DUPLICATE 关闭票
  const p2 = await createProject(fx.db, fx.admin, { name: 'Beta', key: 'beta5' })
  const dup = await createIssue(fx.db, fx.admin, { projectId: p2.id, title: 'dup', body: '', priority: 'LOW', assignee: null })
  await fx.app.request(`/api/v1/issues/${dup.issue.number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ state: 'CLOSED', closeReason: 'DUPLICATE' }),
  })

  const adminAll = await fx.app.request('/api/v1/dashboard', { headers: { cookie: fx.adminCookie } })
  assert.deepEqual(await adminAll.json(), {
    totalIssues: 3,
    openCount: 1,
    closedCount: 2,
    closeReasons: { COMPLETED: 0, NOT_PLANNED: 1, DUPLICATE: 1 },
  })

  const memberAll = await fx.app.request('/api/v1/dashboard', { headers: { cookie: fx.memberCookie } })
  assert.deepEqual(await memberAll.json(), {
    totalIssues: 2,
    openCount: 1,
    closedCount: 1,
    closeReasons: { COMPLETED: 0, NOT_PLANNED: 1, DUPLICATE: 0 },
  }, 'MEMBER 仅所属 Project')

  const scoped = await fx.app.request(`/api/v1/dashboard?project=${fx.project.id}`, { headers: { cookie: fx.memberCookie } })
  assert.equal(((await scoped.json()) as { totalIssues: number }).totalIssues, 2)

  assert.equal(
    (await fx.app.request(`/api/v1/dashboard?project=${p2.id}`, { headers: { cookie: fx.memberCookie } })).status,
    404,
    '不可访问 project 统一 404',
  )
  assert.equal((await fx.app.request('/api/v1/dashboard')).status, 401)
})

// ---------- users POST 补 name 唯一（切片 1 合同变更的 API 轨覆盖） ----------

test('POST /users: name 已存在 → 409 CONFLICT', async () => {
  const fx = await setup()
  const res = await fx.app.request('/api/v1/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ name: 'Admin', email: 'new@x.dev', role: 'MEMBER', password: 'password-8a' }),
  })
  assert.equal(res.status, 409)
  const body = (await res.json()) as { code: string }
  assert.equal(body.code, 'CONFLICT')
})
