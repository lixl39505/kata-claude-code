import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { insertUser, setupDb } from '../db/testing.ts'
import { auditLogs, users } from '../db/schema.ts'
import { addMember, archiveProject, createProject, removeMember } from './projects.ts'
import { changeOwnPassword, changeUserRole, createUser, resetUserPassword, softDeleteUser } from './users.ts'
import { batchIssues, createIssue, deleteIssue, patchIssue } from './issues.ts'

/** requirements「审计」清单逐项贯通：M1–M3 全部写操作各入审计 */
test('审计清单贯通：用户 / 项目 / Issue / 批量操作', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const actions = async () => (await db.select().from(auditLogs)).map((entry) => entry.action)

  // 用户创建 / 角色变更 / 密码重置 / 密码修改 / 删除
  const created = await createUser(db, admin, { name: 'U', email: 'u@x.dev', role: 'MEMBER', password: 'password-8a' })
  await changeUserRole(db, admin, created.id, 'VIEWER')
  await resetUserPassword(db, admin, created.id, 'fresh-pw-99')
  await changeOwnPassword(db, created.id, 'fresh-pw-99', 'changed-pw-1')
  const member2 = await insertUser(db, { role: 'MEMBER' })
  await softDeleteUser(db, admin, member2.id)
  assert.deepEqual(await actions(), [
    'USER_CREATED',
    'USER_ROLE_CHANGED',
    'USER_PASSWORD_RESET',
    'USER_PASSWORD_CHANGED',
    'USER_DELETED',
  ])

  // 项目：成员增删 / 归档（requirements 无「项目创建」审计项, 不入账）
  const project = await createProject(db, admin, { name: 'P', key: 'p' })
  await addMember(db, admin, project.id, created.id)
  await archiveProject(db, admin, project.id)
  await removeMember(db, admin, project.id, created.id)
  assert.deepEqual((await actions()).slice(5), ['PROJECT_MEMBER_ADDED', 'PROJECT_ARCHIVED', 'PROJECT_MEMBER_REMOVED'])

  // Issue：创建 / 指派 / 状态 / priority / 标题描述 / 批量 / 删除
  await addMember(db, admin, project.id, created.id)
  const mark = (await actions()).length
  const { issue } = await createIssue(db, admin, { projectId: project.id, title: 't', body: 'b', priority: 'LOW', assignee: null })
  await patchIssue(db, admin, issue.number, { assignee: created.id })
  await patchIssue(db, admin, issue.number, { priority: 'HIGH' })
  await patchIssue(db, admin, issue.number, { title: 't2', body: 'b2' })
  await patchIssue(db, admin, issue.number, { state: 'CLOSED' })
  const second = await createIssue(db, admin, { projectId: project.id, title: 's', body: '', priority: 'MEDIUM', assignee: null })
  await batchIssues(db, admin, [issue.number, second.issue.number], { state: 'OPEN' })
  await deleteIssue(db, admin, second.issue.number)
  assert.deepEqual((await actions()).slice(mark), [
    'ISSUE_CREATED',
    'ISSUE_ASSIGNEE_CHANGED',
    'ISSUE_PRIORITY_CHANGED',
    'ISSUE_TITLE_OR_BODY_CHANGED',
    'ISSUE_STATE_CHANGED',
    'ISSUE_CREATED',
    // 批量单条入账（含逐项结果摘要）
    'ISSUE_BATCH_OPERATION',
    'ISSUE_DELETED',
  ])

  // 批量审计细节
  const batchEntry = (await db.select().from(auditLogs)).find((entry) => entry.action === 'ISSUE_BATCH_OPERATION')!
  assert.equal((batchEntry.details as Record<string, unknown>).succeeded, 1, '一开一已开, 1 成功 1 失败')
})
