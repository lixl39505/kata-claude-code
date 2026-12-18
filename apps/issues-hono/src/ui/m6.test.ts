import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createApp } from '../app.ts'
import { insertUser, setupDb } from '../db/testing.ts'
import { users } from '../db/schema.ts'
import { login } from '../services/auth.ts'
import type { UserRow } from '../services/auth.ts'
import { addMember, createProject } from '../services/projects.ts'
import { createIssue, patchIssue } from '../services/issues.ts'
import { createComment } from '../services/comments.ts'

/**
 * M6 UI 轨: Profile 五区块（我的项目 / 分配给我的 / @ 我的评论 / API Token / 密码）、
 * Issue 详情标签 / 阻塞边 / 子票展示与编辑、列表 labels / no_open_blockers 参数与 Saved View 往返。
 */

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

async function fixture(s: Session): Promise<{
  member: UserRow
  memberCookie: string
  viewerCookie: string
  projectId: string
  projectKey: string
  issueNumber: number
}> {
  const member = await insertUser(s.db, { role: 'MEMBER', name: 'Member' })
  const viewer = await insertUser(s.db, { role: 'VIEWER', name: 'Viewer' })
  const project = await createProject(s.db, s.admin, { name: 'P', key: 'ui6' })
  await addMember(s.db, s.admin, project.id, member.id)
  await addMember(s.db, s.admin, project.id, viewer.id)
  const { issue } = await createIssue(s.db, member, { projectId: project.id, title: 'M6 UI 票', body: '', priority: 'HIGH', assignee: member.id })
  const memberLogin = await login(s.db, { email: member.email, password: 'password-8a' })
  const viewerLogin = await login(s.db, { email: viewer.email, password: 'password-8a' })
  return {
    member,
    memberCookie: `issues_session=${memberLogin.sessionId}`,
    viewerCookie: `issues_session=${viewerLogin.sessionId}`,
    projectId: project.id,
    projectKey: project.key,
    issueNumber: issue.number,
  }
}

const FORM = { 'content-type': 'application/x-www-form-urlencoded' } as const

// ---------- Profile ----------

test('Profile 五区块: 我的项目 / 分配给我的 / @ 我的评论 / API Token / 密码', async () => {
  const s = await session()
  const fx = await fixture(s)
  await createComment(s.db, fx.member, fx.issueNumber, '@Admin 看一眼')

  const page = await s.app.request('/profile', { headers: { cookie: s.cookie } })
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.match(html, /我的项目/)
  assert.match(html, /ui6/, '显式加入的项目（含 Owner 成员关系）')
  assert.match(html, /分配给我的 Issues/)
  assert.match(html, /@ 我的评论/)
  assert.match(html, new RegExp(`href="/issues/${fx.issueNumber}#comment-`), 'MENTION 锚点跳转')
  assert.match(html, /API Token/)
  assert.match(html, /修改密码/)

  // 「我的项目」仅由成员关系驱动: 移除 admin 对 Other 的成员行后不再列出（全局访问权不算「我的」）
  const other = await createProject(s.db, s.admin, { name: 'Other', key: 'other6' })
  const { projectMembers } = await import('../db/schema.ts')
  await s.db.delete(projectMembers).where(eq(projectMembers.projectId, other.id))
  const page2 = await (await s.app.request('/profile', { headers: { cookie: s.cookie } })).text()
  assert.doesNotMatch(page2, />Other（other6）</, '未显式加入的项目不入「我的项目」列表')
})

test('Profile API Token: 创建明文仅一次展示, 列表与撤销状态, 他人不可见', async () => {
  const s = await session()
  const fx = await fixture(s)

  const created = await s.app.request('/profile/tokens', {
    method: 'POST',
    headers: { ...FORM, cookie: fx.memberCookie },
    body: 'name=ci',
  })
  const createdHtml = await created.text()
  const plaintext = createdHtml.match(/<code>([0-9a-f-]{36}\.[A-Za-z0-9_-]+)<\/code>/)
  assert.ok(plaintext, '创建后明文展示一次')
  assert.match(createdHtml, /明文仅此一次展示/)

  const later = await (await s.app.request('/profile', { headers: { cookie: fx.memberCookie } })).text()
  assert.ok(!later.includes(plaintext![1]!), '后续页面不再含明文')
  assert.match(later, /ci/, '列表含名称')
  assert.match(later, /有效/)

  const tokenId = later.match(/\/profile\/tokens\/([0-9a-f-]{36})\/revoke/)
  assert.ok(tokenId, '撤销表单存在')
  const revoked = await (await s.app.request(`/profile/tokens/${tokenId![1]}/revoke`, {
    method: 'POST',
    headers: { cookie: fx.memberCookie },
  })).text()
  assert.match(revoked, /已撤销/)

  // admin 看不到 member 的 token（仅自己的）
  const adminView = await (await s.app.request('/profile', { headers: { cookie: s.cookie } })).text()
  assert.doesNotMatch(adminView, /\/profile\/tokens\//, '仅自己的 Token 列表')
})

// ---------- Issue 详情三区 ----------

test('详情页标签: 展示 + 整体替换编辑; VIEWER 无编辑表单', async () => {
  const s = await session()
  const fx = await fixture(s)

  const memberView = await (await s.app.request(`/issues/${fx.issueNumber}`, { headers: { cookie: fx.memberCookie } })).text()
  assert.match(memberView, /保存标签/, '创建者有标签编辑表单')

  await s.app.request(`/issues/${fx.issueNumber}/labels`, {
    method: 'POST',
    headers: { ...FORM, cookie: fx.memberCookie },
    body: 'labels=bug, ui',
  })
  const after = await (await s.app.request(`/issues/${fx.issueNumber}`, { headers: { cookie: fx.memberCookie } })).text()
  assert.match(after, /bug/)
  assert.match(after, /ui/)

  await s.app.request(`/issues/${fx.issueNumber}/labels`, {
    method: 'POST',
    headers: { ...FORM, cookie: fx.memberCookie },
    body: 'labels=needs-triage',
  })
  const replaced = await (await s.app.request(`/issues/${fx.issueNumber}`, { headers: { cookie: fx.memberCookie } })).text()
  assert.match(replaced, /needs-triage/)

  const viewerView = await (await s.app.request(`/issues/${fx.issueNumber}`, { headers: { cookie: fx.viewerCookie } })).text()
  assert.doesNotMatch(viewerView, /保存标签/, 'VIEWER 只读无表单')
  assert.doesNotMatch(viewerView, /添加阻塞边/)
  assert.doesNotMatch(viewerView, /挂载子票/)
})

test('详情页阻塞边与子票: 添加 / 移除, 父票展示', async () => {
  const s = await session()
  const fx = await fixture(s)
  const blocker = await createIssue(s.db, fx.member, { projectId: fx.projectId, title: '同项目 blocker', body: '', priority: 'MEDIUM', assignee: null })
  const child = await createIssue(s.db, fx.member, { projectId: fx.projectId, title: 'child', body: '', priority: 'MEDIUM', assignee: null })

  await s.app.request(`/issues/${fx.issueNumber}/blocked-by`, {
    method: 'POST',
    headers: { ...FORM, cookie: fx.memberCookie },
    body: `blocker=${blocker.issue.number}`,
  })
  let page = await (await s.app.request(`/issues/${fx.issueNumber}`, { headers: { cookie: fx.memberCookie } })).text()
  assert.match(page, new RegExp(`href="/issues/${blocker.issue.number}"`), 'blocker 列出')
  assert.match(page, /Open Blockers/, '阻塞计数展示')

  await s.app.request(`/issues/${fx.issueNumber}/blocked-by/${blocker.issue.number}/remove`, {
    method: 'POST',
    headers: { cookie: fx.memberCookie },
  })
  page = await (await s.app.request(`/issues/${fx.issueNumber}`, { headers: { cookie: fx.memberCookie } })).text()
  assert.doesNotMatch(page, new RegExp(`href="/issues/${blocker.issue.number}"`), '移除后不再列出')

  // 子票: 挂载 + 父票展示
  await s.app.request(`/issues/${fx.issueNumber}/sub-issues`, {
    method: 'POST',
    headers: { ...FORM, cookie: fx.memberCookie },
    body: `child=${child.issue.number}`,
  })
  page = await (await s.app.request(`/issues/${fx.issueNumber}`, { headers: { cookie: fx.memberCookie } })).text()
  assert.match(page, new RegExp(`href="/issues/${child.issue.number}"`), '子票列出')

  const childPage = await (await s.app.request(`/issues/${child.issue.number}`, { headers: { cookie: fx.memberCookie } })).text()
  assert.match(childPage, new RegExp(`href="/issues/${fx.issueNumber}">#${fx.issueNumber}</a>`), '子票页展示父票')

  await s.app.request(`/issues/${fx.issueNumber}/sub-issues/${child.issue.number}/remove`, {
    method: 'POST',
    headers: { cookie: fx.memberCookie },
  })
  page = await (await s.app.request(`/issues/${fx.issueNumber}`, { headers: { cookie: fx.memberCookie } })).text()
  assert.doesNotMatch(page, new RegExp(`href="/issues/${child.issue.number}"`), '移除后不再列出')
})

// ---------- 列表页 Frontier 参数与 Saved View 往返 ----------

test('列表 labels / no_open_blockers 筛选与 Saved View 往返', async () => {
  const s = await session()
  const fx = await fixture(s)
  await patchIssue(s.db, fx.member, fx.issueNumber, { labels: ['bug', 'ui'] })
  const other = await createIssue(s.db, fx.member, { projectId: fx.projectId, title: '无标签票', body: '', priority: 'MEDIUM', assignee: null })

  const filtered = await (await s.app.request('/issues?labels=bug', { headers: { cookie: fx.memberCookie } })).text()
  assert.match(filtered, new RegExp(`#${fx.issueNumber}<`))
  assert.doesNotMatch(filtered, new RegExp(`#${other.issue.number}<`), '标签不符的票被过滤')

  const none = await (await s.app.request('/issues?labels=none', { headers: { cookie: fx.memberCookie } })).text()
  assert.match(none, new RegExp(`#${other.issue.number}<`), 'none 桶')

  // 保存视图携带 labels / no_open_blockers（两轨同一 CreateSavedViewInput 校验口径）
  const saved = await s.app.request('/saved-views', {
    method: 'POST',
    headers: { ...FORM, 'HX-Request': 'true', 'HX-Target': 'issue-region', cookie: fx.memberCookie },
    body: 'name=缺陷视图&labels=bug&no_open_blockers=true',
  })
  assert.equal(saved.status, 200)
  assert.match(await saved.text(), /缺陷视图/)

  const withViews = await (await s.app.request('/issues?labels=bug&no_open_blockers=true', { headers: { cookie: fx.memberCookie } })).text()
  assert.match(withViews, /name="labels" value="bug"/, '隐藏域携带 labels')
  assert.match(withViews, /name="no_open_blockers" value="true"/, '隐藏域携带 no_open_blockers')
  assert.match(withViews, /href="\/issues\?[^"]*labels=bug[^"]*"/, '视图链接带 labels')
})

test('详情页编号校验: 非正整数 blocker/child → 400 横幅; 垃圾 issue 编号统一 404 页', async () => {
  const s = await session()
  const fx = await fixture(s)

  const badBlocker = await s.app.request(`/issues/${fx.issueNumber}/blocked-by`, {
    method: 'POST',
    headers: { ...FORM, cookie: fx.memberCookie },
    body: 'blocker=abc',
  })
  assert.equal(badBlocker.status, 400)
  assert.match(await badBlocker.text(), /blocker 编号不合法/)

  const badChild = await s.app.request(`/issues/${fx.issueNumber}/sub-issues`, {
    method: 'POST',
    headers: { ...FORM, cookie: fx.memberCookie },
    body: 'child=0',
  })
  assert.equal(badChild.status, 400)
  assert.match(await badChild.text(), /child 编号不合法/)

  const badPathNumber = await s.app.request(`/issues/${fx.issueNumber}/blocked-by/abc/remove`, {
    method: 'POST',
    headers: { cookie: fx.memberCookie },
  })
  assert.equal(badPathNumber.status, 400, '路径编号非正整数 → VALIDATION_ERROR（仿 api 层 pathNumber）')

  const garbageIssue = await s.app.request('/issues/abc/blocked-by/5/remove', {
    method: 'POST',
    headers: { cookie: fx.memberCookie },
  })
  assert.equal(garbageIssue.status, 404, '垃圾 issue 编号经服务层 NOT_FOUND 统一 404 页')

  const doubleGarbage = await s.app.request('/issues/abc/blocked-by/abc/remove', {
    method: 'POST',
    headers: { cookie: fx.memberCookie },
  })
  assert.equal(doubleGarbage.status, 404, '双垃圾时详情渲染失败, 兜底 404 页')
})

test('列表 closeReason 参数往返: 过滤生效, 非法值宽容降级, 隐藏域与视图携带', async () => {
  const s = await session()
  const fx = await fixture(s)
  await patchIssue(s.db, fx.member, fx.issueNumber, { state: 'CLOSED', closeReason: 'NOT_PLANNED' })
  const other = await createIssue(s.db, fx.member, { projectId: fx.projectId, title: '开着票', body: '', priority: 'MEDIUM', assignee: null })

  const filtered = await (await s.app.request('/issues?state=closed&closeReason=NOT_PLANNED', { headers: { cookie: fx.memberCookie } })).text()
  assert.match(filtered, new RegExp(`#${fx.issueNumber}<`))
  assert.doesNotMatch(filtered, new RegExp(`#${other.issue.number}<`), '其余票被过滤')

  // 不带 state 单用: OPEN 票 closeReason 恒空, 同样仅命中 CLOSED 票
  const solo = await (await s.app.request('/issues?closeReason=NOT_PLANNED', { headers: { cookie: fx.memberCookie } })).text()
  assert.match(solo, new RegExp(`#${fx.issueNumber}<`))
  assert.doesNotMatch(solo, new RegExp(`#${other.issue.number}<`))

  // 非法枚举 UI 轨宽容降级（不 400, 按无此筛选处理, 与 API 轨 400 分工）
  const bogus = await (await s.app.request('/issues?closeReason=BOGUS', { headers: { cookie: fx.memberCookie } })).text()
  assert.match(bogus, new RegExp(`#${fx.issueNumber}<`))
  assert.match(bogus, new RegExp(`#${other.issue.number}<`), '非法值不生效, 全量返回')

  // 隐藏域与链接携带（参数不因保存视图 / 排序翻页丢失）
  assert.match(filtered, /name="closeReason" value="NOT_PLANNED"/, '隐藏域携带 closeReason')
  assert.match(filtered, /href="\/issues\?[^"]*closeReason=NOT_PLANNED[^"]*"/, '排序链接保留 closeReason')

  // 筛选控件: closeReason 为 data-filter 下拉 → 改动任一筛选经 hx-include 携带, 不再静默丢弃（spec c1）
  assert.match(filtered, /name="closeReason" data-filter/, 'closeReason 在筛选组内携带')
  assert.match(filtered, /<option value="NOT_PLANNED" selected>/, '当前筛选回显选中')

  const saved = await s.app.request('/saved-views', {
    method: 'POST',
    headers: { ...FORM, 'HX-Request': 'true', 'HX-Target': 'issue-region', cookie: fx.memberCookie },
    body: 'name=弃置视图&closeReason=NOT_PLANNED',
  })
  assert.equal(saved.status, 200)
  const withViews = await (await s.app.request('/issues?closeReason=NOT_PLANNED', { headers: { cookie: fx.memberCookie } })).text()
  assert.match(withViews, /弃置视图/, '视图已保存')
  assert.match(withViews, /href="\/issues\?closeReason=NOT_PLANNED"/, '视图链接回放 closeReason')

  // 失败路径: 非法枚举 OTHER 在两轨同一 CreateSavedViewInput 口径下拒绝（smell 7 直接用例）
  const badReason = await s.app.request('/saved-views', {
    method: 'POST',
    headers: { ...FORM, 'HX-Request': 'true', 'HX-Target': 'issue-region', cookie: fx.memberCookie },
    body: 'name=坏视图&closeReason=OTHER',
  })
  assert.equal(badReason.status, 400)
  assert.match(await badReason.text(), /输入不合法/)
})

test('列表 Frontier 组合经 UI 可达: state=open&assignee=none&no_open_blockers=true', async () => {
  const s = await session()
  const fx = await fixture(s)
  const page = await s.app.request('/issues?state=open&assignee=none&no_open_blockers=true', {
    headers: { cookie: fx.memberCookie },
  })
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.doesNotMatch(html, new RegExp(`#${fx.issueNumber}<`), '已指派票不在 Frontier')
})
