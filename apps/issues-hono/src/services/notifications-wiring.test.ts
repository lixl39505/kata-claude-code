import { test } from 'node:test'
import assert from 'node:assert/strict'
import { and, eq } from 'drizzle-orm'
import { insertUser, setupDb } from '../db/testing.ts'
import { notifications as notificationsTable, users } from '../db/schema.ts'
import { addMember, createProject } from './projects.ts'
import { batchIssues, createIssue, patchIssue } from './issues.ts'
import { createComment } from './comments.ts'
import type { UserRow } from './auth.ts'

/** 通知产生路径接线（镜像 audit-wiring.test.ts）：评论 / 建票 / 改派 / 批量共享 applyIssuePatch */
async function fixture(): Promise<{ db: Awaited<ReturnType<typeof setupDb>>; admin: UserRow; member: UserRow; issueNumber: number; projectId: string }> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { name: 'Member' })
  const project = await createProject(db, admin, { name: 'P', key: 'wire' })
  await addMember(db, admin, project.id, member.id)
  const { issue } = await createIssue(db, admin, { projectId: project.id, title: 'T', body: '', priority: 'MEDIUM', assignee: null })
  return { db, admin, member, issueNumber: issue.number, projectId: project.id }
}

function notificationsOf(db: Awaited<ReturnType<typeof setupDb>>, userId: string, type?: 'MENTION' | 'ASSIGNEE_CHANGED') {
  return db
    .select()
    .from(notificationsTable)
    .where(type ? and(eq(notificationsTable.userId, userId), eq(notificationsTable.type, type)) : eq(notificationsTable.userId, userId))
}

test('评论接线: @ 提及产生 MENTION, 无提及不产生', async () => {
  const fx = await fixture()
  await createComment(fx.db, fx.admin, fx.issueNumber, '@Member 请看这条')
  const rows = await notificationsOf(fx.db, fx.member.id, 'MENTION')
  assert.equal(rows.length, 1)
  assert.equal(rows[0]!.issueNumber, fx.issueNumber)
  assert.notEqual(rows[0]!.commentId, null, 'MENTION 携带评论锚点')

  await createComment(fx.db, fx.admin, fx.issueNumber, '普通评论')
  assert.equal((await notificationsOf(fx.db, fx.member.id, 'MENTION')).length, 1)
})

test('创建即指派: createIssue assignee → ASSIGNEE_CHANGED 给新负责人', async () => {
  const fx = await fixture()
  await createIssue(fx.db, fx.admin, { projectId: fx.projectId, title: 'T2', body: '', priority: 'MEDIUM', assignee: fx.member.id })
  const rows = await notificationsOf(fx.db, fx.member.id, 'ASSIGNEE_CHANGED')
  assert.equal(rows.length, 1)
  assert.equal(rows[0]!.commentId, null)
})

test('PATCH 改派 → 新负责人通知; 认领（自己）不产生; 解除指派不产生; 同值不重复', async () => {
  const fx = await fixture()
  const other = await insertUser(fx.db, { name: 'Other' })
  await addMember(fx.db, fx.admin, fx.projectId, other.id)

  await patchIssue(fx.db, fx.admin, fx.issueNumber, { assignee: fx.member.id })
  assert.equal((await notificationsOf(fx.db, fx.member.id, 'ASSIGNEE_CHANGED')).length, 1)

  await patchIssue(fx.db, fx.admin, fx.issueNumber, { assignee: fx.member.id }) // 同值
  assert.equal((await notificationsOf(fx.db, fx.member.id, 'ASSIGNEE_CHANGED')).length, 1, '无变化不重复入账')

  await patchIssue(fx.db, fx.admin, fx.issueNumber, { assignee: null }) // 解除
  assert.equal((await notificationsOf(fx.db, fx.member.id, 'ASSIGNEE_CHANGED')).length, 1)

  await patchIssue(fx.db, fx.admin, fx.issueNumber, { assignee: 'me' }) // 操作者本人（admin 自指派）
  assert.equal((await notificationsOf(fx.db, fx.admin.id, 'ASSIGNEE_CHANGED')).length, 0)
})

test('认领（assignee:"me"）由负责人本人触发 → 不产生; 批量指派逐条产生', async () => {
  const fx = await fixture()
  const other = await insertUser(fx.db, { name: 'Other' })
  await addMember(fx.db, fx.admin, fx.projectId, other.id)
  const { issue } = await createIssue(fx.db, fx.admin, { projectId: fx.projectId, title: 'T3', body: '', priority: 'MEDIUM', assignee: null })

  await batchIssues(fx.db, fx.admin, [fx.issueNumber, issue.number], { assignee: fx.member.id })
  const rows = await notificationsOf(fx.db, fx.member.id, 'ASSIGNEE_CHANGED')
  assert.equal(rows.length, 2, '批量中每张成功指派的票各一条')
})

test('提及无权限用户（非成员）也产生通知——访问校验延迟到跳转时兜底（requirements「通知」）', async () => {
  const fx = await fixture()
  const outsider = await insertUser(fx.db, { name: 'Outsider' })
  await createComment(fx.db, fx.admin, fx.issueNumber, '@Outsider 你可能看不到这张票')
  const rows = await notificationsOf(fx.db, outsider.id, 'MENTION')
  assert.equal(rows.length, 1)
})
