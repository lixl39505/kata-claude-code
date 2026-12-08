import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createApp } from '../app.ts'
import { insertUser, setupDb } from '../db/testing.ts'
import { projectMembers, users } from '../db/schema.ts'
import { login } from '../services/auth.ts'
import type { UserRow } from '../services/auth.ts'

interface Session {
  db: Awaited<ReturnType<typeof setupDb>>
  app: ReturnType<typeof createApp>
  admin: { id: string; cookie: string }
}

async function setup(): Promise<Session> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const { sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  return { db, app: createApp(db), admin: { id: admin.id, cookie: `issues_session=${sessionId}` } }
}

async function cookieOf(session: Session, user: UserRow): Promise<string> {
  const { sessionId } = await login(session.db, { email: user.email, password: 'password-8a' })
  return `issues_session=${sessionId}`
}

async function createProject(session: Session, key: string, extra: Record<string, unknown> = {}): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await session.app.request('/api/v1/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ name: `项目 ${key}`, key, ...extra }),
  })
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

async function findProjectIdByKey(session: Session, key: string): Promise<string> {
  const page = (await (
    await session.app.request('/api/v1/projects?archived=all', { headers: { cookie: session.admin.cookie } })
  ).json()) as { items: { id: string; key: string }[] }
  return page.items.find((project) => project.key === key)!.id
}

test('POST /projects: 201 创建且创建者自动成为 Owner 成员; key 重复 409; 非 ADMIN 403; 校验失败 400', async () => {
  const session = await setup()
  const created = await createProject(session, 'alpha', { description: '第一个项目' })
  assert.equal(created.status, 201)
  assert.equal(created.body.description, '第一个项目')
  assert.equal(created.body.archived, false)
  const memberships = await session.db
    .select()
    .from(projectMembers)
    .where(eq(projectMembers.projectId, created.body.id as string))
  assert.equal(memberships.length, 1)
  assert.equal(memberships[0]!.owner, true)

  assert.equal((await createProject(session, 'alpha')).status, 409)

  const member = await insertUser(session.db, { role: 'MEMBER' })
  assert.equal(
    (
      await session.app.request('/api/v1/projects', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: await cookieOf(session, member) },
        body: JSON.stringify({ name: 'X', key: 'x-key' }),
      })
    ).status,
    403,
  )

  const invalid = await session.app.request('/api/v1/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ name: '', key: 'bad' }),
  })
  assert.equal(invalid.status, 400)
  assert.equal(((await invalid.json()) as { code: string }).code, 'VALIDATION_ERROR')
})

test('GET /projects: ADMIN 见全部, MEMBER 仅所属, archived 过滤缺省不含归档', async () => {
  const session = await setup()
  const member = await insertUser(session.db, { role: 'MEMBER' })
  await createProject(session, 'alpha')
  await createProject(session, 'beta')
  const goneId = await findProjectIdByKey(session, 'beta')
  assert.equal(
    (await session.app.request(`/api/v1/projects/${goneId}/archive`, { method: 'POST', headers: { cookie: session.admin.cookie } })).status,
    200,
  )

  const adminDefault = (await (
    await session.app.request('/api/v1/projects', { headers: { cookie: session.admin.cookie } })
  ).json()) as { total: number; items: Record<string, unknown>[] }
  assert.equal(adminDefault.total, 1, '缺省不含已归档')

  const adminAll = (await (
    await session.app.request('/api/v1/projects?archived=all', { headers: { cookie: session.admin.cookie } })
  ).json()) as { total: number }
  assert.equal(adminAll.total, 2)

  const alphaId = await findProjectIdByKey(session, 'alpha')
  await session.app.request(`/api/v1/projects/${alphaId}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ userId: member.id }),
  })
  const memberView = (await (
    await session.app.request('/api/v1/projects?archived=all', { headers: { cookie: await cookieOf(session, member) } })
  ).json()) as { total: number; items: { key: string }[] }
  assert.equal(memberView.total, 1, 'MEMBER 仅见所属')
  assert.equal(memberView.items[0]!.key, 'alpha')

  assert.equal((await session.app.request('/api/v1/projects')).status, 401)
})

test('GET /projects/:id: ADMIN 任意; 非成员与不存在 → 404', async () => {
  const session = await setup()
  const member = await insertUser(session.db, { role: 'MEMBER' })
  await createProject(session, 'alpha')
  const alphaId = await findProjectIdByKey(session, 'alpha')

  assert.equal((await session.app.request(`/api/v1/projects/${alphaId}`, { headers: { cookie: session.admin.cookie } })).status, 200)
  assert.equal((await session.app.request(`/api/v1/projects/${alphaId}`, { headers: { cookie: await cookieOf(session, member) } })).status, 404)
  assert.equal((await session.app.request('/api/v1/projects/no-such-id', { headers: { cookie: session.admin.cookie } })).status, 404)
})

test('POST /projects/:id/archive: 归档单向; 非 ADMIN 403; 不存在 404', async () => {
  const session = await setup()
  const member = await insertUser(session.db, { role: 'MEMBER' })
  await createProject(session, 'alpha')
  const alphaId = await findProjectIdByKey(session, 'alpha')

  assert.equal(
    (await session.app.request(`/api/v1/projects/${alphaId}/archive`, { method: 'POST', headers: { cookie: await cookieOf(session, member) } })).status,
    403,
  )
  const ok = await session.app.request(`/api/v1/projects/${alphaId}/archive`, { method: 'POST', headers: { cookie: session.admin.cookie } })
  assert.equal(ok.status, 200)
  assert.equal(((await ok.json()) as { archived: boolean }).archived, true)
  assert.equal(
    (await session.app.request('/api/v1/projects/no-such-id/archive', { method: 'POST', headers: { cookie: session.admin.cookie } })).status,
    404,
  )
})

test('members: 列表 Page<User> 不含 hash; 增删成员全链路 + Owner 保护', async () => {
  const session = await setup()
  const member = await insertUser(session.db, { role: 'MEMBER' })
  await createProject(session, 'alpha')
  const alphaId = await findProjectIdByKey(session, 'alpha')

  const add = await session.app.request(`/api/v1/projects/${alphaId}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ userId: member.id, owner: true }),
  })
  assert.equal(add.status, 201)
  const added = (await add.json()) as Record<string, unknown>
  assert.equal(added.id, member.id)
  assert.equal('passwordHash' in added, false)

  const dup = await session.app.request(`/api/v1/projects/${alphaId}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ userId: member.id }),
  })
  assert.equal(dup.status, 409, '重复添加 CONFLICT')

  const list = (await (
    await session.app.request(`/api/v1/projects/${alphaId}/members`, { headers: { cookie: session.admin.cookie } })
  ).json()) as { total: number; items: Record<string, unknown>[] }
  assert.equal(list.total, 2)
  for (const item of list.items) assert.ok(!('passwordHash' in item))

  // member 是 Owner, 但 bootstrap admin 也是 Owner → 可移除 member
  assert.equal(
    (await session.app.request(`/api/v1/projects/${alphaId}/members/${member.id}`, { method: 'DELETE', headers: { cookie: session.admin.cookie } })).status,
    204,
  )
  // 再加回（非 owner）后移除 bootstrap admin → 最后一名 Owner 保护
  await session.app.request(`/api/v1/projects/${alphaId}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ userId: member.id }),
  })
  const protect = await session.app.request(`/api/v1/projects/${alphaId}/members/${session.admin.id}`, {
    method: 'DELETE',
    headers: { cookie: session.admin.cookie },
  })
  assert.equal(protect.status, 403)
  assert.equal(((await protect.json()) as { code: string }).code, 'FORBIDDEN')

  // 404：项目不存在 / 用户不是成员
  assert.equal(
    (await session.app.request(`/api/v1/projects/no-such-id/members/${member.id}`, { method: 'DELETE', headers: { cookie: session.admin.cookie } })).status,
    404,
  )
  assert.equal(
    (await session.app.request(`/api/v1/projects/${alphaId}/members/no-such-user`, { method: 'DELETE', headers: { cookie: session.admin.cookie } })).status,
    404,
  )

  // MEMBER 调用 members 写端点 → 403
  assert.equal(
    (
      await session.app.request(`/api/v1/projects/${alphaId}/members`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: await cookieOf(session, member) },
        body: JSON.stringify({ userId: member.id }),
      })
    ).status,
    403,
  )
})
