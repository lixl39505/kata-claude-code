/**
 * Notification API client.
 */

import { apiFetch } from './client';

/**
 * Fetch the unread notification count for the current user.
 *
 * @throws {ApiClientError} UNAUTHENTICATED (401) when not signed in
 */
export function fetchUnreadCount(): Promise<number> {
  return apiFetch<{ count: number }>('/api/notifications/unread-count').then(
    (data) => data.count
  );
}
