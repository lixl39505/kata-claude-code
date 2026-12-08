import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createApp } from '../app.ts'
import { insertUser, setupDb } from '../db/testing.ts'
import { projects as projectsTable, users } from '../db/schema.ts'
import { login } from '../services/auth.ts'
import type { UserRow } from '../services/auth.ts'
import { addMember, createProject } from '../services/projects.ts'
import { createIssue } from '../services/issues.ts'

interface Session {
  db: Awaited<ReturnType<typeof setupDb>>
  app: ReturnType<typeof createApp>
  admin: UserRow
  cookie: string
}

async function session(): Promise<Session> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const { sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  return { db, app: createApp(db), admin, cookie: `issues_session=${sessionId}` }
}

async function cookieOf(s: Session, email: string): Promise<string> {
  const { sessionId } = await login(s.db, { email, password: 'password-8a' })
  return `issues_session=${sessionId}`
}

async function setupIssue(s: Session): Promise<number> {
  const project = await createProject(s.db, s.admin, { name: 'P', key: 'cmt' })
  const { issue } = await createIssue(s.db, s.admin, {
    projectId: project.id,
    title: '有评论的票',
    body: '',
    priority: 'MEDIUM',
    assignee: null,
  })
  return issue.number
}

async function memberOfProject(s: Session): Promise<{ email: string; cookie: string }> {
  const member = await insertUser(s.db, { role: 'MEMBER', name: 'Member' })
  const [project] = await s.db.select().from(projectsTable)
  await addMember(s.db, s.admin, project!.id, member.id)
  return { email: member.email, cookie: await cookieOf(s, member.email) }
}

const HX_COMMENTS = { 'HX-Request': 'true', 'HX-Target': 'comments-region' }

test('详情页展示评论区; hx-post 追加返回 region 片段; 锚点 id 就位', async () => {
  const s = await session()
  const number = await setupIssue(s)

  const post = await s.app.request(`/issues/${number}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie, ...HX_COMMENTS },
    body: 'content=第一条评论',
  })
  assert.equal(post.status, 200)
  const region = await post.text()
  assert.match(region, /id="comments-region"/)
  assert.match(region, /第一条评论/)
  assert.match(region, /id="comment-/, '评论锚点 id')
  assert.doesNotMatch(region, /<!doctype html>/, '片段不含整页骨架')

  const detail = await s.app.request(`/issues/${number}`, { headers: { cookie: s.cookie } })
  const detailHtml = await detail.text()
  assert.match(detailHtml, /hx-post="\/issues\/1\/comments"/)
  assert.match(detailHtml, /hx-delete=/, 'ADMIN 可见删除按钮')
})

test('评论删除按钮按权限显示; 空评论回显错误片段; VIEWER 无表单', async () => {
  const s = await session()
  const number = await setupIssue(s)
  const member = await memberOfProject(s)

  const memberPost = await s.app.request(`/issues/${number}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: member.cookie, ...HX_COMMENTS },
    body: 'content=member 的评论',
  })
  assert.equal(memberPost.status, 200)
  const memberRegion = await memberPost.text()
  assert.match(memberRegion, /member 的评论/)
  assert.match(memberRegion, /hx-delete=/, 'MEMBER 自己的评论可见删除按钮')

  const empty = await s.app.request(`/issues/${number}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: member.cookie, ...HX_COMMENTS },
    body: 'content=',
  })
  assert.equal(empty.status, 400)
  assert.match(await empty.text(), /评论不能为空/)

  const viewer = await insertUser(s.db, { role: 'VIEWER' })
  const [project] = await s.db.select().from(projectsTable)
  await addMember(s.db, s.admin, project!.id, viewer.id)
  const viewerHtml = await (
    await s.app.request(`/issues/${number}`, { headers: { cookie: await cookieOf(s, viewer.email) } })
  ).text()
  assert.doesNotMatch(viewerHtml, /hx-post="\/issues\/1\/comments"/, 'VIEWER 无评论表单')
})

test('审计日志页: ADMIN/VIEWER 可读, MEMBER 403, 时间倒序表', async () => {
  const s = await session()
  await setupIssue(s) // 触发 ISSUE_CREATED 审计

  const adminView = await s.app.request('/audit-logs', { headers: { cookie: s.cookie } })
  assert.equal(adminView.status, 200)
  const adminHtml = await adminView.text()
  assert.match(adminHtml, /审计日志/)
  assert.match(adminHtml, /ISSUE_CREATED/)

  const viewer = await insertUser(s.db, { role: 'VIEWER' })
  assert.equal((await s.app.request('/audit-logs', { headers: { cookie: await cookieOf(s, viewer.email) } })).status, 200)

  const member = await insertUser(s.db, { role: 'MEMBER' })
  const memberView = await s.app.request('/audit-logs', { headers: { cookie: await cookieOf(s, member.email) } })
  assert.equal(memberView.status, 403)
  assert.match(await memberView.text(), /仅 ADMIN 与 VIEWER 可查看/)
})
