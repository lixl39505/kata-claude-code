import { randomUUID } from 'node:crypto'
import { count, desc, eq } from 'drizzle-orm'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { auditLogs, users } from '../db/schema.ts'
import { AppError } from '../lib/errors.ts'
import type { Pagination } from '../lib/pagination.ts'
import type { UserRow } from './auth.ts'

/**
 * 审计基建（requirements「审计」）：写操作由各 service 在成功路径记录;
 * 读取仅 ADMIN 与 VIEWER, MEMBER 未授予。经 API Token 的操作自 M6 接入,
 * 操作者为其归属用户, 记录方式不变。
 */

export interface AuditTarget {
  type: string
  id: string
}

export async function recordAudit(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  action: string,
  target?: AuditTarget,
  details?: Record<string, unknown>,
): Promise<void> {
  await db.insert(auditLogs).values({
    id: randomUUID(),
    action,
    actorId: actor.id,
    targetType: target?.type ?? null,
    targetId: target?.id ?? null,
    details: details ?? null,
    createdAt: new Date().toISOString(),
  })
}

export interface AuditEntryDetail {
  id: string
  action: string
  actor: UserRow
  targetType: string | null
  targetId: string | null
  details: unknown
  createdAt: string
}

export interface ListAuditLogsResult {
  items: AuditEntryDetail[]
  total: number
}

/** 稳定序：时间倒序（docs/api-contract.md §6 audit-logs） */
export async function listAuditLogs(db: NodeSQLiteDatabase, actor: UserRow, pagination: Pagination): Promise<ListAuditLogsResult> {
  if (actor.role === 'MEMBER') throw new AppError('FORBIDDEN', 'MEMBER 未授予审计日志读取权限')
  const rows = await db
    .select({ log: auditLogs, actor: users })
    .from(auditLogs)
    .innerJoin(users, eq(auditLogs.actorId, users.id))
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(pagination.perPage)
    .offset(pagination.offset)
  const [row] = await db.select({ n: count() }).from(auditLogs)
  return {
    items: rows.map((entry) => ({
      id: entry.log.id,
      action: entry.log.action,
      actor: entry.actor,
      targetType: entry.log.targetType,
      targetId: entry.log.targetId,
      details: entry.log.details,
      createdAt: entry.log.createdAt,
    })),
    total: row!.n,
  }
}
