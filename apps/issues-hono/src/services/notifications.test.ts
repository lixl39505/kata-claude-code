import { test } from 'node:test'
import assert from 'node:assert/strict'
import { and, eq } from 'drizzle-orm'
import { insertUser, setupDb } from '../db/testing.ts'
import { notifications as notificationsTable, users } from '../db/schema.ts'
import { AppError } from '../lib/errors.ts'
import { createIssue } from './issues.ts'
import { createProject } from './projects.ts'
import type { UserRow } from './auth.ts'
import {
  countUnreadNotifications,
  createAssigneeNotification,
  createMentionNotifications,
  extractMentionedUsers,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationsRead,
} from './notifications.ts'

async function fixture(): Promise<{ db: Awaited<ReturnType<typeof setupDb>>; admin: UserRow; issueNumber: number }> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const project = await createProject(db, admin, { name: 'P', key: 'notif' })
  const { issue } = await createIssue(db, admin, { projectId: project.id, title: 'T', body: '', priority: 'MEDIUM', assignee: null })
  return { db, admin, issueNumber: issue.number }
}

function assertCode(error: unknown, code: string): boolean {
  assert.equal((error as AppError).code, code)
  return true
}

// ---------- 提及解析（requirements「通知」钉板规则） ----------

test('extractMentionedUsers: 到空白为止全等匹配; @ 须行首或空白后; 软删除不匹配; 同人去重', async () => {
  const db = await setupDb()
  const ada = await insertUser(db, { name: 'Ada' })
  const spaced = await insertUser(db, { name: 'Bo B' }) // 含空格名不可被提及
  const prefix = await insertUser(db, { name: 'Ad' }) // 前缀不误触
  const domain = await insertUser(db, { name: 'x.dev' }) // 词中 @（email 形态）不误触
  const gone = await insertUser(db, { name: 'Gone', deletedAt: '2026-01-01T00:00:00.000Z' })
  const found = extractMentionedUsers('hi @Ada @Ad, @@Ada email@x.dev @Bo B @Gone', [ada, spaced, prefix, domain, gone])
  assert.deepEqual(found.map((user) => user.id), [ada.id], '仅 Ada 命中')
  assert.deepEqual(extractMentionedUsers('@Ada @Ada', [ada]).map((user) => user.id), [ada.id], '同评论同人去重')
  assert.deepEqual(extractMentionedUsers('no mention', [ada]), [])
})

// ---------- 产生规则 ----------

test('createMentionNotifications: 提及产生 MENTION + commentId 锚点; 自提及与无提及不产生', async () => {
  const { db, admin, issueNumber } = await fixture()
  const member = await insertUser(db, { name: 'Ada' })

  await createMentionNotifications(db, admin, issueNumber, 'c-1', '@Ada 请看')
  const [row] = await db.select().from(notificationsTable).where(eq(notificationsTable.userId, member.id))
  assert.equal(row!.type, 'MENTION')
  assert.equal(row!.commentId, 'c-1')
  assert.equal(row!.read, false)

  await createMentionNotifications(db, admin, issueNumber, 'c-2', '我自己 @Admin') // 自提及
  await createMentionNotifications(db, admin, issueNumber, 'c-3', '没有提及') // 无提及
  await createMentionNotifications(db, admin, issueNumber, 'c-4', '@Ada @Ada') // 同评论同人仍一条
  const all = await db.select().from(notificationsTable).where(eq(notificationsTable.userId, member.id))
  assert.equal(all.length, 2, '自提及 / 无提及不入账, 去重生效')
})

test('createAssigneeNotification: 他人改派产生; 操作者本人不产生', async () => {
  const { db, admin, issueNumber } = await fixture()
  const member = await insertUser(db)

  await createAssigneeNotification(db, admin, issueNumber, member.id)
  assert.equal((await db.select().from(notificationsTable).where(eq(notificationsTable.userId, member.id))).length, 1)

  await createAssigneeNotification(db, member, issueNumber, member.id) // 认领 / 自指派
  assert.equal((await db.select().from(notificationsTable).where(eq(notificationsTable.userId, member.id))).length, 1, '不产生')
})

// ---------- 列表与已读（他人通知按 NOT_FOUND, 不泄露存在性） ----------

test('listNotifications: 仅自己 + 时间倒序（钉 createdAt 防同毫秒抖动）', async () => {
  const { db, admin, issueNumber } = await fixture()
  const other = await insertUser(db)
  await db.insert(notificationsTable).values([
    { id: 'n-a', userId: admin.id, type: 'MENTION', issueNumber, commentId: 'c-1', read: false, createdAt: '2026-01-02T00:00:00.000Z' },
    { id: 'n-b', userId: admin.id, type: 'ASSIGNEE_CHANGED', issueNumber, commentId: null, read: true, createdAt: '2026-01-03T00:00:00.000Z' },
    { id: 'n-x', userId: other.id, type: 'MENTION', issueNumber, commentId: null, read: false, createdAt: '2026-01-04T00:00:00.000Z' },
  ])
  const { items, total } = await listNotifications(db, admin, { page: 1, perPage: 10, offset: 0 })
  assert.equal(total, 2)
  assert.deepEqual(items.map((item) => item.id), ['n-b', 'n-a'])
})

test('markNotificationRead: 自己可标且幂等; 他人 / 不存在统一 NOT_FOUND', async () => {
  const { db, admin, issueNumber } = await fixture()
  const other = await insertUser(db)
  await db.insert(notificationsTable).values({ id: 'n-1', userId: admin.id, type: 'MENTION', issueNumber, commentId: null, read: false, createdAt: '2026-01-02T00:00:00.000Z' })
  await db.insert(notificationsTable).values({ id: 'n-2', userId: other.id, type: 'MENTION', issueNumber, commentId: null, read: false, createdAt: '2026-01-02T00:00:00.000Z' })

  await markNotificationRead(db, admin, 'n-1')
  await markNotificationRead(db, admin, 'n-1') // 幂等
  const [row] = await db.select().from(notificationsTable).where(eq(notificationsTable.id, 'n-1'))
  assert.equal(row!.read, true)

  await assert.rejects(markNotificationRead(db, admin, 'n-2'), (error) => assertCode(error, 'NOT_FOUND'), '他人通知')
  await assert.rejects(markNotificationRead(db, admin, 'no-such'), (error) => assertCode(error, 'NOT_FOUND'))
  assert.equal((await db.select().from(notificationsTable).where(eq(notificationsTable.id, 'n-2')))[0]!.read, false, '他人通知未被改动')
})

test('markNotificationsRead / markAllNotificationsRead: 仅作用于自己的通知', async () => {
  const { db, admin, issueNumber } = await fixture()
  const other = await insertUser(db)
  await db.insert(notificationsTable).values([
    { id: 'n-1', userId: admin.id, type: 'MENTION', issueNumber, commentId: null, read: false, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'n-2', userId: admin.id, type: 'MENTION', issueNumber, commentId: null, read: false, createdAt: '2026-01-02T00:00:00.000Z' },
    { id: 'n-x', userId: other.id, type: 'MENTION', issueNumber, commentId: null, read: false, createdAt: '2026-01-03T00:00:00.000Z' },
  ])

  assert.equal(await countUnreadNotifications(db, admin.id), 2)
  assert.equal(await markNotificationsRead(db, admin, ['n-1', 'n-x', 'ghost']), 1, '他人 / 不存在静默跳过')
  assert.equal(await countUnreadNotifications(db, admin.id), 1)
  assert.equal((await db.select().from(notificationsTable).where(eq(notificationsTable.id, 'n-x')))[0]!.read, false, '他人通知未被改动')

  assert.equal(await markAllNotificationsRead(db, admin), 1)
  assert.equal(await countUnreadNotifications(db, admin.id), 0)
  assert.equal(await countUnreadNotifications(db, other.id), 1, '他人未读不受影响')
  assert.equal(await markNotificationsRead(db, admin, []), 0, '空 ids 空操作')
})

// ---------- 软删除用户不再命中提及 ----------

test('提及匹配仅活跃用户; 已删用户的历史通知由软删除清理', async () => {
  const { db, admin, issueNumber } = await fixture()
  const gone = await insertUser(db, { name: 'Ghost', deletedAt: '2026-01-01T00:00:00.000Z' })
  await createMentionNotifications(db, admin, issueNumber, 'c-1', '@Ghost')
  assert.equal((await db.select().from(notificationsTable).where(and(eq(notificationsTable.userId, gone.id)))).length, 0)
})
