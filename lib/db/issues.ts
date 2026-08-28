import Database from 'better-sqlite3';
import { randomUUID } from 'crypto';

export interface Issue {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: string;
  closeReason: string | null;
  priority: string;
  createdById: string;
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IssueData {
  projectId: string;
  title: string;
  description: string | null;
  status: string;
  closeReason?: string | null;
  priority?: string;
  createdById: string;
  assigneeId?: string | null;
}

/** Business weight of each priority level for sorting (never lexicographic). */
export const PRIORITY_WEIGHTS: Record<string, number> = {
  URGENT: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

export interface IssueUpdateConflictError extends Error {
  code: 'CONFLICT';
  currentIssue: Issue;
}

export function createIssue(db: Database.Database, data: IssueData): Issue {
  const now = new Date().toISOString();
  const id = randomUUID();
  const priority = data.priority ?? 'MEDIUM';

  const stmt = db.prepare(`
    INSERT INTO issues (id, project_id, title, description, status, close_reason, priority, created_by_id, assignee_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(id, data.projectId, data.title, data.description, data.status, data.closeReason ?? null, priority, data.createdById, data.assigneeId ?? null, now, now);

  return {
    id,
    projectId: data.projectId,
    title: data.title,
    description: data.description,
    status: data.status,
    closeReason: data.closeReason ?? null,
    priority,
    createdById: data.createdById,
    assigneeId: data.assigneeId ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

export function findIssuesByProjectId(db: Database.Database, projectId: string): Issue[] {
  const stmt = db.prepare(`
    SELECT id, project_id as projectId, title, description, status, close_reason as closeReason, priority, created_by_id as createdById, assignee_id as assigneeId, created_at as createdAt, updated_at as updatedAt
    FROM issues
    WHERE project_id = ?
    ORDER BY created_at DESC
  `);

  return stmt.all(projectId) as Issue[];
}

export function findIssueById(db: Database.Database, issueId: string): Issue | null {
  const stmt = db.prepare(`
    SELECT id, project_id as projectId, title, description, status, close_reason as closeReason, priority, created_by_id as createdById, assignee_id as assigneeId, created_at as createdAt, updated_at as updatedAt
    FROM issues
    WHERE id = ?
  `);

  const row = stmt.get(issueId) as Issue | undefined;
  return row || null;
}

export function updateIssue(
  db: Database.Database,
  issueId: string,
  updates: Partial<Pick<IssueData, 'status' | 'closeReason' | 'priority' | 'assigneeId' | 'title' | 'description'>>,
  expectedUpdatedAt?: string
): Issue | null {
  const current = findIssueById(db, issueId);
  if (!current) return null;

  // Optimistic locking: check if the issue has been modified since it was read
  if (expectedUpdatedAt !== undefined && current.updatedAt !== expectedUpdatedAt) {
    const error = new Error('Issue has been modified by another user') as IssueUpdateConflictError;
    error.code = 'CONFLICT';
    error.currentIssue = current;
    throw error;
  }

  const now = new Date().toISOString();
  const fields: string[] = [];
  const values: (string | number | null)[] = [];

  if (updates.status !== undefined) {
    fields.push('status = ?');
    values.push(updates.status);
  }

  if (updates.closeReason !== undefined) {
    fields.push('close_reason = ?');
    values.push(updates.closeReason);
  }

  if (updates.priority !== undefined) {
    fields.push('priority = ?');
    values.push(updates.priority);
  }

  if (updates.assigneeId !== undefined) {
    fields.push('assignee_id = ?');
    values.push(updates.assigneeId);
  }

  if (updates.title !== undefined) {
    fields.push('title = ?');
    values.push(updates.title);
  }

  if (updates.description !== undefined) {
    fields.push('description = ?');
    values.push(updates.description);
  }

  if (fields.length === 0) return current;

  fields.push('updated_at = ?');
  values.push(now);
  values.push(issueId);

  // The UPDATE itself carries the version condition, so a concurrent write
  // landing between the read above and this statement cannot be overwritten
  let stmt: Database.Statement;

  if (expectedUpdatedAt !== undefined) {
    stmt = db.prepare(`
      UPDATE issues
      SET ${fields.join(', ')}
      WHERE id = ? AND updated_at = ?
    `);
    values.push(expectedUpdatedAt);

    const result = stmt.run(...values);
    if (result.changes === 0) {
      // Version mismatch — reload to decide between conflict and disappearance
      const latest = findIssueById(db, issueId);
      const error = new Error('Issue has been modified by another user') as IssueUpdateConflictError;
      error.code = 'CONFLICT';
      error.currentIssue = latest ?? current;
      throw error;
    }
  } else {
    stmt = db.prepare(`
      UPDATE issues
      SET ${fields.join(', ')}
      WHERE id = ?
    `);
    stmt.run(...values);
  }

  return findIssueById(db, issueId);
}

export interface IssueFilters {
  projectId?: string;
  projectIds?: string[];
  status?: string;
  closeReason?: string;
  priority?: string;
  assigneeId?: string;
}

export function countIssuesWithFilters(
  db: Database.Database,
  filters: IssueFilters
): number {
  const conditions: string[] = [];
  const values: string[] = [];

  if (filters.projectId) {
    conditions.push('project_id = ?');
    values.push(filters.projectId);
  } else if (filters.projectIds && filters.projectIds.length > 0) {
    // Use IN clause for multiple project IDs (permission filtering)
    const placeholders = filters.projectIds.map(() => '?').join(',');
    conditions.push(`project_id IN (${placeholders})`);
    values.push(...filters.projectIds);
  }

  if (filters.status) {
    conditions.push('status = ?');
    values.push(filters.status);
  }

  if (filters.closeReason) {
    conditions.push('close_reason = ?');
    values.push(filters.closeReason);
  }

  if (filters.priority) {
    conditions.push('priority = ?');
    values.push(filters.priority);
  }

  if (filters.assigneeId) {
    conditions.push('assignee_id = ?');
    values.push(filters.assigneeId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const stmt = db.prepare(`SELECT COUNT(*) as count FROM issues ${whereClause}`);
  const result = stmt.get(...values) as { count: number };
  return result.count;
}

export function findIssuesWithFilters(
  db: Database.Database,
  filters: IssueFilters,
  pagination: { offset: number; limit: number },
  sorting: { sortBy: string; order: string }
): Issue[] {
  const conditions: string[] = [];
  const values: string[] = [];

  if (filters.projectId) {
    conditions.push('project_id = ?');
    values.push(filters.projectId);
  } else if (filters.projectIds && filters.projectIds.length > 0) {
    // Use IN clause for multiple project IDs (permission filtering)
    const placeholders = filters.projectIds.map(() => '?').join(',');
    conditions.push(`project_id IN (${placeholders})`);
    values.push(...filters.projectIds);
  }

  if (filters.status) {
    conditions.push('status = ?');
    values.push(filters.status);
  }

  if (filters.closeReason) {
    conditions.push('close_reason = ?');
    values.push(filters.closeReason);
  }

  if (filters.priority) {
    conditions.push('priority = ?');
    values.push(filters.priority);
  }

  if (filters.assigneeId) {
    conditions.push('assignee_id = ?');
    values.push(filters.assigneeId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const orderClause = sorting.order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  // Priority sorting uses business weights (URGENT > HIGH > MEDIUM > LOW),
  // never the lexicographic string order; equal priorities fall back to a
  // stable updatedAt DESC secondary sort
  const priorityWeights = `CASE priority WHEN 'URGENT' THEN 4 WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 ELSE 1 END`;

  let orderBy: string;
  if (sorting.sortBy === 'priority') {
    orderBy = `${priorityWeights} ${orderClause}, updated_at DESC`;
  } else {
    // Map sortBy to actual column names
    const sortColumnMap: Record<string, string> = {
      createdAt: 'created_at',
    };
    const sortColumn = sortColumnMap[sorting.sortBy] || sorting.sortBy;
    orderBy = `${sortColumn} ${orderClause}`;
  }

  const stmt = db.prepare(`
    SELECT id, project_id as projectId, title, description, status, close_reason as closeReason, priority,
           created_by_id as createdById, assignee_id as assigneeId,
           created_at as createdAt, updated_at as updatedAt
    FROM issues
    ${whereClause}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `);

  return stmt.all(...values, pagination.limit, pagination.offset) as Issue[];
}

export interface CloseReasonStats {
  closeReason: 'COMPLETED' | 'NOT_PLANNED' | 'DUPLICATE';
  count: number;
}

export interface CloseReasonStatsResult {
  items: CloseReasonStats[];
  total: number;
}

export function getCloseReasonStats(
  db: Database.Database,
  filters: { projectId?: string; projectIds?: string[] }
): CloseReasonStatsResult {
  const conditions: string[] = ['status = ?']; // Only count CLOSED issues
  const values: string[] = ['CLOSED'];

  if (filters.projectId) {
    conditions.push('project_id = ?');
    values.push(filters.projectId);
  } else if (filters.projectIds && filters.projectIds.length > 0) {
    // Use IN clause for multiple project IDs (permission filtering)
    const placeholders = filters.projectIds.map(() => '?').join(',');
    conditions.push(`project_id IN (${placeholders})`);
    values.push(...filters.projectIds);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  // Get close reason statistics
  const stmt = db.prepare(`
    SELECT close_reason as closeReason, COUNT(*) as count
    FROM issues
    ${whereClause}
    GROUP BY close_reason
    ORDER BY count DESC
  `);

  const items = stmt.all(...values) as CloseReasonStats[];

  // Calculate total count
  const total = items.reduce((sum, item) => sum + item.count, 0);

  return {
    items,
    total,
  };
}
