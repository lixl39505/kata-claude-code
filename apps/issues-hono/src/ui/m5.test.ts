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
import { createComment } from '../services/comments.ts'
import { createSavedView } from '../services/saved-views.ts'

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

/** 项目 + Issue + 被 @ 的 member（默认套具） */
async function fixture(s: Session): Promise<{ member: UserRow; memberCookie: string; issueNumber: number }> {
  const member = await insertUser(s.db, { role: 'MEMBER', name: 'Member' })
  const project = await createProject(s.db, s.admin, { name: 'P', key: 'ui5' })
  await addMember(s.db, s.admin, project.id, member.id)
  const { issue } = await createIssue(s.db, s.admin, { projectId: project.id, title: 'M5 UI 票', body: '', priority: 'HIGH', assignee: null })
  const memberLogin = await login(s.db, { email: member.email, password: 'password-8a' })
  return { member, memberCookie: `issues_session=${memberLogin.sessionId}`, issueNumber: issue.number }
}

const HX_REGION = { 'HX-Request': 'true', 'HX-Target': 'issue-region' }

test('顶部导航未读角标: 有未读显示数字, 已读后消失', async () => {
  const s = await session()
  const fx = await fixture(s)

  await createComment(s.db, fx.member, fx.issueNumber, '@Admin 看一眼')
  const withBadge = await s.app.request('/issues', { headers: { cookie: s.cookie } })
  assert.equal(withBadge.status, 200)
  const html = await withBadge.text()
  assert.match(html, /href="\/notifications">通知<span class="badge" data-tone="danger">1<\/span>/)

  // 项目列表页曾漏传 unreadCount（页面 props 可选掩盖）→ 必填化后一并钉住
  const projectsHtml = await (await s.app.request('/projects', { headers: { cookie: s.cookie } })).text()
  assert.match(projectsHtml, /href="\/notifications">通知<span class="badge" data-tone="danger">1<\/span>/, '项目列表页同样显示角标')

  await s.app.request('/notifications/read-all', { method: 'POST', headers: { cookie: s.cookie } })
  const afterRead = await s.app.request('/issues', { headers: { cookie: s.cookie } })
  const afterHtml = await afterRead.text()
  assert.doesNotMatch(afterHtml, /data-tone="danger">1<\/span>/, '已读后角标消失')
  assert.match(afterHtml, /href="\/notifications">通知<\/a>/)
})

test('通知页: 列表类型与评论锚点链接; 不存在的通知 404; read-all 入口', async () => {
  const s = await session()
  const fx = await fixture(s)

  const comment = await createComment(s.db, fx.member, fx.issueNumber, '@Admin 请看')
  // member 把票改派给 admin → admin 得 ASSIGNEE_CHANGED
  await s.app.request(`/issues/${fx.issueNumber}/assign`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: fx.memberCookie },
    body: `assignee=${s.admin.id}`,
  })

  const page = await s.app.request('/notifications', { headers: { cookie: s.cookie } })
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.match(html, /评论提及/)
  assert.match(html, /指派变更/)
  assert.match(html, new RegExp(`href="/issues/${fx.issueNumber}#comment-${comment.comment.id}"`), 'MENTION 锚点链接')
  assert.match(html, /全部标为已读/)

  const markRead = await s.app.request('/notifications/no-such/read', { method: 'POST', headers: { cookie: s.cookie } })
  assert.equal(markRead.status, 404, '不存在的通知 id 404 页')
})

test('Dashboard 页: 统计卡片 + 范围切换 + 跳转链接带筛选', async () => {
  const s = await session()
  const fx = await fixture(s)

  const page = await s.app.request('/dashboard', { headers: { cookie: s.cookie } })
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.match(html, /总 Issue/)
  assert.match(html, /closeReason 分布/)
  assert.match(html, /href="\/issues\?state=open"/, '缺省范围跳转')
  for (const reason of ['COMPLETED', 'NOT_PLANNED', 'DUPLICATE']) {
    assert.match(html, new RegExp(`href="/issues\\?state=closed&amp;closeReason=${reason}"`), `${reason} 卡逐卡直跳`)
  }
  assert.match(html, /\/dashboard\?project=[0-9a-f-]{36}/, '范围切换含项目 id')

  const [project] = await s.db.select().from(projectsTable)
  const scoped = await s.app.request(`/dashboard?project=${project!.id}`, { headers: { cookie: s.cookie } })
  const scopedHtml = await scoped.text()
  assert.match(scopedHtml, new RegExp(`href="/issues\\?project=${project!.id}&amp;state=open"`), '指定项目后跳转带 project')
  assert.match(
    scopedHtml,
    new RegExp(`href="/issues\\?project=${project!.id}&amp;state=closed&amp;closeReason=NOT_PLANNED"`),
    '指定项目后 closeReason 卡跳转携带范围',
  )
  assert.match(scopedHtml, new RegExp(`href="/dashboard\\?project=${project!.id}" aria-current="true"`), '活跃范围标 aria-current')
  assert.equal(scopedHtml.split('aria-current="true"').length - 1, 1, '仅一个范围标 aria-current')

  const member = await insertUser(s.db, { role: 'MEMBER' })
  const memberLogin = await login(s.db, { email: member.email, password: 'password-8a' })
  const forbidden = await s.app.request(`/dashboard?project=${project!.id}`, {
    headers: { cookie: `issues_session=${memberLogin.sessionId}` },
  })
  assert.equal(forbidden.status, 404, '不可访问 project 404 页')
  void fx
})

test('Saved View 区块: 服务端预置视图渲染为链接 + 删除按钮; region 保存表单', async () => {
  const s = await session()
  await fixture(s)
  const view = await createSavedView(s.db, s.admin, '高优待办', { priority: 'HIGH', sort: 'priority' })

  const page = await s.app.request('/issues', { headers: { cookie: s.cookie } })
  const html = await page.text()
  assert.match(html, /hx-get="\/issues\?priority=HIGH&amp;sort=priority"/, '视图链接预填查询参数')
  assert.match(html, new RegExp(`hx-post="/saved-views/${view.id}/delete"`), '删除按钮')
  assert.match(html, /name="name"/, '保存表单')
  assert.match(html, /class="input" data-size="sm" name="name"/, '保存输入框复用 input 组件（sm 变体）')
  assert.match(html, /保存视图/)

  // region 保存：带当前筛选的隐藏域 + name → notice 回显
  const save = await s.app.request('/saved-views', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie, ...HX_REGION },
    body: 'name=开启中&priority=HIGH',
  })
  assert.equal(save.status, 200)
  const region = await save.text()
  assert.match(region, /视图「开启中」已保存/)
  assert.doesNotMatch(region, /<!doctype html>/, '片段不含整页骨架')

  const emptyName = await s.app.request('/saved-views', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie, ...HX_REGION },
    body: 'name=',
  })
  assert.equal(emptyName.status, 400)
  assert.match(await emptyName.text(), /输入不合法/)

  const remove = await s.app.request(`/saved-views/${view.id}/delete`, {
    method: 'POST',
    headers: { cookie: s.cookie, ...HX_REGION },
  })
  assert.equal(remove.status, 200)
  assert.match(await remove.text(), /视图已删除/)
})
