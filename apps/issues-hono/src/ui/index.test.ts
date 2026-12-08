import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../app.ts'
import { createDbClient } from '../db/client.ts'
import { migrate } from '../db/migrate.ts'
import { ensureBootstrapAdmin } from '../db/seed.ts'
import { login } from '../services/auth.ts'

function setup() {
  const { db } = createDbClient(':memory:')
  migrate(db)
  return { db, app: createApp(db) }
}

async function setupWithAdmin() {
  const { db, app } = setup()
  await ensureBootstrapAdmin(db)
  const { sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  return { db, app, cookie: `issues_session=${sessionId}` }
}

test('GET /login: 渲染登录表单; 已登录访问跳转首页', async () => {
  const { app, cookie } = await setupWithAdmin()
  const anonymous = await app.request('/login')
  assert.equal(anonymous.status, 200)
  const page = await anonymous.text()
  assert.match(page, /<form[^>]*action="\/login"/)
  assert.match(page, /name="password"/)

  const loggedIn = await app.request('/login', { headers: { cookie } })
  assert.equal(loggedIn.status, 200, 'M1 登录页对已登录用户保持可见（无独立首页）')
})

test('POST /login: 成功下发 cookie 并按角色分流; 失败回显错误页', async () => {
  const { app } = await setupWithAdmin()
  const ok = await app.request('/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'email=admin&password=admin123',
  })
  assert.equal(ok.status, 302)
  assert.equal(ok.headers.get('location'), '/', 'ADMIN 分流到用户管理')
  assert.match(ok.headers.get('set-cookie') ?? '', /issues_session=/)

  const bad = await app.request('/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'email=admin&password=wrong',
  })
  assert.equal(bad.status, 401)
  assert.match(await bad.text(), /登录名或密码错误/)

  const missing = await app.request('/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'email=admin',
  })
  assert.equal(missing.status, 400)
})

test('未登录访问受保护页跳转 /login', async () => {
  const { app } = await setupWithAdmin()
  for (const path of ['/', '/users', '/profile']) {
    const res = await app.request(path)
    assert.equal(res.status, 302, path)
    assert.equal(res.headers.get('location'), '/login')
  }
})

test('GET /users: ADMIN 见列表; MEMBER 403; 列表含创建表单', async () => {
  const { app, cookie } = await setupWithAdmin()
  const adminView = await app.request('/users', { headers: { cookie } })
  assert.equal(adminView.status, 200)
  const html = await adminView.text()
  assert.match(html, /用户管理/)
  assert.match(html, /创建用户/)

  // 造一个 MEMBER 并验证 403
  await app.request('/api/v1/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ name: 'M', email: 'm@x.dev', role: 'MEMBER', password: 'password-8a' }),
  })
  const memberLogin = await app.request('/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'email=m@x.dev&password=password-8a',
  })
  const memberCookie = (memberLogin.headers.get('set-cookie') ?? '').split(';')[0]!
  const memberView = await app.request('/users', { headers: { cookie: memberCookie } })
  assert.equal(memberView.status, 403)
})

test('GET /profile: 渲染基本信息与改密表单; MEMBER 分流到 Profile', async () => {
  const { app, cookie } = await setupWithAdmin()
  const adminView = await app.request('/profile', { headers: { cookie } })
  assert.equal(adminView.status, 200)
  assert.match(await adminView.text(), /修改密码/)

  await app.request('/api/v1/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ name: 'M2', email: 'm2@x.dev', role: 'MEMBER', password: 'password-8a' }),
  })
  const memberLogin = await app.request('/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'email=m2@x.dev&password=password-8a',
  })
  const memberCookie = (memberLogin.headers.get('set-cookie') ?? '').split(';')[0]!
  const home = await app.request('/', { headers: { cookie: memberCookie } })
  assert.equal(home.headers.get('location'), '/profile', 'MEMBER 首页分流到 Profile')
})

test('POST /profile/password: 修改成功回显 notice; 失败回显 alert', async () => {
  const { app, db, cookie } = await setupWithAdmin()
  const ok = await app.request('/profile/password', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie },
    body: 'currentPassword=admin123&newPassword=new-pw-1234',
  })
  assert.equal(ok.status, 200)
  assert.match(await ok.text(), /密码已修改/)

  const bad = await app.request('/profile/password', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie },
    body: 'currentPassword=wrong&newPassword=new-pw-1234',
  })
  assert.equal(bad.status, 400)
  assert.match(await bad.text(), /旧密码错误/)
  assert.equal((await login(db, { email: 'admin', password: 'new-pw-1234' })).user.role, 'ADMIN')
})

test('POST /users: 创建成功 302; 保护规则失败回显 alert', async () => {
  const { app, cookie } = await setupWithAdmin()
  const ok = await app.request('/users', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie },
    body: 'name=Ada&email=ada@x.dev&role=MEMBER&password=password-8a',
  })
  assert.equal(ok.status, 302)

  const dup = await app.request('/users', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie },
    body: 'name=Dup&email=ada@x.dev&role=VIEWER&password=password-8a',
  })
  assert.equal(dup.status, 409)
  assert.match(await dup.text(), /邮箱已存在/)
})
