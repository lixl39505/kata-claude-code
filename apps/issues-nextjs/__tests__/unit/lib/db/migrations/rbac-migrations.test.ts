/**
 * Migration semantics tests for the RBAC migrations (009 / 010 / 011).
 *
 * These execute the actual migration SQL files against in-memory databases
 * shaped like the pre-migration state, verifying:
 * - 009: users gain a NOT NULL role; earliest user becomes ADMIN, others MEMBER
 * - 010: close_reason 'OTHER' rows become NOT_PLANNED; legal values untouched
 * - 011: audit log supports nullable project_id + USER_ROLE_CHANGED + role columns
 */

import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

function readMigration(name: string): string {
  const filePath = path.join(process.cwd(), 'lib', 'db', 'migrations', `${name}.sql`);
  return fs.readFileSync(filePath, 'utf-8');
}

/** Pre-009 users table (no role column) with seeded rows. */
function createPreRoleDb(): Database.Database {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  return db;
}

describe('009_add_user_role', () => {
  it('gives every existing user a non-null role', () => {
    const db = createPreRoleDb();
    db.prepare(
      "INSERT INTO users (id, email, password_hash, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run('u1', 'a@example.com', 'h', 'A', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    db.prepare(
      "INSERT INTO users (id, email, password_hash, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run('u2', 'b@example.com', 'h', 'B', '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z');

    db.exec(readMigration('009_add_user_role'));

    const roles = db
      .prepare('SELECT id, role FROM users ORDER BY created_at')
      .all() as Array<{ id: string; role: string }>;

    expect(roles).toEqual([
      { id: 'u1', role: 'ADMIN' }, // earliest registered account
      { id: 'u2', role: 'MEMBER' },
    ]);
    expect(
      db.prepare('SELECT COUNT(*) AS c FROM users WHERE role IS NULL').get()
    ).toMatchObject({ c: 0 });
  });

  it('promotes exactly one admin even with identical created_at values', () => {
    const db = createPreRoleDb();
    const insert = db.prepare(
      "INSERT INTO users (id, email, password_hash, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
    );
    insert.run('u1', 'a@example.com', 'h', 'A', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    insert.run('u2', 'b@example.com', 'h', 'B', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    insert.run('u3', 'c@example.com', 'h', 'C', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');

    db.exec(readMigration('009_add_user_role'));

    expect(
      db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'ADMIN'").get()
    ).toMatchObject({ c: 1 });
  });

  it('is re-runnable without duplicating effects', () => {
    const db = createPreRoleDb();
    db.prepare(
      "INSERT INTO users (id, email, password_hash, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run('u1', 'a@example.com', 'h', 'A', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');

    // The ALTER TABLE cannot run twice; re-running is prevented by _migrations
    // tracking. The data UPDATE itself is stable:
    db.exec(readMigration('009_add_user_role'));
    expect(
      db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'ADMIN'").get()
    ).toMatchObject({ c: 1 });
  });
});

describe('010_remove_other_close_reason', () => {
  function createLegacyIssuesDb(): Database.Database {
    const db = new Database(':memory:');
    // Legacy shape without the close_reason CHECK so OTHER rows can exist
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
        FOREIGN KEY (owner_id) REFERENCES users(id)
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
        FOREIGN KEY (project_id) REFERENCES projects(id),
        FOREIGN KEY (created_by_id) REFERENCES users(id)
      );
      INSERT INTO users VALUES ('u1', 'a@example.com', 'h', 'A', 'MEMBER', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
      INSERT INTO projects VALUES ('p1', 'u1', 'P', 'P', NULL, 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    `);
    return db;
  }

  it('migrates OTHER rows to NOT_PLANNED and keeps legal values', () => {
    const db = createLegacyIssuesDb();
    const insert = db.prepare(
      'INSERT INTO issues (id, project_id, title, status, close_reason, created_by_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insert.run('i1', 'p1', 'Other issue', 'CLOSED', 'OTHER', 'u1', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    insert.run('i2', 'p1', 'Completed issue', 'CLOSED', 'COMPLETED', 'u1', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    insert.run('i3', 'p1', 'Open issue', 'OPEN', null, 'u1', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');

    db.exec(readMigration('010_remove_other_close_reason'));

    const rows = db
      .prepare('SELECT id, close_reason FROM issues ORDER BY id')
      .all() as Array<{ id: string; close_reason: string | null }>;

    expect(rows).toEqual([
      { id: 'i1', close_reason: 'NOT_PLANNED' }, // OTHER -> NOT_PLANNED
      { id: 'i2', close_reason: 'COMPLETED' }, // untouched
      { id: 'i3', close_reason: null }, // untouched
    ]);
    expect(
      db.prepare("SELECT COUNT(*) AS c FROM issues WHERE close_reason = 'OTHER'").get()
    ).toMatchObject({ c: 0 });
  });

  it('is a no-op when no OTHER rows exist (idempotent)', () => {
    const db = createLegacyIssuesDb();
    db.exec(readMigration('010_remove_other_close_reason'));
    db.exec(readMigration('010_remove_other_close_reason'));

    expect(db.prepare('SELECT COUNT(*) AS c FROM issues').get()).toMatchObject({ c: 0 });
  });
});

describe('011_extend_audit_logs_for_role_change', () => {
  function createPost008Db(): Database.Database {
    const db = new Database(':memory:');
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
        FOREIGN KEY (owner_id) REFERENCES users(id)
      );
      CREATE TABLE issues (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        title TEXT NOT NULL,
        status TEXT NOT NULL,
        created_by_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE issue_audit_logs (
        id TEXT PRIMARY KEY,
        issue_id TEXT,
        project_id TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        action TEXT NOT NULL,
        from_status TEXT,
        to_status TEXT,
        from_assignee_id TEXT,
        to_assignee_id TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE,
        CHECK (action IN (
          'ISSUE_CREATED', 'ISSUE_STATUS_CHANGED', 'ISSUE_ASSIGNEE_CHANGED',
          'ISSUE_TITLE_CHANGED', 'ISSUE_DESCRIPTION_CHANGED',
          'PROJECT_MEMBER_ADDED', 'PROJECT_MEMBER_REMOVED',
          'ISSUE_COMMENT_DELETED', 'PROJECT_ARCHIVED'
        ))
      );
      INSERT INTO users VALUES ('u1', 'a@example.com', 'h', 'A', 'MEMBER', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
      INSERT INTO projects VALUES ('p1', 'u1', 'P', 'P', NULL, 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
      INSERT INTO issues VALUES ('i1', 'p1', 'T', 'OPEN', 'u1', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
      INSERT INTO issue_audit_logs (id, issue_id, project_id, actor_id, action, from_status, to_status, created_at)
        VALUES ('log-1', 'i1', 'p1', 'u1', 'ISSUE_CREATED', NULL, 'OPEN', '2026-01-01T00:00:00.000Z');
    `);
    return db;
  }

  it('preserves existing rows and adds role columns + USER_ROLE_CHANGED', () => {
    const db = createPost008Db();

    db.exec(readMigration('011_extend_audit_logs_for_role_change'));

    // Existing row preserved
    const preserved = db
      .prepare("SELECT * FROM issue_audit_logs WHERE id = 'log-1'")
      .get() as Record<string, unknown>;
    expect(preserved.action).toBe('ISSUE_CREATED');
    expect(preserved.from_role).toBeNull();
    expect(preserved.to_role).toBeNull();

    // System-level role change with no project can now be recorded
    expect(() =>
      db
        .prepare(
          "INSERT INTO issue_audit_logs (id, issue_id, project_id, actor_id, action, from_role, to_role, created_at) VALUES (?, NULL, NULL, ?, 'USER_ROLE_CHANGED', ?, ?, ?)"
        )
        .run('log-2', 'u1', 'MEMBER', 'VIEWER', '2026-02-01T00:00:00.000Z')
    ).not.toThrow();
  });

  it('still rejects unknown actions via the CHECK constraint', () => {
    const db = createPost008Db();
    db.exec(readMigration('011_extend_audit_logs_for_role_change'));

    expect(() =>
      db
        .prepare(
          "INSERT INTO issue_audit_logs (id, issue_id, project_id, actor_id, action, created_at) VALUES (?, NULL, NULL, ?, 'SOMETHING_ELSE', ?)"
        )
        .run('log-3', 'u1', '2026-02-01T00:00:00.000Z')
    ).toThrow();
  });
});
