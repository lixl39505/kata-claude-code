import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createApp } from '../app.ts'
import { createDbClient } from '../db/client.ts'
import { migrate } from '../db/migrate.ts'
import { ensureBootstrapAdmin } from '../db/seed.ts'
import { login } from '../services/auth.ts'
import { users } from '../db/schema.ts'

function setup() {
  const { db } = createDbClient(':memory:')
  migrate(db)
  return { db, app: createApp(db) }
}

async function setupWithAdmin() {
  const { db, app } = setup()
  await ensureBootstrapAdmin(db)
  const { user, sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  return { db, app, user, cookie: `issues_session=${sessionId}` }
}

test('PATCH /me/password: 修改成功后新密码可登录', async () => {
  const { db, app, user, cookie } = await setupWithAdmin()
  const res = await app.request('/api/v1/me/password', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ currentPassword: 'admin123', newPassword: 'new-pw-1234' }),
  })
  assert.equal(res.status, 204)
  const [row] = await db.select().from(users).where(eq(users.id, user.id))
  assert.equal(row!.updatedAt >= user.updatedAt, true, 'updatedAt 应更新')
  const relogin = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin', password: 'new-pw-1234' }),
  })
  assert.equal(relogin.status, 200)
})

test('PATCH /me/password: 旧密码错误 / 新旧相同 → 400 且 details 指明字段', async () => {
  const { app, cookie } = await setupWithAdmin()
  const wrongOld = await app.request('/api/v1/me/password', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ currentPassword: 'wrong-old', newPassword: 'new-pw-1234' }),
  })
  assert.equal(wrongOld.status, 400)
  const wrongOldBody = (await wrongOld.json()) as { code: string; details: Record<string, string> }
  assert.equal(wrongOldBody.code, 'VALIDATION_ERROR')
  assert.ok('currentPassword' in wrongOldBody.details)

  const same = await app.request('/api/v1/me/password', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ currentPassword: 'admin123', newPassword: 'admin123' }),
  })
  assert.equal(same.status, 400)
  assert.ok('newPassword' in ((await same.json()) as { details: Record<string, string> }).details)
})

test('PATCH /me/password: 密码过短 → 400; 未认证 → 401', async () => {
  const { app, cookie } = await setupWithAdmin()
  const short = await app.request('/api/v1/me/password', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ currentPassword: 'admin123', newPassword: 'short' }),
  })
  assert.equal(short.status, 400)
  assert.equal((await app.request('/api/v1/me/password', { method: 'PATCH' })).status, 401)
})
