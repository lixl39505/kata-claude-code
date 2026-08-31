/**
 * Bootstrap admin seed.
 *
 * Every system start ensures exactly one protected default ADMIN exists.
 * The account is identified by a fixed internal placeholder email (never
 * displayed — the UI shows the login name "admin" instead) and is created
 * with the well-known initial password, stored only as a scrypt hash.
 *
 * The seed is idempotent: an existing bootstrap account is never recreated,
 * re-passworded, renamed or re-roled — users keep whatever they changed.
 */

import Database from 'better-sqlite3';
import { hashPassword } from '@/lib/auth/password';
import {
  findUserByEmailIncludingDeleted,
  createUser,
  type User,
} from '@/lib/db/users';
import { logInfo } from '@/lib/logger';

/** Login name shown in the UI and accepted by the login endpoint. */
export const BOOTSTRAP_ADMIN_USERNAME = 'admin';

/**
 * Internal placeholder email satisfying the users.email NOT NULL / UNIQUE
 * constraints. Never surfaced to users; public representations of the
 * bootstrap account show the "admin" login name instead.
 */
export const BOOTSTRAP_ADMIN_EMAIL = 'admin@system.internal';

/** Initial password of a freshly seeded bootstrap admin (hashed on write). */
const BOOTSTRAP_ADMIN_INITIAL_PASSWORD = 'admin123';

/** Display name of the bootstrap admin. */
const BOOTSTRAP_ADMIN_NAME = 'Admin';

/**
 * Whether the given account is the protected bootstrap admin. Identification
 * is by the fixed placeholder email — no extra database flag is needed.
 */
export function isBootstrapAdmin(user: { email: string }): boolean {
  return user.email === BOOTSTRAP_ADMIN_EMAIL;
}

/**
 * Map a stored email to the value safe to display. The bootstrap admin's
 * internal placeholder is replaced by its login name; everyone else keeps
 * their real email.
 */
export function toDisplayEmail(email: string): string {
  return email === BOOTSTRAP_ADMIN_EMAIL ? BOOTSTRAP_ADMIN_USERNAME : email;
}

/**
 * Ensure the bootstrap admin exists. Called once per server start (after
 * database initialization). Returns the account.
 */
export async function ensureBootstrapAdmin(db: Database.Database): Promise<User> {
  const existing = findUserByEmailIncludingDeleted(db, BOOTSTRAP_ADMIN_EMAIL);
  if (existing) {
    // Never reset password / name / role on restart — leave user changes alone
    return existing;
  }

  const passwordHash = await hashPassword(BOOTSTRAP_ADMIN_INITIAL_PASSWORD);

  const user = createUser(db, {
    email: BOOTSTRAP_ADMIN_EMAIL,
    passwordHash,
    name: BOOTSTRAP_ADMIN_NAME,
    role: 'ADMIN',
  });

  logInfo('Bootstrap admin created', { userId: user.id });

  return user;
}
