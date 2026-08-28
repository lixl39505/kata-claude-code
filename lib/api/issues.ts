/**
 * Issue API client.
 *
 * Mirrors the actual backend contract:
 * - list:   GET /api/issues (bare filters as query params, paginated result)
 * - create: POST /api/projects/:projectId/issues (title / description only;
 *           priority and assignee are not part of the create contract)
 * - detail / state / assignee / comments are nested under the project:
 *   /api/projects/:projectId/issues/:issueId/...
 * - state and assignee updates require expectedUpdatedAt (optimistic locking)
 */

import { z } from 'zod';
import { apiFetch } from './client';

export type IssueState = 'OPEN' | 'CLOSED';
export type CloseReason = 'COMPLETED' | 'NOT_PLANNED' | 'DUPLICATE';
export type IssuePriority = 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';

/** Display labels for the four priority levels (DB stores the uppercase key). */
export const ISSUE_PRIORITY_LABELS: Record<IssuePriority, string> = {
  URGENT: 'Urgent',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
};

export interface Issue {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: IssueState;
  closeReason: CloseReason | null;
  priority: IssuePriority;
  createdById: string;
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IssuePagination {
  limit: number;
  offset: number;
  hasNextPage: boolean;
}

export interface IssueListResult {
  items: Issue[];
  total: number;
  pagination: IssuePagination;
}

export interface CommentMention {
  userId: string;
  name: string;
}

export interface CommentWithMentions {
  id: string;
  issueId: string;
  projectId: string;
  authorId: string;
  content: string;
  createdAt: string;
  mentions: CommentMention[];
}

export interface IssueFilters {
  projectId?: string;
  state?: IssueState;
  priority?: IssuePriority;
  assigneeId?: string;
  limit?: number;
  offset?: number;
  sortBy?: 'createdAt' | 'priority';
  order?: 'asc' | 'desc';
}

export interface CreateIssueInput {
  title: string;
  description?: string;
  /** Defaults to MEDIUM on the backend when omitted. */
  priority?: IssuePriority;
}

export interface UpdateIssueStateInput {
  state: IssueState;
  closeReason?: CloseReason;
  expectedUpdatedAt: string;
}

export interface UpdateIssuePriorityInput {
  priority: IssuePriority;
  expectedUpdatedAt: string;
}

export interface UpdateIssueAssigneeInput {
  assigneeId: string | null;
  expectedUpdatedAt: string;
}

export interface UpdateIssueFieldsInput {
  title?: string;
  /** Empty descriptions are stored as null (mirrors the backend schema). */
  description?: string | null;
  expectedUpdatedAt: string;
}

export const PAGE_SIZE = 20;

/**
 * Frontend mirror of the backend createIssueSchema.
 * Used for UX only — the backend remains the final source of validation.
 */
export const createIssueFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters'),
  description: z
    .string()
    .trim()
    .max(5000, 'Description must be at most 5000 characters'),
});

export type CreateIssueFormValues = z.infer<typeof createIssueFormSchema>;

/**
 * Frontend mirror of the backend createCommentSchema.
 */
export const commentFormSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty')
    .max(5000, 'Comment must be at most 5000 characters'),
});

/**
 * Frontend mirror of the backend updateIssueSchema (title / description edit).
 * Used for UX only — the backend remains the final source of validation.
 */
export const issueEditFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters'),
  description: z
    .string()
    .trim()
    .max(5000, 'Description must be at most 5000 characters'),
});

export type IssueEditFormValues = z.infer<typeof issueEditFormSchema>;

function issueFiltersToQuery(filters: IssueFilters): string {
  const params = new URLSearchParams();
  if (filters.projectId) params.set('projectId', filters.projectId);
  if (filters.state) params.set('state', filters.state);
  if (filters.priority) params.set('priority', filters.priority);
  if (filters.assigneeId) params.set('assigneeId', filters.assigneeId);
  params.set('limit', String(filters.limit ?? PAGE_SIZE));
  params.set('offset', String(filters.offset ?? 0));
  if (filters.sortBy) params.set('sortBy', filters.sortBy);
  if (filters.order) params.set('order', filters.order);
  return params.toString();
}

/**
 * List issues visible to the current user, optionally filtered.
 *
 * @throws {ApiClientError} UNAUTHENTICATED (401) when not signed in
 */
export function fetchIssues(filters: IssueFilters = {}): Promise<IssueListResult> {
  return apiFetch<IssueListResult>(`/api/issues?${issueFiltersToQuery(filters)}`);
}

/**
 * Change the issue priority (URGENT / HIGH / MEDIUM / LOW). ADMIN may change
 * any accessible issue, MEMBER any issue in a project they belong to, VIEWER
 * is rejected. Requires expectedUpdatedAt (optimistic locking).
 *
 * @throws {ApiClientError} CONFLICT when the issue changed concurrently,
 * FORBIDDEN when the caller may not change the priority
 */
export function updateIssuePriority(
  issueId: string,
  input: UpdateIssuePriorityInput
): Promise<Issue> {
  return apiFetch<Issue>(`/api/issues/${issueId}/priority`, {
    method: 'PATCH',
    body: input,
  });
}

/**
 * Create an issue in a project. The backend only accepts title / description /
 * priority; assignment happens afterwards from the issue detail page.
 *
 * @throws {ApiClientError} VALIDATION_ERROR on invalid input, FORBIDDEN when not a project member
 */
export function createIssue(
  projectId: string,
  input: CreateIssueInput
): Promise<Issue> {
  return apiFetch<Issue>(`/api/projects/${projectId}/issues`, {
    method: 'POST',
    body: input,
  });
}

/**
 * Fetch a single issue. The API is nested under the project, so both IDs are required.
 *
 * @throws {ApiClientError} NOT_FOUND (404) / FORBIDDEN (403) when inaccessible
 */
export function fetchIssue(projectId: string, issueId: string): Promise<Issue> {
  return apiFetch<Issue>(`/api/projects/${projectId}/issues/${issueId}`);
}

/**
 * Change the issue state (OPEN / CLOSED). Requires expectedUpdatedAt; a stale
 * value is rejected by the backend with CONFLICT.
 *
 * @throws {ApiClientError} CONFLICT when the issue changed concurrently
 */
export function updateIssueState(
  projectId: string,
  issueId: string,
  input: UpdateIssueStateInput
): Promise<Issue> {
  return apiFetch<Issue>(`/api/projects/${projectId}/issues/${issueId}/state`, {
    method: 'PATCH',
    body: input,
  });
}

/**
 * Set or clear the issue assignee. The assignee must be a project member;
 * null clears the assignment. Requires expectedUpdatedAt (optimistic locking).
 *
 * @throws {ApiClientError} CONFLICT when the issue changed concurrently
 */
export function updateIssueAssignee(
  projectId: string,
  issueId: string,
  input: UpdateIssueAssigneeInput
): Promise<Issue> {
  return apiFetch<Issue>(`/api/projects/${projectId}/issues/${issueId}/assignee`, {
    method: 'PATCH',
    body: input,
  });
}

/**
 * List the comments of an issue (returns a bare array with mentions).
 *
 * @throws {ApiClientError} NOT_FOUND / FORBIDDEN when inaccessible
 */
export function fetchComments(
  projectId: string,
  issueId: string
): Promise<CommentWithMentions[]> {
  return apiFetch<CommentWithMentions[]>(
    `/api/projects/${projectId}/issues/${issueId}/comments`
  );
}

/**
 * Post a comment. @ mentions follow the backend syntax and must reference
 * project members.
 *
 * @throws {ApiClientError} VALIDATION_ERROR on empty content or invalid mentions
 */
export function createComment(
  projectId: string,
  issueId: string,
  input: { content: string }
): Promise<CommentWithMentions> {
  return apiFetch<CommentWithMentions>(
    `/api/projects/${projectId}/issues/${issueId}/comments`,
    {
      method: 'POST',
      body: input,
    }
  );
}

/**
 * Delete a comment. ADMIN may delete any comment, MEMBER only their own;
 * the nested route keeps the backend's transactional mention cleanup and
 * audit logging.
 *
 * @throws {ApiClientError} FORBIDDEN (403) when the caller may not delete it
 */
export function deleteComment(
  projectId: string,
  issueId: string,
  commentId: string
): Promise<{ success: boolean }> {
  return apiFetch<{ success: boolean }>(
    `/api/projects/${projectId}/issues/${issueId}/comments/${commentId}`,
    { method: 'DELETE' }
  );
}

/**
 * Edit an issue's title / description (state, closeReason and assignee are
 * managed by their dedicated endpoints). ADMIN may edit any issue, MEMBER
 * only issues they created. Requires expectedUpdatedAt (optimistic locking).
 *
 * @throws {ApiClientError} CONFLICT when the issue changed concurrently
 */
export function updateIssue(
  issueId: string,
  input: UpdateIssueFieldsInput
): Promise<Issue> {
  return apiFetch<Issue>(`/api/issues/${issueId}`, {
    method: 'PATCH',
    body: input,
  });
}

// ---------------------------------------------------------------------------
// Batch operations
// ---------------------------------------------------------------------------

export interface BatchIssueTarget {
  id: string;
  /** Version of the issue the user currently sees (optimistic locking). */
  expectedUpdatedAt: string;
}

export interface BatchUpdateIssuesInput {
  issues: BatchIssueTarget[];
  state?: IssueState;
  assigneeId?: string | null;
}

/**
 * Batch-update issues (state and/or assignee). Atomic: either all issues are
 * updated or none — including their audit logs. Every target must carry the
 * updatedAt of the issue as the user saw it in the list; a stale version on
 * any target makes the whole batch fail with CONFLICT (nothing applied).
 * Batch closing always uses closeReason COMPLETED — the backend batch
 * endpoint does not accept a close reason.
 *
 * @throws {ApiClientError} CONFLICT when any issue changed after the list
 * was loaded, FORBIDDEN when the user lacks access to any issue or when the
 * assignee is not a member of every affected project
 */
export function batchUpdateIssues(
  input: BatchUpdateIssuesInput
): Promise<{ success: boolean; updatedCount: number }> {
  return apiFetch('/api/issues', { method: 'PATCH', body: input });
}

// ---------------------------------------------------------------------------
// Dashboard stats
// ---------------------------------------------------------------------------

export interface CloseReasonStat {
  closeReason: CloseReason;
  count: number;
}

export interface DashboardStats {
  total: number;
  openCount: number;
  closedCount: number;
  closeReasonStats: { items: CloseReasonStat[]; total: number };
}

/**
 * Load the dashboard summary stats for the current user's accessible scope.
 * Without projectId this covers every accessible project; the backend returns
 * zeroes (not an error) when the user has no access to the given project.
 *
 * @throws {ApiClientError} UNAUTHENTICATED (401) when not signed in
 */
export function fetchDashboardStats(projectId?: string): Promise<DashboardStats> {
  const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
  return apiFetch<DashboardStats>(`/api/issues/stats/dashboard${query}`);
}

// ---------------------------------------------------------------------------
// Audit logs (issue activity)
// ---------------------------------------------------------------------------

export interface AuditLogEntry {
  id: string;
  action: string;
  actorId: string;
  createdAt: string;
}

export interface AuditLogListResult {
  items: AuditLogEntry[];
  total: number;
}

/**
 * List the audit log entries (activity) of a single issue, newest first.
 * The result is read-only; the API is nested under the project.
 *
 * @throws {ApiClientError} UNAUTHENTICATED (401) when not signed in,
 * NOT_FOUND (404) when the project or issue does not exist,
 * FORBIDDEN (403) when the user is not a project member
 */
export function fetchIssueAuditLogs(
  projectId: string,
  issueId: string,
  params: { limit?: number; offset?: number } = {}
): Promise<AuditLogListResult> {
  const query = new URLSearchParams();
  query.set('limit', String(params.limit ?? PAGE_SIZE));
  query.set('offset', String(params.offset ?? 0));
  return apiFetch<AuditLogListResult>(
    `/api/projects/${projectId}/issues/${issueId}/audit-logs?${query.toString()}`
  );
}

// ---------------------------------------------------------------------------
// Preset views
// ---------------------------------------------------------------------------

export type PresetViewKey = 'MY_ISSUES' | 'OPEN_ISSUES' | 'CLOSED_ISSUES';

export interface PresetView {
  key: PresetViewKey;
  name: string;
  description: string;
}

/**
 * List the preset views supported by the backend.
 */
export function fetchPresetViews(): Promise<{ items: PresetView[] }> {
  return apiFetch<{ items: PresetView[] }>('/api/issues/views');
}

/**
 * Load the issue results of a preset view (paginated).
 *
 * @throws {ApiClientError} VALIDATION_ERROR for unknown keys
 */
export function fetchPresetViewResults(
  key: PresetViewKey,
  params: { limit?: number; offset?: number } = {}
): Promise<{
  view: { key: string; name: string };
  items: Issue[];
  total: number;
}> {
  const query = new URLSearchParams();
  query.set('limit', String(params.limit ?? PAGE_SIZE));
  query.set('offset', String(params.offset ?? 0));
  return apiFetch(`/api/issues/views/${key}?${query.toString()}`);
}

// ---------------------------------------------------------------------------
// Saved views
// ---------------------------------------------------------------------------

export interface SavedViewFilters {
  projectId?: string;
  state?: IssueState;
  priority?: IssuePriority;
  assigneeId?: string;
  sortBy?: 'createdAt' | 'priority';
  order?: 'asc' | 'desc';
}

export interface SavedViewWithFilters {
  id: string;
  userId: string;
  name: string;
  filtersJson: string;
  filters: SavedViewFilters;
  createdAt: string;
}

/**
 * List the current user's saved views (with parsed filters).
 */
export function fetchSavedViews(): Promise<{
  items: SavedViewWithFilters[];
  total: number;
}> {
  return apiFetch('/api/issues/saved-views');
}

/**
 * Save the given filters as a named personal view.
 *
 * @throws {ApiClientError} VALIDATION_ERROR when the name is empty or already used
 */
export function createSavedView(input: {
  name: string;
  filters: SavedViewFilters;
}): Promise<{ id: string; name: string }> {
  return apiFetch('/api/issues/saved-views', {
    method: 'POST',
    body: input,
  });
}

/**
 * Delete one of the current user's saved views.
 *
 * @throws {ApiClientError} NOT_FOUND / FORBIDDEN for views owned by others
 */
export function deleteSavedView(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/issues/saved-views/${id}`, { method: 'DELETE' });
}

/**
 * Query issues using a saved view's filters (paginated). Only the owner's
 * views are accessible; issue permission boundaries still apply.
 *
 * @throws {ApiClientError} NOT_FOUND / FORBIDDEN for views owned by others
 */
export function fetchSavedViewIssues(
  id: string,
  params: { limit?: number; offset?: number } = {}
): Promise<{ items: Issue[]; total: number }> {
  const query = new URLSearchParams();
  query.set('limit', String(params.limit ?? PAGE_SIZE));
  query.set('offset', String(params.offset ?? 0));
  return apiFetch(`/api/issues/saved-views/${id}/issues?${query.toString()}`);
}
