import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../app.ts'
import { createDbClient } from '../db/client.ts'
import { migrate } from '../db/migrate.ts'
import { ensureBootstrapAdmin } from '../db/seed.ts'
import { login } from '../services/auth.ts'

function setupApp() {
  const { db } = createDbClient(':memory:')
  migrate(db)
  const app = createApp(db)
  return { db, app }
}

async function setupWithAdmin() {
  const { db, app } = setupApp()
  await ensureBootstrapAdmin(db)
  return { db, app }
}

test('POST /auth/login: 成功返回 User 且下发 httpOnly 会话 cookie', async () => {
  const { app } = await setupWithAdmin()
  const res = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin', password: 'admin123' }),
  })
  assert.equal(res.status, 200)
  const body = (await res.json()) as Record<string, unknown>
  assert.equal(body.email, 'admin')
  assert.equal(body.role, 'ADMIN')
  assert.equal('passwordHash' in body, false, '不得返回密码 hash')
  const setCookie = res.headers.get('set-cookie') ?? ''
  assert.match(setCookie, /issues_session=/)
  assert.match(setCookie, /HttpOnly/)
  assert.match(setCookie, /SameSite=Lax/)
})

test('POST /auth/login: 缺字段 → 400 VALIDATION_ERROR 信封含逐字段 details', async () => {
  const { app } = await setupWithAdmin()
  const res = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin' }),
  })
  assert.equal(res.status, 400)
  const body = (await res.json()) as { code: string; details: Record<string, string>; requestId: string }
  assert.equal(body.code, 'VALIDATION_ERROR')
  assert.ok(Object.keys(body.details).includes('password'))
  assert.ok(body.requestId)
})

test('POST /auth/login: 凭证错误 → 401 UNAUTHENTICATED', async () => {
  const { app } = await setupWithAdmin()
  const res = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin', password: 'wrong' }),
  })
  assert.equal(res.status, 401)
  assert.equal(((await res.json()) as { code: string }).code, 'UNAUTHENTICATED')
})

test('GET /auth/me: 有会话返回 User, 无会话 401', async () => {
  const { db, app } = await setupWithAdmin()
  const { sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  const ok = await app.request('/api/v1/auth/me', { headers: { cookie: `issues_session=${sessionId}` } })
  assert.equal(ok.status, 200)
  assert.equal(((await ok.json()) as { email: string }).email, 'admin')

  const anonymous = await app.request('/api/v1/auth/me')
  assert.equal(anonymous.status, 401)
  assert.equal(((await anonymous.json()) as { code: string }).code, 'UNAUTHENTICATED')
})

test('POST /auth/logout: 204 且会话立即失效; 未认证 401', async () => {
  const { db, app } = await setupWithAdmin()
  const { sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  const cookie = `issues_session=${sessionId}`

  const res = await app.request('/api/v1/auth/logout', { method: 'POST', headers: { cookie } })
  assert.equal(res.status, 204)
  assert.equal((await app.request('/api/v1/auth/me', { headers: { cookie } })).status, 401)

  assert.equal((await app.request('/api/v1/auth/logout', { method: 'POST' })).status, 401)
})
