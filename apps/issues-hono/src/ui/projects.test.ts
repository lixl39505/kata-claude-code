import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createApp } from '../app.ts'
import { insertUser, setupDb } from '../db/testing.ts'
import { users } from '../db/schema.ts'
import { login } from '../services/auth.ts'

interface Session {
  db: Awaited<ReturnType<typeof setupDb>>
  app: ReturnType<typeof createApp>
  adminId: string
  cookie: string
}

async function session(): Promise<Session> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const { sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  return { db, app: createApp(db), adminId: admin.id, cookie: `issues_session=${sessionId}` }
}

async function cookieOf(s: Session, user: Awaited<ReturnType<typeof insertUser>>): Promise<string> {
  const { sessionId } = await login(s.db, { email: user.email, password: 'password-8a' })
  return `issues_session=${sessionId}`
}

async function createProject(s: Session, key: string): Promise<void> {
  await s.app.request('/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie },
    body: `name=项目 ${key}&key=${key}&description=${key} 描述`,
  })
}

async function firstProjectId(s: Session): Promise<string> {
  const list = await s.app.request('/api/v1/projects', { headers: { cookie: s.cookie } })
  return ((await list.json()) as { items: { id: string }[] }).items[0]!.id
}

test('GET /projects: ADMIN 见创建表单; MEMBER 仅见所属项目', async () => {
  const s = await session()
  await createProject(s, 'alpha')
  await createProject(s, 'beta')
  const adminView = await s.app.request('/projects', { headers: { cookie: s.cookie } })
  assert.equal(adminView.status, 200)
  const adminHtml = await adminView.text()
  assert.match(adminHtml, /创建项目/)
  assert.match(adminHtml, /alpha/)
  assert.match(adminHtml, /beta/)

  const member = await insertUser(s.db, { role: 'MEMBER' })
  const memberCookie = await cookieOf(s, member)
  const memberView = await s.app.request('/projects', { headers: { cookie: memberCookie } })
  assert.equal(memberView.status, 200)
  const memberHtml = await memberView.text()
  assert.doesNotMatch(memberHtml, /创建项目/, 'MEMBER 无创建表单')
  assert.match(memberHtml, /暂无/, 'MEMBER 未加入项目时列表为空')
})

test('POST /projects: ADMIN 创建成功; key 重复回显 409 横幅; MEMBER 403', async () => {
  const s = await session()
  const ok = await s.app.request('/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie },
    body: 'name=Alpha&key=alpha',
  })
  assert.equal(ok.status, 302)

  const dup = await s.app.request('/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie },
    body: 'name=Dup&key=alpha',
  })
  assert.equal(dup.status, 409)
  assert.match(await dup.text(), /key 已存在/)

  const member = await insertUser(s.db, { role: 'MEMBER' })
  const forbidden = await s.app.request('/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: await cookieOf(s, member) },
    body: 'name=X&key=x-key',
  })
  assert.equal(forbidden.status, 403)
})

test('GET /projects/:id: ADMIN 与成员可见, 非成员 404 页', async () => {
  const s = await session()
  await createProject(s, 'alpha')
  const projectId = await firstProjectId(s)

  const adminView = await s.app.request(`/projects/${projectId}`, { headers: { cookie: s.cookie } })
  assert.equal(adminView.status, 200)
  const adminHtml = await adminView.text()
  assert.match(adminHtml, /成员/)
  assert.match(adminHtml, /添加成员/)

  const member = await insertUser(s.db, { role: 'MEMBER' })
  const outsider = await insertUser(s.db, { role: 'VIEWER' })
  await s.app.request(`/api/v1/projects/${projectId}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: s.cookie },
    body: JSON.stringify({ userId: member.id }),
  })
  assert.equal((await s.app.request(`/projects/${projectId}`, { headers: { cookie: await cookieOf(s, member) } })).status, 200)
  const notFound = await s.app.request(`/projects/${projectId}`, { headers: { cookie: await cookieOf(s, outsider) } })
  assert.equal(notFound.status, 404)
  assert.match(await notFound.text(), /项目不存在或无权访问/)
})

test('项目详情: 归档、添加与移除成员、最后一名 Owner 保护', async () => {
  const s = await session()
  await createProject(s, 'alpha')
  const projectId = await firstProjectId(s)
  const member = await insertUser(s.db, { role: 'MEMBER' })

  const add = await s.app.request(`/projects/${projectId}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie },
    body: `userId=${member.id}&owner=true`,
  })
  assert.equal(add.status, 302)
  const detailHtml = await (await s.app.request(`/projects/${projectId}`, { headers: { cookie: s.cookie } })).text()
  assert.match(detailHtml, /Owner/)

  const remove = await s.app.request(`/projects/${projectId}/members/${member.id}/remove`, {
    method: 'POST',
    headers: { cookie: s.cookie },
  })
  assert.equal(remove.status, 302)

  const protect = await s.app.request(`/projects/${projectId}/members/${s.adminId}/remove`, {
    method: 'POST',
    headers: { cookie: s.cookie },
  })
  assert.equal(protect.status, 403)
  assert.match(await protect.text(), /最后一名 Owner/)

  const archive = await s.app.request(`/projects/${projectId}/archive`, {
    method: 'POST',
    headers: { cookie: s.cookie },
  })
  assert.equal(archive.status, 302)
  const archivedHtml = await (await s.app.request(`/projects/${projectId}`, { headers: { cookie: s.cookie } })).text()
  assert.match(archivedHtml, /已归档/)
})
