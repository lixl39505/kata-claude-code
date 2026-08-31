/**
 * Migration semantics tests for 013_user_administration.
 *
 * Executes the actual migration SQL against in-memory databases shaped like
 * the post-012 state, verifying:
 * - users gains a nullable deleted_at marker (soft delete)
 * - the audit table rebuild adds the user-administration actions and the
 *   target_user_id column while preserving existing rows
 */

import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

function readMigration(name: string): string {
  const filePath = path.join(process.cwd(), 'lib', 'db', 'migrations', `${name}.sql`);
  return fs.readFileSync(filePath, 'utf-8');
}

/** Post-012 shape: users without deleted_at, audit logs with priority columns. */
function createPreUserAdminDb(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'MEMBER',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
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
      created_at TEXT NOT NULL,
      FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      CHECK (action IN ('ISSUE_CREATED', 'ISSUE_STATUS_CHANGED'))
    );
  `);
  return db;
}

function seed(db: Database.Database) {
  db.prepare(
    "INSERT INTO users (id, email, password_hash, name, role, created_at, updated_at) VALUES ('u1', 'u1@t.com', 'h', 'U1', 'ADMIN', 'T', 'T')"
  ).run();
  db.prepare(
    "INSERT INTO projects (id, owner_id, name, key, created_at, updated_at) VALUES ('p1', 'u1', 'P', 'KEY', 'T', 'T')"
  ).run();
  db.prepare(
    "INSERT INTO issues (id, project_id, title, status, created_by_id, created_at, updated_at) VALUES ('i1', 'p1', 'Issue', 'OPEN', 'u1', 'T', 'T')"
  ).run();
  db.prepare(
    "INSERT INTO issue_audit_logs (id, issue_id, project_id, actor_id, action, created_at) VALUES ('a1', 'i1', 'p1', 'u1', 'ISSUE_CREATED', 'T')"
  ).run();
}

describe('013_user_administration', () => {
  it('adds a nullable deleted_at marker to users without touching rows', () => {
    const db = createPreUserAdminDb();
    seed(db);

    db.exec(readMigration('013_user_administration'));

    const cols = db.prepare("PRAGMA table_info('users')").all() as Array<{ name: string; notnull: number }>;
    const deletedAt = cols.find((c) => c.name === 'deleted_at');
    expect(deletedAt).toBeDefined();
    expect(deletedAt!.notnull).toBe(0); // nullable

    expect(db.prepare('SELECT COUNT(*) AS c FROM users WHERE deleted_at IS NOT NULL').get())
      .toMatchObject({ c: 0 });
  });

  it('preserves audit rows and accepts the new user-administration actions with a target', () => {
    const db = createPreUserAdminDb();
    seed(db);

    db.exec(readMigration('013_user_administration'));

    const rows = db
      .prepare('SELECT id, target_user_id FROM issue_audit_logs')
      .all() as Array<{ id: string; target_user_id: string | null }>;
    expect(rows).toEqual([{ id: 'a1', target_user_id: null }]);

    const insert = db.prepare(
      'INSERT INTO issue_audit_logs (id, issue_id, project_id, actor_id, action, target_user_id, created_at) VALUES (?, NULL, NULL, ?, ?, ?, ?)'
    );
    for (const action of ['USER_CREATED', 'USER_DELETED', 'USER_PASSWORD_RESET', 'USER_PASSWORD_CHANGED']) {
      expect(() => insert.run(`x-${action}`, 'u1', action, 'u2', 'T')).not.toThrow();
    }
    // Legacy actions still accepted
    expect(() =>
      db.prepare(
        "INSERT INTO issue_audit_logs (id, issue_id, project_id, actor_id, action, created_at) VALUES ('a2', 'i1', 'p1', 'u1', 'ISSUE_STATUS_CHANGED', 'T')"
      ).run()
    ).not.toThrow();
  });

  it('keeps the audit-table indexes after the rebuild', () => {
    const db = createPreUserAdminDb();
    seed(db);

    db.exec(readMigration('013_user_administration'));

    const names = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'issue_audit_logs'").all() as Array<{ name: string }>
    ).map((i) => i.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'idx_issue_audit_logs_issue_id',
        'idx_issue_audit_logs_project_id',
        'idx_issue_audit_logs_created_at',
      ])
    );
  });
});
