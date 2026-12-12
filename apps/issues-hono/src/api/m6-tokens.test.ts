import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createApp } from '../app.ts'
import { insertUser, setupDb } from '../db/testing.ts'
import { auditLogs, users } from '../db/schema.ts'
import { login } from '../services/auth.ts'
import type { UserRow } from '../services/auth.ts'
import { addMember, createProject } from '../services/projects.ts'

/**
 * API Token JSON API + Bearer 凭证轨（docs/api-contract.md §2 / §6 api-tokens）:
 * Bearer 与会话在所有端点等价接受; 明文仅创建响应一次; 撤销立即失效;
 * 经 Token 执行的操作入审计, 操作者为其归属用户。
 */

interface Fixture {
  db: Awaited<ReturnType<typeof setupDb>>
  app: ReturnType<typeof createApp>
  adminCookie: string
  admin: UserRow
  member: UserRow
  memberCookie: string
  viewerCookie: string
  project: { id: string }
}

async function setup(): Promise<Fixture> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { role: 'MEMBER', name: 'Member' })
  const viewer = await insertUser(db, { role: 'VIEWER', name: 'Viewer' })
  const project = await createProject(db, admin, { name: 'Alpha', key: 'alpha-tok' })
  await addMember(db, admin, project.id, member.id)
  await addMember(db, admin, project.id, viewer.id)
  const adminLogin = await login(db, { email: 'admin', password: 'admin123' })
  const memberLogin = await login(db, { email: member.email, password: 'password-8a' })
  const viewerLogin = await login(db, { email: viewer.email, password: 'password-8a' })
  return {
    db,
    app: createApp(db),
    adminCookie: `issues_session=${adminLogin.sessionId}`,
    admin,
    member,
    memberCookie: `issues_session=${memberLogin.sessionId}`,
    viewerCookie: `issues_session=${viewerLogin.sessionId}`,
    project: { id: project.id },
  }
}

async function createToken(fx: Fixture, cookie: string, name?: string): Promise<{ token: string; tokenView: Record<string, unknown> }> {
  const res = await fx.app.request('/api/v1/api-tokens', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify(name === undefined ? {} : { name }),
  })
  assert.equal(res.status, 201)
  return (await res.json()) as { token: string; tokenView: Record<string, unknown> }
}

test('api-tokens CRUD: 201 + 明文仅一次, 列表不含 token 值, 撤销 204, 他人 / 不存在 404', async () => {
  const fx = await setup()
  const created = await createToken(fx, fx.memberCookie, 'ci')
  assert.match(created.token, /^[0-9a-f-]{36}\.[A-Za-z0-9_-]+$/)
  assert.equal(created.tokenView.name, 'ci')
  assert.equal('tokenHash' in created.tokenView, false, '不含 hash')
  assert.equal('token' in created.tokenView, false)

  const list = await fx.app.request('/api/v1/api-tokens', { headers: { cookie: fx.memberCookie } })
  const items = ((await list.json()) as Record<string, unknown>[])[0]!
  assert.equal(items.id, created.tokenView.id)
  assert.equal(JSON.stringify(items).includes(created.token), false, '列表不含明文')

  // name 缺省收（合同 { name? }）
  const anonymous = await createToken(fx, fx.memberCookie)
  assert.equal(anonymous.tokenView.name, 'api-token')

  assert.equal(
    (await fx.app.request(`/api/v1/api-tokens/${created.tokenView.id}`, { method: 'DELETE', headers: { cookie: fx.adminCookie } })).status,
    404,
    '撤销他人 Token 统一 404',
  )
  const del = await fx.app.request(`/api/v1/api-tokens/${created.tokenView.id}`, { method: 'DELETE', headers: { cookie: fx.memberCookie } })
  assert.equal(del.status, 204)

  const after = await fx.app.request('/api/v1/api-tokens', { headers: { cookie: fx.memberCookie } })
  const afterItems = (await after.json()) as { name: string; revokedAt?: string }[]
  assert.deepEqual(
    afterItems.map((row) => row.revokedAt !== undefined),
    [true, false],
    '已撤销的带 revokedAt, 未撤销的无该字段（合同可选字段）',
  )
})

test('Bearer 凭证轨: 全端点等价, 撤销立即 401, 无效 Token 401', async () => {
  const fx = await setup()
  const { token } = await createToken(fx, fx.memberCookie, 'agent')
  const bearer = { authorization: `Bearer ${token}` }

  const me = await fx.app.request('/api/v1/auth/me', { headers: bearer })
  assert.equal(me.status, 200)
  const meData = (await me.json()) as { id: string; name: string }
  assert.equal(meData.id, fx.member.id, 'auth/me 对 Bearer 返回归属用户')

  // 经 Token 创建 Issue: 权限继承归属用户（MEMBER 限所属 Project）
  const created = await fx.app.request('/api/v1/issues', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...bearer },
    body: JSON.stringify({ project: fx.project.id, title: 'Token 建的票', body: '', labels: ['via-token'] }),
  })
  assert.equal(created.status, 201)
  const issue = (await created.json()) as { number: number }
  // 操作者记为归属用户 → 归属用户（creator）可再编辑
  const patched = await fx.app.request(`/api/v1/issues/${issue.number}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', ...bearer },
    body: JSON.stringify({ labels: ['via-token-2'] }),
  })
  assert.equal(patched.status, 200, 'Token 操作者 = 归属用户, 创建者权限成立')

  assert.equal(
    (await fx.app.request('/api/v1/issues', { headers: { authorization: 'Bearer nope.invalid' } })).status,
    401,
  )
  assert.equal((await fx.app.request('/api/v1/issues', { headers: { authorization: 'Basic xxx' } })).status, 401)

  // 撤销立即失效
  const list = await fx.app.request('/api/v1/api-tokens', { headers: bearer })
  const tokenId = ((await list.json()) as { id: string }[])[0]!.id
  await fx.app.request(`/api/v1/api-tokens/${tokenId}`, { method: 'DELETE', headers: { cookie: fx.memberCookie } })
  assert.equal((await fx.app.request('/api/v1/issues', { headers: bearer })).status, 401, '撤销后立即 401')
})

test('经 Token 执行的操作入审计, 操作者为归属用户; VIEWER 也可管理自己的 Token', async () => {
  const fx = await setup()
  const { token } = await createToken(fx, fx.memberCookie, 'audited')
  await fx.app.request('/api/v1/issues', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ project: fx.project.id, title: '审计票', body: '' }),
  })

  const audits = await fx.db.select().from(auditLogs).where(eq(auditLogs.action, 'ISSUE_CREATED'))
  const last = audits[audits.length - 1]!
  assert.equal(last.actorId, fx.member.id, '操作者 = Token 归属用户')

  // VIEWER 可管理自己的 Token（requirements: 个人能力全角色可用）
  const viewerToken = await createToken(fx, fx.viewerCookie, 'viewer-token')
  assert.equal(
    (await fx.app.request('/api/v1/auth/me', { headers: { authorization: `Bearer ${viewerToken.token}` } })).status,
    200,
  )
})

/**
 * 交付核对（roadmap M6 判据「Tracker Doc 模板与实现一致性」）:
 * 以消费者 agent 视角, 纯 Bearer 凭证照 docs/api-contract.md 附录 A 的命令序列全流程走一遍。
 */
test('附录 A Tracker Doc 全流程一致性核对（消费者视角, 纯 Bearer）', async () => {
  const fx = await setup()
  const agentLogin = await login(fx.db, { email: fx.member.email, password: 'password-8a' })
  const { token: agentToken } = await createToken(fx, `issues_session=${agentLogin.sessionId}`, 'tracker-doc')
  const bearer = { 'content-type': 'application/json', authorization: `Bearer ${agentToken}` }
  const BASE = '/api/v1'

  // Conventions: 认领与 409 / 错误信封形状
  const me = await fx.app.request(`${BASE}/auth/me`, { headers: { authorization: bearer.authorization } })
  assert.equal(((await me.json()) as { name: string }).name, 'Member', 'auth/me 对 Bearer 返回归属用户')

  // publish: POST /issues 带 labels
  const published = await fx.app.request(`${BASE}/issues`, {
    method: 'POST',
    headers: bearer,
    body: JSON.stringify({ project: fx.project.id, title: 'spec: 一张规格票', body: '## Spec\nmarkdown 正文原文', labels: ['needs-triage'] }),
  })
  assert.equal(published.status, 201)
  const issue = (await published.json()) as { number: number; body: string; labels: string[] }
  assert.deepEqual(issue.labels, ['needs-triage'])

  // 二段式补挂父票与阻塞边
  const parent = await fx.app.request(`${BASE}/issues`, {
    method: 'POST', headers: bearer,
    body: JSON.stringify({ project: fx.project.id, title: 'map', body: 'wayfinder:map' }),
  })
  const parentNumber = ((await parent.json()) as { number: number }).number
  assert.equal(
    (await fx.app.request(`${BASE}/issues/${parentNumber}/sub-issues`, { method: 'POST', headers: bearer, body: JSON.stringify({ child: issue.number }) })).status,
    201,
  )
  const blocker = await fx.app.request(`${BASE}/issues`, {
    method: 'POST', headers: bearer,
    body: JSON.stringify({ project: fx.project.id, title: '依赖票', body: '' }),
  })
  const blockerNumber = ((await blocker.json()) as { number: number }).number
  assert.equal(
    (await fx.app.request(`${BASE}/issues/${issue.number}/blocked-by`, { method: 'POST', headers: bearer, body: JSON.stringify({ blocker: blockerNumber }) })).status,
    201,
  )

  // 标签整体替换（先取现值合并后 PATCH —— 服务端语义已验, 此处按 doc 命令直改）
  const relabeled = await fx.app.request(`${BASE}/issues/${issue.number}`, {
    method: 'PATCH', headers: bearer,
    body: JSON.stringify({ labels: ['ready-for-agent'] }),
  })
  assert.deepEqual(((await relabeled.json()) as { labels: string[] }).labels, ['ready-for-agent'])

  // Claim: PATCH assignee:"me"; 二次认领（换 admin 的 token）→ 409
  const claim = await fx.app.request(`${BASE}/issues/${issue.number}`, { method: 'PATCH', headers: bearer, body: JSON.stringify({ assignee: 'me' }) })
  assert.equal(claim.status, 200)
  const adminLogin = await login(fx.db, { email: fx.admin.email, password: 'admin123' })
  const { token: adminToken } = await createToken(fx, `issues_session=${adminLogin.sessionId}`, 'other-agent')
  const conflict = await fx.app.request(`${BASE}/issues/${issue.number}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ assignee: 'me' }),
  })
  assert.equal(conflict.status, 409, '已被认领 → 409, 不得覆盖')
  const conflictBody = (await conflict.json()) as { code: string; message: string }
  assert.equal(conflictBody.code, 'CONFLICT')

  // fetch 一票全读: body 原文 / comments 升序 / blockedBy 含 OPEN blocker
  await fx.app.request(`${BASE}/issues/${issue.number}/comments`, {
    method: 'POST', headers: bearer, body: JSON.stringify({ content: '## Answer\n先答后关' }),
  })
  const full = await fx.app.request(`${BASE}/issues/${issue.number}?include=comments,blocked_by,children`, { headers: bearer })
  const fullData = (await full.json()) as {
    body: string; parent: { number: number } | undefined; openBlockers: number
    comments: { content: string }[]; blockedBy: { number: number; state: string }[]; children: { number: number }[]
  }
  assert.equal(fullData.body, '## Spec\nmarkdown 正文原文')
  assert.deepEqual(fullData.parent, { number: parentNumber }, 'parent.number 输出')
  assert.equal(fullData.openBlockers, 1)
  assert.deepEqual(fullData.comments.map((c) => c.content), ['## Answer\n先答后关'], 'comments 升序')
  assert.deepEqual(fullData.blockedBy.map((b) => ({ number: b.number, state: b.state })), [{ number: blockerNumber, state: 'OPEN' }])
  // map 的 children 含本票（本票自身无子票 → 空数组）
  const mapFull = await fx.app.request(`${BASE}/issues/${parentNumber}?include=children`, { headers: bearer })
  assert.deepEqual(((await mapFull.json()) as { children: { number: number }[] }).children.map((c) => c.number), [issue.number])

  // Frontier: 关掉 blocker 后本票就绪; 编号最小优先
  await fx.app.request(`${BASE}/issues/${blockerNumber}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ state: 'closed', closeReason: 'COMPLETED' }),
  })
  const frontier = await fx.app.request(`${BASE}/issues?state=open&assignee=none&no_open_blockers=true&sort=number&order=asc`, {
    headers: { authorization: `Bearer ${adminToken}` },
  })
  const frontierData = (await frontier.json()) as { items: { number: number }[] }
  assert.ok(!frontierData.items.some((i) => i.number === issue.number), '已认领的票不在 Frontier')
  assert.ok(!frontierData.items.some((i) => i.number === blockerNumber), '已关闭的票不在 Frontier')

  // 废弃票: PATCH state closed + NOT_PLANNED（对一张 open 票）
  const wontfixRes = await fx.app.request(`${BASE}/issues`, {
    method: 'POST', headers: bearer,
    body: JSON.stringify({ project: fx.project.id, title: 'out-of-scope 票', body: '' }),
  })
  const wontfixNumber = ((await wontfixRes.json()) as { number: number }).number
  const wontfix = await fx.app.request(`${BASE}/issues/${wontfixNumber}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ state: 'closed', closeReason: 'NOT_PLANNED' }),
  })
  assert.equal(wontfix.status, 200)
  assert.equal(((await wontfix.json()) as { closeReason: string }).closeReason, 'NOT_PLANNED')
})
