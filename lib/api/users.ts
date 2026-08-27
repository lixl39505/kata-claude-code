/**
 * User API client.
 *
 * Mirrors the actual backend contract:
 * - GET /api/users -> { items: UserSummary[], total } (authenticated callers
 *   only; never includes password hashes)
 * - PATCH /api/users/:id/role -> { id, role, updatedAt } (admin only)
 */

import { apiFetch } from './client';
import type { UserRole } from './auth';

export interface UserSummary {
  id: string;
  email: string;
  name: string;
  role: UserRole;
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
 * VALIDATION_ERROR (400) when demoting the last admin
 */
export function updateUserRole(id: string, role: UserRole): Promise<UpdatedUserRole> {
  return apiFetch<UpdatedUserRole>(`/api/users/${id}/role`, {
    method: 'PATCH',
    body: { role },
  });
}
