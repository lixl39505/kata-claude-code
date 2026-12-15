import { and, asc, count, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { blockedEdges, issues, issueLabels, projectMembers, projects, subIssues, users } from '../db/schema.ts'
import { AppError, type ErrorCode } from '../lib/errors.ts'
import type { CloseReason, Priority } from '../lib/schemas.ts'
import type { Pagination } from '../lib/pagination.ts'
import type { UserRow } from './auth.ts'
import type { ProjectRow } from './projects.ts'
import { isProjectMember } from './projects.ts'
import { createAssigneeNotification } from './notifications.ts'
import { recordAudit } from './audit.ts'

/**
 * Issue 核心（requirements「Issue」「Issue 状态」「功能/Issue」）：
 * 二态状态机（OPEN ↔ CLOSED, closeReason 规则）、认领原子性（assignee:"me"
 * 竞态 CONFLICT）、逐条校验批量、列表筛选 / 排序（priority 业务权重）/ 分页。
 * M6 补齐 labels（整体替换）/ 阻塞边 / 子票与 Frontier 一等参数（roadmap M6）。
 */

export type IssueRow = typeof issues.$inferSelect
export type IssueState = 'OPEN' | 'CLOSED'

/** 合同 IssueSummary 的数据面（不含 createdBy; labels 字典序稳定, requirements「labels 规则」） */
export interface IssueSummaryDetail {
  issue: IssueRow
  project: ProjectRow
  assignee: UserRow | null
  labels: string[]
}

export interface IssueDetail extends IssueSummaryDetail {
  createdBy: UserRow
  /** open blocker 计数 —— 仅详情路径 hydrate（合同 Issue.openBlockers） */
  openBlockers?: number
  /** 父票 number —— 仅详情路径 hydrate（合同 Issue.parent） */
  parentNumber?: number | null
}

export interface CreateIssueData {
  projectId: string
  title: string
  body: string
  priority: Priority
  /** user id | 'me'（解析为操作者） | null */
  assignee: string | 'me' | null
  labels?: string[]
  /** 父票 number（创建即挂载） */
  parent?: number
  /** blocker numbers（创建即挂边） */
  blockedBy?: number[]
}

export interface PatchIssueData {
  title?: string
  body?: string
  /** 整体替换（requirements「labels 规则」） */
  labels?: string[]
  priority?: Priority
  assignee?: string | 'me' | null
  state?: IssueState
  closeReason?: CloseReason
}

export type BatchPatch = Pick<PatchIssueData, 'state' | 'closeReason' | 'assignee'>

export type BatchResultItem =
  | { number: number; ok: true; issue: IssueDetail }
  | { number: number; ok: false; error: { code: ErrorCode; message: string } }

export interface IssueFilters {
  projectId?: string
  state?: IssueState
  /** 关闭原因精确匹配（合同 §4; OPEN 票 closeReason 恒空, 天然仅命中 CLOSED 票） */
  closeReason?: CloseReason
  /** user id | 'none'（无人负责桶）; 'me' 由调用方解析为当前用户 id */
  assignee?: string | 'none'
  priority?: Priority
  /** 标签集合交集（AND）; 'none' = 无标签桶（合同 §4） */
  labels?: string[] | 'none'
  /** 仅无 open blocker 的 Issue（合同 §4 no_open_blockers=true, Frontier 组合件） */
  noOpenBlockers?: boolean
}

export type SortField = 'number' | 'created_at' | 'updated_at' | 'priority'
export type SortOrder = 'asc' | 'desc'

// priority 业务权重（requirements：URGENT > HIGH > MEDIUM > LOW, 非字典序）
const PRIORITY_RANK_SQL = sql`CASE ${issues.priority} WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END`

async function userById(db: NodeSQLiteDatabase, id: string): Promise<UserRow> {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1)
  return user! // FK 保证存在
}

async function loadIssueWithProject(db: NodeSQLiteDatabase, number: number): Promise<{ issue: IssueRow; project: ProjectRow }> {
  const [row] = await db
    .select({ issue: issues, project: projects })
    .from(issues)
    .innerJoin(projects, eq(issues.projectId, projects.id))
    .where(eq(issues.number, number))
    .limit(1)
  if (!row) throw new AppError('NOT_FOUND', 'Issue 不存在')
  return row
}

/** 仅存在性校验（供评论等子资源做 403/404 区分） */
export async function requireIssueExists(db: NodeSQLiteDatabase, number: number): Promise<{ issue: IssueRow; project: ProjectRow }> {
  return loadIssueWithProject(db, number)
}

/** 存在性 + 可见性（不存在或无权访问统一 404, 供子资源读取路径复用） */
export async function getIssueAccess(db: NodeSQLiteDatabase, actor: UserRow, number: number): Promise<{ issue: IssueRow; project: ProjectRow }> {
  const { issue, project } = await loadIssueWithProject(db, number)
  await assertIssueVisible(db, actor, project)
  return { issue, project }
}

/** 可见性：ADMIN 任意; MEMBER / VIEWER 须为 Issue 所属 Project 成员, 否则统一 NOT_FOUND */
async function assertIssueVisible(db: NodeSQLiteDatabase, actor: UserRow, project: ProjectRow): Promise<void> {
  if (actor.role !== 'ADMIN' && !(await isProjectMember(db, project.id, actor.id))) {
    throw new AppError('NOT_FOUND', 'Issue 不存在')
  }
}

export async function getIssue(db: NodeSQLiteDatabase, actor: UserRow, number: number): Promise<IssueDetail> {
  const { issue, project } = await loadIssueWithProject(db, number)
  await assertIssueVisible(db, actor, project)
  return {
    issue,
    project,
    assignee: issue.assigneeId ? await userById(db, issue.assigneeId) : null,
    createdBy: await userById(db, issue.createdById),
    labels: await labelsOf(db, number),
    openBlockers: await openBlockerCount(db, number),
    parentNumber: await parentNumberOf(db, number),
  }
}

// ---------- labels（requirements「labels 规则」：字符串集合, 写入 = 整体替换） ----------

/** 单票标签, 字典序稳定 */
export async function labelsOf(db: NodeSQLiteDatabase, issueNumber: number): Promise<string[]> {
  const rows = await db
    .select({ label: issueLabels.label })
    .from(issueLabels)
    .where(eq(issueLabels.issueNumber, issueNumber))
    .orderBy(asc(issueLabels.label))
  return rows.map((row) => row.label)
}

/** 一批票的标签（列表路径一次 IN 查询, 避免 N+1） */
async function labelsOfMany(db: NodeSQLiteDatabase, numbers: number[]): Promise<Map<number, string[]>> {
  const grouped = new Map<number, string[]>()
  if (numbers.length === 0) return grouped
  const rows = await db
    .select({ issueNumber: issueLabels.issueNumber, label: issueLabels.label })
    .from(issueLabels)
    .where(inArray(issueLabels.issueNumber, numbers))
    .orderBy(asc(issueLabels.issueNumber), asc(issueLabels.label))
  for (const row of rows) {
    const labels = grouped.get(row.issueNumber) ?? []
    labels.push(row.label)
    grouped.set(row.issueNumber, labels)
  }
  return grouped
}

/** 整体替换（集合语义：去重）; 仅详情 hydrate 所需, 校验由调用方完成 */
export async function replaceLabels(db: NodeSQLiteDatabase, issueNumber: number, labels: string[]): Promise<void> {
  await db.delete(issueLabels).where(eq(issueLabels.issueNumber, issueNumber))
  const unique = [...new Set(labels)]
  if (unique.length > 0) {
    await db.insert(issueLabels).values(unique.map((label) => ({ issueNumber, label })))
  }
}

// ---------- 阻塞边 / 子票 / 计数（requirements「阻塞边」「子票关系」） ----------

/** open 状态 blocker 数（Frontier / 合同 Issue.openBlockers） */
async function openBlockerCount(db: NodeSQLiteDatabase, issueNumber: number): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(blockedEdges)
    .innerJoin(issues, and(eq(blockedEdges.blockerNumber, issues.number), eq(issues.state, 'OPEN')))
    .where(eq(blockedEdges.issueNumber, issueNumber))
  return row!.n
}

async function parentNumberOf(db: NodeSQLiteDatabase, childNumber: number): Promise<number | null> {
  const [row] = await db
    .select({ parentNumber: subIssues.parentNumber })
    .from(subIssues)
    .where(eq(subIssues.childNumber, childNumber))
    .limit(1)
  return row?.parentNumber ?? null
}

/** 仅存在性 + 可见性（创建 Issue 时对 parent / blocker 引用的 404 语义） */
export async function assertIssueNumberVisible(db: NodeSQLiteDatabase, actor: UserRow, number: number): Promise<void> {
  const { project } = await loadIssueWithProject(db, number)
  await assertIssueVisible(db, actor, project)
}

/**
 * Issue 编辑资格单一判定（requirements「labels 规则」「阻塞边与子票」）:
 * ADMIN 任意, 其余仅创建者; VIEWER 不可能为创建者。
 * assertIssueEditor / applyIssuePatch / UI 渲染层共用（勿在渲染层复刻, Standards B6）。
 */
export function canEditIssue(actor: Pick<UserRow, 'id' | 'role'>, issue: Pick<IssueRow, 'createdById'>): boolean {
  return actor.role === 'ADMIN' || issue.createdById === actor.id
}

/**
 * 编辑该 Issue（标题 / 描述 / 标签 / 阻塞边 / 子票挂载）权限:
 * ADMIN 任意, 其余仅创建者; VIEWER 只读（requirements「labels 规则」「阻塞边与子票」）。
 * 不存在或无权访问 → 404 先行（不泄露存在性）。
 */
async function assertIssueEditor(db: NodeSQLiteDatabase, actor: UserRow, number: number): Promise<void> {
  const { issue, project } = await loadIssueWithProject(db, number)
  await assertIssueVisible(db, actor, project)
  if (actor.role === 'VIEWER') throw new AppError('FORBIDDEN', 'VIEWER 只读')
  if (!canEditIssue(actor, issue)) {
    throw new AppError('FORBIDDEN', '仅创建者或 ADMIN 可编辑该 Issue')
  }
}

/** 同父下挂载顺序 = 现有最大 position + 1（requirements「子票关系」：按挂载顺序稳定） */
async function nextSubIssuePosition(db: NodeSQLiteDatabase, parentNumber: number): Promise<number> {
  const [row] = await db
    .select({ max: sql<number>`COALESCE(MAX(${subIssues.position}), -1)` })
    .from(subIssues)
    .where(eq(subIssues.parentNumber, parentNumber))
  return Number(row!.max) + 1
}

/** 添加阻塞边（幂等: 重复添加不报错不重复入库）; 校验顺序 404 → 403 → 400 → 404 目标 */
export async function addBlockedEdge(db: NodeSQLiteDatabase, actor: UserRow, number: number, blockerNumber: number): Promise<void> {
  await assertIssueEditor(db, actor, number)
  if (blockerNumber === number) {
    throw new AppError('VALIDATION_ERROR', 'Issue 不可阻塞自身', { blocker: 'blocker 不可为该 Issue 自身' })
  }
  await assertIssueNumberVisible(db, actor, blockerNumber)
  await db.insert(blockedEdges).values({ issueNumber: number, blockerNumber }).onConflictDoNothing()
}

export async function removeBlockedEdge(db: NodeSQLiteDatabase, actor: UserRow, number: number, blockerNumber: number): Promise<void> {
  await assertIssueEditor(db, actor, number)
  const deleted = await db
    .delete(blockedEdges)
    .where(and(eq(blockedEdges.issueNumber, number), eq(blockedEdges.blockerNumber, blockerNumber)))
    .returning({ blockerNumber: blockedEdges.blockerNumber })
  if (deleted.length === 0) throw new AppError('NOT_FOUND', '阻塞边不存在')
}

/** blockers 列表（合同 GET /issues/:number/blocked-by; 稳定序: blocker 编号升序） */
export async function listBlockedBy(db: NodeSQLiteDatabase, actor: UserRow, number: number): Promise<IssueSummaryDetail[]> {
  await getIssueAccess(db, actor, number) // 不存在或无权访问 → 统一 404
  const summaries = await issueSummariesByEdges(db, number)
  const labels = await labelsOfMany(db, summaries.map((item) => item.issue.number))
  return summaries.map((item) => ({ ...item, labels: labels.get(item.issue.number) ?? [] }))
}

/** 挂载子票; child 已有父票 → CONFLICT, child = 自身 → 400, child 不存在/不可见 → 404 */
export async function attachSubIssue(db: NodeSQLiteDatabase, actor: UserRow, number: number, childNumber: number): Promise<void> {
  await assertIssueEditor(db, actor, number)
  if (childNumber === number) {
    throw new AppError('VALIDATION_ERROR', 'Issue 不可挂载自身为子票', { child: 'child 不可为该 Issue 自身' })
  }
  await assertIssueNumberVisible(db, actor, childNumber)
  if ((await parentNumberOf(db, childNumber)) !== null) {
    throw new AppError('CONFLICT', '该 Issue 已有父票')
  }
  await db.insert(subIssues).values({ childNumber, parentNumber: number, position: await nextSubIssuePosition(db, number) })
}

export async function detachSubIssue(db: NodeSQLiteDatabase, actor: UserRow, number: number, childNumber: number): Promise<void> {
  await assertIssueEditor(db, actor, number)
  const deleted = await db
    .delete(subIssues)
    .where(and(eq(subIssues.childNumber, childNumber), eq(subIssues.parentNumber, number)))
    .returning({ childNumber: subIssues.childNumber })
  if (deleted.length === 0) throw new AppError('NOT_FOUND', '子票关系不存在')
}

/** children 列表（合同 GET /issues/:number/sub-issues; 稳定序: 挂载顺序） */
export async function listSubIssues(db: NodeSQLiteDatabase, actor: UserRow, number: number): Promise<IssueSummaryDetail[]> {
  await getIssueAccess(db, actor, number) // 不存在或无权访问 → 统一 404
  const edges = await db
    .select({ childNumber: subIssues.childNumber })
    .from(subIssues)
    .where(eq(subIssues.parentNumber, number))
    .orderBy(asc(subIssues.position))
  const summaries: IssueSummaryDetail[] = []
  for (const edge of edges) {
    const { issue, project } = await loadIssueWithProject(db, edge.childNumber)
    summaries.push({ issue, project, assignee: issue.assigneeId ? await userById(db, issue.assigneeId) : null, labels: [] })
  }
  const labels = await labelsOfMany(db, summaries.map((item) => item.issue.number))
  return summaries.map((item) => ({ ...item, labels: labels.get(item.issue.number) ?? [] }))
}

/** 阻塞边目标票的摘要列表（blocker 编号升序稳定序） */
async function issueSummariesByEdges(db: NodeSQLiteDatabase, number: number): Promise<Omit<IssueSummaryDetail, 'labels'>[]> {
  const edges = await db
    .select({ blockerNumber: blockedEdges.blockerNumber })
    .from(blockedEdges)
    .where(eq(blockedEdges.issueNumber, number))
    .orderBy(asc(blockedEdges.blockerNumber))
  const summaries: Omit<IssueSummaryDetail, 'labels'>[] = []
  for (const edge of edges) {
    const { issue, project } = await loadIssueWithProject(db, edge.blockerNumber)
    summaries.push({ issue, project, assignee: issue.assigneeId ? await userById(db, issue.assigneeId) : null })
  }
  return summaries
}

export async function createIssue(db: NodeSQLiteDatabase, actor: UserRow, data: CreateIssueData): Promise<IssueDetail> {
  if (actor.role === 'VIEWER') throw new AppError('FORBIDDEN', 'VIEWER 不可创建 Issue')
  const [project] = await db.select().from(projects).where(eq(projects.id, data.projectId)).limit(1)
  if (!project) throw new AppError('NOT_FOUND', '项目不存在')
  if (actor.role === 'MEMBER' && !(await isProjectMember(db, project.id, actor.id))) {
    throw new AppError('FORBIDDEN', 'MEMBER 仅可在所属 Project 内创建 Issue')
  }

  let assigneeId: string | null = null
  if (data.assignee !== null && data.assignee !== undefined) {
    const target = data.assignee === 'me' ? actor.id : data.assignee
    if (!(await isProjectMember(db, project.id, target))) {
      throw new AppError('VALIDATION_ERROR', 'assignee 必须是该 Project 成员', {
        assignee: 'assignee 必须是该 Project 成员',
      })
    }
    assigneeId = target
  }

  // parent / blocker 引用先校验后落库（合同 POST /issues: 404 = project / parent / blocker 编号不存在;
  // 避免 404 校验失败留下半建状态）
  if (data.parent !== undefined) await assertIssueNumberVisible(db, actor, data.parent)
  if (data.blockedBy !== undefined) {
    for (const blockerNumber of [...new Set(data.blockedBy)]) {
      await assertIssueNumberVisible(db, actor, blockerNumber)
    }
  }

  const now = new Date().toISOString()
  const [inserted] = await db
    .insert(issues)
    .values({
      projectId: project.id,
      title: data.title,
      body: data.body,
      state: 'OPEN',
      closeReason: null,
      priority: data.priority,
      assigneeId,
      createdById: actor.id,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  if (data.labels !== undefined && data.labels.length > 0) await replaceLabels(db, inserted!.number, data.labels)
  if (data.parent !== undefined) {
    await db.insert(subIssues).values({
      childNumber: inserted!.number,
      parentNumber: data.parent,
      position: await nextSubIssuePosition(db, data.parent),
    })
  }
  if (data.blockedBy !== undefined && data.blockedBy.length > 0) {
    await db
      .insert(blockedEdges)
      .values([...new Set(data.blockedBy)].map((blockerNumber) => ({ issueNumber: inserted!.number, blockerNumber })))
      .onConflictDoNothing()
  }
  await recordAudit(db, actor, 'ISSUE_CREATED', { type: 'issue', id: String(inserted!.number) })
  // 指派变更含创建时直接指派（requirements「通知」; 自指派由通知服务自行跳过）
  if (assigneeId !== null) await createAssigneeNotification(db, actor, inserted!.number, assigneeId)
  return getIssue(db, actor, inserted!.number)
}

/**
 * 部分更新：同一请求内任一字段无权限则整体拒绝（docs/api-contract.md §6）。
 * 状态机（requirements「Issue 状态」）：CLOSED 再关闭 → INVALID_STATE_TRANSITION;
 * 关闭缺省 COMPLETED; 重开清空 closeReason 且不可携带; 非法 closeReason 由入口校验。
 * 审计：实际变更的字段各入一条（requirements「审计」清单）。
 */
export async function patchIssue(db: NodeSQLiteDatabase, actor: UserRow, number: number, patch: PatchIssueData): Promise<IssueDetail> {
  const { before, after } = await applyIssuePatch(db, actor, number, patch)
  const target = { type: 'issue', id: String(number) }
  if (before.title !== after.issue.title || before.body !== after.issue.body) {
    await recordAudit(db, actor, 'ISSUE_TITLE_OR_BODY_CHANGED', target)
  }
  if (before.priority !== after.issue.priority) {
    await recordAudit(db, actor, 'ISSUE_PRIORITY_CHANGED', target, {
      from: before.priority,
      to: after.issue.priority,
    })
  }
  if (before.state !== after.issue.state) {
    await recordAudit(db, actor, 'ISSUE_STATE_CHANGED', target, {
      from: before.state,
      to: after.issue.state,
      closeReason: after.issue.closeReason,
    })
  }
  if (before.assigneeId !== after.issue.assigneeId) {
    await recordAudit(db, actor, 'ISSUE_ASSIGNEE_CHANGED', target, {
      from: before.assigneeId,
      to: after.issue.assigneeId,
    })
  }
  return after
}

/** 应用补丁（权限 / 状态机 / 落库）, 不写审计 —— patchIssue 包一层字段审计,
 * batchIssues 逐条复用后写单条批量审计（requirements「审计」清单的「批量 Issue 操作」） */
async function applyIssuePatch(db: NodeSQLiteDatabase, actor: UserRow, number: number, patch: PatchIssueData): Promise<{ before: IssueRow; after: IssueDetail }> {
  const { issue, project } = await loadIssueWithProject(db, number)
  await assertIssueVisible(db, actor, project)
  if (actor.role === 'VIEWER') throw new AppError('FORBIDDEN', 'VIEWER 只读')

  // 字段级权限（任一字段无权限则整体拒绝）; labels 编辑权限与标题 / 描述一致（requirements「labels 规则」）
  if (
    ('title' in patch || 'body' in patch || ('labels' in patch && patch.labels !== undefined)) &&
    !canEditIssue(actor, issue)
  ) {
    throw new AppError('FORBIDDEN', '仅创建者或 ADMIN 可编辑标题、描述与标签')
  }
  // priority / assignee：ADMIN 任意, MEMBER 限所属 Project 内（可见性已保证成员关系）
  if ('state' in patch || 'closeReason' in patch) {
    // 状态变更：ADMIN 任意 Issue; MEMBER 仅自己负责的
    if (actor.role !== 'ADMIN' && issue.assigneeId !== actor.id) {
      throw new AppError('FORBIDDEN', '状态变更仅 ADMIN 或当前负责人可执行')
    }
  }

  const updates: Partial<IssueRow> = {}

  if ('title' in patch && patch.title !== undefined) updates.title = patch.title
  if ('body' in patch && patch.body !== undefined) updates.body = patch.body
  if ('priority' in patch && patch.priority !== undefined) updates.priority = patch.priority

  if ('state' in patch) {
    if (patch.state === 'CLOSED') {
      if (issue.state === 'CLOSED') throw new AppError('INVALID_STATE_TRANSITION', 'Issue 已关闭')
      updates.state = 'CLOSED'
      // 关闭未指定 closeReason 缺省 COMPLETED
      updates.closeReason = patch.closeReason ?? 'COMPLETED'
    } else {
      if (issue.state === 'OPEN') throw new AppError('INVALID_STATE_TRANSITION', 'Issue 已是开启状态')
      if (patch.closeReason !== undefined) {
        throw new AppError('VALIDATION_ERROR', '重开时不可携带 closeReason', {
          closeReason: '重开时不可携带 closeReason',
        })
      }
      updates.state = 'OPEN'
      updates.closeReason = null // 重开自动清空
    }
  } else if ('closeReason' in patch) {
    throw new AppError('VALIDATION_ERROR', 'closeReason 仅可与 state: CLOSED 同时提交', {
      closeReason: '仅可与 state: CLOSED 同时提交',
    })
  }

  const rawAssignee = 'assignee' in patch ? patch.assignee : undefined
  if (rawAssignee !== undefined) {
    if (rawAssignee === null) {
      updates.assigneeId = null // 解除指派, 权限同指派他人（已过 VIEWER 关卡）
    } else if (rawAssignee === 'me') {
      // 认领仅在该 Issue 当前无人负责时生效; 已被指派 → CONFLICT（认领竞态）
      if (issue.assigneeId !== null) throw new AppError('CONFLICT', '该 Issue 已有人负责')
      updates.assigneeId = actor.id
    } else {
      if (!(await isProjectMember(db, project.id, rawAssignee))) {
        throw new AppError('VALIDATION_ERROR', 'assignee 必须是该 Project 成员', {
          assignee: 'assignee 必须是该 Project 成员',
        })
      }
      updates.assigneeId = rawAssignee
    }
  }

  const labelsProvided = 'labels' in patch && patch.labels !== undefined
  if (Object.keys(updates).length === 0 && !labelsProvided) {
    throw new AppError('VALIDATION_ERROR', '至少提供一个待更新字段')
  }

  await db
    .update(issues)
    .set({ ...updates, updatedAt: new Date().toISOString() })
    .where(eq(issues.number, number))
  // 标签整体替换（不落 issues 行, 但更新属于对 Issue 的编辑 → 同步 updatedAt; requirements 审计清单不含标签 → 不入审计）
  if (labelsProvided) await replaceLabels(db, number, patch.labels!)
  // 指派变更 → ASSIGNEE_CHANGED 通知（patchIssue 与 batchIssues 共用本路径;
  // 解除指派 / 自指派分别以 null / 通知服务守卫排除, requirements「通知」）
  if (updates.assigneeId !== undefined && updates.assigneeId !== issue.assigneeId && updates.assigneeId !== null) {
    await createAssigneeNotification(db, actor, number, updates.assigneeId)
  }
  const after = await getIssue(db, actor, number)
  return { before: issue, after }
}

export async function deleteIssue(db: NodeSQLiteDatabase, actor: UserRow, number: number): Promise<void> {
  const { project, issue } = await loadIssueWithProject(db, number)
  await assertIssueVisible(db, actor, project)
  if (actor.role !== 'ADMIN') throw new AppError('FORBIDDEN', '仅 ADMIN 可删除 Issue')
  await db.delete(issues).where(eq(issues.number, number))
  await recordAudit(db, actor, 'ISSUE_DELETED', { type: 'issue', id: String(number) }, { title: issue.title })
}

/** 批量逐条校验：失败项进入 results, 不回滚成功项; VIEWER 整体拒绝。
 * 审计：整批一条 ISSUE_BATCH_OPERATION（含逐项结果摘要） */
export async function batchIssues(db: NodeSQLiteDatabase, actor: UserRow, ids: number[], patch: BatchPatch): Promise<BatchResultItem[]> {
  if (actor.role === 'VIEWER') throw new AppError('FORBIDDEN', 'VIEWER 不可执行批量操作')
  const results: BatchResultItem[] = []
  for (const number of ids) {
    try {
      const issue = await applyIssuePatch(db, actor, number, patch)
      results.push({ number, ok: true, issue: issue.after })
    } catch (error) {
      if (!(error instanceof AppError)) throw error
      results.push({ number, ok: false, error: { code: error.code, message: error.message } })
    }
  }
  const failed = results.filter((item) => !item.ok)
  await recordAudit(db, actor, 'ISSUE_BATCH_OPERATION', undefined, {
    patch,
    total: ids.length,
    succeeded: results.length - failed.length,
    failed: failed.map((item) => ({ number: item.number, code: item.error.code })),
  })
  return results
}

const assigneeUsers = alias(users, 'assignee_users')
const createdByUsers = alias(users, 'created_by_users')

export interface ListIssuesResult {
  items: IssueDetail[]
  total: number
}

export async function listIssues(
  db: NodeSQLiteDatabase,
  actor: UserRow,
  filters: IssueFilters,
  sort: SortField = 'number',
  order: SortOrder = 'asc',
  pagination: Pagination,
): Promise<ListIssuesResult> {
  const conditions: SQL[] = []
  if (actor.role !== 'ADMIN') {
    // 数据访问边界：仅所属 Project（requirements「角色与 Project 成员关系」）
    const memberProjectIds = db
      .select({ id: projectMembers.projectId })
      .from(projectMembers)
      .where(eq(projectMembers.userId, actor.id))
    conditions.push(inArray(issues.projectId, memberProjectIds))
  }
  if (filters.projectId !== undefined) conditions.push(eq(issues.projectId, filters.projectId))
  if (filters.state !== undefined) conditions.push(eq(issues.state, filters.state))
  if (filters.closeReason !== undefined) conditions.push(eq(issues.closeReason, filters.closeReason))
  if (filters.assignee === 'none') conditions.push(isNull(issues.assigneeId))
  else if (filters.assignee !== undefined) conditions.push(eq(issues.assigneeId, filters.assignee))
  if (filters.priority !== undefined) conditions.push(eq(issues.priority, filters.priority))
  // labels 交集（AND）与无标签桶（合同 §4）
  if (filters.labels === 'none') {
    conditions.push(sql`NOT EXISTS (SELECT 1 FROM issue_labels il WHERE il.issue_number = ${issues.number})`)
  } else if (filters.labels !== undefined) {
    for (const label of filters.labels) {
      conditions.push(sql`EXISTS (SELECT 1 FROM issue_labels il WHERE il.issue_number = ${issues.number} AND il.label = ${label})`)
    }
  }
  // no_open_blockers=true: 仅无 open blocker（Frontier 组合件, requirements「Frontier」）
  if (filters.noOpenBlockers === true) {
    conditions.push(
      sql`NOT EXISTS (SELECT 1 FROM blocked_edges be JOIN issues bi ON bi.number = be.blocker_number AND bi.state = 'OPEN' WHERE be.issue_number = ${issues.number})`,
    )
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined

  const direction = order === 'desc' ? desc : asc
  const primary =
    sort === 'priority'
      ? direction(PRIORITY_RANK_SQL)
      : sort === 'created_at'
        ? direction(issues.createdAt)
        : sort === 'updated_at'
          ? direction(issues.updatedAt)
          : direction(issues.number)

  const rows = await db
    .select({ issue: issues, project: projects, assignee: assigneeUsers, createdBy: createdByUsers })
    .from(issues)
    .innerJoin(projects, eq(issues.projectId, projects.id))
    .leftJoin(assigneeUsers, eq(issues.assigneeId, assigneeUsers.id))
    .innerJoin(createdByUsers, eq(issues.createdById, createdByUsers.id))
    .where(where)
    .orderBy(primary, asc(issues.number)) // 稳定序: number 升序兜底
    .limit(pagination.perPage)
    .offset(pagination.offset)
  const [row] = await db.select({ n: count() }).from(issues).where(where)
  const labelsByNumber = await labelsOfMany(db, rows.map((entry) => entry.issue.number))

  return {
    items: rows.map((entry) => ({
      issue: entry.issue,
      project: entry.project,
      assignee: entry.assignee,
      createdBy: entry.createdBy,
      labels: labelsByNumber.get(entry.issue.number) ?? [],
    })),
    total: row!.n,
  }
}
