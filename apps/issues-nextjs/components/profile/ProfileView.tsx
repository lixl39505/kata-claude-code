'use client';

/**
 * Profile page body — five sections, all strictly bound to the session user:
 * basic identity, my projects (explicit memberships), issues assigned to me,
 * recent @ mentions (reusing the notification data source) and self-service
 * password change.
 *
 * Data sources are composed from existing APIs: /api/auth/me (via the auth
 * context), /api/me/projects, the issue list filtered by assignee, and the
 * notification list filtered to MENTION entries. No aggregate profile
 * endpoint exists on purpose.
 */

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth/AuthProvider';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { FormActions, FormError, FormField } from '@/components/ui/form';
import { useFeedback } from '@/components/ui/feedback';
import { changeMyPassword, fetchMyProjects } from '@/lib/api/users';
import type { MyProject } from '@/lib/api/users';
import { fetchIssues, ISSUE_PRIORITY_LABELS } from '@/lib/api/issues';
import type { Issue } from '@/lib/api/issues';
import { fetchNotifications } from '@/lib/api/notifications';
import type { NotificationItem } from '@/lib/api/notifications';
import { formatTime } from '@/lib/ui/format';
import { ROLE_LABELS } from '@/lib/ui/permissions';
import { friendlyApiError } from '@/lib/ui/errors';

const ASSIGNED_ISSUES_LIMIT = 10;
const MENTIONS_FETCH_LIMIT = 20;

const PASSWORD_ERROR = 'Failed to change the password. Please try again.';

type SectionStatus = 'loading' | 'ready' | 'error';

export function ProfileView() {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Profile</h1>
      </header>
      <BasicInfo />
      <MyProjects />
      <AssignedIssues />
      <RecentMentions />
      <ChangePassword />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Basic info
// ---------------------------------------------------------------------------

function BasicInfo() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <section
      className="rounded-lg border border-gray-200 bg-white p-6"
      data-testid="profile-basic-info"
    >
      <h2 className="mb-3 text-base font-semibold text-gray-900">Basic information</h2>
      <dl className="grid gap-4 sm:grid-cols-3">
        <div>
          <dt className="text-xs uppercase tracking-wide text-gray-400">Name</dt>
          <dd className="mt-0.5 text-sm font-medium text-gray-900" data-testid="profile-name">
            {user.name}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-gray-400">Email / login</dt>
          <dd className="mt-0.5 text-sm text-gray-700" data-testid="profile-email">
            {user.email}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-gray-400">Role</dt>
          <dd className="mt-0.5">
            <span className="rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
              {ROLE_LABELS[user.role]}
            </span>
          </dd>
        </div>
      </dl>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 2. My projects (explicit memberships only)
// ---------------------------------------------------------------------------

function MyProjects() {
  const [projects, setProjects] = useState<MyProject[]>([]);
  const [status, setStatus] = useState<SectionStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;

    setStatus('loading');
    fetchMyProjects()
      .then((result) => {
        if (cancelled) return;
        setProjects(result.items);
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  return (
    <section
      className="rounded-lg border border-gray-200 bg-white p-6"
      data-testid="profile-my-projects"
    >
      <h2 className="mb-3 text-base font-semibold text-gray-900">My projects</h2>
      {status === 'loading' && (
        <LoadingState label="Loading projects…" variant="inline" />
      )}
      {status === 'error' && (
        <ErrorState
          title="Failed to load projects"
          description="Something went wrong while loading your projects."
          onRetry={reload}
          variant="inline"
        />
      )}
      {status === 'ready' && projects.length === 0 && (
        <EmptyState
          title="No projects yet"
          description="You have not been added to any project."
          variant="inline"
        />
      )}
      {status === 'ready' && projects.length > 0 && (
        <ul className="divide-y divide-gray-200">
          {projects.map((project) => (
            <li key={project.id} className="py-2.5">
              <Link
                href={`/projects/${project.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded px-1 py-0.5 hover:bg-gray-50"
                data-testid={`profile-project-${project.id}`}
              >
                <span className="min-w-0 text-sm font-medium text-gray-900">
                  {project.key} — {project.name}
                </span>
                {project.archived && (
                  <span className="rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                    Archived
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 3. Issues assigned to me (reuses the existing assignee filter)
// ---------------------------------------------------------------------------

function AssignedIssues() {
  const { user } = useAuth();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [status, setStatus] = useState<SectionStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    setStatus('loading');
    fetchIssues({ assigneeId: user.id, limit: ASSIGNED_ISSUES_LIMIT })
      .then((result) => {
        if (cancelled) return;
        setIssues(result.items);
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [user, attempt]);

  return (
    <section
      className="rounded-lg border border-gray-200 bg-white p-6"
      data-testid="profile-assigned-issues"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-gray-900">Assigned to me</h2>
        {user && (
          <Link
            href={`/issues?assigneeId=${user.id}`}
            className="text-sm font-medium text-gray-600 underline-offset-2 hover:text-gray-900 hover:underline"
            data-testid="profile-assigned-view-all"
          >
            View all
          </Link>
        )}
      </div>
      {status === 'loading' && (
        <LoadingState label="Loading issues…" variant="inline" />
      )}
      {status === 'error' && (
        <ErrorState
          title="Failed to load issues"
          description="Something went wrong while loading your issues."
          onRetry={reload}
          variant="inline"
        />
      )}
      {status === 'ready' && issues.length === 0 && (
        <EmptyState
          title="Nothing assigned to you"
          description="Issues assigned to you will appear here."
          variant="inline"
        />
      )}
      {status === 'ready' && issues.length > 0 && (
        <ul className="divide-y divide-gray-200">
          {issues.map((issue) => (
            <li key={issue.id} className="py-2.5">
              <Link
                href={`/issues/${issue.id}?projectId=${issue.projectId}`}
                className="flex flex-wrap items-center gap-3 rounded px-1 py-0.5 hover:bg-gray-50"
                data-testid={`profile-issue-${issue.id}`}
              >
                <span
                  className={`w-16 shrink-0 rounded px-2 py-0.5 text-center text-xs font-medium ${
                    issue.status === 'OPEN'
                      ? 'bg-green-100 text-green-700'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {issue.status === 'OPEN' ? 'Open' : 'Closed'}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900">
                  {issue.title}
                </span>
                <span className="shrink-0 text-xs text-gray-500">
                  {ISSUE_PRIORITY_LABELS[issue.priority] ?? issue.priority}
                </span>
                <span className="shrink-0 text-xs text-gray-400">
                  {formatTime(issue.updatedAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 4. Recent @ mentions (reuses the notification data source)
// ---------------------------------------------------------------------------

function RecentMentions() {
  const [mentions, setMentions] = useState<NotificationItem[]>([]);
  const [status, setStatus] = useState<SectionStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;

    setStatus('loading');
    fetchNotifications({ limit: MENTIONS_FETCH_LIMIT })
      .then((result) => {
        if (cancelled) return;
        // The list is strictly the current user's notifications already; the
        // profile only shows the mention entries
        setMentions(result.items.filter((item) => item.type === 'MENTION'));
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  return (
    <section
      className="rounded-lg border border-gray-200 bg-white p-6"
      data-testid="profile-mentions"
    >
      <h2 className="mb-3 text-base font-semibold text-gray-900">Recent mentions</h2>
      {status === 'loading' && (
        <LoadingState label="Loading mentions…" variant="inline" />
      )}
      {status === 'error' && (
        <ErrorState
          title="Failed to load mentions"
          description="Something went wrong while loading your mentions."
          onRetry={reload}
          variant="inline"
        />
      )}
      {status === 'ready' && mentions.length === 0 && (
        <EmptyState
          title="No mentions"
          description="Comments that @ mention you will appear here."
          variant="inline"
        />
      )}
      {status === 'ready' && mentions.length > 0 && (
        <ul className="divide-y divide-gray-200">
          {mentions.map((mention) => (
            <li key={mention.id} className="py-2.5">
              <Link
                href={`/issues/${mention.issueId}?projectId=${mention.projectId}${
                  mention.commentId ? `#comment-${mention.commentId}` : ''
                }`}
                className="block rounded px-1 py-0.5 hover:bg-gray-50"
                data-testid={`profile-mention-${mention.id}`}
              >
                <span className="flex flex-wrap items-center gap-2">
                  {!mention.isRead && (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full bg-blue-500"
                      title="Unread"
                      aria-label="Unread mention"
                    />
                  )}
                  <span className="text-sm font-medium text-gray-900">
                    {mention.authorName ?? 'Someone'}
                  </span>
                  <span className="text-xs text-gray-400">
                    mentioned you · {formatTime(mention.createdAt)}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-sm text-gray-600">
                  {mention.commentContent ?? ''}
                </span>
                <span className="mt-0.5 block truncate text-xs text-gray-400">
                  {mention.issueTitle}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 5. Change own password
// ---------------------------------------------------------------------------

function ChangePassword() {
  const { showToast } = useFeedback();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const confirmMismatch = useMemo(
    () => confirmPassword.length > 0 && confirmPassword !== newPassword,
    [confirmPassword, newPassword]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || confirmMismatch) return;

    setSubmitting(true);
    setFormError(null);

    try {
      await changeMyPassword({ oldPassword, newPassword });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated.');
    } catch (error) {
      // Backend validation messages (wrong current password, …) are
      // user-facing — show them verbatim
      setFormError(
        friendlyApiError(error, PASSWORD_ERROR, {
          VALIDATION_ERROR: (err: { message: string }) => err.message,
        })
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      className="rounded-lg border border-gray-200 bg-white p-6"
      data-testid="profile-change-password"
    >
      <h2 className="mb-3 text-base font-semibold text-gray-900">Change password</h2>
      <form onSubmit={handleSubmit} className="max-w-md space-y-4" noValidate>
        <FormField
          id="current-password"
          label="Current password"
          type="password"
          required
          value={oldPassword}
          onChange={(e) => setOldPassword(e.target.value)}
          disabled={submitting}
          autoComplete="current-password"
        />
        <FormField
          id="new-password"
          label="New password"
          type="password"
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          disabled={submitting}
          error={
            newPassword.length > 0 && newPassword.length < 8
              ? 'Password must be at least 8 characters'
              : undefined
          }
          autoComplete="new-password"
        />
        <FormField
          id="confirm-password"
          label="Confirm new password"
          type="password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          disabled={submitting}
          error={confirmMismatch ? 'Passwords do not match' : undefined}
        />
        <FormError error={formError} testId="password-form-error" />
        <FormActions>
          <button
            type="submit"
            disabled={submitting || confirmMismatch || !oldPassword || !newPassword || !confirmPassword}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
            data-testid="submit-change-password"
          >
            {submitting ? 'Saving…' : 'Change password'}
          </button>
        </FormActions>
      </form>
    </section>
  );
}
