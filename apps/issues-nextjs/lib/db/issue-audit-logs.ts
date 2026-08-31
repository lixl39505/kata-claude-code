import Database from 'better-sqlite3';
import { randomUUID } from 'crypto';

export type AuditLogAction =
  | 'ISSUE_CREATED'
  | 'ISSUE_STATUS_CHANGED'
  | 'ISSUE_ASSIGNEE_CHANGED'
  | 'ISSUE_TITLE_CHANGED'
  | 'ISSUE_DESCRIPTION_CHANGED'
  | 'PROJECT_MEMBER_ADDED'
  | 'PROJECT_MEMBER_REMOVED'
  | 'ISSUE_COMMENT_DELETED'
  | 'PROJECT_ARCHIVED'
  | 'USER_ROLE_CHANGED'
  | 'ISSUE_PRIORITY_CHANGED'
  | 'USER_CREATED'
  | 'USER_DELETED'
  | 'USER_PASSWORD_RESET'
  | 'USER_PASSWORD_CHANGED';

export interface IssueAuditLog {
  id: string;
  issueId: string | null;
  projectId: string | null;
  actorId: string;
  action: AuditLogAction;
  fromStatus: string | null;
  toStatus: string | null;
  fromAssigneeId: string | null;
  toAssigneeId: string | null;
  fromRole: string | null;
  toRole: string | null;
  fromPriority: string | null;
  toPriority: string | null;
  /** Target user of system-level user actions (creation, deletion, …). */
  targetUserId: string | null;
  createdAt: string;
}

export interface IssueAuditLogData {
  issueId?: string | null;
  projectId?: string | null;
  actorId: string;
  action: AuditLogAction;
  fromStatus?: string | null;
  toStatus?: string | null;
  fromAssigneeId?: string | null;
  toAssigneeId?: string | null;
  fromRole?: string | null;
  toRole?: string | null;
  fromPriority?: string | null;
  toPriority?: string | null;
  targetUserId?: string | null;
}

/**
 * Create a new audit log entry for an Issue operation.
 *
 * @param db - The database instance
 * @param data - The audit log data
 * @returns The created audit log entry
 */
export function createIssueAuditLog(
  db: Database.Database,
  data: IssueAuditLogData
): IssueAuditLog {
  const id = randomUUID();
  const createdAt = new Date().toISOString();

  const stmt = db.prepare(`
    INSERT INTO issue_audit_logs (id, issue_id, project_id, actor_id, action, from_status, to_status, from_assignee_id, to_assignee_id, from_role, to_role, from_priority, to_priority, target_user_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(id, data.issueId ?? null, data.projectId ?? null, data.actorId, data.action, data.fromStatus ?? null, data.toStatus ?? null, data.fromAssigneeId ?? null, data.toAssigneeId ?? null, data.fromRole ?? null, data.toRole ?? null, data.fromPriority ?? null, data.toPriority ?? null, data.targetUserId ?? null, createdAt);

  return {
    id,
    issueId: data.issueId ?? null,
    projectId: data.projectId ?? null,
    actorId: data.actorId,
    action: data.action,
    fromStatus: data.fromStatus ?? null,
    toStatus: data.toStatus ?? null,
    fromAssigneeId: data.fromAssigneeId ?? null,
    toAssigneeId: data.toAssigneeId ?? null,
    fromRole: data.fromRole ?? null,
    toRole: data.toRole ?? null,
    fromPriority: data.fromPriority ?? null,
    toPriority: data.toPriority ?? null,
    targetUserId: data.targetUserId ?? null,
    createdAt,
  };
}

/**
 * Find all audit logs for a specific issue, ordered by creation time descending.
 *
 * @param db - The database instance
 * @param issueId - The ID of the issue
 * @returns Array of audit logs for the issue
 */
export function findAuditLogsByIssueId(
  db: Database.Database,
  issueId: string
): IssueAuditLog[] {
  const stmt = db.prepare(`
    SELECT id, issue_id as issueId, project_id as projectId, actor_id as actorId,
           action, from_status as fromStatus, to_status as toStatus,
           from_assignee_id as fromAssigneeId, to_assignee_id as toAssigneeId,
           from_role as fromRole, to_role as toRole,
           from_priority as fromPriority, to_priority as toPriority,
           target_user_id as targetUserId, created_at as createdAt
    FROM issue_audit_logs
    WHERE issue_id = ?
    ORDER BY created_at DESC
  `);

  return stmt.all(issueId) as IssueAuditLog[];
}

/**
 * Find audit logs for a specific issue with pagination, ordered by creation time descending.
 *
 * @param db - The database instance
 * @param issueId - The ID of the issue
 * @param limit - Maximum number of records to return
 * @param offset - Number of records to skip
 * @returns Array of audit logs for the issue
 */
export function findAuditLogsByIssueIdPaginated(
  db: Database.Database,
  issueId: string,
  limit: number,
  offset: number
): IssueAuditLog[] {
  const stmt = db.prepare(`
    SELECT id, issue_id as issueId, project_id as projectId, actor_id as actorId,
           action, from_status as fromStatus, to_status as toStatus,
           from_assignee_id as fromAssigneeId, to_assignee_id as toAssigneeId,
           from_role as fromRole, to_role as toRole,
           from_priority as fromPriority, to_priority as toPriority,
           target_user_id as targetUserId, created_at as createdAt
    FROM issue_audit_logs
    WHERE issue_id = ?
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `);

  return stmt.all(issueId, limit, offset) as IssueAuditLog[];
}

/**
 * Count total audit logs for a specific issue.
 *
 * @param db - The database instance
 * @param issueId - The ID of the issue
 * @returns Total count of audit logs for the issue
 */
export function countAuditLogsByIssueId(
  db: Database.Database,
  issueId: string
): number {
  const stmt = db.prepare(`
    SELECT COUNT(*) as count
    FROM issue_audit_logs
    WHERE issue_id = ?
  `);

  const result = stmt.get(issueId) as { count: number };
  return result.count;
}

/**
 * Find all audit logs for a specific project, ordered by creation time descending.
 *
 * @param db - The database instance
 * @param projectId - The ID of the project
 * @returns Array of audit logs for the project
 */
export function findAuditLogsByProjectId(
  db: Database.Database,
  projectId: string
): IssueAuditLog[] {
  const stmt = db.prepare(`
    SELECT id, issue_id as issueId, project_id as projectId, actor_id as actorId,
           action, from_status as fromStatus, to_status as toStatus,
           from_assignee_id as fromAssigneeId, to_assignee_id as toAssigneeId,
           from_role as fromRole, to_role as toRole,
           from_priority as fromPriority, to_priority as toPriority,
           target_user_id as targetUserId, created_at as createdAt
    FROM issue_audit_logs
    WHERE project_id = ?
    ORDER BY created_at DESC
  `);

  return stmt.all(projectId) as IssueAuditLog[];
}
