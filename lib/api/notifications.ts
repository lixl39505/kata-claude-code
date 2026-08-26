/**
 * Notification API client.
 *
 * Mirrors the actual backend contract of /api/notifications* endpoints.
 * List items include display details (issue title, project key, comment
 * content, author name) resolved by the backend, so the UI does not need
 * to fetch related resources per notification.
 */

import { apiFetch } from './client';

export type NotificationType = 'MENTION' | 'ASSIGNEE_CHANGED';

export interface NotificationItem {
  id: string;
  userId: string;
  type: NotificationType;
  issueId: string;
  commentId: string | null;
  projectId: string;
  isRead: boolean;
  createdAt: string;
  issueTitle: string;
  projectKey: string;
  projectName: string;
  commentContent?: string;
  authorDisplayName?: string;
}

export interface NotificationListResult {
  items: NotificationItem[];
  total: number;
}

export interface NotificationFilters {
  limit?: number;
  offset?: number;
  isRead?: boolean;
}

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

/**
 * List the current user's notifications (newest first), optionally filtered.
 *
 * @throws {ApiClientError} UNAUTHENTICATED (401) when not signed in
 */
export function fetchNotifications(
  filters: NotificationFilters = {}
): Promise<NotificationListResult> {
  const params = new URLSearchParams();
  params.set('limit', String(filters.limit ?? 20));
  params.set('offset', String(filters.offset ?? 0));
  if (filters.isRead !== undefined) {
    params.set('isRead', String(filters.isRead));
  }
  return apiFetch<NotificationListResult>(`/api/notifications?${params.toString()}`);
}

/**
 * Mark a single notification as read (idempotent).
 *
 * @throws {ApiClientError} NOT_FOUND (404) / FORBIDDEN (403) when the
 * notification does not belong to the current user
 */
export function markNotificationRead(id: string): Promise<{
  success: boolean;
  notification: NotificationItem;
}> {
  return apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
}

/**
 * Mark notifications as read in bulk. Omitting ids marks ALL notifications
 * of the current user as read.
 *
 * @throws {ApiClientError} on validation or auth failures
 */
export function markNotificationsRead(ids?: string[]): Promise<{
  success: boolean;
  updatedCount: number;
}> {
  return apiFetch('/api/notifications/read', {
    method: 'PATCH',
    body: ids !== undefined ? { ids } : {},
  });
}
