/**
 * Batch Optimistic Locking Tests (real database)
 *
 * These tests run batchUpdateIssues against a real in-memory SQLite database
 * with the real transaction wrapper, real optimistic-locking UPDATE and real
 * audit-log writes. They verify the all-or-nothing guarantee of Task 042:
 * when any target's expectedUpdatedAt is stale, the whole batch — including
 * issues already updated inside the transaction and their audit logs — is
 * rolled back and a CONFLICT is returned.
 */

import { batchUpdateIssues } from '@/lib/services/issue';
import { requireAuthenticatedUser } from '@/lib/services/auth';
import { ConflictError } from '@/lib/errors';
import { getDb } from '@/lib/db';
import Database from 'better-sqlite3';

// Real transaction implementation, mocked getDb (points at the in-memory DB)
jest.mock('@/lib/db', () => ({
  getDb: jest.fn(),
  executeInTransactionAsync: jest.requireActual('@/lib/db/transaction')
    .executeInTransactionAsync,
}));

jest.mock('@/lib/services/auth', () => ({
  requireAuthenticatedUser: jest.fn(),
}));

const mockGetDb = getDb as jest.MockedFunction<typeof getDb>;
const mockRequireAuthenticatedUser = requireAuthenticatedUser as jest.MockedFunction<typeof requireAuthenticatedUser>;

const ADMIN = {
  id: 'admin-user',
  email: 'admin@test.com',
  name: 'Admin',
  role: 'ADMIN' as const,
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
};

const T1 = '2024-02-01T00:00:00.000Z';
const T2 = '2024-02-02T00:00:00.000Z';
const T3 = '2024-02-03T00:00:00.000Z';
const T4 = '2024-02-04T00:00:00.000Z';

describe('Issue Batch Optimistic Locking (real database rollback)', () => {
  let memDb: Database.Database;

  beforeAll(() => {
    memDb = new Database(':memory:');
    memDb.pragma('foreign_keys = ON');

    memDb.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'MEMBER',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE TABLE projects (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        name TEXT NOT NULL,
        key TEXT NOT NULL,
        description TEXT,
        archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE (owner_id, key)
      );

      CREATE TABLE issues (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL,
        close_reason TEXT,
        priority TEXT NOT NULL DEFAULT 'MEDIUM',
        created_by_id TEXT NOT NULL,
        assignee_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by_id) REFERENCES users(id) ON DELETE CASCADE,
        CHECK (status IN ('OPEN', 'CLOSED'))
      );

      CREATE TABLE issue_audit_logs (
        id TEXT PRIMARY KEY,
        issue_id TEXT,
        project_id TEXT,
        actor_id TEXT NOT NULL,
        action TEXT NOT NULL,
        from_status TEXT,
        to_status TEXT,
        from_assignee_id TEXT,
        to_assignee_id TEXT,
        from_role TEXT,
        to_role TEXT,
        from_priority TEXT,
        to_priority TEXT,
        target_user_id TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        CHECK (action IN ('ISSUE_CREATED', 'ISSUE_STATUS_CHANGED', 'ISSUE_ASSIGNEE_CHANGED', 'PROJECT_MEMBER_ADDED', 'PROJECT_MEMBER_REMOVED'))
      );

      CREATE TABLE project_members (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        CHECK (role IN ('OWNER', 'MEMBER'))
      );
    `);

    // Seed one project owned by the admin
    memDb
      .prepare(
        "INSERT INTO users (id, email, password_hash, name, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
      )
      .run(ADMIN.id, ADMIN.email, 'hash', ADMIN.name, 'ADMIN', T1, T1);
    memDb
      .prepare(
        'INSERT INTO projects (id, owner_id, name, key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run('project-1', ADMIN.id, 'Project 1', 'P1', T1, T1);
  });

  afterAll(() => {
    memDb.close();
  });

  const insertUser = (id: string) => {
    memDb
      .prepare(
        "INSERT OR IGNORE INTO users (id, email, password_hash, name, role, created_at, updated_at) VALUES (?, ?, ?, ?, 'MEMBER', ?, ?)"
      )
      .run(id, `${id}@test.com`, 'hash', id, T1, T1);
  };

  const insertProjectMember = (userId: string) => {
    memDb
      .prepare(
        "INSERT OR IGNORE INTO project_members (id, project_id, user_id, role, created_at, updated_at) VALUES (?, 'project-1', ?, 'MEMBER', ?, ?)"
      )
      .run(`pm-${userId}`, userId, T1, T1);
  };

  const insertIssue = (
    id: string,
    updatedAt: string,
    options: { status?: string; closeReason?: string | null; assigneeId?: string | null } = {}
  ) => {
    memDb
      .prepare(
        'INSERT INTO issues (id, project_id, title, status, close_reason, created_by_id, assignee_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        id,
        'project-1',
        `Issue ${id}`,
        options.status ?? 'OPEN',
        options.closeReason ?? null,
        ADMIN.id,
        options.assigneeId ?? null,
        T1,
        updatedAt
      );
  };

  const getIssueRow = (id: string) =>
    memDb
      .prepare('SELECT status, close_reason as closeReason, assignee_id as assigneeId, updated_at as updatedAt FROM issues WHERE id = ?')
      .get(id) as { status: string; closeReason: string | null; assigneeId: string | null; updatedAt: string };

  const auditCount = (...issueIds: string[]) =>
    (
      memDb
        .prepare(
          `SELECT COUNT(*) as count FROM issue_audit_logs WHERE issue_id IN (${issueIds
            .map(() => '?')
            .join(',')})`
        )
        .get(...issueIds) as { count: number }
    ).count;

  /** Simulate another user modifying the issue after the list was loaded. */
  const concurrentUpdate = (
    issueId: string,
    fields: { status?: string; closeReason?: string | null; assigneeId?: string | null },
    newUpdatedAt: string
  ) => {
    const sets: string[] = ['updated_at = ?'];
    const values: (string | null)[] = [newUpdatedAt];
    if (fields.status !== undefined) {
      sets.push('status = ?');
      values.push(fields.status);
    }
    if (fields.closeReason !== undefined) {
      sets.push('close_reason = ?');
      values.push(fields.closeReason);
    }
    if (fields.assigneeId !== undefined) {
      sets.push('assignee_id = ?');
      values.push(fields.assigneeId);
    }
    memDb
      .prepare(`UPDATE issues SET ${sets.join(', ')} WHERE id = ?`)
      .run(...values, issueId);
  };

  beforeEach(() => {
    mockGetDb.mockReturnValue(memDb);
    mockRequireAuthenticatedUser.mockResolvedValue(ADMIN);
    memDb.prepare('DELETE FROM issue_audit_logs').run();
    memDb.prepare('DELETE FROM issues').run();
  });

  it('updates all issues and writes audit logs when every version matches', async () => {
    insertIssue('issue-a', T1);
    insertIssue('issue-b', T2);

    const result = await batchUpdateIssues({
      issues: [
        { id: 'issue-a', expectedUpdatedAt: T1 },
        { id: 'issue-b', expectedUpdatedAt: T2 },
      ],
      state: 'CLOSED',
    });

    expect(result).toEqual({ success: true, updatedCount: 2 });

    const a = getIssueRow('issue-a');
    const b = getIssueRow('issue-b');
    expect(a.status).toBe('CLOSED');
    expect(a.closeReason).toBe('COMPLETED');
    expect(b.status).toBe('CLOSED');
    // A new version was generated for every updated issue
    expect(a.updatedAt).not.toBe(T1);
    expect(b.updatedAt).not.toBe(T2);
    expect(auditCount('issue-a', 'issue-b')).toBe(2);
  });

  it('rolls back everything when the first target conflicts', async () => {
    insertIssue('issue-a', T4); // already modified after the list was loaded
    insertIssue('issue-b', T2);

    await expect(
      batchUpdateIssues({
        issues: [
          { id: 'issue-a', expectedUpdatedAt: T1 }, // stale
          { id: 'issue-b', expectedUpdatedAt: T2 },
        ],
        state: 'CLOSED',
      })
    ).rejects.toThrow(ConflictError);

    expect(getIssueRow('issue-a').status).toBe('OPEN');
    expect(getIssueRow('issue-a').updatedAt).toBe(T4);
    expect(getIssueRow('issue-b').status).toBe('OPEN');
    expect(getIssueRow('issue-b').updatedAt).toBe(T2);
    expect(auditCount('issue-a', 'issue-b')).toBe(0);
  });

  it('rolls back issues already updated in the transaction when a middle target conflicts', async () => {
    insertIssue('issue-a', T1);
    insertIssue('issue-b', T4); // modified by someone else — version unknown to the client
    insertIssue('issue-c', T3);

    await expect(
      batchUpdateIssues({
        issues: [
          { id: 'issue-a', expectedUpdatedAt: T1 }, // matches — updated first
          { id: 'issue-b', expectedUpdatedAt: T2 }, // stale — conflicts second
          { id: 'issue-c', expectedUpdatedAt: T3 }, // would run after
        ],
        state: 'CLOSED',
      })
    ).rejects.toThrow(ConflictError);

    // issue-a was updated inside the transaction and must be back to its
    // original state after the rollback
    expect(getIssueRow('issue-a').status).toBe('OPEN');
    expect(getIssueRow('issue-a').updatedAt).toBe(T1);
    // issue-b keeps the concurrent modification untouched
    expect(getIssueRow('issue-b').status).toBe('OPEN');
    expect(getIssueRow('issue-b').updatedAt).toBe(T4);
    // issue-c was never reached
    expect(getIssueRow('issue-c').status).toBe('OPEN');
    expect(getIssueRow('issue-c').updatedAt).toBe(T3);
    // no partial audit trail survived
    expect(auditCount('issue-a', 'issue-b', 'issue-c')).toBe(0);
  });

  it('rolls back earlier updates when the last target conflicts', async () => {
    insertIssue('issue-a', T1);
    insertIssue('issue-b', T4);

    await expect(
      batchUpdateIssues({
        issues: [
          { id: 'issue-a', expectedUpdatedAt: T1 },
          { id: 'issue-b', expectedUpdatedAt: T2 }, // stale
        ],
        state: 'CLOSED',
      })
    ).rejects.toThrow(ConflictError);

    expect(getIssueRow('issue-a').status).toBe('OPEN');
    expect(getIssueRow('issue-a').updatedAt).toBe(T1);
    expect(getIssueRow('issue-b').status).toBe('OPEN');
    expect(getIssueRow('issue-b').updatedAt).toBe(T4);
    expect(auditCount('issue-a', 'issue-b')).toBe(0);
  });

  it('does not overwrite a concurrent closeReason change with a stale batch (even for ADMIN)', async () => {
    insertIssue('issue-a', T1, { status: 'CLOSED', closeReason: 'COMPLETED' });
    insertIssue('issue-b', T2, { status: 'CLOSED', closeReason: 'COMPLETED' });

    // Someone else adjusts the close reason of issue-b after the list load
    // (the user still saw COMPLETED at T2)
    concurrentUpdate('issue-b', { closeReason: 'NOT_PLANNED' }, T3);

    await expect(
      batchUpdateIssues({
        issues: [
          { id: 'issue-a', expectedUpdatedAt: T1 },
          { id: 'issue-b', expectedUpdatedAt: T2 }, // the version the user saw
        ],
        state: 'OPEN',
      })
    ).rejects.toThrow(ConflictError);

    // issue-b keeps the concurrent adjustment — not reopened by the batch
    expect(getIssueRow('issue-b').status).toBe('CLOSED');
    expect(getIssueRow('issue-b').closeReason).toBe('NOT_PLANNED');
    expect(getIssueRow('issue-b').updatedAt).toBe(T3);
    expect(getIssueRow('issue-a').status).toBe('CLOSED');
    expect(getIssueRow('issue-a').updatedAt).toBe(T1);
    expect(auditCount('issue-a', 'issue-b')).toBe(0);
  });

  it('does not overwrite a concurrent assignee change with a stale batch', async () => {
    insertUser('member-1');
    insertUser('member-2');
    insertProjectMember('member-1');
    insertProjectMember('member-2');

    insertIssue('issue-a', T1);
    insertIssue('issue-b', T2);

    // Someone else assigns member-2 after the list load
    concurrentUpdate('issue-b', { assigneeId: 'member-2' }, T3);

    await expect(
      batchUpdateIssues({
        issues: [
          { id: 'issue-a', expectedUpdatedAt: T1 },
          { id: 'issue-b', expectedUpdatedAt: T2 },
        ],
        assigneeId: 'member-1',
      })
    ).rejects.toThrow(ConflictError);

    // issue-b keeps the concurrent assignment; issue-a stays unassigned
    expect(getIssueRow('issue-b').assigneeId).toBe('member-2');
    expect(getIssueRow('issue-b').updatedAt).toBe(T3);
    expect(getIssueRow('issue-a').assigneeId).toBeNull();
    expect(auditCount('issue-a', 'issue-b')).toBe(0);
  });

  it('applies an assignee batch when every version matches', async () => {
    insertUser('member-1');
    insertProjectMember('member-1');

    insertIssue('issue-a', T1);
    insertIssue('issue-b', T2);

    const result = await batchUpdateIssues({
      issues: [
        { id: 'issue-a', expectedUpdatedAt: T1 },
        { id: 'issue-b', expectedUpdatedAt: T2 },
      ],
      assigneeId: 'member-1',
    });

    expect(result.updatedCount).toBe(2);
    expect(getIssueRow('issue-a').assigneeId).toBe('member-1');
    expect(getIssueRow('issue-b').assigneeId).toBe('member-1');
    expect(auditCount('issue-a', 'issue-b')).toBe(2);
  });
});
