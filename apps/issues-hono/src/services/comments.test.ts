import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { insertUser, setupDb } from '../db/testing.ts'
import { auditLogs, comments, users } from '../db/schema.ts'
import { addMember, createProject } from './projects.ts'
import { createIssue } from './issues.ts'
import { createComment, deleteComment, listComments } from './comments.ts'
import { AppError } from '../lib/errors.ts'

interface Fixture {
  db: Parameters<typeof createComment>[0]
  admin: Awaited<ReturnType<typeof insertUser>>
  member: Awaited<ReturnType<typeof insertUser>>
  viewer: Awaited<ReturnType<typeof insertUser>>
  outsider: Awaited<ReturnType<typeof insertUser>>
  issueNumber: number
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
  const { issue } = await createIssue(db, member, {
    projectId: project.id,
    title: '有评论的票',
    body: '',
    priority: 'MEDIUM',
    assignee: null,
  })
  return { db, admin, member, viewer, outsider, issueNumber: issue.number }
}

function assertCode(error: unknown, code: string): boolean {
  assert.equal((error as AppError).code, code)
  return true
}

test('createComment: ADMIN / 项目内 MEMBER 可评论, VIEWER 403, 非成员 MEMBER 403, 票不存在 404', async () => {
  const fx = await setup()
  const byAdmin = await createComment(fx.db, fx.admin, fx.issueNumber, 'admin 的话')
  assert.equal(byAdmin.comment.content, 'admin 的话')
  assert.equal(byAdmin.author.id, fx.admin.id)

  const byMember = await createComment(fx.db, fx.member, fx.issueNumber, 'member 的话')
  assert.equal(byMember.author.id, fx.member.id)

  await assert.rejects(createComment(fx.db, fx.viewer, fx.issueNumber, 'x'), (error) => assertCode(error, 'FORBIDDEN'))
  await assert.rejects(createComment(fx.db, fx.outsider, fx.issueNumber, 'x'), (error) => assertCode(error, 'FORBIDDEN'))
  await assert.rejects(createComment(fx.db, fx.member, 99999, 'x'), (error) => assertCode(error, 'NOT_FOUND'))
})

test('listComments: 创建时间升序稳定序, 不可见票 404', async () => {
  const fx = await setup()
  const first = await createComment(fx.db, fx.admin, fx.issueNumber, '一')
  await createComment(fx.db, fx.member, fx.issueNumber, '二')
  // 钉住时间戳, 使升序断言不受真实时钟抖动影响
  await fx.db
    .update(comments)
    .set({ createdAt: '2026-01-01T00:00:00.000Z' })
    .where(eq(comments.id, first.comment.id))
  const list = await listComments(fx.db, fx.viewer, fx.issueNumber, { page: 1, perPage: 20, offset: 0 })
  assert.equal(list.total, 2)
  assert.deepEqual(list.items.map((entry) => entry.comment.content), ['一', '二'])
  await assert.rejects(listComments(fx.db, fx.outsider, fx.issueNumber, { page: 1, perPage: 20, offset: 0 }), (error) =>
    assertCode(error, 'NOT_FOUND'),
  )
})

test('deleteComment: ADMIN 任意, MEMBER 仅自己的, VIEWER 禁止, 且写入 COMMENT_DELETED 审计', async () => {
  const fx = await setup()
  const mine = await createComment(fx.db, fx.member, fx.issueNumber, 'member 的')
  const adminOne = await createComment(fx.db, fx.admin, fx.issueNumber, 'admin 的')

  // MEMBER 删自己的 ✓
  await deleteComment(fx.db, fx.member, fx.issueNumber, mine.comment.id)
  // MEMBER 删他人的 → FORBIDDEN
  await assert.rejects(deleteComment(fx.db, fx.member, fx.issueNumber, adminOne.comment.id), (error) =>
    assertCode(error, 'FORBIDDEN'),
  )
  // ADMIN 删任意 ✓
  await deleteComment(fx.db, fx.admin, fx.issueNumber, adminOne.comment.id)
  // VIEWER → FORBIDDEN
  const viewerComment = await createComment(fx.db, fx.member, fx.issueNumber, '再一条')
  await assert.rejects(deleteComment(fx.db, fx.viewer, fx.issueNumber, viewerComment.comment.id), (error) =>
    assertCode(error, 'FORBIDDEN'),
  )
  // 不存在 → NOT_FOUND
  await assert.rejects(deleteComment(fx.db, fx.admin, fx.issueNumber, 'no-such-id'), (error) => assertCode(error, 'NOT_FOUND'))

  const audits = await fx.db.select().from(auditLogs)
  assert.equal(audits.filter((entry) => entry.action === 'COMMENT_DELETED').length, 2, '两次成功删除各入一条审计')
  assert.equal((await listComments(fx.db, fx.admin, fx.issueNumber, { page: 1, perPage: 20, offset: 0 })).total, 1)
})
