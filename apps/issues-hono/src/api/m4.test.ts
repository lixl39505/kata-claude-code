import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createApp } from '../app.ts'
import { insertUser, setupDb } from '../db/testing.ts'
import { comments as commentsTable, users } from '../db/schema.ts'
import { login } from '../services/auth.ts'
import type { UserRow } from '../services/auth.ts'
import { addMember, createProject } from '../services/projects.ts'

interface Fixture {
  db: Awaited<ReturnType<typeof setupDb>>
  app: ReturnType<typeof createApp>
  adminCookie: string
  admin: UserRow
  member: UserRow
  viewer: UserRow
  outsider: UserRow
  project: { id: string; key: string }
  issueNumber: number
}

async function setup(): Promise<Fixture> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { role: 'MEMBER', name: 'Member' })
  const viewer = await insertUser(db, { role: 'VIEWER', name: 'Viewer' })
  const outsider = await insertUser(db, { role: 'MEMBER', name: 'Outsider' })
  const project = await createProject(db, admin, { name: 'Alpha', key: 'alpha' })
  await addMember(db, admin, project.id, member.id)
  await addMember(db, admin, project.id, viewer.id)
  const adminLogin = await login(db, { email: 'admin', password: 'admin123' })
  const app = createApp(db)
  const created = await app.request('/api/v1/issues', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: `issues_session=${adminLogin.sessionId}` },
    body: JSON.stringify({ project: project.id, title: '被评论的票', body: '正文' }),
  })
  const issueNumber = ((await created.json()) as { number: number }).number
  return {
    db,
    app,
    adminCookie: `issues_session=${adminLogin.sessionId}`,
    admin,
    member,
    viewer,
    outsider,
    project: { id: project.id, key: project.key },
    issueNumber,
  }
}

async function cookieOf(fixture: Fixture, user: UserRow): Promise<string> {
  const { sessionId } = await login(fixture.db, { email: user.email, password: 'password-8a' })
  return `issues_session=${sessionId}`
}

async function postComment(fixture: Fixture, cookie: string, content: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fixture.app.request(`/api/v1/issues/${fixture.issueNumber}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ content }),
  })
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

test('comments: 发布权限矩阵 + 合同 Comment 形状 + 列表升序 + 删除矩阵', async () => {
  const fx = await setup()
  const byAdmin = await postComment(fx, fx.adminCookie, 'admin 评论')
  assert.equal(byAdmin.status, 201)
  assert.equal(byAdmin.body.issueNumber, fx.issueNumber)
  assert.deepEqual(byAdmin.body.author, { id: fx.admin.id, name: fx.admin.name })
  assert.equal(typeof byAdmin.body.id, 'string')

  const byMember = await postComment(fx, await cookieOf(fx, fx.member), 'member 评论')
  assert.equal(byMember.status, 201)
  assert.equal((await postComment(fx, await cookieOf(fx, fx.viewer), 'x')).status, 403, 'VIEWER 禁止')
  assert.equal((await postComment(fx, await cookieOf(fx, fx.outsider), 'x')).status, 403, '非成员 MEMBER 禁止')
  assert.equal((await postComment(fx, fx.adminCookie, '')).status, 400, 'content 空校验失败')

  const list = await fx.app.request(`/api/v1/issues/${fx.issueNumber}/comments`, { headers: { cookie: fx.adminCookie } })
  const page = (await list.json()) as { items: Record<string, unknown>[]; page: number; perPage: number; total: number }
  assert.equal(page.total, 2)
  assert.deepEqual(page.items.map((item) => item.content), ['admin 评论', 'member 评论'])
  assert.equal(JSON.stringify(page.items).includes('passwordHash'), false)

  const memberCookie = await cookieOf(fx, fx.member)
  const adminCommentId = page.items[0]!.id as string
  // MEMBER 删自己的 ✓ / 删他人的 → 403 / VIEWER 删 → 403 / 不存在 → 404
  const ownId = page.items[1]!.id as string
  assert.equal(
    (await fx.app.request(`/api/v1/issues/${fx.issueNumber}/comments/${ownId}`, { method: 'DELETE', headers: { cookie: memberCookie } })).status,
    204,
  )
  assert.equal(
    (await fx.app.request(`/api/v1/issues/${fx.issueNumber}/comments/${adminCommentId}`, { method: 'DELETE', headers: { cookie: memberCookie } })).status,
    403,
  )
  assert.equal(
    (await fx.app.request(`/api/v1/issues/${fx.issueNumber}/comments/${adminCommentId}`, { method: 'DELETE', headers: { cookie: await cookieOf(fx, fx.viewer) } })).status,
    403,
  )
  assert.equal(
    (await fx.app.request(`/api/v1/issues/${fx.issueNumber}/comments/no-such-id`, { method: 'DELETE', headers: { cookie: fx.adminCookie } })).status,
    404,
  )
  assert.equal(
    (await fx.app.request(`/api/v1/issues/99999/comments`, { headers: { cookie: fx.adminCookie } })).status,
    404,
    '票不存在 404',
  )
})

test('GET /issues/:number?include=comments 一次取全', async () => {
  const fx = await setup()
  await postComment(fx, fx.adminCookie, '第一条')
  await postComment(fx, fx.adminCookie, '第二条')
  // 钉住时间戳, 使升序断言不受真实时钟抖动影响
  await fx.db.update(commentsTable).set({ createdAt: '2026-01-01T00:00:00.000Z' }).where(eq(commentsTable.content, '第一条'))
  await fx.db.update(commentsTable).set({ createdAt: '2026-02-01T00:00:00.000Z' }).where(eq(commentsTable.content, '第二条'))
  const res = await fx.app.request(`/api/v1/issues/${fx.issueNumber}?include=comments,blocked_by`, {
    headers: { cookie: fx.adminCookie },
  })
  assert.equal(res.status, 200)
  const payload = (await res.json()) as Record<string, unknown>
  const comments = payload.comments as Array<{ content: string }>
  assert.deepEqual(comments.map((comment) => comment.content), ['第一条', '第二条'], 'comments 升序取全')
  // M6 起 include=blocked_by 生效（无阻塞边 → 空数组; 语义见 m6.test.ts）
  assert.deepEqual(payload.blockedBy, [])

  const bare = await fx.app.request(`/api/v1/issues/${fx.issueNumber}`, { headers: { cookie: fx.adminCookie } })
  assert.equal('comments' in ((await bare.json()) as Record<string, unknown>), false, '未 include 不附带')
})

test('audit-logs: MEMBER 403, ADMIN/VIEWER 可读合同形状, 验收流程 6 步全链路（第 6 步审计可溯）', async () => {
  const fx = await setup()
  const memberCookie = await cookieOf(fx, fx.member)

  assert.equal(
    (await fx.app.request('/api/v1/audit-logs', { headers: { cookie: memberCookie } })).status,
    403,
    'MEMBER 未授予',
  )

  // 验收流程 1–5（经 API）+ 评论区互动, 然后第 6 步审计追溯
  const project = await fx.app.request('/api/v1/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ name: '验收6', key: 'accept6' }),
  })
  assert.equal(project.status, 201)
  const projectId = ((await project.json()) as { id: string }).id
  await fx.app.request(`/api/v1/projects/${projectId}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ userId: fx.member.id }),
  })
  const issue = await fx.app.request('/api/v1/issues', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: memberCookie },
    body: JSON.stringify({ project: projectId, title: '验收票', body: '正文' }),
  })
  const number = ((await issue.json()) as { number: number }).number
  await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ assignee: fx.member.id }),
  })
  await fx.app.request(`/api/v1/issues/${number}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: memberCookie },
    body: JSON.stringify({ content: '过程记录' }),
  })
  await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: memberCookie },
    body: JSON.stringify({ state: 'CLOSED' }),
  })
  await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ state: 'OPEN' }),
  })

  // 第 6 步：审计可溯
  const audit = await fx.app.request('/api/v1/audit-logs', { headers: { cookie: fx.adminCookie } })
  assert.equal(audit.status, 200)
  const page = (await audit.json()) as { items: Record<string, unknown>[]; page: number; perPage: number; total: number }
  const actions = page.items.map((item) => item.action)
  for (const expected of [
    'ISSUE_STATE_CHANGED',
    'COMMENT_DELETED' /* 未删评论, 不应出现 */,
    'ISSUE_CREATED',
    'PROJECT_MEMBER_ADDED',
  ]) {
    if (expected === 'COMMENT_DELETED') {
      assert.equal(actions.includes(expected), false, '未发生的操作不入账')
    } else {
      assert.ok(actions.includes(expected), `缺少 ${expected}: ${JSON.stringify(actions)}`)
    }
  }
  // 指派变更可溯到人
  const assigneeEntry = page.items.find((item) => item.action === 'ISSUE_ASSIGNEE_CHANGED')
  assert.ok(assigneeEntry, '指派变更入审计')
  assert.equal((assigneeEntry!.actor as Record<string, unknown>).id, fx.admin.id)
  assert.deepEqual(assigneeEntry!.details, { from: null, to: fx.member.id })

  // VIEWER 可读
  assert.equal(
    (await fx.app.request('/api/v1/audit-logs', { headers: { cookie: await cookieOf(fx, fx.viewer) } })).status,
    200,
  )
})
