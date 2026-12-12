import { randomUUID } from 'node:crypto'
import { and, count, desc, eq, inArray, isNull, type SQL } from 'drizzle-orm'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { issues, projectMembers, projects, users } from '../db/schema.ts'
import { AppError } from '../lib/errors.ts'
import type { Pagination } from '../lib/pagination.ts'
import type { UserRow } from './auth.ts'
import { recordAudit } from './audit.ts'

/**
 * Project 与成员（requirements「项目」「成员管理」）：ADMIN 跨 Project 访问,
 * MEMBER / VIEWER 仅所属；创建者自动成为 Owner 成员；归档单向。
 * 移除保护：最后一名 Owner、存在未关闭 Issue（数据用例自 M3 issues 表补强）。
 */

export type ProjectRow = typeof projects.$inferSelect

export interface ListProjectsResult {
  items: ProjectRow[]
  total: number
}

export interface ListMembersResult {
  items: Array<{ user: UserRow; owner: boolean }>
  total: number
}

export type ArchivedFilter = boolean | 'all'

function requireAdmin(actor: UserRow): void {
  if (actor.role !== 'ADMIN') throw new AppError('FORBIDDEN', '需要 ADMIN 角色')
}

export async function isProjectMember(db: NodeSQLiteDatabase, projectId: string, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ projectId: projectMembers.projectId })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
    .limit(1)
  return row !== undefined
}

/** 可见性：ADMIN 任意; MEMBER / VIEWER 必须是成员, 否则与不存在统一 NOT_FOUND（不泄露存在性） */
export async function getProject(db: NodeSQLiteDatabase, actor: UserRow, projectId: string): Promise<ProjectRow> {
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1)
  if (!project) throw new AppError('NOT_FOUND', '项目不存在')
  if (actor.role !== 'ADMIN' && !(await isProjectMember(db, projectId, actor.id))) {
    throw new AppError('NOT_FOUND', '项目不存在')
  }
  return project
}

export async function listProjects(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  pagination: Pagination,
  archived: ArchivedFilter,
): Promise<ListProjectsResult> {
  const conditions: SQL[] = []
  if (archived !== 'all') conditions.push(eq(projects.archived, archived))
  if (actor.role !== 'ADMIN') {
    const memberProjectIds = db
      .select({ id: projectMembers.projectId })
      .from(projectMembers)
      .where(eq(projectMembers.userId, actor.id))
    conditions.push(inArray(projects.id, memberProjectIds))
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined
  const items = await db
    .select()
    .from(projects)
    .where(where)
    .orderBy(projects.createdAt, projects.id)
    .limit(pagination.perPage)
    .offset(pagination.offset)
  const [row] = await db.select({ n: count() }).from(projects).where(where)
  return { items, total: row!.n }
}

export async function createProject(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  input: { name: string; key: string; description?: string },
): Promise<ProjectRow> {
  requireAdmin(actor)
  const [existing] = await db.select({ id: projects.id }).from(projects).where(eq(projects.key, input.key)).limit(1)
  if (existing) throw new AppError('CONFLICT', '项目 key 已存在')
  const now = new Date().toISOString()
  const project: ProjectRow = {
    id: randomUUID(),
    name: input.name,
    key: input.key,
    description: input.description ?? null,
    archived: false,
    createdAt: now,
  }
  await db.insert(projects).values(project)
  // 创建者自动成为该 Project 的 Owner 成员（用户裁断记录 #2）
  await db.insert(projectMembers).values({ projectId: project.id, userId: actor.id, owner: true, createdAt: now })
  return project
}

export async function archiveProject(db: NodeSQLiteDatabase, actor: UserRow, projectId: string): Promise<ProjectRow> {
  requireAdmin(actor)
  const project = await getProject(db, actor, projectId)
  const [updated] = await db.update(projects).set({ archived: true }).where(eq(projects.id, project.id)).returning()
  await recordAudit(db, actor, 'PROJECT_ARCHIVED', { type: 'project', id: project.id }, { key: project.key })
  return updated!
}

export async function listMembers(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  projectId: string,
  pagination: Pagination,
): Promise<ListMembersResult> {
  await getProject(db, actor, projectId)
  const rows = await db
    .select({ user: users, owner: projectMembers.owner })
    .from(projectMembers)
    .innerJoin(users, eq(projectMembers.userId, users.id))
    .where(eq(projectMembers.projectId, projectId))
    .orderBy(desc(projectMembers.owner), projectMembers.createdAt, projectMembers.userId)
    .limit(pagination.perPage)
    .offset(pagination.offset)
  const [row] = await db.select({ n: count() }).from(projectMembers).where(eq(projectMembers.projectId, projectId))
  return { items: rows.map((entry) => ({ user: entry.user, owner: entry.owner })), total: row!.n }
}

/** 「我的项目」= 自己显式加入的 Project（requirements「Profile」: ADMIN 不因全局访问权而算入全部） */
export async function listOwnProjects(db: NodeSQLiteDatabase, userId: string): Promise<ProjectRow[]> {
  return db
    .select({ project: projects })
    .from(projectMembers)
    .innerJoin(projects, eq(projectMembers.projectId, projects.id))
    .where(eq(projectMembers.userId, userId))
    .orderBy(projects.createdAt, projects.id)
    .then((rows) => rows.map((row) => row.project))
}

export async function addMember(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  projectId: string,
  userId: string,
  owner = false,
): Promise<UserRow> {
  requireAdmin(actor)
  const [project] = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).limit(1)
  if (!project) throw new AppError('NOT_FOUND', '项目不存在')
  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1)
  if (!user) throw new AppError('NOT_FOUND', '用户不存在')
  if (await isProjectMember(db, projectId, userId)) throw new AppError('CONFLICT', '该用户已是项目成员')
  const now = new Date().toISOString()
  await db.insert(projectMembers).values({ projectId, userId, owner, createdAt: now })
  await recordAudit(db, actor, 'PROJECT_MEMBER_ADDED', { type: 'project', id: projectId }, { userId, owner })
  return user
}

export async function removeMember(db: NodeSQLiteDatabase, actor: UserRow, projectId: string, userId: string): Promise<void> {
  requireAdmin(actor)
  const [project] = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).limit(1)
  if (!project) throw new AppError('NOT_FOUND', '项目不存在')
  const [membership] = await db
    .select()
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
    .limit(1)
  if (!membership) throw new AppError('NOT_FOUND', '成员不存在')
  if (membership.owner) {
    const [row] = await db
      .select({ n: count() })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.owner, true)))
    if (row!.n === 1) throw new AppError('FORBIDDEN', '不可移除最后一名 Owner')
  }
  if (await hasUnclosedIssues(db, projectId, userId)) {
    throw new AppError('FORBIDDEN', '成员存在未关闭的 Issue')
  }
  await db
    .delete(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
  await recordAudit(db, actor, 'PROJECT_MEMBER_REMOVED', { type: 'project', id: projectId }, { userId })
}

/** 「成员存在未关闭 Issue 时不可移除」（requirements「成员管理」） */
async function hasUnclosedIssues(db: NodeSQLiteDatabase, projectId: string, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ n: count() })
    .from(issues)
    .where(and(eq(issues.projectId, projectId), eq(issues.assigneeId, userId), eq(issues.state, 'OPEN')))
  return row!.n > 0
}
