import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createApp } from '../app.ts'
import { insertUser, setupDb } from '../db/testing.ts'
import { users } from '../db/schema.ts'
import { login } from '../services/auth.ts'
import type { UserRow } from '../services/auth.ts'
import { addMember, createProject } from '../services/projects.ts'
import type { ProjectRow } from '../services/projects.ts'

interface Fixture {
  db: Awaited<ReturnType<typeof setupDb>>
  app: ReturnType<typeof createApp>
  admin: UserRow
  adminCookie: string
  member: UserRow
  viewer: UserRow
  project: ProjectRow
}

async function setup(): Promise<Fixture> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { role: 'MEMBER', name: 'Member' })
  const viewer = await insertUser(db, { role: 'VIEWER', name: 'Viewer' })
  const project = await createProject(db, admin, { name: 'Alpha', key: 'alpha' })
  await addMember(db, admin, project.id, member.id)
  await addMember(db, admin, project.id, viewer.id)
  const adminLogin = await login(db, { email: 'admin', password: 'admin123' })
  return {
    db,
    app: createApp(db),
    admin,
    adminCookie: `issues_session=${adminLogin.sessionId}`,
    member,
    viewer,
    project,
  }
}

async function cookieOfUser(fixture: Fixture, user: UserRow): Promise<string> {
  const { sessionId } = await login(fixture.db, { email: user.email, password: 'password-8a' })
  return `issues_session=${sessionId}`
}

async function createIssueVia(fixture: Fixture, cookie: string, body: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fixture.app.request('/api/v1/issues', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

test('POST /issues: 201 + 合同 Issue 形状（labels 恒 []）, 权限与校验失败路径', async () => {
  const fx = await setup()
  const ok = await createIssueVia(fx, fx.adminCookie, {
    project: fx.project.id,
    title: '第一张票',
    body: 'markdown 原文',
    priority: 'HIGH',
  })
  assert.equal(ok.status, 201)
  assert.equal(ok.body.number, 1)
  assert.equal(ok.body.state, 'OPEN')
  assert.equal(ok.body.priority, 'HIGH')
  assert.deepEqual(ok.body.labels, [], 'labels 自 M6 落地前恒为空集合')
  assert.equal('closeReason' in ok.body, false, 'OPEN 不携带 closeReason')
  assert.equal((ok.body.createdBy as Record<string, unknown>).id, fx.admin.id)
  assert.equal((ok.body.project as Record<string, unknown>).key, 'alpha')
  assert.equal(JSON.stringify(ok.body).includes('passwordHash'), false)

  // MEMBER 所属项目创建, assignee 'me' 解析
  const memberRes = await createIssueVia(fx, await cookieOfUser(fx, fx.member), {
    project: fx.project.id,
    title: 'member 的票',
    body: '',
    assignee: 'me',
  })
  assert.equal(memberRes.status, 201)
  assert.equal((memberRes.body.assignee as Record<string, unknown>).id, fx.member.id)

  const viewer = await createIssueVia(fx, await cookieOfUser(fx, fx.viewer), {
    project: fx.project.id,
    title: 'x',
    body: '',
  })
  assert.equal(viewer.status, 403)

  const outsider = await insertUser(fx.db, { role: 'MEMBER', name: 'Outsider' })
  assert.equal(
    (await createIssueVia(fx, await cookieOfUser(fx, outsider), { project: fx.project.id, title: 'x', body: '' })).status,
    403,
    'MEMBER 非该 Project 成员',
  )
  assert.equal(
    (await createIssueVia(fx, fx.adminCookie, { project: 'no-such', title: 'x', body: '' })).status,
    404,
  )
  assert.equal(
    (
      await createIssueVia(fx, fx.adminCookie, { project: fx.project.id, title: 'x', body: '', assignee: outsider.id })
    ).status,
    400,
    'assignee 非 Project 成员',
  )
  assert.equal(
    (await createIssueVia(fx, fx.adminCookie, { project: fx.project.id, title: '', body: '' })).status,
    400,
  )
})

test('GET /issues: 合同包络 + state/assignee/priority 筛选 + priority 业务权重排序', async () => {
  const fx = await setup()
  await createIssueVia(fx, fx.adminCookie, { project: fx.project.id, title: 'urgent', body: '', priority: 'URGENT', assignee: 'me' })
  await createIssueVia(fx, fx.adminCookie, { project: fx.project.id, title: 'low', body: '', priority: 'LOW' })
  await createIssueVia(fx, fx.adminCookie, { project: fx.project.id, title: 'medium', body: '', priority: 'MEDIUM' })

  const all = await fx.app.request('/api/v1/issues', { headers: { cookie: fx.adminCookie } })
  assert.equal(all.status, 200)
  const page = (await all.json()) as { items: Record<string, unknown>[]; page: number; perPage: number; total: number }
  assert.equal(page.total, 3)
  assert.equal(page.page, 1)
  assert.equal(page.perPage, 20)

  const weight = (await (
    await fx.app.request('/api/v1/issues?sort=priority&order=asc', { headers: { cookie: fx.adminCookie } })
  ).json()) as { items: { priority: string }[] }
  assert.deepEqual(
    weight.items.map((item) => item.priority),
    ['URGENT', 'MEDIUM', 'LOW'],
    '业务权重排序而非字典序',
  )

  const mine = (await (
    await fx.app.request('/api/v1/issues?assignee=me', { headers: { cookie: fx.adminCookie } })
  ).json()) as { total: number }
  assert.equal(mine.total, 1)

  const unassigned = (await (
    await fx.app.request('/api/v1/issues?assignee=none', { headers: { cookie: fx.adminCookie } })
  ).json()) as { total: number }
  assert.equal(unassigned.total, 2)

  const closed = (await (
    await fx.app.request('/api/v1/issues?state=closed', { headers: { cookie: fx.adminCookie } })
  ).json()) as { total: number }
  assert.equal(closed.total, 0)

  const badState = await fx.app.request('/api/v1/issues?state=weird', { headers: { cookie: fx.adminCookie } })
  assert.equal(badState.status, 400)
  const badPriority = await fx.app.request('/api/v1/issues?priority=CRITICAL', { headers: { cookie: fx.adminCookie } })
  assert.equal(badPriority.status, 400)
  const badSort = await fx.app.request('/api/v1/issues?sort=title', { headers: { cookie: fx.adminCookie } })
  assert.equal(badSort.status, 400)
})

test('GET /issues?closeReason=: 精确匹配 + 可与 state 组合 + 非法枚举 400', async () => {
  const fx = await setup()
  const completed = await createIssueVia(fx, fx.adminCookie, { project: fx.project.id, title: 'completed', body: '' })
  const notPlanned = await createIssueVia(fx, fx.adminCookie, { project: fx.project.id, title: 'not-planned', body: '' })
  await createIssueVia(fx, fx.adminCookie, { project: fx.project.id, title: 'still-open', body: '' })
  const close = async (number: number, closeReason?: string) =>
    fx.app.request(`/api/v1/issues/${number}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
      body: JSON.stringify({ state: 'closed', ...(closeReason !== undefined ? { closeReason } : {}) }),
    })
  assert.equal((await close(completed.body.number as number)).status, 200)
  assert.equal((await close(notPlanned.body.number as number, 'NOT_PLANNED')).status, 200)

  const byNotPlanned = await fx.app.request('/api/v1/issues?closeReason=NOT_PLANNED', { headers: { cookie: fx.adminCookie } })
  assert.equal(byNotPlanned.status, 200)
  const page = (await byNotPlanned.json()) as { items: { number: number }[]; total: number }
  assert.equal(page.total, 1)
  assert.equal(page.items[0]!.number, notPlanned.body.number, '仅命中对应关闭原因')

  // 与 state=closed 组合（Dashboard 统计卡片逐卡跳转形态）
  const combined = await fx.app.request('/api/v1/issues?state=closed&closeReason=NOT_PLANNED', { headers: { cookie: fx.adminCookie } })
  assert.equal(((await combined.json()) as { total: number }).total, 1)

  // 非法枚举（如 OTHER）→ VALIDATION_ERROR 400
  const bogus = await fx.app.request('/api/v1/issues?closeReason=OTHER', { headers: { cookie: fx.adminCookie } })
  assert.equal(bogus.status, 400)
  assert.equal(((await bogus.json()) as { code: string }).code, 'VALIDATION_ERROR')
})

test('GET/PATCH/DELETE /issues/:number: 状态机全规则 + 认领竞态 + 小写 state 兼容', async () => {
  const fx = await setup()
  const created = await createIssueVia(fx, fx.adminCookie, { project: fx.project.id, title: 'x', body: 'b' })
  const number = created.body.number as number

  const detail = await fx.app.request(`/api/v1/issues/${number}`, { headers: { cookie: fx.adminCookie } })
  assert.equal(detail.status, 200)
  assert.equal(((await detail.json()) as Record<string, unknown>).body, 'b')

  // 小写 state（Tracker Doc 形态）：缺省 COMPLETED
  const close = await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ state: 'closed' }),
  })
  assert.equal(close.status, 200)
  assert.equal(((await close.json()) as { closeReason: string }).closeReason, 'COMPLETED')

  const reclose = await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ state: 'CLOSED' }),
  })
  assert.equal(reclose.status, 409)
  assert.equal(((await reclose.json()) as { code: string }).code, 'INVALID_STATE_TRANSITION')

  const reopenWithReason = await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ state: 'open', closeReason: 'COMPLETED' }),
  })
  assert.equal(reopenWithReason.status, 400)

  const reopen = await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ state: 'OPEN' }),
  })
  assert.equal(reopen.status, 200)
  assert.equal('closeReason' in ((await reopen.json()) as Record<string, unknown>), false, '重开清空 closeReason')

  // 认领竞态: 先 claim 成功, 再 claim → 409 CONFLICT
  const claim1 = await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ assignee: 'me' }),
  })
  assert.equal(claim1.status, 200)
  const claim2 = await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: await cookieOfUser(fx, fx.member) },
    body: JSON.stringify({ assignee: 'me' }),
  })
  assert.equal(claim2.status, 409)
  assert.equal(((await claim2.json()) as { code: string }).code, 'CONFLICT')

  // 非负责人 MEMBER 改状态 → 403
  assert.equal(
    (
      await fx.app.request(`/api/v1/issues/${number}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: await cookieOfUser(fx, fx.member) },
        body: JSON.stringify({ state: 'CLOSED' }),
      })
    ).status,
    403,
  )

  // VIEWER 写 → 403; DELETE 仅 ADMIN
  assert.equal(
    (
      await fx.app.request(`/api/v1/issues/${number}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: await cookieOfUser(fx, fx.viewer) },
        body: JSON.stringify({ priority: 'LOW' }),
      })
    ).status,
    403,
  )
  assert.equal(
    (await fx.app.request(`/api/v1/issues/${number}`, { method: 'DELETE', headers: { cookie: await cookieOfUser(fx, fx.member) } })).status,
    403,
  )
  assert.equal(
    (await fx.app.request(`/api/v1/issues/${number}`, { method: 'DELETE', headers: { cookie: fx.adminCookie } })).status,
    204,
  )
  assert.equal((await fx.app.request(`/api/v1/issues/${number}`, { headers: { cookie: fx.adminCookie } })).status, 404)
  assert.equal((await fx.app.request('/api/v1/issues/not-a-number', { headers: { cookie: fx.adminCookie } })).status, 400)
})

test('POST /issues/batch: 逐条校验语义 + 400 patch 空/不支持字段 + VIEWER 403', async () => {
  const fx = await setup()
  const first = await createIssueVia(fx, fx.adminCookie, { project: fx.project.id, title: 'mine', body: '', assignee: 'me' })
  const second = await createIssueVia(fx, fx.adminCookie, { project: fx.project.id, title: 'unassigned', body: '' })
  const numbers = [first.body.number as number, second.body.number as number]

  const memberBatch = await fx.app.request('/api/v1/issues/batch', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: await cookieOfUser(fx, fx.member) },
    body: JSON.stringify({ ids: numbers, patch: { state: 'CLOSED' } }),
  })
  assert.equal(memberBatch.status, 200)
  const memberResults = (await memberBatch.json()) as { results: { number: number; ok: boolean; error?: { code: string } }[] }
  assert.deepEqual(
    memberResults.results.map((item) => item.ok),
    [false, false],
    'member 均非负责人, 逐条拒绝',
  )
  assert.equal(memberResults.results[0]!.error!.code, 'FORBIDDEN')

  const adminBatch = await fx.app.request('/api/v1/issues/batch', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ ids: numbers, patch: { state: 'closed', closeReason: 'DUPLICATE' } }),
  })
  assert.equal(adminBatch.status, 200)
  const adminResults = (await adminBatch.json()) as { results: { ok: boolean; issue?: { closeReason: string } }[] }
  assert.deepEqual(
    adminResults.results.map((item) => item.ok),
    [true, true],
  )
  assert.equal(adminResults.results[0]!.issue!.closeReason, 'DUPLICATE')

  const emptyPatch = await fx.app.request('/api/v1/issues/batch', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ ids: numbers, patch: {} }),
  })
  assert.equal(emptyPatch.status, 400)

  const unsupported = await fx.app.request('/api/v1/issues/batch', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ ids: numbers, patch: { title: '批量不支持' } }),
  })
  assert.equal(unsupported.status, 400)

  assert.equal(
    (
      await fx.app.request('/api/v1/issues/batch', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: await cookieOfUser(fx, fx.viewer) },
        body: JSON.stringify({ ids: numbers, patch: { state: 'CLOSED' } }),
      })
    ).status,
    403,
    'VIEWER 整体拒绝',
  )
})

test('验收流程 1–5（API 全通）: 建项目 → 建 Issue → 指派 → 关闭 → 重开', async () => {
  const fx = await setup()
  const memberCookie = await cookieOfUser(fx, fx.member)

  // 1. Admin 创建项目
  const project = await fx.app.request('/api/v1/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ name: '验收项目', key: 'acceptance' }),
  })
  assert.equal(project.status, 201)
  const projectId = ((await project.json()) as { id: string }).id

  // 1.5 Admin 将 Member 加入项目（成员管理）
  await fx.app.request(`/api/v1/projects/${projectId}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ userId: fx.member.id }),
  })

  // 2. Member 创建 Issue
  const issue = await fx.app.request('/api/v1/issues', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: memberCookie },
    body: JSON.stringify({ project: projectId, title: '验收票', body: '验收正文' }),
  })
  assert.equal(issue.status, 201)
  const number = ((await issue.json()) as { number: number }).number

  // 3. 指派负责人（Admin 指派 member）
  const assign = await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ assignee: fx.member.id }),
  })
  assert.equal(assign.status, 200)
  assert.equal(((await assign.json()) as { assignee: Record<string, unknown> }).assignee.id, fx.member.id)

  // 4. 负责人关闭（OPEN → CLOSED）
  const close = await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: memberCookie },
    body: JSON.stringify({ state: 'CLOSED', closeReason: 'COMPLETED' }),
  })
  assert.equal(close.status, 200)

  // 5. Admin 重新打开（CLOSED → OPEN, closeReason 清空）
  const reopen = await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ state: 'OPEN' }),
  })
  assert.equal(reopen.status, 200)
  const final = (await reopen.json()) as Record<string, unknown>
  assert.equal(final.state, 'OPEN')
  assert.equal('closeReason' in final, false)
})
