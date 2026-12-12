import { randomBytes, randomUUID } from 'node:crypto'
import { and, asc, eq, isNull } from 'drizzle-orm'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { apiTokens, users } from '../db/schema.ts'
import { AppError } from '../lib/errors.ts'
import { hashPassword, verifyPassword } from '../lib/hash.ts'
import type { UserRow } from './auth.ts'
import { recordAudit } from './audit.ts'

/**
 * API Token（requirements「API Token」）：归属用户, 明文仅创建响应出现一次,
 * 库中只存 secret 段的 argon2 hash（token 的 id 段为查找键, 非 secret）;
 * 撤销立即失效; 认证 = HTTP Bearer, 权限完全继承归属用户, 操作者记为其归属用户。
 */

export type ApiTokenRow = typeof apiTokens.$inferSelect

export interface CreateApiTokenResult {
  /** 明文, 仅创建时返回一次 */
  token: string
  row: ApiTokenRow
}

export async function createApiToken(db: NodeSQLiteDatabase, actor: UserRow, name?: string): Promise<CreateApiTokenResult> {
  const id = randomUUID()
  // 256-bit 高熵 secret; 库中仅存 argon2 hash（与密码共用 lib/hash.ts 代码路径）
  const secret = randomBytes(32).toString('base64url')
  const row: ApiTokenRow = {
    id,
    userId: actor.id,
    name: name !== undefined && name.trim() !== '' ? name.trim() : 'api-token',
    tokenHash: await hashPassword(secret),
    lastUsedAt: null,
    revokedAt: null,
    createdAt: new Date().toISOString(),
  }
  await db.insert(apiTokens).values(row)
  await recordAudit(db, actor, 'API_TOKEN_CREATED', { type: 'api_token', id }, { name: row.name })
  return { token: `${id}.${secret}`, row }
}

export interface ListApiTokensResult {
  items: ApiTokenRow[]
}

/** 仅自己的 Token; 稳定序：创建时间升序 */
export async function listApiTokens(db: NodeSQLiteDatabase, actor: UserRow): Promise<ListApiTokensResult> {
  const own = eq(apiTokens.userId, actor.id)
  const items = await db.select().from(apiTokens).where(own).orderBy(asc(apiTokens.createdAt), asc(apiTokens.id))
  return { items }
}

/** 撤销（立即失效, 行保留供列表展示）; 不存在或不属于自己统一 NOT_FOUND */
export async function revokeApiToken(db: NodeSQLiteDatabase, actor: UserRow, id: string): Promise<void> {
  const [row] = await db
    .select()
    .from(apiTokens)
    .where(and(eq(apiTokens.id, id), eq(apiTokens.userId, actor.id)))
    .limit(1)
  if (!row) throw new AppError('NOT_FOUND', 'Token 不存在')
  if (row.revokedAt === null) {
    await db.update(apiTokens).set({ revokedAt: new Date().toISOString() }).where(eq(apiTokens.id, id))
    await recordAudit(db, actor, 'API_TOKEN_REVOKED', { type: 'api_token', id }, { name: row.name })
  }
}

/**
 * Bearer 凭证 → 归属用户（无效 / 已撤销 / 归属用户已删除 → null, 由调用方统一 401）。
 * token 形态 `<uuid>.<secret>`: id 段定位行（恰一次 argon2 verify）, secret 段 hash 比对。
 */
export async function authenticateToken(db: NodeSQLiteDatabase, token: string): Promise<UserRow | null> {
  const dot = token.indexOf('.')
  if (dot <= 0 || dot === token.length - 1) return null
  const id = token.slice(0, dot)
  const secret = token.slice(dot + 1)
  const [row] = await db
    .select()
    .from(apiTokens)
    .where(and(eq(apiTokens.id, id), isNull(apiTokens.revokedAt)))
    .limit(1)
  if (!row || !(await verifyPassword(secret, row.tokenHash))) return null
  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, row.userId), isNull(users.deletedAt)))
    .limit(1)
  if (!user) return null
  await db.update(apiTokens).set({ lastUsedAt: new Date().toISOString() }).where(eq(apiTokens.id, row.id))
  return user
}
