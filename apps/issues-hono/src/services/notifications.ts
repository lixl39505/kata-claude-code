import { randomUUID } from 'node:crypto'
import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { notifications, users } from '../db/schema.ts'
import { AppError } from '../lib/errors.ts'
import type { Pagination } from '../lib/pagination.ts'
import type { UserRow } from './auth.ts'

/**
 * 通知（requirements「通知」）：评论 @ 提及产生 MENTION, 指派变更产生
 * ASSIGNEE_CHANGED（含创建时直接指派; 自指派 / 解除指派不产生）。
 * 用户只能操作自己的通知, 他人通知按 NOT_FOUND 处理（不泄露存在性）。
 */

export type NotificationRow = typeof notifications.$inferSelect

/**
 * 提及解析：@ 位于行首或空白之后, 取其后到最近空白 / 行尾为止的片段,
 * 与活跃用户 name 全等匹配（name 唯一, 至多命中一人）; 同一评论同人去重。
 */
export function extractMentionedUsers(content: string, candidates: UserRow[]): UserRow[] {
  const byName = new Map(
    candidates.filter((user) => user.deletedAt === null).map((user) => [user.name, user]),
  )
  const found = new Map<string, UserRow>()
  for (const match of content.matchAll(/(^|\s)@([^\s]+)/g)) {
    const user = byName.get(match[2]!)
    if (user) found.set(user.id, user)
  }
  return [...found.values()]
}

/** 评论 @ 提及 → MENTION 通知（自提及不产生）; commentId 供评论锚点跳转 */
export async function createMentionNotifications(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  issueNumber: number,
  commentId: string,
  content: string,
): Promise<void> {
  const candidates = await db.select().from(users).where(isNull(users.deletedAt))
  const mentioned = extractMentionedUsers(content, candidates).filter((user) => user.id !== actor.id)
  if (mentioned.length === 0) return
  const now = new Date().toISOString()
  await db.insert(notifications).values(
    mentioned.map((user) => ({
      id: randomUUID(),
      userId: user.id,
      type: 'MENTION' as const,
      issueNumber,
      commentId,
      read: false,
      createdAt: now,
    })),
  )
}

/** 指派变更 → ASSIGNEE_CHANGED 通知; 新负责人为操作者本人（认领 / 自指派）不产生 */
export async function createAssigneeNotification(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  issueNumber: number,
  assigneeId: string,
): Promise<void> {
  if (assigneeId === actor.id) return
  await db.insert(notifications).values({
    id: randomUUID(),
    userId: assigneeId,
    type: 'ASSIGNEE_CHANGED',
    issueNumber,
    commentId: null,
    read: false,
    createdAt: new Date().toISOString(),
  })
}

export interface ListNotificationsResult {
  items: NotificationRow[]
  total: number
}

/** 仅自己的通知; 稳定序：时间倒序（最新在前, 与 audit-logs 一致）; type 过滤供 Profile「@ 我的评论」复用 */
export async function listNotifications(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  pagination: Pagination,
  type?: NotificationRow['type'],
): Promise<ListNotificationsResult> {
  const conditions = [eq(notifications.userId, actor.id)]
  if (type !== undefined) conditions.push(eq(notifications.type, type))
  const own = and(...conditions)
  const items = await db
    .select()
    .from(notifications)
    .where(own)
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(pagination.perPage)
    .offset(pagination.offset)
  const [row] = await db.select({ n: count() }).from(notifications).where(own)
  return { items, total: row!.n }
}

export async function countUnreadNotifications(db: NodeSQLiteDatabase, userId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.read, false)))
  return row!.n
}

/** 单条已读：不存在或不属于自己统一 NOT_FOUND; 重复已读幂等 */
export async function markNotificationRead(db: NodeSQLiteDatabase, actor: UserRow, id: string): Promise<void> {
  const [row] = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.id, id), eq(notifications.userId, actor.id)))
    .limit(1)
  if (!row) throw new AppError('NOT_FOUND', '通知不存在')
  if (!row.read) await db.update(notifications).set({ read: true }).where(eq(notifications.id, id))
}

/** 批量已读：仅作用于自己的通知, 他人 / 不存在的 id 静默跳过（合同 400 仅指 body 形状） */
export async function markNotificationsRead(db: NodeSQLiteDatabase, actor: UserRow, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0
  const updated = await db
    .update(notifications)
    .set({ read: true })
    .where(and(eq(notifications.userId, actor.id), inArray(notifications.id, ids)))
    .returning({ id: notifications.id })
  return updated.length
}

export async function markAllNotificationsRead(db: NodeSQLiteDatabase, actor: UserRow): Promise<number> {
  const updated = await db
    .update(notifications)
    .set({ read: true })
    .where(and(eq(notifications.userId, actor.id), eq(notifications.read, false)))
    .returning({ id: notifications.id })
  return updated.length
}
