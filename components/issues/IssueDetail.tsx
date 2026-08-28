'use client';

/**
 * Issue detail page body.
 *
 * Loads the issue, its comments, the project members (assignee candidates,
 * display names) and the project itself. State / assignee / edit updates pass
 * the issue's updatedAt as expectedUpdatedAt; a CONFLICT response shows a
 * reloadable banner instead of clobbering the current view.
 *
 * Issue editing (title / description) is an inline form replacing the
 * read-only view; comment deletion goes through the shared ConfirmDialog and
 * reuses the backend's transactional mention cleanup + audit log.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth/AuthProvider';
import { ErrorState, LoadingState, EmptyState } from '@/components/ui/states';
import { IssueActivity } from './IssueActivity';
import { IssueEditForm } from './IssueEditForm';
import {
  commentFormSchema,
  createComment,
  deleteComment,
  fetchComments,
  fetchIssue,
  updateIssueAssignee,
  updateIssuePriority,
  updateIssueState,
  ISSUE_PRIORITY_LABELS,
} from '@/lib/api/issues';
import type { CloseReason, CommentWithMentions, Issue, IssuePriority } from '@/lib/api/issues';
import { fetchProject, fetchProjectMembers } from '@/lib/api/projects';
import type { Project, ProjectMember } from '@/lib/api/projects';
import { ApiClientError } from '@/lib/api/client';
import { formatTime } from '@/lib/ui/format';
import { friendlyApiError } from '@/lib/ui/errors';
import {
  canChangeIssueState,
  canDeleteComment,
  canEditIssue,
  canWriteInProject,
} from '@/lib/ui/permissions';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { FormError, FormTextarea } from '@/components/ui/form';

type LoadStatus = 'loading' | 'ready' | 'error' | 'no-access' | 'not-found';

interface DetailData {
  issue: Issue;
  comments: CommentWithMentions[];
  members: ProjectMember[];
  project: Project;
}

const CLOSE_REASONS: Array<{ value: CloseReason; label: string }> = [
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'NOT_PLANNED', label: 'Not planned' },
  { value: 'DUPLICATE', label: 'Duplicate' },
];

const ACTION_ERROR = 'The change could not be saved. Please try again.';

export function IssueDetail({
  projectId,
  issueId,
}: {
  projectId?: string;
  issueId: string;
}) {
  const { user } = useAuth();
  const [data, setData] = useState<DetailData | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  const [actionError, setActionError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [savingState, setSavingState] = useState(false);
  const [showCloseReason, setShowCloseReason] = useState(false);
  const [closeReason, setCloseReason] = useState<CloseReason>('COMPLETED');
  const [savingAssignee, setSavingAssignee] = useState(false);
  const [assigneeError, setAssigneeError] = useState<string | null>(null);

  const [savingPriority, setSavingPriority] = useState(false);
  const [priorityError, setPriorityError] = useState<string | null>(null);

  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null);

  // Inline title / description editing
  const [isEditing, setIsEditing] = useState(false);

  // Comment deletion (shared ConfirmDialog owns the pending target)
  const [pendingDeleteComment, setPendingDeleteComment] =
    useState<CommentWithMentions | null>(null);
  const [deletingComment, setDeletingComment] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    if (!projectId) {
      setStatus('error');
      return;
    }

    setStatus('loading');
    setData(null);
    setConflict(false);
    setActionError(null);
    setShowCloseReason(false);
    setIsEditing(false);

    Promise.all([
      fetchIssue(projectId, issueId),
      fetchComments(projectId, issueId),
      fetchProjectMembers(projectId),
      fetchProject(projectId),
    ])
      .then(([issue, comments, membersResult, project]) => {
        if (cancelled) return;
        setData({
          issue,
          comments,
          members: membersResult.items,
          project,
        });
        setStatus('ready');
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof ApiClientError) {
          if (error.code === 'FORBIDDEN') {
            setStatus('no-access');
            return;
          }
          if (error.code === 'NOT_FOUND') {
            setStatus('not-found');
            return;
          }
        }
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, issueId, attempt]);

  const isMember = useMemo(
    () => data?.members.some((m) => m.userId === user?.id) ?? false,
    [data, user]
  );

  // ADMIN can write in any project; MEMBER in their projects; VIEWER never
  const canWrite = useMemo(
    () => canWriteInProject(user, isMember),
    [user, isMember]
  );

  const memberName = useCallback(
    (userId: string) =>
      data?.members.find((m) => m.userId === userId)?.name ?? 'Unknown user',
    [data]
  );

  // Audit log actors may have left the project since — fall back to the raw
  // actor id instead of a misleading "Unknown user".
  const resolveActorName = useCallback(
    (actorId: string) =>
      data?.members.find((m) => m.userId === actorId)?.name ?? actorId,
    [data]
  );

  // Mention notifications link to /issues/:id?projectId=…#comment-<commentId>:
  // scroll the target comment into view (and flash it) once the page loads.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith('#comment-') || !data) return;

    const commentId = hash.slice('#comment-'.length);
    if (!data.comments.some((c) => c.id === commentId)) return;

    const element = document.getElementById(`comment-${commentId}`);
    if (!element) return;

    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedCommentId(commentId);
    const timer = window.setTimeout(() => setHighlightedCommentId(null), 2000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [data]);

  function applyUpdatedIssue(updated: Issue) {
    setData((prev) => (prev ? { ...prev, issue: updated } : prev));
    setConflict(false);
    setActionError(null);
    setAssigneeError(null);
    setShowCloseReason(false);
  }

  function handleActionError(error: unknown) {
    if (error instanceof ApiClientError && error.code === 'CONFLICT') {
      setConflict(true);
    } else {
      setActionError(friendlyApiError(error, ACTION_ERROR));
    }
  }

  async function closeIssue() {
    if (!data || savingState) return;

    setSavingState(true);
    try {
      const updated = await updateIssueState(projectId!, issueId, {
        state: 'CLOSED',
        closeReason,
        expectedUpdatedAt: data.issue.updatedAt,
      });
      applyUpdatedIssue(updated);
    } catch (error) {
      handleActionError(error);
    } finally {
      setSavingState(false);
    }
  }

  async function reopenIssue() {
    if (!data || savingState) return;

    setSavingState(true);
    try {
      const updated = await updateIssueState(projectId!, issueId, {
        state: 'OPEN',
        expectedUpdatedAt: data.issue.updatedAt,
      });
      applyUpdatedIssue(updated);
    } catch (error) {
      handleActionError(error);
    } finally {
      setSavingState(false);
    }
  }

  async function changeAssignee(nextAssigneeId: string | null) {
    if (!data || savingAssignee) return;

    setSavingAssignee(true);
    setAssigneeError(null);
    try {
      const updated = await updateIssueAssignee(projectId!, issueId, {
        assigneeId: nextAssigneeId,
        expectedUpdatedAt: data.issue.updatedAt,
      });
      applyUpdatedIssue(updated);
    } catch (error) {
      // Shown next to the select, not at the page top (near the trigger).
      if (error instanceof ApiClientError && error.code === 'CONFLICT') {
        setConflict(true);
      } else {
        setAssigneeError(friendlyApiError(error, ACTION_ERROR));
      }
    } finally {
      setSavingAssignee(false);
    }
  }

  // Priority is a team attribute: ADMIN anywhere, MEMBER inside their
  // projects (canWrite), VIEWER read-only — the backend enforces the same.
  async function changePriority(nextPriority: IssuePriority) {
    if (!data || savingPriority) return;

    setSavingPriority(true);
    setPriorityError(null);
    try {
      const updated = await updateIssuePriority(issueId, {
        priority: nextPriority,
        expectedUpdatedAt: data.issue.updatedAt,
      });
      applyUpdatedIssue(updated);
    } catch (error) {
      // Shown next to the select (near the trigger), like the assignee error.
      if (error instanceof ApiClientError && error.code === 'CONFLICT') {
        setConflict(true);
      } else {
        setPriorityError(friendlyApiError(error, ACTION_ERROR));
      }
    } finally {
      setSavingPriority(false);
    }
  }

  async function handleSubmitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || submittingComment) return;

    setCommentError(null);

    const parsed = commentFormSchema.safeParse({ content: commentText });
    if (!parsed.success) {
      setCommentError(parsed.error.issues[0]?.message ?? 'Invalid comment');
      return;
    }

    setSubmittingComment(true);
    try {
      const created = await createComment(projectId!, issueId, {
        content: parsed.data.content,
      });
      setData((prev) =>
        prev ? { ...prev, comments: [...prev.comments, created] } : prev
      );
      setCommentText('');
    } catch (error) {
      setCommentError(
        friendlyApiError(error, 'Failed to post the comment. Please try again.', {
          VALIDATION_ERROR: 'Please check the comment and try again.',
        })
      );
    } finally {
      setSubmittingComment(false);
    }
  }

  async function handleDeleteComment() {
    if (!pendingDeleteComment || !projectId || deletingComment) return;

    setDeletingComment(true);
    setDeleteError(null);

    try {
      await deleteComment(projectId, issueId, pendingDeleteComment.id);
      // Mentions are cascade-deleted by the backend in the same transaction.
      setData((prev) =>
        prev
          ? {
              ...prev,
              comments: prev.comments.filter(
                (c) => c.id !== pendingDeleteComment.id
              ),
            }
          : prev
      );
      setPendingDeleteComment(null);
    } catch (error) {
      // Keep the dialog open with the failure — the comment stays in the list.
      setDeleteError(
        friendlyApiError(error, 'Failed to delete the comment. Please try again.', {
          FORBIDDEN: 'You do not have permission to delete this comment.',
        })
      );
    } finally {
      setDeletingComment(false);
    }
  }

  if (status === 'loading') {
    return <LoadingState label="Loading issue…" />;
  }

  if (status === 'no-access') {
    return (
      <ErrorState title="No access" description="You do not have access to this issue." />
    );
  }

  if (status === 'not-found') {
    return (
      <ErrorState title="Issue not found" description="This issue does not exist." />
    );
  }

  if (status === 'error' || !data) {
    return (
      <ErrorState
        title="Failed to load issue"
        description="Something went wrong while loading the issue. Please try again."
        onRetry={reload}
      />
    );
  }

  const { issue, comments, members, project } = data;

  // ADMIN can change any issue's state; MEMBER only issues assigned to them
  // (and only inside projects they can write in)
  const canChangeState = canWrite && canChangeIssueState(user, issue);

  // ADMIN can edit any issue; MEMBER only issues they created
  // (and only inside projects they can write in)
  const canEdit = canWrite && canEditIssue(user, issue);

  return (
    <div>
      <div className="mb-4">
        <Link
          href={`/projects/${project.id}`}
          className="text-sm font-medium text-gray-600 hover:text-gray-900"
          data-testid="back-to-project"
        >
          ← {project.key} — {project.name}
        </Link>
      </div>

      {conflict && (
        <div
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          role="alert"
          data-testid="conflict-banner"
        >
          <span>
            This issue has been updated by someone else. Reload to see the latest
            version before making changes.
          </span>
          <button
            type="button"
            onClick={reload}
            className="rounded-md border border-amber-400 px-3 py-1 font-medium text-amber-900 hover:bg-amber-100"
            data-testid="conflict-reload"
          >
            Reload
          </button>
        </div>
      )}

      {actionError && (
        <div className="mb-4">
          <FormError error={actionError} testId="action-error" />
        </div>
      )}

      {isEditing ? (
        <section
          className="mb-6 rounded-lg border border-gray-200 bg-white p-6"
          data-testid="issue-edit-section"
        >
          <h1 className="mb-4 text-base font-semibold text-gray-900">Edit issue</h1>
          <IssueEditForm
            issue={issue}
            onSaved={(updated) => {
              applyUpdatedIssue(updated);
              setIsEditing(false);
            }}
            onConflict={() => setConflict(true)}
            onCancel={() => setIsEditing(false)}
          />
        </section>
      ) : (
      <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold text-gray-900" data-testid="issue-title">{issue.title}</h1>
            <span
              className={`rounded px-2 py-0.5 text-xs font-medium ${
                issue.status === 'OPEN'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-gray-100 text-gray-600'
              }`}
              data-testid="issue-state-badge"
            >
              {issue.status === 'OPEN' ? 'Open' : 'Closed'}
            </span>
            {issue.status === 'CLOSED' && issue.closeReason && (
              <span
                className="rounded bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700"
                data-testid="issue-close-reason"
              >
                {CLOSE_REASONS.find((r) => r.value === issue.closeReason)?.label ??
                  issue.closeReason}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-gray-500">
            {memberName(issue.createdById)} opened this issue ·{' '}
            {formatTime(issue.createdAt)} · updated {formatTime(issue.updatedAt)}
          </p>
        </div>

        {(canEdit || canChangeState) && (
          <div className="flex items-center gap-3">
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setIsEditing(true);
                }}
                className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                data-testid="edit-issue-button"
              >
                Edit
              </button>
            )}
            {canChangeState &&
              (issue.status === 'OPEN' ? (
                <button
                  type="button"
                  onClick={() => setShowCloseReason((v) => !v)}
                  disabled={savingState}
                  className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                  data-testid="close-issue-button"
                >
                  Close issue…
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    void reopenIssue();
                  }}
                  disabled={savingState}
                  className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
                  data-testid="reopen-issue-button"
                >
                  {savingState ? 'Reopening…' : 'Reopen issue'}
                </button>
              ))}
          </div>
        )}
      </div>

      {canChangeState && showCloseReason && issue.status === 'OPEN' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void closeIssue();
          }}
          className="mb-6 space-y-3 rounded-lg border border-gray-200 bg-white p-4"
          data-testid="close-reason-form"
        >
          <p className="text-sm font-medium text-gray-700">Reason for closing</p>
          <div className="flex flex-wrap gap-4">
            {CLOSE_REASONS.map((option) => (
              <label key={option.value} className="flex items-center gap-1.5 text-sm">
                <input
                  type="radio"
                  name="closeReason"
                  value={option.value}
                  checked={closeReason === option.value}
                  onChange={() => setCloseReason(option.value)}
                />
                {option.label}
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={savingState}
              className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
              data-testid="confirm-close-issue"
            >
              {savingState ? 'Closing…' : `Close as ${closeReason.toLowerCase()}`}
            </button>
            <button
              type="button"
              onClick={() => setShowCloseReason(false)}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-6 md:grid-cols-3">
        <section
          className="md:col-span-2 rounded-lg border border-gray-200 bg-white p-6"
          data-testid="issue-description"
        >
          <h2 className="mb-3 text-base font-semibold text-gray-900">Description</h2>
          {issue.description ? (
            <p className="whitespace-pre-wrap break-words text-sm text-gray-700">
              {issue.description}
            </p>
          ) : (
            <p className="text-sm text-gray-400">No description provided.</p>
          )}
        </section>

        <section className="rounded-lg border border-gray-200 bg-white p-6 text-sm">
          <h2 className="mb-3 text-base font-semibold text-gray-900">Details</h2>
          <dl className="space-y-3">
            <div>
              <dt className="text-xs uppercase tracking-wide text-gray-400">
                Priority
              </dt>
              <dd className="mt-0.5">
                {canWrite ? (
                  <div className="space-y-1">
                    <select
                      value={issue.priority}
                      onChange={(e) => {
                        void changePriority(e.target.value as IssuePriority);
                      }}
                      disabled={savingPriority}
                      className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                      data-testid="priority-select"
                    >
                      {(Object.keys(ISSUE_PRIORITY_LABELS) as IssuePriority[]).map((value) => (
                        <option key={value} value={value}>
                          {ISSUE_PRIORITY_LABELS[value]}
                        </option>
                      ))}
                    </select>
                    <FormError error={priorityError} testId="priority-error" />
                  </div>
                ) : (
                  <span data-testid="issue-priority-label">
                    {ISSUE_PRIORITY_LABELS[issue.priority] ?? issue.priority}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-gray-400">
                Assignee
              </dt>
              <dd className="mt-0.5">
                {canWrite ? (
                  <div className="space-y-1">
                    <select
                      value={issue.assigneeId ?? ''}
                      onChange={(e) => {
                        void changeAssignee(e.target.value || null);
                      }}
                      disabled={savingAssignee}
                      className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                      data-testid="assignee-select"
                    >
                      <option value="">Unassigned</option>
                      {members.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <FormError error={assigneeError} testId="assignee-error" />
                  </div>
                ) : issue.assigneeId ? (
                  memberName(issue.assigneeId)
                ) : (
                  <span className="text-gray-400">Unassigned</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-gray-400">
                Reporter
              </dt>
              <dd className="mt-0.5">{memberName(issue.createdById)}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-gray-400">
                Project
              </dt>
              <dd className="mt-0.5">
                <Link
                  href={`/projects/${project.id}`}
                  className="font-medium text-gray-700 hover:text-gray-900"
                >
                  {project.key} — {project.name}
                </Link>
              </dd>
            </div>
          </dl>
        </section>
      </div>
      </>
      )}

      <section className="mt-6" data-testid="issue-comments">
        <h2 className="mb-3 text-base font-semibold text-gray-900">
          Comments ({comments.length})
        </h2>

        {comments.length === 0 ? (
          <EmptyState
            title="No comments yet"
            description="Be the first to comment."
            variant="inline"
          />
        ) : (
          <ul className="space-y-3">
            {comments.map((comment) => (
              <li
                key={comment.id}
                id={`comment-${comment.id}`}
                className={`rounded-lg border bg-white p-4 ${
                  highlightedCommentId === comment.id
                    ? 'border-blue-400 ring-2 ring-blue-200'
                    : 'border-gray-200'
                }`}
                data-testid={`comment-${comment.id}`}
              >
                <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                  <span className="font-medium text-gray-700">
                    {memberName(comment.authorId)}
                  </span>
                  <span>{formatTime(comment.createdAt)}</span>
                  {comment.mentions.length > 0 && (
                    <span className="flex gap-1">
                      {comment.mentions.map((mention) => (
                        <span
                          key={`${comment.id}-${mention.userId}`}
                          className="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700"
                          data-testid={`mention-${comment.id}-${mention.userId}`}
                        >
                          @{mention.name}
                        </span>
                      ))}
                    </span>
                  )}
                  {canWrite && canDeleteComment(user, comment) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setPendingDeleteComment(comment);
                      }}
                      className="ml-auto rounded-md border border-red-300 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      data-testid={`delete-comment-${comment.id}`}
                    >
                      Delete
                    </button>
                  )}
                </div>
                <p className="whitespace-pre-wrap break-words text-sm text-gray-700">
                  {comment.content}
                </p>
              </li>
            ))}
          </ul>
        )}

        {canWrite && (
          <form
            onSubmit={handleSubmitComment}
            className="mt-4 space-y-2"
            noValidate
            data-testid="comment-form"
          >
            <FormTextarea
              id="new-comment"
              label="New comment"
              hideLabel
              rows={3}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              disabled={submittingComment}
              placeholder="Write a comment… (@mention project members)"
              aria-label="New comment"
            />
            <FormError error={commentError} testId="comment-error" />
            <button
              type="submit"
              disabled={submittingComment}
              className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
              data-testid="submit-comment"
            >
              {submittingComment ? 'Posting…' : 'Comment'}
            </button>
          </form>
        )}
      </section>

      <ConfirmDialog
        open={pendingDeleteComment !== null}
        title="Delete this comment?"
        description={
          pendingDeleteComment ? (
            <>
              The comment by{' '}
              <span className="font-medium">
                {memberName(pendingDeleteComment.authorId)}
              </span>{' '}
              will be permanently removed.
            </>
          ) : undefined
        }
        confirmLabel="Delete"
        danger
        busy={deletingComment}
        error={deleteError}
        onConfirm={() => {
          void handleDeleteComment();
        }}
        onCancel={() => {
          if (deletingComment) return;
          setPendingDeleteComment(null);
          setDeleteError(null);
        }}
      />

      {projectId && (
        <IssueActivity
          projectId={projectId}
          issueId={issueId}
          resolveActorName={resolveActorName}
        />
      )}
    </div>
  );
}
