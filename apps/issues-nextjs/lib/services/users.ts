import { getDb } from '@/lib/db';
import {
  listUsers as listUsersDb,
  findUserById,
  findUserByEmailIncludingDeleted,
  createUser as createUserDb,
  updateUser as updateUserDb,
  updateUserRole as updateUserRoleDb,
  softDeleteUser,
  purgeDeletedUserData,
  countUsersByRole,
} from '@/lib/db/users';
import { findProjectIdsByUserId } from '@/lib/db/project-members';
import { findProjectsByIds } from '@/lib/db/projects';
import { isBootstrapAdmin, toDisplayEmail } from '@/lib/db/bootstrap';
import { executeInTransactionAsync } from '@/lib/db/transaction';
import { createIssueAuditLog } from '@/lib/db/issue-audit-logs';
import { hashPassword } from '@/lib/auth/password';
import { requireAuthenticatedUser } from './auth';
import { requireAdmin } from './permissions';
import {
  NotFoundError,
  ForbiddenError,
  ValidationError,
  ConflictError,
} from '@/lib/errors';
import type { UserRole } from '@/lib/validators/auth';
import type {
  CreateUserInput,
  ResetUserPasswordInput,
  UpdateUserRoleInput,
} from '@/lib/validators/users';
import { logInfo, getRequestId } from '@/lib/logger';

/**
 * Public user shape returned to the API layer.
 * Never exposes passwordHash.
 */
export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  /** Whether this is the protected bootstrap admin ("System Admin"). */
  isSystemAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpdatedUserRole {
  id: string;
  role: UserRole;
  updatedAt: string;
}

function toPublicUser(user: {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}): PublicUser {
  return {
    id: user.id,
    // The bootstrap admin's placeholder email is never exposed
    email: toDisplayEmail(user.email),
    name: user.name,
    role: user.role,
    isSystemAdmin: isBootstrapAdmin(user),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/**
 * List all registered (active) users. Requires an authenticated user; the
 * caller (admin) uses this to pick candidates when adding members or
 * managing roles.
 */
export async function listUsersForCurrentUser(): Promise<{
  items: PublicUser[];
  total: number;
}> {
  const db = getDb();
  await requireAuthenticatedUser();

  const users = listUsersDb(db).map((user) => toPublicUser(user));

  return {
    items: users,
    total: users.length,
  };
}

/**
 * The current user's explicitly-joined projects (membership only — an ADMIN's
 * global read access does NOT make every project "theirs"). Strictly bound
 * to the session user; no client-supplied user id.
 */
export async function listMyProjectsForCurrentUser(): Promise<{
  items: Array<{
    id: string;
    name: string;
    key: string;
    archived: boolean;
  }>;
  total: number;
}> {
  const db = getDb();
  const currentUser = await requireAuthenticatedUser();

  const projectIds = findProjectIdsByUserId(db, currentUser.id);
  const projects = findProjectsByIds(db, projectIds).map((project) => ({
    id: project.id,
    name: project.name,
    key: project.key,
    archived: project.archived,
  }));

  return { items: projects, total: projects.length };
}

/**
 * Create a user as an administrator. Admin-only API — deliberately NOT the
 * public register() semantics (role comes from the admin's input, no session
 * is created for the new account). Email must be unique including
 * soft-deleted rows.
 */
export async function createUserForAdmin(data: CreateUserInput): Promise<PublicUser> {
  const db = getDb();
  const currentUser = await requireAuthenticatedUser();

  requireAdmin(currentUser);

  // Uniqueness includes soft-deleted rows (they still occupy the address)
  const existing = findUserByEmailIncludingDeleted(db, data.email);
  if (existing) {
    throw new ConflictError('Email already registered');
  }

  const passwordHash = await hashPassword(data.password);

  const user = await executeInTransactionAsync(db, (txnDb) => {
    const created = createUserDb(txnDb, {
      email: data.email,
      passwordHash,
      name: data.name,
      role: data.role,
    });

    createIssueAuditLog(txnDb, {
      actorId: currentUser.id,
      targetUserId: created.id,
      action: 'USER_CREATED',
      fromRole: null,
      toRole: data.role,
    });

    return created;
  });

  logInfo('Admin created user', {
    newUserId: user.id,
    role: data.role,
    actorUserId: currentUser.id,
    requestId: getRequestId(),
  });

  return toPublicUser(user);
}

/**
 * Soft-delete a user. Refuses: the bootstrap admin, the acting admin
 * themselves, unknown users and the last remaining ADMIN. The user's
 * personal data (memberships, notifications, saved views) is purged and
 * their assignments released inside one transaction; business history
 * (created issues, comments, audit logs) is preserved by design.
 */
export async function deleteUserForCurrentUser(targetUserId: string): Promise<{
  success: true;
}> {
  const db = getDb();
  const currentUser = await requireAuthenticatedUser();

  requireAdmin(currentUser);

  if (targetUserId === currentUser.id) {
    throw new ValidationError('You cannot delete your own account');
  }

  const targetUser = findUserById(db, targetUserId);
  if (!targetUser) {
    throw new NotFoundError('User');
  }

  if (isBootstrapAdmin(targetUser)) {
    throw new ForbiddenError('The system admin account cannot be deleted');
  }

  // Deleting an ADMIN is a demotion by other means — keep the last-admin rule
  if (targetUser.role === 'ADMIN') {
    const adminCount = countUsersByRole(db, 'ADMIN');
    if (adminCount <= 1) {
      throw new ValidationError('Cannot remove the last admin of the system');
    }
  }

  await executeInTransactionAsync(db, (txnDb) => {
    const deleted = softDeleteUser(txnDb, targetUserId);
    if (!deleted) {
      throw new NotFoundError('User');
    }

    purgeDeletedUserData(txnDb, targetUserId);

    createIssueAuditLog(txnDb, {
      actorId: currentUser.id,
      targetUserId: targetUserId,
      action: 'USER_DELETED',
      fromRole: targetUser.role,
      toRole: null,
    });
  });

  logInfo('Admin deleted user', {
    targetUserId,
    actorUserId: currentUser.id,
    requestId: getRequestId(),
  });

  return { success: true };
}

/**
 * Reset another user's password (admin-only, no old password required).
 * The bootstrap admin's password can only be changed by the bootstrap admin
 * itself — via this endpoint (acting on itself) or the profile page.
 */
export async function resetUserPassword(
  targetUserId: string,
  data: ResetUserPasswordInput
): Promise<{ success: true }> {
  const db = getDb();
  const currentUser = await requireAuthenticatedUser();

  requireAdmin(currentUser);

  const targetUser = findUserById(db, targetUserId);
  if (!targetUser) {
    throw new NotFoundError('User');
  }

  if (isBootstrapAdmin(targetUser) && currentUser.id !== targetUser.id) {
    throw new ForbiddenError('The system admin password can only be changed by itself');
  }

  const passwordHash = await hashPassword(data.newPassword);

  await executeInTransactionAsync(db, (txnDb) => {
    const updated = updateUserDb(txnDb, targetUserId, { passwordHash });
    if (!updated) {
      throw new NotFoundError('User');
    }

    // Password audits record actor/target/action only — never password
    // material in any form
    createIssueAuditLog(txnDb, {
      actorId: currentUser.id,
      targetUserId: targetUserId,
      action: 'USER_PASSWORD_RESET',
    });
  });

  logInfo('Admin reset user password', {
    targetUserId,
    actorUserId: currentUser.id,
    requestId: getRequestId(),
  });

  return { success: true };
}

/**
 * Change a user's system role. Admin-only; the system must always keep at
 * least one ADMIN. The change and its audit log are written in one
 * transaction.
 */
export async function updateUserRoleForCurrentUser(
  targetUserId: string,
  data: UpdateUserRoleInput
): Promise<UpdatedUserRole> {
  const db = getDb();
  const currentUser = await requireAuthenticatedUser();

  // Only admins manage roles; the role never comes from the caller's own claims
  requireAdmin(currentUser);

  const targetUser = findUserById(db, targetUserId);
  if (!targetUser) {
    throw new NotFoundError('User');
  }

  // The bootstrap admin keeps ADMIN — demoting it could lock the system
  if (isBootstrapAdmin(targetUser) && data.role !== 'ADMIN') {
    throw new ForbiddenError('The system admin role cannot be changed');
  }

  // Demoting the last admin would leave the system without any admin
  if (targetUser.role === 'ADMIN' && data.role !== 'ADMIN') {
    const adminCount = countUsersByRole(db, 'ADMIN');
    if (adminCount <= 1) {
      throw new ValidationError('Cannot demote the last admin of the system');
    }
  }

  // Idempotent: same role is a no-op write (still audited for traceability)
  const updated = await executeInTransactionAsync(db, (txnDb) => {
    const updatedUser = updateUserRoleDb(txnDb, targetUserId, data.role);
    if (!updatedUser) {
      throw new NotFoundError('User');
    }

    createIssueAuditLog(txnDb, {
      actorId: currentUser.id,
      targetUserId: targetUserId,
      action: 'USER_ROLE_CHANGED',
      fromRole: targetUser.role,
      toRole: data.role,
    });

    return updatedUser;
  });

  logInfo('User role changed', {
    targetUserId,
    fromRole: targetUser.role,
    toRole: data.role,
    actorUserId: currentUser.id,
    requestId: getRequestId(),
  });

  return {
    id: updated.id,
    role: updated.role,
    updatedAt: updated.updatedAt,
  };
}
