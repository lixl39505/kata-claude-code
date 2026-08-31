/**
 * User API client.
 *
 * Mirrors the actual backend contract:
 * - GET /api/users -> { items: UserSummary[], total } (authenticated callers
 *   only; never includes password hashes)
 * - POST /api/users -> create a user (admin only)
 * - DELETE /api/users/:id -> soft-delete a user (admin only)
 * - PATCH /api/users/:id/role -> { id, role, updatedAt } (admin only)
 * - POST /api/users/:id/reset-password -> reset a password (admin only)
 * - GET /api/me/projects -> the current user's membership projects
 * - PATCH /api/me/password -> change the current user's own password
 */

import { apiFetch } from './client';
import type { UserRole } from './auth';

export interface UserSummary {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  /** Whether this is the protected bootstrap admin ("System Admin"). */
  isSystemAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UsersResult {
  items: UserSummary[];
  total: number;
}

export interface UpdatedUserRole {
  id: string;
  role: UserRole;
  updatedAt: string;
}

export interface CreateUserInput {
  name: string;
  email: string;
  role: UserRole;
  password: string;
}

export interface MyProject {
  id: string;
  name: string;
  key: string;
  archived: boolean;
}

/**
 * List registered users. Used as the candidate source when adding project
 * members and as the user list for role management.
 *
 * @throws {ApiClientError} UNAUTHENTICATED (401) when not signed in
 */
export function fetchUsers(): Promise<UsersResult> {
  return apiFetch<UsersResult>('/api/users');
}

/**
 * Change a user's system role (admin only).
 *
 * @throws {ApiClientError} FORBIDDEN (403) when the caller is not an admin,
 * VALIDATION_ERROR (400) when demoting the last admin or the system admin
 */
export function updateUserRole(id: string, role: UserRole): Promise<UpdatedUserRole> {
  return apiFetch<UpdatedUserRole>(`/api/users/${id}/role`, {
    method: 'PATCH',
    body: { role },
  });
}

/**
 * Create a user as an administrator. The role is set by the admin; no session
 * is created for the new account.
 *
 * @throws {ApiClientError} FORBIDDEN (403) when the caller is not an admin,
 * CONFLICT (409) when the email is already registered,
 * VALIDATION_ERROR (400) on invalid input
 */
export function createUser(input: CreateUserInput): Promise<UserSummary> {
  return apiFetch<UserSummary>('/api/users', {
    method: 'POST',
    body: input,
  });
}

/**
 * Soft-delete a user (admin only). Business history (created issues,
 * comments, audit logs) is preserved.
 *
 * @throws {ApiClientError} FORBIDDEN (403) for the system admin account,
 * VALIDATION_ERROR (400) when deleting yourself or the last admin
 */
export function deleteUser(id: string): Promise<{ success: boolean }> {
  return apiFetch<{ success: boolean }>(`/api/users/${id}`, {
    method: 'DELETE',
  });
}

/**
 * Reset another user's password (admin only, no old password required).
 * The system admin's password can only be reset by itself.
 *
 * @throws {ApiClientError} FORBIDDEN (403) for other admins resetting the
 * system admin, VALIDATION_ERROR (400) on a too-short password
 */
export function resetUserPassword(
  id: string,
  newPassword: string
): Promise<{ success: boolean }> {
  return apiFetch<{ success: boolean }>(`/api/users/${id}/reset-password`, {
    method: 'POST',
    body: { newPassword },
  });
}

/**
 * The current user's explicitly-joined projects (membership only — an
 * ADMIN's global read access does not list every project here).
 *
 * @throws {ApiClientError} UNAUTHENTICATED (401) when not signed in
 */
export function fetchMyProjects(): Promise<{ items: MyProject[]; total: number }> {
  return apiFetch<{ items: MyProject[]; total: number }>('/api/me/projects');
}

/**
 * Change the current user's own password. Strictly self-service; requires
 * the current password.
 *
 * @throws {ApiClientError} VALIDATION_ERROR (400) when the current password
 * is wrong, the new password is too short, or both are identical
 */
export function changeMyPassword(input: {
  oldPassword: string;
  newPassword: string;
}): Promise<{ success: boolean }> {
  return apiFetch<{ success: boolean }>('/api/me/password', {
    method: 'PATCH',
    body: input,
  });
}
