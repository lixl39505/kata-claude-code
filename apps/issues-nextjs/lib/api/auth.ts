/**
 * Auth API client.
 *
 * Mirrors the actual backend contract of /api/auth/* endpoints.
 * /api/auth/me returns the unified User model:
 * { id, email, name, role, createdAt, updatedAt }.
 */

import { apiFetch } from './client';

export type UserRole = 'ADMIN' | 'MEMBER' | 'VIEWER';

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

/**
 * Fetch the currently authenticated user.
 *
 * @throws {ApiClientError} UNAUTHENTICATED (401) when not signed in
 */
export function fetchCurrentUser(): Promise<CurrentUser> {
  return apiFetch<CurrentUser>('/api/auth/me');
}

/**
 * Sign in with email and password. Sets the session cookie on success.
 */
export function loginUser(input: LoginInput): Promise<CurrentUser> {
  return apiFetch<CurrentUser>('/api/auth/login', {
    method: 'POST',
    body: input,
  });
}

/**
 * Sign out. Safe to call whether signed in or not.
 */
export function logoutUser(): Promise<{ success: boolean }> {
  return apiFetch<{ success: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
}
