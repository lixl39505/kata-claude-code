import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { insertUser, setupDb } from '../db/testing.ts'
import { users } from '../db/schema.ts'
import type { UserRow } from './auth.ts'
import { addMember, createProject } from './projects.ts'
import type { ProjectRow } from './projects.ts'
import {
  addBlockedEdge,
  attachSubIssue,
  createIssue,
  detachSubIssue,
  getIssue,
  listBlockedBy,
  listIssues,
  listSubIssues,
  patchIssue,
  removeBlockedEdge,
  type CreateIssueData,
} from './issues.ts'
import { AppError } from '../lib/errors.ts'

/** M6 service 层：labels 整体替换 / 阻塞边 / 子票 / Frontier 一等参数组合 */

interface SeedIssueOptions extends Partial<CreateIssueData> {
  actor?: UserRow
}

interface Fixture {
  db: Parameters<typeof createIssue>[0]
  admin: UserRow
  member: UserRow
  /** Alpha 成员但非创建者（编辑权限 403 用例） */
  collaborator: UserRow
  viewer: UserRow
  outsider: UserRow
  project: ProjectRow
  /** outsider 所在项目（可见性边界用例引用其 issue → 统一 404） */
  otherProject: ProjectRow
}

async function setup(): Promise<Fixture> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { role: 'MEMBER', name: 'Member' })
  const collaborator = await insertUser(db, { role: 'MEMBER', name: 'Collaborator' })
  const viewer = await insertUser(db, { role: 'VIEWER', name: 'Viewer' })
  const outsider = await insertUser(db, { role: 'MEMBER', name: 'Outsider' })
  const project = await createProject(db, admin, { name: 'Alpha', key: 'alpha' })
  await addMember(db, admin, project.id, member.id)
  await addMember(db, admin, project.id, collaborator.id)
  await addMember(db, admin, project.id, viewer.id)
  const otherProject = await createProject(db, admin, { name: 'Beta', key: 'beta' })
  await addMember(db, admin, otherProject.id, outsider.id)
  return { db, admin, member, collaborator, viewer, outsider, project, otherProject }
}

async function seedIssue(fx: Fixture, overrides: SeedIssueOptions = {}) {
  return createIssue(fx.db, overrides.actor ?? fx.member, {
    projectId: overrides.projectId ?? fx.project.id,
    title: overrides.title ?? '测试 Issue',
    body: overrides.body ?? '正文',
    priority: overrides.priority ?? 'MEDIUM',
    assignee: overrides.assignee ?? null,
    labels: overrides.labels,
    parent: overrides.parent,
    blockedBy: overrides.blockedBy,
  })
}

function assertCode(error: unknown, code: string): boolean {
  assert.equal((error as AppError).code, code)
  return true
}

// ---------- labels ----------

test('labels: 创建带标签（去重 / 字典序稳定）, PATCH 整体替换, 仅标签的 patch 合法', async () => {
  const fx = await setup()
  const created = await seedIssue(fx, { labels: ['bug', 'ui', 'bug'] })
  assert.deepEqual(created.labels, ['bug', 'ui'])

  const replaced = await patchIssue(fx.db, fx.member, created.issue.number, { labels: ['needs-triage'] })
  assert.deepEqual(replaced.labels, ['needs-triage'])

  // 空集合替换 = 清空（无标签桶语义）
  const cleared = await patchIssue(fx.db, fx.member, created.issue.number, { labels: [] })
  assert.deepEqual(cleared.labels, [])

  // 仅标签的 patch 不触发「至少一个待更新字段」
  await assert.doesNotReject(() => patchIssue(fx.db, fx.member, created.issue.number, { labels: ['back'] }))
})

test('labels: 编辑权限与标题 / 描述一致 —— ADMIN 任意, MEMBER 限自己创建的, VIEWER 只读', async () => {
  const fx = await setup()
  const created = await seedIssue(fx, { actor: fx.member, labels: ['a'] })
  assert.rejects(() => patchIssue(fx.db, fx.viewer, created.issue.number, { labels: ['b'] }), (e) => assertCode(e, 'FORBIDDEN'))
  await patchIssue(fx.db, fx.admin, created.issue.number, { labels: ['b'] })
  assert.deepEqual((await getIssue(fx.db, fx.member, created.issue.number)).labels, ['b'])
})

test('labels 筛选: 多值交集（AND）, none = 无标签桶', async () => {
  const fx = await setup()
  const withBoth = await seedIssue(fx, { title: 'both', labels: ['bug', 'ui'] })
  await seedIssue(fx, { title: 'only-bug', labels: ['bug'] })
  const unlabeled = await seedIssue(fx, { title: 'none' })

  const andResult = await listIssues(fx.db, fx.admin, { labels: ['bug', 'ui'] }, 'number', 'asc', { page: 1, perPage: 50, offset: 0 })
  assert.deepEqual(andResult.items.map((item) => item.issue.number), [withBoth.issue.number])

  const bugResult = await listIssues(fx.db, fx.admin, { labels: ['bug'] }, 'number', 'asc', { page: 1, perPage: 50, offset: 0 })
  assert.equal(bugResult.total, 2)

  const noneResult = await listIssues(fx.db, fx.admin, { labels: 'none' }, 'number', 'asc', { page: 1, perPage: 50, offset: 0 })
  assert.deepEqual(noneResult.items.map((item) => item.issue.number), [unlabeled.issue.number])
})

// ---------- 阻塞边 ----------

test('阻塞边: 添加幂等, blockers 列表编号升序, openBlockers 计数随 blocker 开闭变化', async () => {
  const fx = await setup()
  const blockerA = await seedIssue(fx, { actor: fx.admin, title: 'blocker-a' })
  const blockerB = await seedIssue(fx, { actor: fx.admin, title: 'blocker-b' })
  const blocked = await seedIssue(fx, { actor: fx.member, title: 'blocked' })

  await addBlockedEdge(fx.db, fx.member, blocked.issue.number, blockerB.issue.number)
  await addBlockedEdge(fx.db, fx.member, blocked.issue.number, blockerA.issue.number)
  await addBlockedEdge(fx.db, fx.member, blocked.issue.number, blockerA.issue.number) // 重复添加幂等

  const blockers = await listBlockedBy(fx.db, fx.member, blocked.issue.number)
  assert.deepEqual(blockers.map((item) => item.issue.number), [blockerA.issue.number, blockerB.issue.number])
  assert.deepEqual(blockers.map((item) => item.issue.state), ['OPEN', 'OPEN'])

  let detail = await getIssue(fx.db, fx.member, blocked.issue.number)
  assert.equal(detail.openBlockers, 2)

  await patchIssue(fx.db, fx.admin, blockerA.issue.number, { state: 'CLOSED' })
  detail = await getIssue(fx.db, fx.member, blocked.issue.number)
  assert.equal(detail.openBlockers, 1)

  // 无 open blocker 后进入 no_open_blockers 结果集
  const frontierFilters = { noOpenBlockers: true, state: 'OPEN' as const }
  const withOpen = await listIssues(fx.db, fx.member, frontierFilters, 'number', 'asc', { page: 1, perPage: 50, offset: 0 })
  assert.ok(withOpen.items.every((item) => item.issue.number !== blocked.issue.number))

  await patchIssue(fx.db, fx.admin, blockerB.issue.number, { state: 'CLOSED' })
  const allClosed = await listIssues(fx.db, fx.member, frontierFilters, 'number', 'asc', { page: 1, perPage: 50, offset: 0 })
  assert.ok(allClosed.items.some((item) => item.issue.number === blocked.issue.number))
})

test('阻塞边: 校验顺序与失败路径 —— 自阻塞 400, 目标不存在 404, 不可见目标统一 404, 非创建者 / VIEWER 403, 边不存在 404', async () => {
  const fx = await setup()
  const blocked = await seedIssue(fx, { actor: fx.member, title: 'blocked' })
  const invisible = await seedIssue(fx, { actor: fx.outsider, projectId: fx.otherProject.id, title: 'hidden' })

  await assert.rejects(() => addBlockedEdge(fx.db, fx.member, blocked.issue.number, blocked.issue.number), (e) => assertCode(e, 'VALIDATION_ERROR'))
  await assert.rejects(() => addBlockedEdge(fx.db, fx.member, blocked.issue.number, 99999), (e) => assertCode(e, 'NOT_FOUND'))
  await assert.rejects(() => addBlockedEdge(fx.db, fx.member, blocked.issue.number, invisible.issue.number), (e) => assertCode(e, 'NOT_FOUND'))
  await assert.rejects(() => addBlockedEdge(fx.db, fx.collaborator, blocked.issue.number, blocked.issue.number), (e) => assertCode(e, 'FORBIDDEN'))
  // 非成员对目标票不可见 → 统一 404（不泄露存在性, 先于权限裁决）
  await assert.rejects(() => addBlockedEdge(fx.db, fx.outsider, blocked.issue.number, blocked.issue.number), (e) => assertCode(e, 'NOT_FOUND'))
  await assert.rejects(() => addBlockedEdge(fx.db, fx.viewer, blocked.issue.number, blocked.issue.number), (e) => assertCode(e, 'FORBIDDEN'))
  // ADMIN 不受创建者限制
  const other = await seedIssue(fx, { actor: fx.admin, title: 'other' })
  await assert.doesNotReject(() => addBlockedEdge(fx.db, fx.admin, blocked.issue.number, other.issue.number))

  await removeBlockedEdge(fx.db, fx.member, blocked.issue.number, other.issue.number)
  await assert.rejects(() => removeBlockedEdge(fx.db, fx.member, blocked.issue.number, other.issue.number), (e) => assertCode(e, 'NOT_FOUND'))
})

// ---------- 子票 ----------

test('子票: 创建即挂父票, 挂载顺序稳定, detach 后可重挂到末尾', async () => {
  const fx = await setup()
  const parent = await seedIssue(fx, { actor: fx.member, title: 'parent' })
  const child1 = await seedIssue(fx, { actor: fx.member, title: 'child-1', parent: parent.issue.number })
  const child2 = await seedIssue(fx, { actor: fx.member, title: 'child-2', parent: parent.issue.number })
  // 创建序即挂载序（position 递增）
  assert.deepEqual((await listSubIssues(fx.db, fx.member, parent.issue.number)).map((item) => item.issue.number), [
    child1.issue.number,
    child2.issue.number,
  ])
  const child1Detail = await getIssue(fx.db, fx.member, child1.issue.number)
  assert.equal(child1Detail.parentNumber, parent.issue.number)
  assert.equal((await getIssue(fx.db, fx.member, parent.issue.number)).parentNumber, null)

  await detachSubIssue(fx.db, fx.member, parent.issue.number, child1.issue.number)
  assert.deepEqual((await listSubIssues(fx.db, fx.member, parent.issue.number)).map((item) => item.issue.number), [child2.issue.number])
  assert.equal((await getIssue(fx.db, fx.member, child1.issue.number)).parentNumber, null)

  // 重挂到末尾（挂载顺序, 非编号序）
  const child3 = await seedIssue(fx, { actor: fx.member, title: 'child-3' })
  await attachSubIssue(fx.db, fx.member, parent.issue.number, child3.issue.number)
  assert.deepEqual((await listSubIssues(fx.db, fx.member, parent.issue.number)).map((item) => item.issue.number), [
    child2.issue.number,
    child3.issue.number,
  ])
})

test('子票: child 已有父票 409, 挂自身 400, child 不存在 / 不可见 404, 非创建者 / VIEWER 403, 关系不存在 404', async () => {
  const fx = await setup()
  const parent = await seedIssue(fx, { actor: fx.member, title: 'parent' })
  const child = await seedIssue(fx, { actor: fx.member, title: 'child', parent: parent.issue.number })
  const invisible = await seedIssue(fx, { actor: fx.outsider, projectId: fx.otherProject.id, title: 'hidden' })

  await assert.rejects(() => attachSubIssue(fx.db, fx.member, parent.issue.number, child.issue.number), (e) => assertCode(e, 'CONFLICT'))
  await assert.rejects(() => attachSubIssue(fx.db, fx.member, parent.issue.number, parent.issue.number), (e) => assertCode(e, 'VALIDATION_ERROR'))
  await assert.rejects(() => attachSubIssue(fx.db, fx.member, parent.issue.number, 99999), (e) => assertCode(e, 'NOT_FOUND'))
  await assert.rejects(() => attachSubIssue(fx.db, fx.member, parent.issue.number, invisible.issue.number), (e) => assertCode(e, 'NOT_FOUND'))
  await assert.rejects(() => attachSubIssue(fx.db, fx.collaborator, parent.issue.number, invisible.issue.number), (e) => assertCode(e, 'FORBIDDEN'))
  await assert.rejects(() => attachSubIssue(fx.db, fx.viewer, parent.issue.number, invisible.issue.number), (e) => assertCode(e, 'FORBIDDEN'))

  await assert.rejects(() => detachSubIssue(fx.db, fx.member, parent.issue.number, 99999), (e) => assertCode(e, 'NOT_FOUND'))
})

test('创建即带 parent / blockedBy: 引用不可见或不存在 → 404 且不留半建 Issue', async () => {
  const fx = await setup()
  const invisible = await seedIssue(fx, { actor: fx.outsider, projectId: fx.otherProject.id, title: 'hidden' })
  const before = (await listIssues(fx.db, fx.admin, {}, 'number', 'asc', { page: 1, perPage: 100, offset: 0 })).total

  await assert.rejects(
    () => seedIssue(fx, { actor: fx.member, parent: invisible.issue.number }),
    (e) => assertCode(e, 'NOT_FOUND'),
  )
  await assert.rejects(
    () => seedIssue(fx, { actor: fx.member, blockedBy: [invisible.issue.number] }),
    (e) => assertCode(e, 'NOT_FOUND'),
  )
  await assert.rejects(() => seedIssue(fx, { actor: fx.member, blockedBy: [99999] }), (e) => assertCode(e, 'NOT_FOUND'))

  const after = (await listIssues(fx.db, fx.admin, {}, 'number', 'asc', { page: 1, perPage: 100, offset: 0 })).total
  assert.equal(after, before, '校验失败不得留下已创建的 Issue')

  // 正常路径: 创建即挂父票 + 挂边（二段式的一步形态）
  const parent = await seedIssue(fx, { actor: fx.member, title: 'parent' })
  const blocker = await seedIssue(fx, { actor: fx.member, title: 'blocker' })
  const created = await seedIssue(fx, { actor: fx.member, parent: parent.issue.number, blockedBy: [blocker.issue.number], labels: ['x'] })
  assert.equal(created.parentNumber, parent.issue.number)
  assert.equal(created.openBlockers, 1)
  assert.deepEqual((await listSubIssues(fx.db, fx.member, parent.issue.number)).map((item) => item.issue.number), [created.issue.number])
})

// ---------- Frontier 一等参数组合（requirements「Frontier」） ----------

test('Frontier: open + 未指派 + 无 open blocker + 编号升序 = 可立即取用的票集合', async () => {
  const fx = await setup()
  // ready: open + 未指派 + 无阻塞
  const ready = await seedIssue(fx, { title: 'ready' })
  // blocked: open + 未指派 + 有 open blocker
  const blocker = await seedIssue(fx, { actor: fx.admin, title: 'blocker' })
  const blocked = await seedIssue(fx, { title: 'blocked', blockedBy: [blocker.issue.number] })
  // assigned: open + 已指派（无阻塞）
  await seedIssue(fx, { title: 'assigned', assignee: fx.member.id })
  // closed blocker 不再阻塞: blocked2 → blocker2(CLOSED)
  const closedBlocker = await seedIssue(fx, { actor: fx.admin, title: 'closed-blocker' })
  await patchIssue(fx.db, fx.admin, closedBlocker.issue.number, { state: 'CLOSED' })
  const blockedButReady = await seedIssue(fx, { title: 'blocked-but-ready', blockedBy: [closedBlocker.issue.number] })

  const frontier = await listIssues(
    fx.db,
    fx.member,
    { state: 'OPEN', assignee: 'none', noOpenBlockers: true },
    'number',
    'asc',
    { page: 1, perPage: 50, offset: 0 },
  )
  const numbers = frontier.items.map((item) => item.issue.number)
  assert.ok(numbers.includes(ready.issue.number))
  assert.ok(numbers.includes(blockedButReady.issue.number))
  assert.ok(!numbers.includes(blocked.issue.number), '有 open blocker 的票不在 Frontier')
  for (const item of frontier.items) {
    assert.equal(item.issue.state, 'OPEN')
    assert.equal(item.issue.assigneeId, null)
  }
  assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b), '编号升序')
})
