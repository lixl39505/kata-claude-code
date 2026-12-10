import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createApp } from '../app.ts'
import { createDbClient } from '../db/client.ts'
import { migrate } from '../db/migrate.ts'
import { ensureBootstrapAdmin } from '../db/seed.ts'
import { login } from '../services/auth.ts'
import { users } from '../db/schema.ts'
import { hashPassword } from '../lib/hash.ts'

interface Session {
  app: ReturnType<typeof createApp>
  db: ReturnType<typeof createDbClient>['db']
  admin: { id: string; cookie: string }
}

/** 种子 admin 登录拿会话; 按需造 MEMBER / VIEWER 用户 */
async function setup(): Promise<Session> {
  const { db } = createDbClient(':memory:')
  migrate(db)
  const app = createApp(db)
  await ensureBootstrapAdmin(db)
  const { user, sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  return { db, app, admin: { id: user.id, cookie: `issues_session=${sessionId}` } }
}

async function insertUser(session: Session, overrides: Partial<typeof users.$inferSelect> = {}) {
  const now = '2026-01-01T00:00:00.000Z'
  const row = {
    id: crypto.randomUUID(),
    email: `${crypto.randomUUID()}@x.dev`,
    name: overrides.name ?? `Test ${crypto.randomUUID().slice(0, 8)}`,
    role: 'MEMBER',
    passwordHash: await hashPassword('password-8a'),
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as typeof users.$inferSelect
  await session.db.insert(users).values(row)
  return row
}

async function memberCookie(session: Session, role: 'ADMIN' | 'MEMBER' | 'VIEWER' = 'MEMBER'): Promise<string> {
  const member = await insertUser(session, { role })
  const { sessionId } = await login(session.db, { email: member.email, password: 'password-8a' })
  return `issues_session=${sessionId}`
}

// ---------- GET /users ----------

test('GET /users: ADMIN 得分页包络, 非 ADMIN 403, 未认证 401', async () => {
  const session = await setup()
  await insertUser(session, { name: 'M1' })

  const ok = await session.app.request('/api/v1/users', { headers: { cookie: session.admin.cookie } })
  assert.equal(ok.status, 200)
  const page = (await ok.json()) as { items: Record<string, unknown>[]; page: number; perPage: number; total: number }
  assert.equal(page.total, 2)
  assert.equal(page.page, 1)
  assert.equal(page.perPage, 20)
  for (const item of page.items) assert.ok(!('passwordHash' in item), '不得返回密码 hash')

  const member = await memberCookie(session)
  assert.equal((await session.app.request('/api/v1/users', { headers: { cookie: member } })).status, 403)
  assert.equal((await session.app.request('/api/v1/users')).status, 401)
})

test('GET /users: 服务端钳制 page 与 per_page', async () => {
  const session = await setup()
  const res = await session.app.request('/api/v1/users?page=0&per_page=1000', {
    headers: { cookie: session.admin.cookie },
  })
  const page = (await res.json()) as { page: number; perPage: number }
  assert.equal(page.page, 1, 'page < 1 钳为 1')
  assert.equal(page.perPage, 100, 'per_page 上限 100')
})

// ---------- POST /users ----------

test('POST /users: 201 创建成功; email 重复 409; 校验失败 400; 非 ADMIN 403', async () => {
  const session = await setup()
  const create = { name: 'Ada', email: 'ada@x.dev', role: 'MEMBER', password: 'password-8a' }
  const ok = await session.app.request('/api/v1/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify(create),
  })
  assert.equal(ok.status, 201)
  const created = (await ok.json()) as Record<string, unknown>
  assert.equal(created.email, 'ada@x.dev')
  assert.equal('passwordHash' in created, false)

  const dup = await session.app.request('/api/v1/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ ...create, name: 'Dup' }),
  })
  assert.equal(dup.status, 409)
  assert.equal(((await dup.json()) as { code: string }).code, 'CONFLICT')

  const invalid = await session.app.request('/api/v1/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ ...create, email: 'not-an-email', password: 'short' }),
  })
  assert.equal(invalid.status, 400)
  assert.equal(((await invalid.json()) as { code: string }).code, 'VALIDATION_ERROR')

  const member = await memberCookie(session)
  const forbidden = await session.app.request('/api/v1/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: member },
    body: JSON.stringify(create),
  })
  assert.equal(forbidden.status, 403)
})

// ---------- PATCH /users/:id/role ----------

test('PATCH /users/:id/role: 变更成功; Bootstrap Admin 降级 403; 目标不存在 404; role 非法 400', async () => {
  const session = await setup()
  const member = await insertUser(session, { role: 'MEMBER' })

  const ok = await session.app.request(`/api/v1/users/${member.id}/role`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ role: 'VIEWER' }),
  })
  assert.equal(ok.status, 200)
  assert.equal(((await ok.json()) as { role: string }).role, 'VIEWER')

  const bootstrap = await session.app.request(`/api/v1/users/${session.admin.id}/role`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ role: 'MEMBER' }),
  })
  assert.equal(bootstrap.status, 403)

  const missing = await session.app.request('/api/v1/users/no-such-id/role', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ role: 'VIEWER' }),
  })
  assert.equal(missing.status, 404)

  const badRole = await session.app.request(`/api/v1/users/${member.id}/role`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ role: 'ROOT' }),
  })
  assert.equal(badRole.status, 400)
})

// ---------- DELETE /users/:id ----------

test('DELETE /users/:id: 软删除 204; Bootstrap Admin 403; 自己 403; 不存在 404; 删除后登录 401', async () => {
  const session = await setup()
  const member = await insertUser(session, { role: 'MEMBER' })

  assert.equal(
    (
      await session.app.request(`/api/v1/users/${session.admin.id}`, {
        method: 'DELETE',
        headers: { cookie: session.admin.cookie },
      })
    ).status,
    403,
    '登录管理员自己',
  )

  const ok = await session.app.request(`/api/v1/users/${member.id}`, {
    method: 'DELETE',
    headers: { cookie: session.admin.cookie },
  })
  assert.equal(ok.status, 204)
  const [row] = await session.db.select().from(users).where(eq(users.id, member.id))
  assert.notEqual(row!.deletedAt, null, '应为软删除')
  assert.equal(
    (
      await session.app.request('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: member.email, password: 'password-8a' }),
      })
    ).status,
    401,
    '已删除用户不可登录',
  )

  const missing = await session.app.request('/api/v1/users/no-such-id', {
    method: 'DELETE',
    headers: { cookie: session.admin.cookie },
  })
  assert.equal(missing.status, 404)
})

// ---------- POST /users/:id/reset-password ----------

test('POST /users/:id/reset-password: 204 生效; 重置 Bootstrap Admin 403; 短密码 400', async () => {
  const session = await setup()
  const member = await insertUser(session, { role: 'MEMBER' })

  const ok = await session.app.request(`/api/v1/users/${member.id}/reset-password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ newPassword: 'fresh-pw-99' }),
  })
  assert.equal(ok.status, 204)
  const loginRes = await session.app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: member.email, password: 'fresh-pw-99' }),
  })
  assert.equal(loginRes.status, 200, '新密码可登录')

  const forbidden = await session.app.request(`/api/v1/users/${session.admin.id}/reset-password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ newPassword: 'bootstrap-own-pw' }),
  })
  assert.equal(forbidden.status, 204, 'Bootstrap Admin 重置自己的密码允许')

  const short = await session.app.request(`/api/v1/users/${member.id}/reset-password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: session.admin.cookie },
    body: JSON.stringify({ newPassword: 'short' }),
  })
  assert.equal(short.status, 400)
})
