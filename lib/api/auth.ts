/**
 * Auth API client.
 *
 * Mirrors the actual backend contract of /api/auth/* endpoints.
 * Note: /api/auth/me currently returns { id, email, name, createdAt, updatedAt }.
 * There is no user-level role field yet (RBAC not implemented); extend this
 * type once the backend provides it.
 */

import { apiFetch } from './client';

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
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
