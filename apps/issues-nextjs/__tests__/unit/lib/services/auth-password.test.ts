/**
 * Auth semantics for Task 045: the bootstrap admin login alias and the
 * self-service password change. Runs against a real in-memory database with
 * the real password hashing; only the session layer is mocked (it needs the
 * Next.js request context).
 */

import Database from 'better-sqlite3';
import { getDb } from '@/lib/db';
import { ensureBootstrapAdmin, BOOTSTRAP_ADMIN_EMAIL } from '@/lib/db/bootstrap';
import { login, changeOwnPassword } from '@/lib/services/auth';
import { findUserByEmailIncludingDeleted } from '@/lib/db/users';
import { verifyPassword } from '@/lib/auth/password';
import {
  UnauthenticatedError,
  ValidationError,
} from '@/lib/errors';

jest.mock('@/lib/db', () => ({
  getDb: jest.fn(),
}));

jest.mock('@/lib/auth/session', () => ({
  createSession: jest.fn().mockResolvedValue(undefined),
  destroySession: jest.fn().mockResolvedValue(undefined),
  getSession: jest.fn(),
}));

const mockGetDb = getDb as jest.MockedFunction<typeof getDb>;
const { getSession } = jest.requireMock('@/lib/auth/session') as {
  getSession: jest.MockedFunction<() => Promise<{ userId: string } | null>>;
};

function createDb(): Database.Database {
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
      updated_at TEXT NOT NULL,
      deleted_at TEXT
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
      created_at TEXT NOT NULL
    );
  `);
  return db;
}

describe('bootstrap admin login', () => {
  let db: Database.Database;
  let bootstrapId: string;

  beforeEach(async () => {
    db = createDb();
    mockGetDb.mockReturnValue(db);
    const bootstrap = await ensureBootstrapAdmin(db);
    bootstrapId = bootstrap.id;
  });

  it('logs the bootstrap admin in with the fixed username', async () => {
    const user = await login('admin', 'admin123');

    expect(user.id).toBe(bootstrapId);
    expect(user.email).toBe('admin'); // display value, not the placeholder
    expect(user.role).toBe('ADMIN');
  });

  it('logs the bootstrap admin in via the internal email as well', async () => {
    const user = await login(BOOTSTRAP_ADMIN_EMAIL, 'admin123');
    expect(user.id).toBe(bootstrapId);
  });

  it('rejects the initial password after it was changed', async () => {
    await changeOwnPasswordFor(bootstrapId, 'admin123', 'new-password-42');

    await expect(login('admin', 'admin123')).rejects.toThrow(UnauthenticatedError);
    await expect(login('admin', 'new-password-42')).resolves.toMatchObject({
      id: bootstrapId,
    });
  });

  it('rejects a soft-deleted user', async () => {
    db.prepare('UPDATE users SET deleted_at = ? WHERE id = ?').run('T', bootstrapId);
    await expect(login('admin', 'admin123')).rejects.toThrow(UnauthenticatedError);
  });
});

describe('changeOwnPassword', () => {
  let db: Database.Database;
  let bootstrapId: string;

  beforeEach(async () => {
    db = createDb();
    mockGetDb.mockReturnValue(db);
    const bootstrap = await ensureBootstrapAdmin(db);
    bootstrapId = bootstrap.id;
  });

  async function act(input: { oldPassword: string; newPassword: string }) {
    getSession.mockResolvedValue({ userId: bootstrapId });
    return changeOwnPassword(input);
  }

  it('changes the password after verifying the old one and hashes the new one', async () => {
    await act({ oldPassword: 'admin123', newPassword: 'new-password-42' });

    const row = findUserByEmailIncludingDeleted(db, BOOTSTRAP_ADMIN_EMAIL);
    expect(row).not.toBeNull();
    await expect(verifyPassword('new-password-42', row!.passwordHash)).resolves.toBe(true);
    await expect(verifyPassword('admin123', row!.passwordHash)).resolves.toBe(false);
  });

  it('rejects a wrong current password without modifying anything', async () => {
    await expect(
      act({ oldPassword: 'wrong-old-password', newPassword: 'new-password-42' })
    ).rejects.toThrow(ValidationError);

    const row = findUserByEmailIncludingDeleted(db, BOOTSTRAP_ADMIN_EMAIL);
    await expect(verifyPassword('admin123', row!.passwordHash)).resolves.toBe(true);
  });

  it('rejects an identical new password', async () => {
    await expect(
      act({ oldPassword: 'admin123', newPassword: 'admin123' })
    ).rejects.toThrow(ValidationError);
  });

  it('writes a password audit entry without any password material', async () => {
    await act({ oldPassword: 'admin123', newPassword: 'new-password-42' });

    const logs = db
      .prepare("SELECT actor_id, target_user_id, action FROM issue_audit_logs WHERE action = 'USER_PASSWORD_CHANGED'")
      .all() as Array<{ actor_id: string; target_user_id: string | null; action: string }>;
    expect(logs).toHaveLength(1);
    expect(logs[0].actor_id).toBe(bootstrapId);
    expect(logs[0].target_user_id).toBe(bootstrapId);

    // The audit table has no column that could hold password material by
    // construction; assert the raw row content too for good measure
    const raw = JSON.stringify(
      db.prepare('SELECT * FROM issue_audit_logs').all()
    );
    expect(raw).not.toContain('admin123');
    expect(raw).not.toContain('new-password-42');
  });
});

/** Helper bound to the acting user id (the bootstrap admin in these tests). */
function changeOwnPasswordFor(
  userId: string,
  oldPassword: string,
  newPassword: string
): Promise<{ success: true }> {
  getSession.mockResolvedValue({ userId });
  return changeOwnPassword({ oldPassword, newPassword });
}
