import { getDb } from '@/lib/db';
import {
  listUsers as listUsersDb,
  findUserById,
  updateUserRole as updateUserRoleDb,
  countUsersByRole,
} from '@/lib/db/users';
import { executeInTransactionAsync } from '@/lib/db/transaction';
import { createIssueAuditLog } from '@/lib/db/issue-audit-logs';
import { requireAuthenticatedUser } from './auth';
import { requireAdmin } from './permissions';
import { NotFoundError, ValidationError } from '@/lib/errors';
import type { UserRole } from '@/lib/validators/auth';
import type { UpdateUserRoleInput } from '@/lib/validators/users';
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
  createdAt: string;
  updatedAt: string;
}

export interface UpdatedUserRole {
  id: string;
  role: UserRole;
  updatedAt: string;
}

/**
 * List all registered users. Requires an authenticated user; the caller
 * (admin) uses this to pick candidates when adding members or managing roles.
 */
export async function listUsersForCurrentUser(): Promise<{
  items: PublicUser[];
  total: number;
}> {
  const db = getDb();
  await requireAuthenticatedUser();

  const users = listUsersDb(db).map(
    ({ passwordHash: _passwordHash, ...user }) => user
  );

  return {
    items: users,
    total: users.length,
  };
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
