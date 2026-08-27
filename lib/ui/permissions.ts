/**
 * UI permission helpers.
 *
 * Display-only mirrors of the backend RBAC rules (lib/services/permissions.ts):
 * they decide which controls to SHOW. The Service layer always re-checks every
 * write — these helpers never substitute for backend authorization.
 */

import type { CurrentUser, UserRole } from '@/lib/api/auth';

export function isAdmin(user: CurrentUser | null): boolean {
  return user?.role === 'ADMIN';
}

export function isViewer(user: CurrentUser | null): boolean {
  return user?.role === 'VIEWER';
}

/**
 * Whether the user may write inside a project they can access.
 * ADMIN: yes (any project). MEMBER: yes, their projects. VIEWER: never.
 */
export function canWriteInProject(
  user: CurrentUser | null,
  isProjectMember: boolean
): boolean {
  if (!user) return false;
  if (user.role === 'VIEWER') return false;
  return user.role === 'ADMIN' || isProjectMember;
}

/**
 * Whether the user may change an issue's state.
 * ADMIN: any issue. MEMBER: only issues assigned to them. VIEWER: never.
 */
export function canChangeIssueState(
  user: CurrentUser | null,
  issue: { assigneeId: string | null }
): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  if (user.role === 'VIEWER') return false;
  return issue.assigneeId === user.id;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Admin',
  MEMBER: 'Member',
  VIEWER: 'Viewer',
};
