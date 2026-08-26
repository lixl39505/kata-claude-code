/**
 * User API client.
 *
 * Mirrors the actual backend contract of GET /api/users (authenticated callers
 * only; never includes password hashes).
 */

import { apiFetch } from './client';

export interface UserSummary {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * List registered users. Used as the candidate source when adding project
 * members.
 *
 * @throws {ApiClientError} UNAUTHENTICATED (401) when not signed in
 */
export function fetchUsers(): Promise<UserSummary[]> {
  return apiFetch<UserSummary[]>('/api/users');
}
