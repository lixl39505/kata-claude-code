'use client';

/**
 * Notifications page body.
 *
 * - Lists the current user's notifications with unread/read visual states
 * - Single / bulk / mark-all-as-read operations (only dispatched to the nav
 *   badge sync AFTER success, so failures never under-count)
 * - Clicking a notification marks it read first, then jumps to the issue
 *   (mention notifications jump to the comment anchor when possible)
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import {
  fetchNotifications,
  markNotificationRead,
  markNotificationsRead,
} from '@/lib/api/notifications';
import type { NotificationItem, NotificationListResult } from '@/lib/api/notifications';
import { formatTime } from '@/lib/ui/format';
import { friendlyApiError } from '@/lib/ui/errors';
import { FormError } from '@/components/ui/form';
import { useFeedback } from '@/components/ui/feedback';
import { notifyUnreadChanged } from './unread-sync';

const MARK_ERROR = 'Failed to mark as read. Please try again.';

const PAGE_SIZE = 20;

type LoadStatus = 'loading' | 'ready' | 'error';

function typeLine(notification: NotificationItem): string {
  if (notification.type === 'MENTION') {
    const author = notification.authorDisplayName
      ? `${notification.authorDisplayName} mentioned you in a comment`
      : 'You were mentioned in a comment';
    return author;
  }
  return 'You were assigned to this issue';
}

function excerpt(text: string | undefined, max = 120): string | null {
  if (!text) return null;
  const normalized = text.replace(/\s+/g, ' ').trim();
  return normalized.length > max ? `${normalized.slice(0, max)}…` : normalized;
}

export function NotificationList() {
  const router = useRouter();
  const { showToast } = useFeedback();
  const [result, setResult] = useState<NotificationListResult | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);

  useEffect(() => {
    let cancelled = false;

    setStatus('loading');

    fetchNotifications({ limit: PAGE_SIZE, offset })
      .then((data) => {
        if (cancelled) return;
        setResult(data);
        setStatus('ready');
        setSelected(new Set());
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [offset, attempt]);

  const reload = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  const unreadCountOnPage = useMemo(
    () => result?.items.filter((n) => !n.isRead).length ?? 0,
    [result]
  );

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  async function markOneRead(notification: NotificationItem): Promise<void> {
    if (notification.isRead) return;
    // Errors propagate to the caller, which decides whether to surface them
    // (the jump flow ignores them).
    await markNotificationRead(notification.id);
    setResult((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.map((n) =>
              n.id === notification.id ? { ...n, isRead: true } : n
            ),
          }
        : prev
    );
    setSelected((prev) => {
      const next = new Set(prev);
      next.delete(notification.id);
      return next;
    });
    notifyUnreadChanged();
  }

  async function handleMarkRead(notification: NotificationItem) {
    if (marking) return;
    setActionError(null);
    setMarking(true);
    try {
      await markOneRead(notification);
    } catch (error) {
      setActionError(friendlyApiError(error, MARK_ERROR));
    } finally {
      setMarking(false);
    }
  }

  async function handleMarkSelectedRead() {
    if (marking || selected.size === 0) return;
    setActionError(null);
    setMarking(true);
    try {
      await markNotificationsRead(Array.from(selected));
      notifyUnreadChanged();
      showToast(`Marked ${selected.size} notification(s) as read.`);
      reload();
    } catch (error) {
      setActionError(friendlyApiError(error, MARK_ERROR));
    } finally {
      setMarking(false);
    }
  }

  async function handleMarkAllRead() {
    if (marking || unreadCountOnPage === 0) return;
    setActionError(null);
    setMarking(true);
    try {
      await markNotificationsRead();
      notifyUnreadChanged();
      showToast('All notifications marked as read.');
      reload();
    } catch (error) {
      setActionError(friendlyApiError(error, MARK_ERROR));
    } finally {
      setMarking(false);
    }
  }

  async function openNotification(notification: NotificationItem) {
    // Mark unread notifications as read before leaving (best-effort)
    if (!notification.isRead) {
      try {
        await markOneRead(notification);
      } catch {
        // Still navigate — read state will re-sync on next visit.
      }
    }
    const hash = notification.commentId ? `#comment-${notification.commentId}` : '';
    router.push(
      `/issues/${notification.issueId}?projectId=${notification.projectId}${hash}`
    );
  }

  const rangeStart = result && result.total > 0 ? offset + 1 : 0;
  const rangeEnd = result ? Math.min(offset + PAGE_SIZE, result.total) : 0;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Notifications</h1>
        {unreadCountOnPage > 0 && (
          <button
            type="button"
            onClick={() => {
              void handleMarkAllRead();
            }}
            disabled={marking}
            className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
            data-testid="mark-all-read"
          >
            {marking ? 'Marking…' : 'Mark all as read'}
          </button>
        )}
      </div>

      {actionError && (
        <div className="mb-4">
          <FormError error={actionError} testId="notification-error" />
        </div>
      )}

      {status === 'loading' && <LoadingState label="Loading notifications…" />}

      {status === 'error' && (
        <ErrorState
          title="Failed to load notifications"
          description="Something went wrong while loading notifications. Please try again."
          onRetry={reload}
        />
      )}

      {status === 'ready' && result && result.items.length === 0 && (
        <EmptyState
          title="No notifications"
          description="Mentions and assignment changes will show up here."
        />
      )}

      {status === 'ready' && result && result.items.length > 0 && (
        <>
          {selected.size > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-gray-500" data-testid="selected-count">
                {selected.size} selected
              </span>
              <button
                type="button"
                onClick={() => {
                  void handleMarkSelectedRead();
                }}
                disabled={marking}
                className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                data-testid="mark-selected-read"
              >
                {marking ? 'Marking…' : 'Mark selected as read'}
              </button>
            </div>
          )}

          <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
            {result.items.map((notification) => (
              <li
                key={notification.id}
                className={`flex items-start gap-3 px-4 py-3 ${
                  notification.isRead ? 'opacity-60' : 'bg-blue-50/50'
                }`}
                data-testid={`notification-${notification.id}`}
                data-unread={notification.isRead ? 'false' : 'true'}
              >
                {!notification.isRead && (
                  <input
                    type="checkbox"
                    aria-label={`Select notification ${notification.id}`}
                    checked={selected.has(notification.id)}
                    onChange={() => toggleSelected(notification.id)}
                    className="mt-1.5 h-4 w-4"
                    data-testid={`select-notification-${notification.id}`}
                  />
                )}

                <button
                  type="button"
                  onClick={() => {
                    void openNotification(notification);
                  }}
                  className="min-w-0 flex-1 text-left"
                  data-testid={`open-notification-${notification.id}`}
                >
                  <p
                    className={`text-sm ${
                      notification.isRead ? 'text-gray-600' : 'font-semibold text-gray-900'
                    }`}
                  >
                    {typeLine(notification)}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-gray-500">
                    {notification.projectKey} · {notification.issueTitle}
                  </p>
                  {excerpt(notification.commentContent) && (
                    <p className="mt-1 truncate text-xs text-gray-400">
                      “{excerpt(notification.commentContent)}”
                    </p>
                  )}
                  <p className="mt-1 text-xs text-gray-400">
                    {formatTime(notification.createdAt)}
                  </p>
                </button>

                {!notification.isRead && (
                  <button
                    type="button"
                    onClick={() => {
                      void handleMarkRead(notification);
                    }}
                    disabled={marking}
                    className="mt-0.5 rounded-md border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                    data-testid={`mark-read-${notification.id}`}
                  >
                    Mark read
                  </button>
                )}
              </li>
            ))}
          </ul>

          {result.total > PAGE_SIZE && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600">
              <span data-testid="notification-range">
                {rangeStart}–{rangeEnd} of {result.total}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                  className="rounded-md border border-gray-300 px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  data-testid="notification-prev"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={rangeEnd >= result.total}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                  className="rounded-md border border-gray-300 px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  data-testid="notification-next"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
