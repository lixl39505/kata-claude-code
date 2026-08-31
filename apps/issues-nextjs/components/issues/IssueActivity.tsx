'use client';

/**
 * Read-only issue activity (audit log) section for the issue detail page.
 *
 * Distinct from comments by structure and visuals: a flat list of
 * system-recorded events — actor, action, time — with no write affordances
 * of any kind. Unknown action values fall back to their raw name instead of
 * breaking the page.
 */

import { useCallback, useEffect, useState } from 'react';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { fetchIssueAuditLogs } from '@/lib/api/issues';
import type { AuditLogEntry } from '@/lib/api/issues';
import { formatTime } from '@/lib/ui/format';

const ACTIVITY_PAGE_SIZE = 20;

// Keyed by string and kept in sync with lib/db/issue-audit-logs.ts
// (AuditLogAction): unexpected future values fall through to the raw name.
const ACTION_LABELS: Record<string, string> = {
  ISSUE_CREATED: 'Created issue',
  ISSUE_STATUS_CHANGED: 'Changed issue state',
  ISSUE_ASSIGNEE_CHANGED: 'Changed assignee',
  ISSUE_TITLE_CHANGED: 'Updated title',
  ISSUE_DESCRIPTION_CHANGED: 'Updated description',
  ISSUE_COMMENT_DELETED: 'Deleted comment',
  PROJECT_MEMBER_ADDED: 'Added project member',
  PROJECT_MEMBER_REMOVED: 'Removed project member',
  PROJECT_ARCHIVED: 'Archived project',
  ISSUE_PRIORITY_CHANGED: 'Changed priority',
};

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

const MORE_ERROR = 'Failed to load more activity. Please try again.';

export function IssueActivity({
  projectId,
  issueId,
  resolveActorName,
}: {
  projectId: string;
  issueId: string;
  resolveActorName: (actorId: string) => string;
}) {
  const [items, setItems] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    // Switching issues must not leak the previous issue's activity.
    setItems([]);
    setTotal(0);
    setLoadingMore(false);
    setMoreError(null);
    setStatus('loading');

    fetchIssueAuditLogs(projectId, issueId, { limit: ACTIVITY_PAGE_SIZE, offset: 0 })
      .then((data) => {
        if (cancelled) return;
        setItems(data.items);
        setTotal(data.total);
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, issueId, attempt]);

  const hasMore = items.length < total;

  const loadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;

    setLoadingMore(true);
    setMoreError(null);

    fetchIssueAuditLogs(projectId, issueId, {
      limit: ACTIVITY_PAGE_SIZE,
      offset: items.length,
    })
      .then((data) => {
        setItems((prev) => [...prev, ...data.items]);
        setTotal(data.total);
      })
      .catch(() => {
        // Keep the already-loaded entries; the user can retry via the button.
        setMoreError(MORE_ERROR);
      })
      .finally(() => {
        setLoadingMore(false);
      });
  }, [projectId, issueId, loadingMore, hasMore, items.length]);

  return (
    <section className="mt-6" data-testid="issue-activity">
      <h2 className="mb-1 text-base font-semibold text-gray-900">Activity</h2>
      <p className="mb-3 text-xs text-gray-500">
        Read-only history of system-recorded changes on this issue.
      </p>

      {status === 'loading' && <LoadingState label="Loading activity…" variant="inline" />}

      {status === 'error' && (
        <ErrorState
          title="Failed to load activity"
          description="Something went wrong while loading the activity. Please try again."
          onRetry={reload}
          variant="inline"
        />
      )}

      {status === 'ready' && items.length === 0 && (
        <EmptyState
          title="No activity yet"
          description="Recorded changes on this issue will show up here."
          variant="inline"
        />
      )}

      {status === 'ready' && items.length > 0 && (
        <ul
          className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white"
          data-testid="activity-list"
        >
          {items.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm"
              data-testid={`activity-${entry.id}`}
            >
              <span className="font-medium text-gray-700">
                {resolveActorName(entry.actorId)}
              </span>
              <span className="text-gray-700">{actionLabel(entry.action)}</span>
              <span
                className="ml-auto text-xs text-gray-500"
                title={entry.createdAt}
                data-testid={`activity-${entry.id}-time`}
              >
                {formatTime(entry.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {status === 'ready' && hasMore && (
        <div className="mt-3">
          {moreError && (
            <p
              className="mb-2 text-sm text-red-600"
              role="alert"
              data-testid="activity-more-error"
            >
              {moreError}
            </p>
          )}
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="rounded-md border border-gray-300 px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            data-testid="activity-load-more"
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </section>
  );
}
