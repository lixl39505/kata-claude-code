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
  admin: Awaited<ReturnType<typeof login>>['user']
  adminId: string
  cookie: string
}

async function session(): Promise<Session> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const { sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  return { db, app: createApp(db), admin, adminId: admin.id, cookie: `issues_session=${sessionId}` }
}

async function cookieOf(s: Session, email: string): Promise<string> {
  const { sessionId } = await login(s.db, { email, password: 'password-8a' })
  return `issues_session=${sessionId}`
}

async function createProjectVia(s: Session, key: string): Promise<string> {
  await s.app.request('/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie },
    body: `name=项目 ${key}&key=${key}`,
  })
  const list = await s.app.request('/api/v1/projects', { headers: { cookie: s.cookie } })
  return ((await list.json()) as { items: { id: string; key: string }[] }).items.find((p) => p.key === key)!.id
}

async function createIssueVia(s: Session, projectId: string, title: string, priority = 'MEDIUM'): Promise<number> {
  const res = await s.app.request('/api/v1/issues', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: s.cookie },
    body: JSON.stringify({ project: projectId, title, body: `${title} 的正文`, priority }),
  })
  assert.equal(res.status, 201)
  return ((await res.json()) as { number: number }).number
}

const HX_REGION = { 'HX-Request': 'true', 'HX-Target': 'issue-region' }

test('GET /issues: 整页含预设视图与批量工具栏; htmx 片段请求只返回 region', async () => {
  const s = await session()
  const projectId = await createProjectVia(s, 'alpha')
  await createIssueVia(s, projectId, '第一张')

  const full = await s.app.request('/issues', { headers: { cookie: s.cookie } })
  assert.equal(full.status, 200)
  const fullHtml = await full.text()
  assert.match(fullHtml, /id="issue-region"/)
  assert.match(fullHtml, /My Issues/)
  assert.match(fullHtml, /关闭所选/)
  assert.match(fullHtml, /hx-push-url="true"/)
  assert.match(fullHtml, /第一张/)

  const fragment = await s.app.request('/issues?state=open', { headers: { cookie: s.cookie, ...HX_REGION } })
  assert.equal(fragment.status, 200)
  const fragmentHtml = await fragment.text()
  assert.match(fragmentHtml, /id="issue-region"/)
  assert.doesNotMatch(fragmentHtml, /<!doctype html>/, '片段不含整页骨架')
})

test('GET /issues: VIEWER 无批量工具栏与新建入口, 服务端钳制分页不落空页', async () => {
  const s = await session()
  const projectId = await createProjectVia(s, 'alpha')
  await createIssueVia(s, projectId, '唯一一张')
  const viewer = await insertUser(s.db, { role: 'VIEWER' })
  await s.app.request(`/api/v1/projects/${projectId}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: s.cookie },
    body: JSON.stringify({ userId: viewer.id }),
  })
  const viewerCookie = await cookieOf(s, viewer.email)

  const viewerView = await s.app.request('/issues', { headers: { cookie: viewerCookie } })
  const viewerHtml = await viewerView.text()
  assert.doesNotMatch(viewerHtml, /关闭所选/)
  assert.doesNotMatch(viewerHtml, /href="\/issues\/new"/)

  const clamped = await s.app.request('/issues?page=999', { headers: { cookie: viewerCookie, ...HX_REGION } })
  const clampedHtml = await clamped.text()
  assert.match(clampedHtml, /唯一一张/, '钳制回第 1 页而非空页')
})

test('POST /issues/batch: 关闭所选回 region + 结果通知; VIEWER 403', async () => {
  const s = await session()
  const projectId = await createProjectVia(s, 'alpha')
  const n1 = await createIssueVia(s, projectId, '批量一')
  await createIssueVia(s, projectId, '批量二')
  const viewer = await insertUser(s.db, { role: 'VIEWER' })
  await s.app.request(`/api/v1/projects/${projectId}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: s.cookie },
    body: JSON.stringify({ userId: viewer.id }),
  })
  const viewerCookie = await cookieOf(s, viewer.email)

  const batch = await s.app.request('/issues/batch', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie, ...HX_REGION },
    body: `ids=${n1}&ids=${n1 + 1}&action=close`,
  })
  assert.equal(batch.status, 200)
  const batchHtml = await batch.text()
  assert.match(batchHtml, /成功 2 条/)
  assert.match(batchHtml, /CLOSED/)

  const detail = await s.app.request(`/issues/${n1}`, { headers: { cookie: s.cookie } })
  assert.match(await detail.text(), /CLOSED · COMPLETED/, '缺省 COMPLETED 落库')

  assert.equal(
    (
      await s.app.request('/issues/batch', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: viewerCookie, ...HX_REGION },
        body: `ids=${n1}&action=reopen`,
      })
    ).status,
    403,
  )
})

test('GET /issues/new + POST /issues: 创建成功跳详情, 校验失败回显', async () => {
  const s = await session()
  const projectId = await createProjectVia(s, 'alpha')

  const formPage = await s.app.request(`/issues/new?project=${projectId}`, { headers: { cookie: s.cookie } })
  assert.equal(formPage.status, 200)
  const formHtml = await formPage.text()
  assert.match(formHtml, /action="\/issues"/)
  assert.match(formHtml, /负责人/, '预选项目时提供成员指派')

  const viewer = await insertUser(s.db, { role: 'VIEWER' })
  await s.app.request(`/api/v1/projects/${projectId}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: s.cookie },
    body: JSON.stringify({ userId: viewer.id }),
  })
  assert.equal(
    (await s.app.request('/issues/new', { headers: { cookie: await cookieOf(s, viewer.email) } })).status,
    403,
  )

  const ok = await s.app.request('/issues', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie },
    body: `project=${projectId}&title=表单创建的票&body=正文&priority=HIGH`,
  })
  assert.equal(ok.status, 302)
  assert.match(ok.headers.get('location') ?? '', /\/issues\/\d+$/)

  const invalid = await s.app.request('/issues', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie },
    body: `project=${projectId}&title=&body=x&priority=HIGH`,
  })
  assert.equal(invalid.status, 400)
  assert.match(await invalid.text(), /输入不合法/)
})

test('详情页: 只读 / 权限操作 / 越权横幅 / 非成员 404', async () => {
  const s = await session()
  const projectId = await createProjectVia(s, 'alpha')
  const number = await createIssueVia(s, projectId, '详情票')
  const member = await insertUser(s.db, { role: 'MEMBER' })
  await s.app.request(`/api/v1/projects/${projectId}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: s.cookie },
    body: JSON.stringify({ userId: member.id }),
  })
  const memberCookie = await cookieOf(s, member.email)

  const detail = await s.app.request(`/issues/${number}`, { headers: { cookie: s.cookie } })
  assert.equal(detail.status, 200)
  const detailHtml = await detail.text()
  assert.match(detailHtml, /#1 详情票/)
  assert.match(detailHtml, /action="\/issues\/1\/state"/)
  assert.match(detailHtml, /删除 Issue/)

  // 非成员 MEMBER → 404 页
  const outsider = await insertUser(s.db, { role: 'MEMBER' })
  const notFound = await s.app.request(`/issues/${number}`, { headers: { cookie: await cookieOf(s, outsider.email) } })
  assert.equal(notFound.status, 404)

  // MEMBER（非创建者非负责人）改状态 → 403 横幅回显
  const forbidden = await s.app.request(`/issues/${number}/state`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: memberCookie },
    body: 'state=CLOSED',
  })
  assert.equal(forbidden.status, 403)
  assert.match(await forbidden.text(), /状态变更仅 ADMIN 或当前负责人可执行/)

  // 认领 → 指派成功
  const claim = await s.app.request(`/issues/${number}/assign`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: memberCookie },
    body: 'assignee=me',
  })
  assert.equal(claim.status, 302)

  // 负责人关闭成功
  const close = await s.app.request(`/issues/${number}/state`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: memberCookie },
    body: 'state=CLOSED&closeReason=NOT_PLANNED',
  })
  assert.equal(close.status, 302)
  const closedHtml = await (await s.app.request(`/issues/${number}`, { headers: { cookie: s.cookie } })).text()
  assert.match(closedHtml, /CLOSED · NOT_PLANNED/)

  // ADMIN 重开 + 删除
  const reopen = await s.app.request(`/issues/${number}/state`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie },
    body: 'state=OPEN',
  })
  assert.equal(reopen.status, 302)
  const del = await s.app.request(`/issues/${number}/delete`, { method: 'POST', headers: { cookie: s.cookie } })
  assert.equal(del.status, 302)
  assert.equal((await s.app.request(`/issues/${number}`, { headers: { cookie: s.cookie } })).status, 404)
})

test('详情页操作: 优先级与标题描述编辑', async () => {
  const s = await session()
  const projectId = await createProjectVia(s, 'alpha')
  const number = await createIssueVia(s, projectId, '原题')

  const priority = await s.app.request(`/issues/${number}/priority`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie },
    body: 'priority=URGENT',
  })
  assert.equal(priority.status, 302)

  const edit = await s.app.request(`/issues/${number}/edit`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie },
    body: 'title=新题&body=新正文',
  })
  assert.equal(edit.status, 302)
  const html = await (await s.app.request(`/issues/${number}`, { headers: { cookie: s.cookie } })).text()
  assert.match(html, /新题/)
  assert.match(html, /新正文/)
  assert.match(html, /URGENT/)
})
