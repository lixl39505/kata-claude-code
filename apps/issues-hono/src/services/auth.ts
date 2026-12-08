import { randomUUID } from 'node:crypto'
import { and, eq, gt, isNull } from 'drizzle-orm'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { sessions, users } from '../db/schema.ts'
import { AppError } from '../lib/errors.ts'
import { verifyPassword } from '../lib/hash.ts'

/**
 * 认证与会话（docs/architecture.md §5）：登录成功创建会话记录并下发随机会话 id,
 * 登出删除记录；软删除用户的会话一律失效。API Token 凭证轨在 M6 接入同一入口。
 */

export type UserRow = typeof users.$inferSelect

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

export interface LoginResult {
  user: UserRow
  sessionId: string
}

/** 登录校验失败一律 UNAUTHENTICATED, 不区分「用户不存在」与「密码错误」（不泄露存在性） */
export async function login(db: NodeSQLiteDatabase, input: { email: string; password: string }): Promise<LoginResult> {
  const [user] = await db.select().from(users).where(eq(users.email, input.email)).limit(1)
  if (!user || user.deletedAt !== null) throw new AppError('UNAUTHENTICATED', '登录名或密码错误')
  if (!(await verifyPassword(input.password, user.passwordHash))) {
    throw new AppError('UNAUTHENTICATED', '登录名或密码错误')
  }
  const sessionId = await createSession(db, user.id)
  return { user, sessionId }
}

export async function createSession(db: NodeSQLiteDatabase, userId: string): Promise<string> {
  const sessionId = randomUUID()
  const now = new Date()
  await db.insert(sessions).values({
    id: sessionId,
    userId,
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
    createdAt: now.toISOString(),
  })
  return sessionId
}

export async function getSessionUser(db: NodeSQLiteDatabase, sessionId: string): Promise<UserRow | null> {
  const rows = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, new Date().toISOString()), isNull(users.deletedAt)))
    .limit(1)
  return rows[0]?.user ?? null
}

export async function logout(db: NodeSQLiteDatabase, sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId))
}
