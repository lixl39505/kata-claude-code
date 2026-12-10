import { and, count, eq, inArray, type SQL } from 'drizzle-orm'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { issues, projectMembers } from '../db/schema.ts'
import type { UserRow } from './auth.ts'
import { getProject } from './projects.ts'

/**
 * Dashboard 统计（requirements「Dashboard 统计」）：全角色只读可用,
 * 范围始终受 Project 访问边界限制——缺省为全部可访问 Project（含归档,
 * 归档不改访问权）, 指定 project 时须可见否则统一 NOT_FOUND。
 */

export interface DashboardStats {
  totalIssues: number
  openCount: number
  closedCount: number
  closeReasons: { COMPLETED: number; NOT_PLANNED: number; DUPLICATE: number }
}

export async function getDashboard(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  projectId?: string,
): Promise<DashboardStats> {
  const conditions: SQL[] = []
  if (projectId !== undefined) {
    // 指定统计范围：项目不存在或无权访问 → 统一 NOT_FOUND（不泄露存在性）
    await getProject(db, actor, projectId)
    conditions.push(eq(issues.projectId, projectId))
  } else if (actor.role !== 'ADMIN') {
    // 缺省范围：MEMBER / VIEWER 仅所属 Project（ADMIN 见全部）
    const memberProjectIds = db
      .select({ id: projectMembers.projectId })
      .from(projectMembers)
      .where(eq(projectMembers.userId, actor.id))
    conditions.push(inArray(issues.projectId, memberProjectIds))
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined

  const byState = await db
    .select({ state: issues.state, n: count() })
    .from(issues)
    .where(where)
    .groupBy(issues.state)
  const closedWhere = and(eq(issues.state, 'CLOSED'), ...(where ? [where] : []))
  const byReason = await db
    .select({ reason: issues.closeReason, n: count() })
    .from(issues)
    .where(closedWhere)
    .groupBy(issues.closeReason)

  const openCount = byState.find((row) => row.state === 'OPEN')?.n ?? 0
  const closedCount = byState.find((row) => row.state === 'CLOSED')?.n ?? 0
  const closeReasons = { COMPLETED: 0, NOT_PLANNED: 0, DUPLICATE: 0 } as DashboardStats['closeReasons']
  for (const row of byReason) {
    if (row.reason !== null) closeReasons[row.reason] = row.n
  }
  return { totalIssues: openCount + closedCount, openCount, closedCount, closeReasons }
}
