import { getDb } from '@/lib/db';
import {
  createUser,
  findUserByEmail,
  findUserByEmailIncludingDeleted,
  findUserById,
  countUsers,
  updateUser,
} from '@/lib/db/users';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  BOOTSTRAP_ADMIN_USERNAME,
  toDisplayEmail,
} from '@/lib/db/bootstrap';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import {
  createSession,
  destroySession,
  getSession,
} from '@/lib/auth/session';
import { executeInTransactionAsync } from '@/lib/db/transaction';
import { createIssueAuditLog } from '@/lib/db/issue-audit-logs';
import {
  UnauthenticatedError,
  ConflictError,
  ValidationError,
} from '@/lib/errors';
import type { RegisterInput, UserRole } from '@/lib/validators/auth';
import { logInfo, getRequestId } from '@/lib/logger';

export type { UserRole };

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

/**
 * The shape returned by requireAuthenticatedUser — the session user enriched
 * with the system role used for RBAC decisions.
 */
export type AuthenticatedUser = User;

function toPublicUser(user: User): User {
  return {
    id: user.id,
    // The bootstrap admin's internal placeholder email is never exposed
    email: toDisplayEmail(user.email),
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function register(data: RegisterInput): Promise<User> {
  const db = getDb();

  // Check if email already exists. Deleted users still occupy their address
  // (their history references the row), so uniqueness includes soft-deleted
  // rows — otherwise the INSERT would hit the physical UNIQUE constraint.
  const existingUser = findUserByEmailIncludingDeleted(db, data.email);
  if (existingUser) {
    throw new ConflictError('Email already registered');
  }

  // Hash password
  const passwordHash = await hashPassword(data.password);

  // Role is server-controlled and never taken from the request:
  // a brand-new system bootstraps its first account as ADMIN
  // (fresh databases never run the role migration with existing rows),
  // everyone afterwards registers as MEMBER.
  const role: UserRole = countUsers(db) === 0 ? 'ADMIN' : 'MEMBER';

  // Create user
  const user = createUser(db, {
    email: data.email,
    passwordHash,
    name: data.name,
    role,
  });

  // Create session
  await createSession(user.id);

  return toPublicUser(user);
}

export async function login(email: string, password: string): Promise<User> {
  const db = getDb();

  // The bootstrap admin logs in with its fixed username; everyone else uses
  // their email. Both resolve to the same email-based lookup.
  const lookupEmail = email === BOOTSTRAP_ADMIN_USERNAME ? BOOTSTRAP_ADMIN_EMAIL : email;

  // Find user by email (soft-deleted users are invisible → login fails)
  const user = findUserByEmail(db, lookupEmail);
  if (!user) {
    throw new UnauthenticatedError('Invalid email or password');
  }

  // Verify password
  const isValid = await verifyPassword(password, user.passwordHash);
  if (!isValid) {
    throw new UnauthenticatedError('Invalid email or password');
  }

  // Create session
  await createSession(user.id);

  // Log login event
  logInfo('User logged in', {
    userId: user.id,
    email: email,
    requestId: getRequestId(),
  });

  return toPublicUser(user);
}

export async function logout(): Promise<void> {
  const session = await getSession();
  const userId = session?.userId;

  await destroySession();

  // Log logout event
  if (userId) {
    logInfo('User logged out', {
      userId,
      requestId: getRequestId(),
    });
  }
}

export async function getCurrentUser(): Promise<User | null> {
  const session = await getSession();
  const userId = session.userId;

  if (!userId) {
    return null;
  }

  const db = getDb();
  const user = findUserById(db, userId);

  return user ? toPublicUser(user) : null;
}

export async function requireAuthenticatedUser(): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();

  if (!user) {
    throw new UnauthenticatedError('Authentication required');
  }

  return user;
}

/**
 * Change the current user's own password. Strictly bound to the session
 * user — the client never supplies a target id. The old password must be
 * verified; the new one is hashed with the standard mechanism. The current
 * session intentionally stays valid (no session-invalidation system exists).
 */
export async function changeOwnPassword(data: {
  oldPassword: string;
  newPassword: string;
}): Promise<{ success: true }> {
  const db = getDb();
  const currentUser = await requireAuthenticatedUser();

  // Load the full row (with hash) — findUserById only returns active users,
  // so a soft-deleted session user is treated as unauthenticated
  const user = findUserById(db, currentUser.id);
  if (!user) {
    throw new UnauthenticatedError('Authentication required');
  }

  // Verify the old password before touching anything
  const isValid = await verifyPassword(data.oldPassword, user.passwordHash);
  if (!isValid) {
    throw new ValidationError('The current password is incorrect');
  }

  // Same-password updates are rejected up front (also schema-refined)
  if (data.oldPassword === data.newPassword) {
    throw new ValidationError('The new password must be different from the current one');
  }

  const passwordHash = await hashPassword(data.newPassword);

  await executeInTransactionAsync(db, (txnDb) => {
    const updated = updateUser(txnDb, user.id, { passwordHash });
    if (!updated) {
      throw new UnauthenticatedError('Authentication required');
    }

    // Password audits record actor/target/action only — never password
    // material in any form
    createIssueAuditLog(txnDb, {
      actorId: user.id,
      targetUserId: user.id,
      action: 'USER_PASSWORD_CHANGED',
    });
  });

  logInfo('User changed own password', {
    userId: user.id,
    requestId: getRequestId(),
  });

  return { success: true };
}
