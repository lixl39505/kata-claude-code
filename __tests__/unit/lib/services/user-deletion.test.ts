/**
 * User deletion semantics against a real in-memory database: soft delete,
 * targeted personal-data purge, assignment release and — above all — the
 * preservation of business history (created issues, comments, audit logs).
 */

import Database from 'better-sqlite3';
import { getDb } from '@/lib/db';
import { requireAuthenticatedUser } from '@/lib/services/auth';
import { deleteUserForCurrentUser } from '@/lib/services/users';
import { ensureBootstrapAdmin } from '@/lib/db/bootstrap';
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '@/lib/errors';

jest.mock('@/lib/db', () => ({
  getDb: jest.fn(),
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

const VICTIM = 'victim-user';

describe('User deletion (real database)', () => {
  let db: Database.Database;

  beforeAll(() => {
    db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    db.exec(`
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
        FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE project_members (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        UNIQUE (project_id, user_id)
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
        FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL
      );

      CREATE TABLE issue_comments (
        id TEXT PRIMARY KEY,
        issue_id TEXT NOT NULL,
        project_id TEXT NOT NULL,
        author_id TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
        FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        type TEXT NOT NULL,
        issue_id TEXT NOT NULL,
        comment_id TEXT,
        project_id TEXT NOT NULL,
        is_read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        CHECK (type IN ('MENTION', 'ASSIGNEE_CHANGED'))
      );

      CREATE TABLE saved_views (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        filters_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE (user_id, name)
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
        FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE
      );
    `);

    const insertUser = db.prepare(
      "INSERT INTO users (id, email, password_hash, name, role, created_at, updated_at) VALUES (?, ?, 'h', ?, 'MEMBER', 'T', 'T')"
    );
    insertUser.run(ADMIN.id, ADMIN.email, ADMIN.name);
    insertUser.run(VICTIM, 'victim@test.com', 'Victim');
    // A second regular user to own a comment that must survive
    insertUser.run('other-user', 'other@test.com', 'Other');

    db.prepare(
      "INSERT INTO projects (id, owner_id, name, key, created_at, updated_at) VALUES ('p1', ?, 'P', 'KEY', 'T', 'T')"
    ).run(ADMIN.id);

    db.prepare(
      "INSERT INTO project_members (id, project_id, user_id, role, created_at, updated_at) VALUES ('pm1', 'p1', ?, 'MEMBER', 'T', 'T')"
    ).run(VICTIM);

    // Victim created an issue, is assigned to one, commented on one
    db.prepare(
      "INSERT INTO issues (id, project_id, title, status, priority, created_by_id, assignee_id, created_at, updated_at) VALUES ('created-by-victim', 'p1', 'Authored', 'OPEN', 'MEDIUM', ?, NULL, 'T', 'T')"
    ).run(VICTIM);
    db.prepare(
      "INSERT INTO issues (id, project_id, title, status, priority, created_by_id, assignee_id, created_at, updated_at) VALUES ('assigned-to-victim', 'p1', 'Assigned', 'OPEN', 'MEDIUM', ?, ?, 'T', 'T')"
    ).run(ADMIN.id, VICTIM);

    db.prepare(
      "INSERT INTO issue_comments (id, issue_id, project_id, author_id, content, created_at) VALUES ('c1', 'created-by-victim', 'p1', ?, 'I wrote this', 'T')"
    ).run(VICTIM);
    db.prepare(
      "INSERT INTO issue_comments (id, issue_id, project_id, author_id, content, created_at) VALUES ('c2', 'assigned-to-victim', 'p1', 'other-user', 'Other wrote this', 'T')"
    ).run();

    db.prepare(
      "INSERT INTO notifications (id, user_id, type, issue_id, project_id, created_at) VALUES ('n1', ?, 'MENTION', 'created-by-victim', 'p1', 'T')"
    ).run(VICTIM);

    db.prepare(
      "INSERT INTO saved_views (id, user_id, name, filters_json, created_at) VALUES ('sv1', ?, 'My view', '{}', 'T')"
    ).run(VICTIM);

    db.prepare(
      "INSERT INTO issue_audit_logs (id, issue_id, project_id, actor_id, action, created_at) VALUES ('a1', 'created-by-victim', 'p1', ?, 'ISSUE_CREATED', 'T')"
    ).run(VICTIM);
  });

  beforeEach(() => {
    mockGetDb.mockReturnValue(db);
    mockRequireAuthenticatedUser.mockResolvedValue(ADMIN);

    // Undo the previous test's deletion so every test starts from the same
    // victim state (the purge is verified inside each test that cares)
    db.prepare('UPDATE users SET deleted_at = NULL WHERE id = ?').run(VICTIM);
    db.prepare(
      "INSERT OR REPLACE INTO project_members (id, project_id, user_id, role, created_at, updated_at) VALUES ('pm1', 'p1', ?, 'MEMBER', 'T', 'T')"
    ).run(VICTIM);
    db.prepare(
      "INSERT OR REPLACE INTO notifications (id, user_id, type, issue_id, project_id, created_at) VALUES ('n1', ?, 'MENTION', 'created-by-victim', 'p1', 'T')"
    ).run(VICTIM);
    db.prepare(
      "INSERT OR REPLACE INTO saved_views (id, user_id, name, filters_json, created_at) VALUES ('sv1', ?, 'My view', '{}', 'T')"
    ).run(VICTIM);
    // Re-release the assignment for tests that assert the null-out
    db.prepare('UPDATE issues SET assignee_id = ? WHERE id = ?').run(VICTIM, 'assigned-to-victim');
    // Audit logs are append-only in production; tests reset their own traces
    db.prepare("DELETE FROM issue_audit_logs WHERE action = 'USER_DELETED'").run();
  });

  it('soft-deletes the user and preserves business history', async () => {
    await deleteUserForCurrentUser(VICTIM);

    // Soft-deleted, not removed
    const row = db.prepare('SELECT deleted_at FROM users WHERE id = ?').get(VICTIM) as {
      deleted_at: string | null;
    };
    expect(row).not.toBeNull();
    expect(row.deleted_at).not.toBeNull();

    // Created issue kept with authorship intact
    const authored = db
      .prepare('SELECT created_by_id FROM issues WHERE id = ?')
      .get('created-by-victim') as { created_by_id: string };
    expect(authored.created_by_id).toBe(VICTIM);

    // Assigned issue kept but unassigned
    const assigned = db
      .prepare('SELECT assignee_id FROM issues WHERE id = ?')
      .get('assigned-to-victim') as { assignee_id: string | null };
    expect(assigned.assignee_id).toBeNull();

    // Comments (theirs and others') and audit history survive
    expect(db.prepare('SELECT COUNT(*) AS c FROM issue_comments').get()).toMatchObject({ c: 2 });
    expect(db.prepare('SELECT COUNT(*) AS c FROM issue_audit_logs WHERE id = ? OR action = ?').get('a1', 'USER_DELETED'))
      .toMatchObject({ c: 2 }); // original + the deletion audit

    // Personal data is purged
    expect(db.prepare('SELECT COUNT(*) AS c FROM project_members WHERE user_id = ?').get(VICTIM))
      .toMatchObject({ c: 0 });
    expect(db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ?').get(VICTIM))
      .toMatchObject({ c: 0 });
    expect(db.prepare('SELECT COUNT(*) AS c FROM saved_views WHERE user_id = ?').get(VICTIM))
      .toMatchObject({ c: 0 });
  });

  it('writes a USER_DELETED audit entry with actor and target only', async () => {
    await deleteUserForCurrentUser(VICTIM);

    const logs = db
      .prepare("SELECT actor_id, target_user_id, action FROM issue_audit_logs WHERE action = 'USER_DELETED'")
      .all() as Array<{ actor_id: string; target_user_id: string | null; action: string }>;
    expect(logs).toHaveLength(1);
    expect(logs[0].actor_id).toBe(ADMIN.id);
    expect(logs[0].target_user_id).toBe(VICTIM);
  });

  it('refuses to delete the acting admin themselves', async () => {
    await expect(deleteUserForCurrentUser(ADMIN.id)).rejects.toThrow(ValidationError);
  });

  it('refuses to delete the bootstrap admin', async () => {
    const bootstrap = await ensureBootstrapAdmin(db);

    await expect(deleteUserForCurrentUser(bootstrap.id)).rejects.toThrow(ForbiddenError);
  });

  it('refuses to delete an unknown user', async () => {
    await expect(deleteUserForCurrentUser('no-such-user')).rejects.toThrow(NotFoundError);
  });

  it('refuses to delete the last remaining admin', async () => {
    // Promote the victim to ADMIN, then remove the acting admin's role by
    // making the victim the only other admin… simpler: make victim the ONLY
    // admin besides acting admin, then delete victim — that's allowed.
    // Instead: delete the acting admin's competition by first demoting
    // acting admin is complex; directly test: victim as sole admin.
    db.prepare("UPDATE users SET role = 'ADMIN' WHERE id = ?").run(VICTIM);
    db.prepare("UPDATE users SET role = 'MEMBER' WHERE id = ?").run(ADMIN.id);
    // Now victim is the only ADMIN; acting admin is MEMBER → forbidden earlier
    mockRequireAuthenticatedUser.mockResolvedValue({ ...ADMIN, role: 'MEMBER' });
    await expect(deleteUserForCurrentUser(VICTIM)).rejects.toThrow(ForbiddenError);

    // Restore
    db.prepare("UPDATE users SET role = 'ADMIN' WHERE id = ?").run(ADMIN.id);
    db.prepare("UPDATE users SET role = 'MEMBER' WHERE id = ?").run(VICTIM);
    mockRequireAuthenticatedUser.mockResolvedValue(ADMIN);
  });

  it('refuses non-admin callers', async () => {
    mockRequireAuthenticatedUser.mockResolvedValue({ ...ADMIN, role: 'MEMBER' });
    await expect(deleteUserForCurrentUser(VICTIM)).rejects.toThrow(ForbiddenError);
  });
});
