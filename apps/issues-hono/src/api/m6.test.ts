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

/**
 * M6 JSON API 集成（roadmap M6 / docs/api-contract.md §6）:
 * labels / blocked-by / sub-issues / Frontier 一等参数 / include 取全。
 * API Token 认证轨的覆盖见 m6-tokens.test.ts。
 */

interface Fixture {
  db: Awaited<ReturnType<typeof setupDb>>
  app: ReturnType<typeof createApp>
  adminCookie: string
  admin: UserRow
  member: UserRow
  memberCookie: string
  viewerCookie: string
  outsider: UserRow
  project: ProjectRow
}

async function setup(): Promise<Fixture> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { role: 'MEMBER', name: 'Member' })
  const viewer = await insertUser(db, { role: 'VIEWER', name: 'Viewer' })
  const outsider = await insertUser(db, { role: 'MEMBER', name: 'Outsider' })
  const project = await createProject(db, admin, { name: 'Alpha', key: 'alpha6' })
  await addMember(db, admin, project.id, member.id)
  await addMember(db, admin, project.id, viewer.id)
  const otherProject = await createProject(db, admin, { name: 'Beta', key: 'beta6' })
  await addMember(db, admin, otherProject.id, outsider.id)
  const adminLogin = await login(db, { email: 'admin', password: 'admin123' })
  const memberLogin = await login(db, { email: member.email, password: 'password-8a' })
  const viewerLogin = await login(db, { email: viewer.email, password: 'password-8a' })
  return {
    db,
    app: createApp(db),
    adminCookie: `issues_session=${adminLogin.sessionId}`,
    admin,
    member,
    memberCookie: `issues_session=${memberLogin.sessionId}`,
    viewerCookie: `issues_session=${viewerLogin.sessionId}`,
    outsider,
    project,
  }
}

async function postIssue(fx: Fixture, cookie: string, body: Record<string, unknown>): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fx.app.request('/api/v1/issues', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ project: fx.project.id, title: 'M6 票', body: '正文', ...body }),
  })
  return { status: res.status, data: (await res.json()) as Record<string, unknown> }
}

// ---------- labels ----------

test('POST /issues 带 labels + PATCH 整体替换: 合同 IssueSummary.labels 真实输出', async () => {
  const fx = await setup()
  const created = await postIssue(fx, fx.memberCookie, { labels: ['bug', 'ui'] })
  assert.equal(created.status, 201)
  assert.deepEqual(created.data.labels, ['bug', 'ui'])

  const number = created.data.number as number
  const patched = await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
    body: JSON.stringify({ labels: ['needs-triage'] }),
  })
  assert.equal(patched.status, 200)
  assert.deepEqual(((await patched.json()) as Record<string, unknown>).labels, ['needs-triage'])

  // 清空 = 无标签
  const cleared = await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
    body: JSON.stringify({ labels: [] }),
  })
  assert.deepEqual(((await cleared.json()) as Record<string, unknown>).labels, [])
})

test('PATCH labels 权限: 非创建者 MEMBER 403, VIEWER 403, ADMIN 可改', async () => {
  const fx = await setup()
  const { data } = await postIssue(fx, fx.memberCookie, { labels: ['a'] })
  const number = data.number as number
  const collaborator = await insertUser(fx.db, { role: 'MEMBER', name: 'Collaborator' })
  await addMember(fx.db, fx.admin, fx.project.id, collaborator.id)
  const collaboratorLogin = await login(fx.db, { email: collaborator.email, password: 'password-8a' })
  const collaboratorCookie = `issues_session=${collaboratorLogin.sessionId}`

  assert.equal(
    (
      await fx.app.request(`/api/v1/issues/${number}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: collaboratorCookie },
        body: JSON.stringify({ labels: ['b'] }),
      })
    ).status,
    403,
  )
  assert.equal(
    (
      await fx.app.request(`/api/v1/issues/${number}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: fx.viewerCookie },
        body: JSON.stringify({ labels: ['b'] }),
      })
    ).status,
    403,
  )
  const byAdmin = await fx.app.request(`/api/v1/issues/${number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: fx.adminCookie },
    body: JSON.stringify({ labels: ['admin-set'] }),
  })
  assert.deepEqual(((await byAdmin.json()) as Record<string, unknown>).labels, ['admin-set'])
})

test('GET /issues?labels=: 交集与 none 桶', async () => {
  const fx = await setup()
  const both = await postIssue(fx, fx.memberCookie, { labels: ['bug', 'ui'] })
  await postIssue(fx, fx.memberCookie, { labels: ['bug'] })
  const unlabeled = await postIssue(fx, fx.memberCookie, {})

  const and = await fx.app.request('/api/v1/issues?labels=bug,ui', { headers: { cookie: fx.adminCookie } })
  const andData = (await and.json()) as { items: { number: number }[] }
  assert.deepEqual(andData.items.map((item) => item.number), [both.data.number])

  const none = await fx.app.request('/api/v1/issues?labels=none', { headers: { cookie: fx.adminCookie } })
  const noneData = (await none.json()) as { items: { number: number }[] }
  assert.deepEqual(noneData.items.map((item) => item.number), [unlabeled.data.number])

  // 非法值: no_open_blockers 仅收字面 true
  assert.equal(
    (await fx.app.request('/api/v1/issues?no_open_blockers=1', { headers: { cookie: fx.adminCookie } })).status,
    400,
  )
})

// ---------- blocked-by ----------

test('blocked-by 端点组: 添加 201 幂等, 列表含 state, 删除 204, 校验失败路径', async () => {
  const fx = await setup()
  const blocker = await postIssue(fx, fx.memberCookie, { title: 'blocker' })
  const blocked = await postIssue(fx, fx.memberCookie, { title: 'blocked' })
  const blockerNumber = blocker.data.number as number
  const blockedNumber = blocked.data.number as number

  const add = await fx.app.request(`/api/v1/issues/${blockedNumber}/blocked-by`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
    body: JSON.stringify({ blocker: blockerNumber }),
  })
  assert.equal(add.status, 201)
  // 重复添加幂等（合同错误栏无 409）
  const again = await fx.app.request(`/api/v1/issues/${blockedNumber}/blocked-by`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
    body: JSON.stringify({ blocker: blockerNumber }),
  })
  assert.equal(again.status, 201)

  const list = await fx.app.request(`/api/v1/issues/${blockedNumber}/blocked-by`, { headers: { cookie: fx.memberCookie } })
  const blockers = (await list.json()) as { number: number; state: string; labels: string[] }[]
  assert.deepEqual(blockers.map((item) => item.number), [blockerNumber])
  assert.equal(blockers[0]!.state, 'OPEN')
  assert.deepEqual(blockers[0]!.labels, [])

  // 详情的 openBlockers 计数
  const detail = await fx.app.request(`/api/v1/issues/${blockedNumber}`, { headers: { cookie: fx.memberCookie } })
  assert.equal(((await detail.json()) as Record<string, unknown>).openBlockers, 1)

  // 失败路径: 自阻塞 400 / blocker 不存在 404 / 不可见统一 404 / VIEWER 403
  const self = await fx.app.request(`/api/v1/issues/${blockedNumber}/blocked-by`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
    body: JSON.stringify({ blocker: blockedNumber }),
  })
  assert.equal(self.status, 400)
  assert.equal(
    (
      await fx.app.request(`/api/v1/issues/${blockedNumber}/blocked-by`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
        body: JSON.stringify({ blocker: 99999 }),
      })
    ).status,
    404,
  )
  assert.equal(
    (
      await fx.app.request(`/api/v1/issues/${blockedNumber}/blocked-by`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
        body: JSON.stringify({ blocker: 1.5 }),
      })
    ).status,
    404,
    '非整数 blocker 编号不存在 → 404（合同: blocker 编号不存在）',
  )

  // VIEWER 无编辑权 → 403（权限 = 编辑该 Issue, 先于目标校验）
  assert.equal(
    (
      await fx.app.request(`/api/v1/issues/${blockedNumber}/blocked-by`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: fx.viewerCookie },
        body: JSON.stringify({ blocker: blockerNumber }),
      })
    ).status,
    403,
  )

  const del = await fx.app.request(`/api/v1/issues/${blockedNumber}/blocked-by/${blockerNumber}`, {
    method: 'DELETE',
    headers: { cookie: fx.memberCookie },
  })
  assert.equal(del.status, 204)
  assert.equal(
    (
      await fx.app.request(`/api/v1/issues/${blockedNumber}/blocked-by/${blockerNumber}`, {
        method: 'DELETE',
        headers: { cookie: fx.memberCookie },
      })
    ).status,
    404,
    '边不存在 → 404',
  )
})

// ---------- sub-issues ----------

test('sub-issues 端点组: 挂载 201 保序, child 已有父票 409, 自身 400, 删除 204', async () => {
  const fx = await setup()
  const parent = await postIssue(fx, fx.memberCookie, { title: 'parent' })
  const parentNumber = parent.data.number as number
  const childA = await postIssue(fx, fx.memberCookie, { title: 'child-a', parent: parentNumber })
  const childB = await postIssue(fx, fx.memberCookie, { title: 'child-b', parent: parentNumber })
  assert.equal(childA.status, 201)
  assert.equal(childB.status, 201)
  assert.deepEqual(childA.data.parent, { number: parentNumber })

  const list = await fx.app.request(`/api/v1/issues/${parentNumber}/sub-issues`, { headers: { cookie: fx.memberCookie } })
  const children = (await list.json()) as { number: number }[]
  assert.deepEqual(children.map((item) => item.number), [childA.data.number, childB.data.number], '挂载顺序稳定')

  // child 已有父票 → 409 CONFLICT
  const orphan = await postIssue(fx, fx.memberCookie, { title: 'orphan' })
  const conflict = await fx.app.request(`/api/v1/issues/${parentNumber}/sub-issues`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
    body: JSON.stringify({ child: childA.data.number }),
  })
  assert.equal(conflict.status, 409)

  // 自身 400 / 不存在 404 / VIEWER 403
  assert.equal(
    (
      await fx.app.request(`/api/v1/issues/${parentNumber}/sub-issues`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
        body: JSON.stringify({ child: parentNumber }),
      })
    ).status,
    400,
  )
  assert.equal(
    (
      await fx.app.request(`/api/v1/issues/${parentNumber}/sub-issues`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
        body: JSON.stringify({ child: 99999 }),
      })
    ).status,
    404,
  )
  assert.equal(
    (
      await fx.app.request(`/api/v1/issues/${parentNumber}/sub-issues`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: fx.viewerCookie },
        body: JSON.stringify({ child: (orphan.data.number as number) }),
      })
    ).status,
    403,
  )

  const del = await fx.app.request(`/api/v1/issues/${parentNumber}/sub-issues/${childA.data.number}`, {
    method: 'DELETE',
    headers: { cookie: fx.memberCookie },
  })
  assert.equal(del.status, 204)
  const after = await fx.app.request(`/api/v1/issues/${parentNumber}/sub-issues`, { headers: { cookie: fx.memberCookie } })
  assert.deepEqual(((await after.json()) as { number: number }[]).map((item) => item.number), [childB.data.number])
})

// ---------- include 取全 + Frontier ----------

test('GET /issues/:number?include=comments,blocked_by,children 一次取全', async () => {
  const fx = await setup()
  const blocker = await postIssue(fx, fx.memberCookie, { title: 'blocker' })
  const parent = await postIssue(fx, fx.memberCookie, { title: 'parent' })
  const target = await postIssue(fx, fx.memberCookie, { title: 'target', parent: parent.data.number as number, blockedBy: [blocker.data.number as number] })
  const number = target.data.number as number
  await fx.app.request(`/api/v1/issues/${number}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: fx.memberCookie },
    body: JSON.stringify({ content: '第一条' }),
  })

  const res = await fx.app.request(`/api/v1/issues/${number}?include=comments,blocked_by,children`, {
    headers: { cookie: fx.memberCookie },
  })
  assert.equal(res.status, 200)
  const data = (await res.json()) as Record<string, unknown>
  assert.equal((data.comments as unknown[]).length, 1)
  assert.equal(((data.blockedBy as { number: number }[]).map((item) => item.number))[0], blocker.data.number)
  assert.equal(((data.children as unknown[]).length), 0, '无子票 → 空数组')
  assert.deepEqual(data.parent, { number: parent.data.number })
  assert.equal(data.openBlockers, 1)
})

test('Frontier 一等参数组合: state=open&assignee=none&no_open_blockers=true&sort=number&order=asc', async () => {
  const fx = await setup()
  await postIssue(fx, fx.memberCookie, { title: 'ready' })
  const blocker = await postIssue(fx, fx.memberCookie, { title: 'blocker' })
  await postIssue(fx, fx.memberCookie, { title: 'blocked', blockedBy: [blocker.data.number as number] })
  await postIssue(fx, fx.memberCookie, { title: 'assigned', assignee: fx.member.id })

  const res = await fx.app.request('/api/v1/issues?state=open&assignee=none&no_open_blockers=true&sort=number&order=asc', {
    headers: { cookie: fx.memberCookie },
  })
  assert.equal(res.status, 200)
  const data = (await res.json()) as { items: { number: number; title: string; assignee: unknown }[] }
  const titles = data.items.map((item) => item.title)
  assert.ok(titles.includes('ready'))
  assert.ok(!titles.includes('blocked'), '有 open blocker 的票不在 Frontier')
  assert.ok(!titles.includes('assigned'), '已指派的票不在 Frontier')
  // M5 票兜底（fixture 无关票均为 open 未指派无阻塞 → 均在 Frontier）
  assert.deepEqual(data.items.map((item) => item.number), [...data.items.map((item) => item.number)].sort((a, b) => a - b))
  for (const item of data.items) assert.equal(item.assignee, null)
})
