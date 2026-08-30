/**
 * Bootstrap admin seed semantics against a real in-memory database:
 * creation shape, hash-only storage, idempotency and non-reset behavior.
 */

import Database from 'better-sqlite3';
import {
  ensureBootstrapAdmin,
  isBootstrapAdmin,
  toDisplayEmail,
  BOOTSTRAP_ADMIN_EMAIL,
  BOOTSTRAP_ADMIN_USERNAME,
} from '@/lib/db/bootstrap';
import { findUserByEmailIncludingDeleted, updateUser } from '@/lib/db/users';
import { hashPassword, verifyPassword } from '@/lib/auth/password';

function createUsersDb(): Database.Database {
  const db = new Database(':memory:');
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
  `);
  return db;
}

describe('ensureBootstrapAdmin', () => {
  it('creates the bootstrap admin with the initial password stored only as a hash', async () => {
    const db = createUsersDb();

    const user = await ensureBootstrapAdmin(db);

    expect(user.email).toBe(BOOTSTRAP_ADMIN_EMAIL);
    expect(user.name).toBe('Admin');
    expect(user.role).toBe('ADMIN');
    expect(user.passwordHash).not.toBe('admin123');
    expect(user.passwordHash).not.toContain('admin123');
    await expect(verifyPassword('admin123', user.passwordHash)).resolves.toBe(true);
  });

  it('is idempotent: an existing bootstrap admin is returned untouched', async () => {
    const db = createUsersDb();

    const first = await ensureBootstrapAdmin(db);

    // Simulate the admin changing its password and name after first login
    const newHash = await hashPassword('a-different-password-42');
    updateUser(db, first.id, { passwordHash: newHash, name: 'Renamed Admin' });

    const second = await ensureBootstrapAdmin(db);

    expect(second.id).toBe(first.id);
    expect(second.passwordHash).toBe(newHash); // NOT reset to admin123
    expect(second.name).toBe('Renamed Admin'); // NOT overwritten
    expect(second.role).toBe('ADMIN'); // NOT demoted

    // Only one bootstrap row exists
    const rows = db
      .prepare('SELECT COUNT(*) AS c FROM users WHERE email = ?')
      .get(BOOTSTRAP_ADMIN_EMAIL) as { c: number };
    expect(rows.c).toBe(1);
  });

  it('still recognizes a soft-deleted bootstrap account instead of recreating it', async () => {
    const db = createUsersDb();

    const first = await ensureBootstrapAdmin(db);
    db.prepare('UPDATE users SET deleted_at = ? WHERE id = ?').run('T', first.id);

    const second = await ensureBootstrapAdmin(db);
    expect(second.id).toBe(first.id);
    expect(second.deletedAt).toBe('T'); // left alone, not resurrectated
  });
});

describe('bootstrap identification helpers', () => {
  it('identifies the bootstrap account by its placeholder email', () => {
    expect(isBootstrapAdmin({ email: BOOTSTRAP_ADMIN_EMAIL })).toBe(true);
    expect(isBootstrapAdmin({ email: 'someone@example.com' })).toBe(false);
  });

  it('maps the placeholder email to the login name for display', () => {
    expect(toDisplayEmail(BOOTSTRAP_ADMIN_EMAIL)).toBe(BOOTSTRAP_ADMIN_USERNAME);
    expect(toDisplayEmail('someone@example.com')).toBe('someone@example.com');
  });

  it('findUserByEmailIncludingDeleted sees soft-deleted rows too', async () => {
    const db = createUsersDb();
    const user = await ensureBootstrapAdmin(db);
    db.prepare('UPDATE users SET deleted_at = ? WHERE id = ?').run('T', user.id);

    expect(findUserByEmailIncludingDeleted(db, BOOTSTRAP_ADMIN_EMAIL)?.id).toBe(user.id);
  });
});
