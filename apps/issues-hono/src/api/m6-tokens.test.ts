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
