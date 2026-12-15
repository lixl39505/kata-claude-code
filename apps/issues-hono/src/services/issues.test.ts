import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq, inArray } from 'drizzle-orm'
import { insertUser, setupDb } from '../db/testing.ts'
import { issues, users } from '../db/schema.ts'
import type { UserRow } from './auth.ts'
import { addMember, createProject } from './projects.ts'
import type { ProjectRow } from './projects.ts'
import { batchIssues, canEditIssue, createIssue, deleteIssue, getIssue, listIssues, patchIssue, type CreateIssueData } from './issues.ts'
import { AppError } from '../lib/errors.ts'

interface SeedIssueOptions extends Partial<CreateIssueData> {
  actor?: UserRow
}

interface Fixture {
  db: Parameters<typeof createIssue>[0]
  admin: UserRow
  member: UserRow
  viewer: UserRow
  outsider: UserRow
  project: ProjectRow
}

async function setup(): Promise<Fixture> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { role: 'MEMBER', name: 'Member' })
  const viewer = await insertUser(db, { role: 'VIEWER', name: 'Viewer' })
  const outsider = await insertUser(db, { role: 'MEMBER', name: 'Outsider' })
  const project = await createProject(db, admin, { name: 'Alpha', key: 'alpha' })
  await addMember(db, admin, project.id, member.id)
  await addMember(db, admin, project.id, viewer.id)
  return { db, admin, member, viewer, outsider, project }
}

async function seedIssue(fixture: Fixture, overrides: SeedIssueOptions = {}) {
  return createIssue(fixture.db, overrides.actor ?? fixture.member, {
    projectId: overrides.projectId ?? fixture.project.id,
    title: overrides.title ?? '测试 Issue',
    body: overrides.body ?? '正文',
    priority: overrides.priority ?? 'MEDIUM',
    assignee: overrides.assignee ?? null,
  })
}

function assertCode(error: unknown, code: string): boolean {
  assert.equal((error as AppError).code, code)
  return true
}

// ---------- create ----------

test('createIssue: MEMBER 所属项目创建成功, 缺省 OPEN / MEDIUM, number 全局自增', async () => {
  const fx = await setup()
  const created = await seedIssue(fx, { priority: 'HIGH' })
  assert.equal(created.issue.state, 'OPEN')
  assert.equal(created.issue.priority, 'HIGH')
  assert.equal(created.issue.closeReason, null)
  assert.equal(created.createdBy.id, fx.member.id)
  assert.equal(created.assignee, null)

  const beta = await createProject(fx.db, fx.admin, { name: 'Beta', key: 'beta' })
  await assert.rejects(
    createIssue(fx.db, fx.member, { projectId: beta.id, title: 'x', body: '', priority: 'MEDIUM', assignee: null }),
    (error) => assertCode(error, 'FORBIDDEN'),
  )
  const adminIssue = await seedIssue(fx, { actor: fx.admin, projectId: beta.id, title: '跨项目编号连续' })
  assert.equal(adminIssue.issue.number, created.issue.number + 1, 'number 跨项目自增')
})

test('createIssue: VIEWER / 非成员 MEMBER → FORBIDDEN, 项目不存在 → NOT_FOUND, assignee 非成员 → VALIDATION_ERROR', async () => {
  const fx = await setup()
  await assert.rejects(
    seedIssue(fx, { actor: fx.viewer }),
    (error) => assertCode(error, 'FORBIDDEN'),
  )
  await assert.rejects(
    seedIssue(fx, { actor: fx.outsider }),
    (error) => assertCode(error, 'FORBIDDEN'),
  )
  await assert.rejects(
    createIssue(fx.db, fx.member, { projectId: 'no-project', title: 'x', body: '', priority: 'LOW', assignee: null }),
    (error) => assertCode(error, 'NOT_FOUND'),
  )
  await assert.rejects(
    seedIssue(fx, { assignee: fx.outsider.id }),
    (error) => assertCode(error, 'VALIDATION_ERROR'),
  )
  const claimed = await seedIssue(fx, { assignee: 'me' })
  assert.equal(claimed.assignee!.id, fx.member.id, "assignee 'me' 解析为创建者")
})

// ---------- 状态机 ----------

test('状态机: 关闭缺省 COMPLETED, 显式 closeReason 生效, 再关闭 → INVALID_STATE_TRANSITION', async () => {
  const fx = await setup()
  const { issue } = await seedIssue(fx)

  const closed = await patchIssue(fx.db, fx.admin, issue.number, { state: 'CLOSED' })
  assert.equal(closed.issue.state, 'CLOSED')
  assert.equal(closed.issue.closeReason, 'COMPLETED', '缺省 COMPLETED')

  await assert.rejects(
    patchIssue(fx.db, fx.admin, issue.number, { state: 'CLOSED' }),
    (error) => assertCode(error, 'INVALID_STATE_TRANSITION'),
  )

  const custom = await seedIssue(fx, { title: '另一张' })
  const closed2 = await patchIssue(fx.db, fx.admin, custom.issue.number, { state: 'CLOSED', closeReason: 'NOT_PLANNED' })
  assert.equal(closed2.issue.closeReason, 'NOT_PLANNED')
})

test('状态机: 重开清空 closeReason, 不可携带 closeReason, OPEN 再 open → INVALID_STATE_TRANSITION', async () => {
  const fx = await setup()
  const { issue } = await seedIssue(fx)
  await patchIssue(fx.db, fx.admin, issue.number, { state: 'CLOSED', closeReason: 'DUPLICATE' })

  await assert.rejects(
    patchIssue(fx.db, fx.admin, issue.number, { state: 'OPEN', closeReason: 'COMPLETED' }),
    (error) => assertCode(error, 'VALIDATION_ERROR'),
  )
  const reopened = await patchIssue(fx.db, fx.admin, issue.number, { state: 'OPEN' })
  assert.equal(reopened.issue.state, 'OPEN')
  assert.equal(reopened.issue.closeReason, null, '重开清空')

  await assert.rejects(
    patchIssue(fx.db, fx.admin, issue.number, { state: 'OPEN' }),
    (error) => assertCode(error, 'INVALID_STATE_TRANSITION'),
  )
})

test('closeReason 单独提交 → VALIDATION_ERROR', async () => {
  const fx = await setup()
  const { issue } = await seedIssue(fx)
  await assert.rejects(
    patchIssue(fx.db, fx.admin, issue.number, { closeReason: 'COMPLETED' }),
    (error) => assertCode(error, 'VALIDATION_ERROR'),
  )
})

// ---------- 字段权限矩阵 ----------

test('title/body: 创建者与 ADMIN 可编辑, 其他 MEMBER → FORBIDDEN', async () => {
  const fx = await setup()
  const { issue } = await seedIssue(fx) // member 创建
  const renamed = await patchIssue(fx.db, fx.member, issue.number, { title: '改名', body: '新正文' })
  assert.equal(renamed.issue.title, '改名')
  const byAdmin = await patchIssue(fx.db, fx.admin, issue.number, { title: 'admin 改' })
  assert.equal(byAdmin.issue.title, 'admin 改')
  const otherMember = await insertUser(fx.db, { role: 'MEMBER', name: 'M2' })
  await addMember(fx.db, fx.admin, fx.project.id, otherMember.id)
  await assert.rejects(
    patchIssue(fx.db, otherMember, issue.number, { title: '越权' }),
    (error) => assertCode(error, 'FORBIDDEN'),
  )
})

test('canEditIssue: ADMIN 任意, 创建者可, 非创建者 MEMBER 与 VIEWER 否（渲染层与 service 共用单一判定）', async () => {
  const fx = await setup()
  const { issue } = await seedIssue(fx) // member 创建
  assert.equal(canEditIssue(fx.admin, issue), true)
  assert.equal(canEditIssue(fx.member, issue), true, '创建者')
  const collaborator = await insertUser(fx.db, { role: 'MEMBER', name: 'Collab' })
  assert.equal(canEditIssue(collaborator, issue), false)
  assert.equal(canEditIssue(fx.viewer, issue), false, 'VIEWER 只读')
})

test('state: ADMIN 任意, MEMBER 仅自己负责的, VIEWER 任何写 → FORBIDDEN', async () => {
  const fx = await setup()
  const { issue } = await seedIssue(fx) // member 创建但未指派
  await assert.rejects(
    patchIssue(fx.db, fx.member, issue.number, { state: 'CLOSED' }),
    (error) => assertCode(error, 'FORBIDDEN'),
  '非负责人 MEMBER')
  await patchIssue(fx.db, fx.admin, issue.number, { state: 'CLOSED' })
  const otherMember = await insertUser(fx.db, { role: 'MEMBER', name: 'M3' })
  await addMember(fx.db, fx.admin, fx.project.id, otherMember.id)
  await assert.rejects(
    patchIssue(fx.db, otherMember, issue.number, { state: 'OPEN' }),
    (error) => assertCode(error, 'FORBIDDEN'),
  )
  await assert.rejects(
    patchIssue(fx.db, fx.viewer, issue.number, { priority: 'LOW' }),
    (error) => assertCode(error, 'FORBIDDEN'),
  'VIEWER 写 priority')
})

test('priority: MEMBER 项目内任意 Issue 可改（不要求创建者/负责人）', async () => {
  const fx = await setup()
  const { issue } = await seedIssue(fx, { actor: fx.admin }) // admin 创建, member 未参与
  const updated = await patchIssue(fx.db, fx.member, issue.number, { priority: 'URGENT' })
  assert.equal(updated.issue.priority, 'URGENT')
})

// ---------- assignee / 认领 ----------

test('assignee: 指派项目成员成功, 非成员 → VALIDATION_ERROR, 解除指派成功', async () => {
  const fx = await setup()
  const { issue } = await seedIssue(fx)
  const assigned = await patchIssue(fx.db, fx.member, issue.number, { assignee: fx.member.id })
  assert.equal(assigned.assignee!.id, fx.member.id)
  await assert.rejects(
    patchIssue(fx.db, fx.member, issue.number, { assignee: fx.outsider.id }),
    (error) => assertCode(error, 'VALIDATION_ERROR'),
  )
  const cleared = await patchIssue(fx.db, fx.member, issue.number, { assignee: null })
  assert.equal(cleared.assignee, null)
})

test('认领: 无人负责时生效, 已被指派 → CONFLICT（竞态语义）', async () => {
  const fx = await setup()
  const { issue } = await seedIssue(fx)
  const first = await patchIssue(fx.db, fx.member, issue.number, { assignee: 'me' })
  assert.equal(first.assignee!.id, fx.member.id)
  const otherMember = await insertUser(fx.db, { role: 'MEMBER', name: 'M4' })
  await addMember(fx.db, fx.admin, fx.project.id, otherMember.id)
  await assert.rejects(
    patchIssue(fx.db, otherMember, issue.number, { assignee: 'me' }),
    (error) => assertCode(error, 'CONFLICT'),
  )
})

// ---------- delete ----------

test('deleteIssue: ADMIN 可删, MEMBER → FORBIDDEN', async () => {
  const fx = await setup()
  const { issue } = await seedIssue(fx)
  await assert.rejects(deleteIssue(fx.db, fx.member, issue.number), (error) => assertCode(error, 'FORBIDDEN'))
  await deleteIssue(fx.db, fx.admin, issue.number)
  await assert.rejects(getIssue(fx.db, fx.admin, issue.number), (error) => assertCode(error, 'NOT_FOUND'))
})

// ---------- list ----------

test('listIssues: 可见性边界 —— ADMIN 全部, MEMBER 仅所属项目', async () => {
  const fx = await setup()
  await seedIssue(fx, { title: 'in-alpha' })
  const beta = await createProject(fx.db, fx.admin, { name: 'Beta', key: 'beta' })
  await seedIssue(fx, { actor: fx.admin, projectId: beta.id, title: 'in-beta' })

  const adminView = await listIssues(fx.db, fx.admin, {}, 'number', 'asc', { page: 1, perPage: 20, offset: 0 })
  assert.equal(adminView.total, 2)
  const memberView = await listIssues(fx.db, fx.member, {}, 'number', 'asc', { page: 1, perPage: 20, offset: 0 })
  assert.equal(memberView.total, 1)
  assert.equal(memberView.items[0]!.issue.title, 'in-alpha')
})

test('listIssues: project / state / assignee=me / none / priority 筛选', async () => {
  const fx = await setup()
  const a = await seedIssue(fx, { title: 'open-urgent', priority: 'URGENT', assignee: 'me' })
  const b = await seedIssue(fx, { title: 'open-low', priority: 'LOW' })
  await seedIssue(fx, { title: 'closed-mid', priority: 'MEDIUM' })
  await patchIssue(fx.db, fx.admin, 3, { state: 'CLOSED' })

  const open = await listIssues(fx.db, fx.member, { state: 'OPEN' }, 'number', 'asc', { page: 1, perPage: 20, offset: 0 })
  assert.equal(open.total, 2)
  const mine = await listIssues(fx.db, fx.member, { assignee: fx.member.id }, 'number', 'asc', { page: 1, perPage: 20, offset: 0 })
  assert.equal(mine.total, 1)
  assert.equal(mine.items[0]!.issue.title, 'open-urgent')
  const unassigned = await listIssues(fx.db, fx.member, { assignee: 'none' }, 'number', 'asc', { page: 1, perPage: 20, offset: 0 })
  assert.equal(unassigned.total, 2, 'open-low 与 closed-mid 均无人负责')
  assert.equal(unassigned.items[0]!.issue.title, 'open-low')
  const urgent = await listIssues(fx.db, fx.member, { priority: 'URGENT' }, 'number', 'asc', { page: 1, perPage: 20, offset: 0 })
  assert.equal(urgent.total, 1)
  void a
  void b
})

test('listIssues: closeReason 精确匹配 —— OPEN 恒空不命中, 可与 state 组合', async () => {
  const fx = await setup()
  const completed = await seedIssue(fx, { title: 'completed' })
  const notPlanned = await seedIssue(fx, { title: 'not-planned' })
  const duplicate = await seedIssue(fx, { title: 'duplicate' })
  await seedIssue(fx, { title: 'still-open' })
  await patchIssue(fx.db, fx.admin, completed.issue.number, { state: 'CLOSED' })
  await patchIssue(fx.db, fx.admin, notPlanned.issue.number, { state: 'CLOSED', closeReason: 'NOT_PLANNED' })
  await patchIssue(fx.db, fx.admin, duplicate.issue.number, { state: 'CLOSED', closeReason: 'DUPLICATE' })

  const page = { page: 1, perPage: 20, offset: 0 }
  const byNotPlanned = await listIssues(fx.db, fx.member, { closeReason: 'NOT_PLANNED' }, 'number', 'asc', page)
  assert.deepEqual(byNotPlanned.items.map((entry) => entry.issue.title), ['not-planned'])
  const byCompleted = await listIssues(fx.db, fx.member, { closeReason: 'COMPLETED' }, 'number', 'asc', page)
  assert.deepEqual(byCompleted.items.map((entry) => entry.issue.title), ['completed'])

  // 与 state=closed 组合（Dashboard 卡片逐卡跳转形态）结果一致
  const combined = await listIssues(fx.db, fx.member, { state: 'CLOSED', closeReason: 'NOT_PLANNED' }, 'number', 'asc', page)
  assert.deepEqual(combined.items.map((entry) => entry.issue.title), ['not-planned'])
  // OPEN 票 closeReason 恒为空: 组合 state=open 必为空集
  const openWithReason = await listIssues(fx.db, fx.member, { state: 'OPEN', closeReason: 'COMPLETED' }, 'number', 'asc', page)
  assert.equal(openWithReason.total, 0)
})

test('listIssues: priority 按业务权重排序（非字典序）, created_at desc, 分页', async () => {
  const fx = await setup()
  await seedIssue(fx, { title: 'low', priority: 'LOW' })
  await seedIssue(fx, { title: 'urgent', priority: 'URGENT' })
  await seedIssue(fx, { title: 'medium', priority: 'MEDIUM' })
  await seedIssue(fx, { title: 'high', priority: 'HIGH' })

  const byWeight = await listIssues(fx.db, fx.member, {}, 'priority', 'asc', { page: 1, perPage: 20, offset: 0 })
  assert.deepEqual(
    byWeight.items.map((entry) => entry.issue.priority),
    ['URGENT', 'HIGH', 'MEDIUM', 'LOW'],
  )

  // 钉住 createdAt, 使排序断言不受真实时钟抖动影响（1/3 早, 2/4 晚）
  await fx.db.update(issues).set({ createdAt: '2026-01-01T00:00:00.000Z' }).where(inArray(issues.number, [1, 3]))
  await fx.db.update(issues).set({ createdAt: '2026-02-01T00:00:00.000Z' }).where(inArray(issues.number, [2, 4]))
  const byCreatedDesc = await listIssues(fx.db, fx.member, {}, 'created_at', 'desc', { page: 1, perPage: 2, offset: 0 })
  assert.equal(byCreatedDesc.total, 4)
  assert.equal(byCreatedDesc.items.length, 2)
  assert.deepEqual(
    byCreatedDesc.items.map((entry) => entry.issue.number),
    [2, 4],
    'created_at 倒序, 同刻并列按 number 升序兜底',
  )
})

// ---------- batch ----------

test('batchIssues: ADMIN 全量成功; 未知 number 逐项 NOT_FOUND', async () => {
  const fx = await setup()
  const first = await seedIssue(fx, { title: 'b1' })
  const second = await seedIssue(fx, { title: 'b2' })
  const results = await batchIssues(fx.db, fx.admin, [first.issue.number, second.issue.number, 99999], {
    state: 'CLOSED',
    closeReason: 'NOT_PLANNED',
  })
  assert.equal(results.length, 3)
  assert.equal(results[0]!.ok, true)
  assert.equal(results[1]!.ok, true)
  assert.equal(results[2]!.ok, false)
  if (!results[2]!.ok) assert.equal(results[2].error.code, 'NOT_FOUND')
  assert.equal((await getIssue(fx.db, fx.admin, first.issue.number)).issue.closeReason, 'NOT_PLANNED')
})

test('batchIssues: MEMBER 逐条校验, 失败项 ok:false 不回滚成功项; VIEWER 整体拒绝; 认领竞态逐项 CONFLICT', async () => {
  const fx = await setup()
  const owned = await seedIssue(fx, { title: 'mine', assignee: 'me' }) // member 负责的
  const others = await seedIssue(fx, { title: 'unassigned' })
  const results = await batchIssues(fx.db, fx.member, [owned.issue.number, others.issue.number], { state: 'CLOSED' })
  assert.equal(results[0]!.ok, true, '负责人可关')
  assert.equal(results[1]!.ok, false, '非负责人 MEMBER 逐条拒绝')
  if (!results[1]!.ok) assert.equal(results[1].error.code, 'FORBIDDEN')
  assert.equal((await getIssue(fx.db, fx.admin, others.issue.number)).issue.state, 'OPEN', '不回滚也不误改')

  await assert.rejects(batchIssues(fx.db, fx.viewer, [owned.issue.number], { state: 'CLOSED' }), (error) =>
    assertCode(error, 'FORBIDDEN'),
  )

  const target = await seedIssue(fx, { title: 'claim-me', assignee: 'me' })
  const claimResults = await batchIssues(fx.db, fx.member, [target.issue.number], { assignee: 'me' })
  assert.equal(claimResults[0]!.ok, false)
  if (!claimResults[0]!.ok) assert.equal(claimResults[0].error.code, 'CONFLICT')
})
