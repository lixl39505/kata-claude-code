import { getDb } from '@/lib/db';
import {
  isProjectMember as isProjectMemberDb,
  findProjectIdsByUserId,
} from '@/lib/db/project-members';
import { ForbiddenError } from '@/lib/errors';
import type { UserRole } from '@/lib/validators/auth';
import type { AuthenticatedUser } from './auth';

/**
 * Centralized RBAC rules for system-level roles (ADMIN / MEMBER / VIEWER).
 *
 * Model:
 * - The system role decides which *kind* of capability a user has.
 * - Project membership decides which project data a MEMBER / VIEWER can see.
 * - ADMIN bypasses project membership boundaries entirely.
 * - These helpers are the only place permission rules are assembled;
 *   services call them, the API layer must not re-implement them.
 */

export function isAdmin(user: AuthenticatedUser): boolean {
  return user.role === 'ADMIN';
}

export function isViewer(user: AuthenticatedUser): boolean {
  return user.role === 'VIEWER';
}

/**
 * VIEWER is read-only: every business write operation must reject it.
 */
export function requireWriteAccess(user: AuthenticatedUser): void {
  if (user.role === 'VIEWER') {
    throw new ForbiddenError('Viewers cannot perform write operations');
  }
}

/**
 * Admin-only capability (user management, project creation/archival,
 * project member management, role management).
 */
export function requireAdmin(user: AuthenticatedUser): void {
  if (user.role !== 'ADMIN') {
    throw new ForbiddenError('Only admins can perform this action');
  }
}

/**
 * Whether the user may read data of the given project.
 * ADMIN: every project. MEMBER / VIEWER: only projects they are a member of.
 */
export function canAccessProject(
  user: AuthenticatedUser,
  projectId: string
): boolean {
  if (user.role === 'ADMIN') {
    return true;
  }
  const db = getDb();
  return isProjectMemberDb(db, projectId, user.id);
}

/**
 * Throw FORBIDDEN unless the user can read the given project.
 */
export function requireProjectAccess(
  user: AuthenticatedUser,
  projectId: string
): void {
  if (!canAccessProject(user, projectId)) {
    throw new ForbiddenError('You do not have access to this project');
  }
}

/**
 * Project IDs readable by the user for list-style queries.
 * ADMIN: null means "no restriction". Otherwise: membership ids.
 */
export function readableProjectIds(
  user: AuthenticatedUser
): string[] | null {
  if (user.role === 'ADMIN') {
    return null;
  }
  const db = getDb();
  return findProjectIdsByUserId(db, user.id);
}

export type { UserRole };
