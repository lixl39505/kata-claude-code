import { randomUUID } from 'node:crypto'
import { and, count, eq, isNull } from 'drizzle-orm'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { apiTokens, issues, notifications, projectMembers, savedViews, sessions, users } from '../db/schema.ts'
import { AppError } from '../lib/errors.ts'
import { hashPassword, verifyPassword } from '../lib/hash.ts'
import type { Pagination } from '../lib/pagination.ts'
import type { Role } from '../lib/schemas.ts'
import type { UserRow } from './auth.ts'
import { recordAudit } from './audit.ts'

/**
 * 用户管理（requirements「用户管理」）：ADMIN 专属增删改查 + 保护规则
 * （Bootstrap Admin 不可降级 / 删除 / 他人重置；最后一名 ADMIN 不可降级 / 删除）。
 * 审计写入路径在 M4 贯通（roadmap M4）。
 */

export const BOOTSTRAP_ADMIN_EMAIL = 'admin'

export interface ListUsersResult {
  items: UserRow[]
  total: number
}

function requireAdmin(actor: UserRow): void {
  if (actor.role !== 'ADMIN') throw new AppError('FORBIDDEN', '需要 ADMIN 角色')
}

async function findActiveUser(db: NodeSQLiteDatabase, id: string): Promise<UserRow> {
  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, id), isNull(users.deletedAt)))
    .limit(1)
  if (!user) throw new AppError('NOT_FOUND', '用户不存在')
  return user
}

async function countActiveAdmins(db: NodeSQLiteDatabase): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(users)
    .where(and(eq(users.role, 'ADMIN'), isNull(users.deletedAt)))
  return row!.n
}

export async function listUsers(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  pagination: Pagination,
): Promise<ListUsersResult> {
  requireAdmin(actor)
  const active = isNull(users.deletedAt)
  const items = await db
    .select()
    .from(users)
    .where(active)
    .orderBy(users.createdAt, users.id)
    .limit(pagination.perPage)
    .offset(pagination.offset)
  const [row] = await db.select({ n: count() }).from(users).where(active)
  return { items, total: row!.n }
}

export async function createUser(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  input: { name: string; email: string; role: Role; password: string },
): Promise<UserRow> {
  requireAdmin(actor)
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1)
  if (existing) throw new AppError('CONFLICT', '邮箱已存在')
  // name 组织内唯一（requirements「User」规则, @提及依赖 name 定位用户）
  const [sameName] = await db.select({ id: users.id }).from(users).where(eq(users.name, input.name)).limit(1)
  if (sameName) throw new AppError('CONFLICT', '用户名已存在')
  const now = new Date().toISOString()
  const row: UserRow = {
    id: randomUUID(),
    email: input.email,
    name: input.name,
    role: input.role,
    passwordHash: await hashPassword(input.password),
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  }
  await db.insert(users).values(row)
  await recordAudit(db, actor, 'USER_CREATED', { type: 'user', id: row.id }, { email: row.email, role: row.role })
  return row
}

export async function changeUserRole(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  targetId: string,
  role: Role,
): Promise<UserRow> {
  requireAdmin(actor)
  const target = await findActiveUser(db, targetId)
  if (target.email === BOOTSTRAP_ADMIN_EMAIL) throw new AppError('FORBIDDEN', 'Bootstrap Admin 不可降级')
  if (target.role === 'ADMIN' && role !== 'ADMIN' && (await countActiveAdmins(db)) === 1) {
    throw new AppError('FORBIDDEN', '不可降级最后一名 ADMIN')
  }
  const updatedAt = new Date().toISOString()
  await db.update(users).set({ role, updatedAt }).where(eq(users.id, targetId))
  await recordAudit(db, actor, 'USER_ROLE_CHANGED', { type: 'user', id: targetId }, { from: target.role, to: role })
  return { ...target, role, updatedAt }
}

export async function softDeleteUser(db: NodeSQLiteDatabase, actor: UserRow, targetId: string): Promise<void> {
  requireAdmin(actor)
  const target = await findActiveUser(db, targetId)
  if (target.email === BOOTSTRAP_ADMIN_EMAIL) throw new AppError('FORBIDDEN', 'Bootstrap Admin 不可删除')
  if (target.id === actor.id) throw new AppError('FORBIDDEN', '不可删除登录管理员自己')
  if (target.role === 'ADMIN' && (await countActiveAdmins(db)) === 1) {
    throw new AppError('FORBIDDEN', '不可删除最后一名 ADMIN')
  }
  const now = new Date().toISOString()
  await db.update(users).set({ deletedAt: now, updatedAt: now }).where(eq(users.id, targetId))
  // 软删除用户的既有会话一律失效; Project 成员关系、通知、Saved View、名下 API Token 删除;
  // 被指派的 Issue 解除指派（requirements「用户管理」：历史业务数据保留）
  await db.delete(sessions).where(eq(sessions.userId, targetId))
  await db.delete(projectMembers).where(eq(projectMembers.userId, targetId))
  await db.delete(notifications).where(eq(notifications.userId, targetId))
  await db.delete(savedViews).where(eq(savedViews.userId, targetId))
  await db.delete(apiTokens).where(eq(apiTokens.userId, targetId))
  await db.update(issues).set({ assigneeId: null, updatedAt: now }).where(eq(issues.assigneeId, targetId))
  await recordAudit(db, actor, 'USER_DELETED', { type: 'user', id: targetId }, { email: target.email })
}

export async function resetUserPassword(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  targetId: string,
  newPassword: string,
): Promise<void> {
  requireAdmin(actor)
  const target = await findActiveUser(db, targetId)
  if (target.email === BOOTSTRAP_ADMIN_EMAIL && target.id !== actor.id) {
    throw new AppError('FORBIDDEN', 'Bootstrap Admin 密码仅其本人可修改')
  }
  const passwordHash = await hashPassword(newPassword)
  await db.update(users).set({ passwordHash, updatedAt: new Date().toISOString() }).where(eq(users.id, targetId))
  await recordAudit(db, actor, 'USER_PASSWORD_RESET', { type: 'user', id: targetId })
}

export async function changeOwnPassword(
  db: NodeSQLiteDatabase,
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await findActiveUser(db, userId)
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    throw new AppError('VALIDATION_ERROR', '旧密码错误', { currentPassword: '旧密码错误' })
  }
  if (currentPassword === newPassword) {
    throw new AppError('VALIDATION_ERROR', '新旧密码不能相同', { newPassword: '新旧密码不能相同' })
  }
  const passwordHash = await hashPassword(newPassword)
  await db.update(users).set({ passwordHash, updatedAt: new Date().toISOString() }).where(eq(users.id, userId))
  await recordAudit(db, user, 'USER_PASSWORD_CHANGED', { type: 'user', id: userId })
}
