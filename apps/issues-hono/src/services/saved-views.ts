import { randomUUID } from 'node:crypto'
import { and, asc, count, eq } from 'drizzle-orm'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { savedViews } from '../db/schema.ts'
import { AppError } from '../lib/errors.ts'
import type { Pagination } from '../lib/pagination.ts'
import type { UserRow } from './auth.ts'

/**
 * Saved View（requirements「自定义视图」）：把当前筛选 / 排序条件存为命名的
 * 个人视图, 仅自己可查看 / 使用 / 删除; query 只存参数, 权限边界在每次
 * 用它查询 Issue 时照常生效（services/issues.listIssues 的访问边界）。
 */

export type SavedViewRow = typeof savedViews.$inferSelect

/** query 白名单（合同 §4 Issue 列表筛选 + 排序; 不含分页——视图保存的是筛选而非滚动位置）。
 * M6 随 labels / no_open_blockers 成为合法列表参数增量扩展（M5 裁定）;
 * UI 轨 saved-views 表单键表复用本常量（勿另维护一份）。 */
export const QUERY_KEYS = ['project', 'state', 'closeReason', 'assignee', 'priority', 'labels', 'no_open_blockers', 'sort', 'order'] as const

export type SavedViewQuery = Partial<Record<(typeof QUERY_KEYS)[number], string>>

/** 合同「query 不是合法 issues 列表参数集合」→ 400：白名单外的键整体拒绝 */
export function parseSavedViewQuery(raw: Record<string, unknown>): SavedViewQuery {
  const unknown = Object.keys(raw).filter((key) => !(QUERY_KEYS as readonly string[]).includes(key))
  if (unknown.length > 0) {
    throw new AppError('VALIDATION_ERROR', 'query 含不支持的参数', {
      query: `不支持字段: ${unknown.join(', ')}`,
    })
  }
  const query: SavedViewQuery = {}
  for (const key of QUERY_KEYS) {
    const value = raw[key]
    if (value !== undefined && value !== null) query[key] = String(value)
  }
  return query
}

export async function createSavedView(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  name: string,
  query: SavedViewQuery,
): Promise<SavedViewRow> {
  const row: SavedViewRow = {
    id: randomUUID(),
    userId: actor.id,
    name,
    query,
    createdAt: new Date().toISOString(),
  }
  await db.insert(savedViews).values(row)
  return row
}

export interface ListSavedViewsResult {
  items: SavedViewRow[]
  total: number
}

/** 仅自己的视图; 稳定序：创建时间升序 */
export async function listSavedViews(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  pagination: Pagination,
): Promise<ListSavedViewsResult> {
  const own = eq(savedViews.userId, actor.id)
  const items = await db
    .select()
    .from(savedViews)
    .where(own)
    .orderBy(asc(savedViews.createdAt), asc(savedViews.id))
    .limit(pagination.perPage)
    .offset(pagination.offset)
  const [row] = await db.select({ n: count() }).from(savedViews).where(own)
  return { items, total: row!.n }
}

/** 不存在或不属于自己统一 NOT_FOUND（不泄露存在性, requirements「自定义视图」） */
export async function deleteSavedView(db: NodeSQLiteDatabase, actor: UserRow, id: string): Promise<void> {
  const [row] = await db
    .select()
    .from(savedViews)
    .where(and(eq(savedViews.id, id), eq(savedViews.userId, actor.id)))
    .limit(1)
  if (!row) throw new AppError('NOT_FOUND', '视图不存在')
  await db.delete(savedViews).where(eq(savedViews.id, id))
}
