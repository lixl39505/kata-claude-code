import { randomUUID } from 'node:crypto'
import { and, asc, count, eq } from 'drizzle-orm'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { comments, users } from '../db/schema.ts'
import { AppError } from '../lib/errors.ts'
import type { Pagination } from '../lib/pagination.ts'
import type { UserRow } from './auth.ts'
import { isProjectMember } from './projects.ts'
import { getIssueAccess, requireIssueExists } from './issues.ts'
import { createMentionNotifications } from './notifications.ts'
import { recordAudit } from './audit.ts'

/**
 * 评论（requirements「评论」）：ADMIN 任意 / MEMBER 所属 Project + 仅删自己的 /
 * VIEWER 只读。删除入审计（requirements「审计」清单）。
 */

export type CommentRow = typeof comments.$inferSelect

export interface CommentDetail {
  comment: CommentRow
  author: UserRow
}

export interface ListCommentsResult {
  items: CommentDetail[]
  total: number
}

export async function createComment(db: NodeSQLiteDatabase, actor: UserRow, issueNumber: number, content: string): Promise<CommentDetail> {
  const { project } = await requireIssueExists(db, issueNumber) // 404（票不存在）
  if (actor.role === 'VIEWER') throw new AppError('FORBIDDEN', 'VIEWER 只读')
  if (actor.role === 'MEMBER' && !(await isProjectMember(db, project.id, actor.id))) {
    throw new AppError('FORBIDDEN', 'MEMBER 仅可评论所属 Project 的 Issue')
  }
  const row: CommentRow = {
    id: randomUUID(),
    issueNumber,
    authorId: actor.id,
    content,
    createdAt: new Date().toISOString(),
  }
  await db.insert(comments).values(row)
  await createMentionNotifications(db, actor, issueNumber, row.id, content)
  return { comment: row, author: actor }
}

export async function listComments(db: NodeSQLiteDatabase, actor: UserRow, issueNumber: number, pagination: Pagination): Promise<ListCommentsResult> {
  await getIssueAccess(db, actor, issueNumber) // 不存在或无权访问 → 统一 404
  const rows = await db
    .select({ comment: comments, author: users })
    .from(comments)
    .innerJoin(users, eq(comments.authorId, users.id))
    .where(eq(comments.issueNumber, issueNumber))
    .orderBy(asc(comments.createdAt), asc(comments.id)) // 稳定序：创建时间升序
    .limit(pagination.perPage)
    .offset(pagination.offset)
  const [row] = await db.select({ n: count() }).from(comments).where(eq(comments.issueNumber, issueNumber))
  return {
    items: rows.map((entry) => ({ comment: entry.comment, author: entry.author })),
    total: row!.n,
  }
}

export async function deleteComment(db: NodeSQLiteDatabase, actor: UserRow, issueNumber: number, commentId: string): Promise<void> {
  await getIssueAccess(db, actor, issueNumber) // 票不存在或不可见 → 统一 404
  if (actor.role === 'VIEWER') throw new AppError('FORBIDDEN', 'VIEWER 禁止删除评论')
  const [comment] = await db
    .select()
    .from(comments)
    .where(and(eq(comments.id, commentId), eq(comments.issueNumber, issueNumber)))
    .limit(1)
  if (!comment) throw new AppError('NOT_FOUND', '评论不存在')
  if (actor.role === 'MEMBER' && comment.authorId !== actor.id) {
    throw new AppError('FORBIDDEN', 'MEMBER 仅可删除自己的评论')
  }
  await db.delete(comments).where(eq(comments.id, commentId))
  await recordAudit(db, actor, 'COMMENT_DELETED', { type: 'comment', id: commentId }, { issueNumber })
}
