import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { insertUser, setupDb } from '../db/testing.ts'
import { users } from '../db/schema.ts'
import { AppError } from '../lib/errors.ts'
import { addMember, createProject } from './projects.ts'
import { createIssue, patchIssue } from './issues.ts'
import type { UserRow } from './auth.ts'
import { getDashboard } from './dashboard.ts'

async function fixture(): Promise<{
  db: Awaited<ReturnType<typeof setupDb>>
  admin: UserRow
  member: UserRow
  viewer: UserRow
  p1: string
  p2: string
}> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { name: 'Member' })
  const viewer = await insertUser(db, { name: 'Viewer', role: 'VIEWER' })
  const p1 = await createProject(db, admin, { name: 'P1', key: 'd1' })
  const p2 = await createProject(db, admin, { name: 'P2', key: 'd2' })
  await addMember(db, admin, p1.id, member.id)
  await addMember(db, admin, p1.id, viewer.id)
  return { db, admin, member, viewer, p1: p1.id, p2: p2.id }
}

test('getDashboard: 数量与 closeReason 分布正确; 重开票归 Open', async () => {
  const { db, admin, p1 } = await fixture()
  await createIssue(db, admin, { projectId: p1, title: 'open', body: '', priority: 'MEDIUM', assignee: null })
  const done = await createIssue(db, admin, { projectId: p1, title: 'done', body: '', priority: 'MEDIUM', assignee: null })
  const wontfix = await createIssue(db, admin, { projectId: p1, title: 'wontfix', body: '', priority: 'MEDIUM', assignee: null })
  const reopened = await createIssue(db, admin, { projectId: p1, title: 'reopened', body: '', priority: 'MEDIUM', assignee: null })
  await patchIssue(db, admin, done.issue.number, { state: 'CLOSED' }) // 缺省 COMPLETED
  await patchIssue(db, admin, wontfix.issue.number, { state: 'CLOSED', closeReason: 'NOT_PLANNED' })
  await patchIssue(db, admin, reopened.issue.number, { state: 'CLOSED', closeReason: 'DUPLICATE' })
  await patchIssue(db, admin, reopened.issue.number, { state: 'OPEN' }) // 重开清空 closeReason

  const stats = await getDashboard(db, admin, p1)
  assert.deepEqual(stats, {
    totalIssues: 4,
    openCount: 2,
    closedCount: 2,
    closeReasons: { COMPLETED: 1, NOT_PLANNED: 1, DUPLICATE: 0 },
  })
})

test('getDashboard: 缺省范围按访问边界（ADMIN 全部 / MEMBER / VIEWER 所属）, 指定不可访问 project → NOT_FOUND', async () => {
  const { db, admin, member, viewer, p1, p2 } = await fixture()
  await createIssue(db, admin, { projectId: p1, title: 'p1-a', body: '', priority: 'MEDIUM', assignee: null })
  await createIssue(db, admin, { projectId: p1, title: 'p1-b', body: '', priority: 'MEDIUM', assignee: null })
  const dup = await createIssue(db, admin, { projectId: p2, title: 'p2-a', body: '', priority: 'MEDIUM', assignee: null })
  await patchIssue(db, admin, dup.issue.number, { state: 'CLOSED', closeReason: 'DUPLICATE' })

  const adminAll = await getDashboard(db, admin)
  assert.deepEqual(adminAll, {
    totalIssues: 3,
    openCount: 2,
    closedCount: 1,
    closeReasons: { COMPLETED: 0, NOT_PLANNED: 0, DUPLICATE: 1 },
  })

  for (const user of [member, viewer]) {
    const scoped = await getDashboard(db, user)
    assert.deepEqual(scoped, { totalIssues: 2, openCount: 2, closedCount: 0, closeReasons: { COMPLETED: 0, NOT_PLANNED: 0, DUPLICATE: 0 } }, '仅所属 Project')
  }

  const memberByProject = await getDashboard(db, member, p1)
  assert.equal(memberByProject.totalIssues, 2)
  await assert.rejects(getDashboard(db, member, p2), (error) => assertCode(error, 'NOT_FOUND'), '不可访问 project 统一 404')
  const adminByProject = await getDashboard(db, admin, p2)
  assert.deepEqual(adminByProject.closeReasons, { COMPLETED: 0, NOT_PLANNED: 0, DUPLICATE: 1 })
})

test('getDashboard: 空 scope（无成员关系的 MEMBER）全零', async () => {
  const { db } = await fixture()
  const outsider = await insertUser(db, { name: 'Outsider' })
  assert.deepEqual(await getDashboard(db, outsider), {
    totalIssues: 0,
    openCount: 0,
    closedCount: 0,
    closeReasons: { COMPLETED: 0, NOT_PLANNED: 0, DUPLICATE: 0 },
  })
})

function assertCode(error: unknown, code: string): boolean {
  assert.equal((error as AppError).code, code)
  return true
}
