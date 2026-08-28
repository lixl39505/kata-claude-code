'use client';

/**
 * Issue list page body — the productivity surface.
 *
 * Three data modes, all driven by the URL query so state survives reload:
 * - filters (default): projectId / state / assigneeId / order / offset
 * - view=KEY:          preset view results (My / Open / Closed Issues)
 * - sv=<id>:           saved view results
 *
 * Selection supports batch state / assignee updates and is cleared whenever
 * the query changes (page / filter / mode) to avoid stale dangerous selections.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { IssueBatchBar } from './IssueBatchBar';
import { IssueViewTabs } from './IssueViewTabs';
import {
  fetchIssues,
  fetchPresetViewResults,
  fetchSavedViewIssues,
  fetchSavedViews,
  ISSUE_PRIORITY_LABELS,
  PAGE_SIZE,
} from '@/lib/api/issues';
import type {
  Issue,
  IssuePriority,
  IssueState,
  PresetViewKey,
  SavedViewFilters,
  SavedViewWithFilters,
} from '@/lib/api/issues';
import { fetchProjects } from '@/lib/api/projects';
import type { Project, ProjectMember } from '@/lib/api/projects';
import { fetchProjectMembers } from '@/lib/api/projects';
import { canWriteInProject } from '@/lib/ui/permissions';

type LoadStatus = 'loading' | 'ready' | 'error';
type Mode = 'filters' | 'preset' | 'saved';
type SortKey = 'newest' | 'oldest' | 'priority-high' | 'priority-low';

const STATE_OPTIONS: Array<{ value: '' | IssueState; label: string }> = [
  { value: '', label: 'All states' },
  { value: 'OPEN', label: 'Open' },
  { value: 'CLOSED', label: 'Closed' },
];

const PRIORITY_FILTER_OPTIONS: Array<{ value: '' | IssuePriority; label: string }> = [
  { value: '', label: 'All priorities' },
  ...(Object.keys(ISSUE_PRIORITY_LABELS) as IssuePriority[]).map((value) => ({
    value,
    label: ISSUE_PRIORITY_LABELS[value],
  })),
];

const SORT_OPTIONS: Array<{
  value: SortKey;
  label: string;
  sortBy: 'createdAt' | 'priority';
  order: 'desc' | 'asc';
}> = [
  { value: 'newest', label: 'Newest first', sortBy: 'createdAt', order: 'desc' },
  { value: 'oldest', label: 'Oldest first', sortBy: 'createdAt', order: 'asc' },
  { value: 'priority-high', label: 'Highest priority', sortBy: 'priority', order: 'desc' },
  { value: 'priority-low', label: 'Lowest priority', sortBy: 'priority', order: 'asc' },
];

function toOffsetParam(value: string | null): number {
  const parsed = Number(value ?? '0');
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

function toOrderParam(value: string | null): 'asc' | 'desc' {
  return value === 'asc' ? 'asc' : 'desc';
}

export function IssueList({ fixedProjectId }: { fixedProjectId?: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // ----- query-derived state (single source of truth) -----
  const projectId = fixedProjectId ?? searchParams.get('projectId') ?? undefined;
  const state = (searchParams.get('state') as IssueState | null) ?? undefined;
  const priority = (searchParams.get('priority') as IssuePriority | null) ?? undefined;
  const assigneeId = searchParams.get('assigneeId') ?? undefined;
  const sortBy = searchParams.get('sortBy') === 'priority' ? 'priority' : 'createdAt';
  const order = toOrderParam(searchParams.get('order'));
  const offset = toOffsetParam(searchParams.get('offset'));

  const presetKeyParam = searchParams.get('view') as PresetViewKey | null;
  const savedViewIdParam = searchParams.get('sv');
  const mode: Mode = presetKeyParam
    ? 'preset'
    : savedViewIdParam
      ? 'saved'
      : 'filters';
  const presetKey = mode === 'preset' ? presetKeyParam : null;
  const savedViewId = mode === 'saved' ? savedViewIdParam : null;

  // ----- data -----
  const [items, setItems] = useState<Issue[]>([]);
  const [total, setTotal] = useState(0);
  const [viewName, setViewName] = useState<string | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  const [projects, setProjects] = useState<Project[]>([]);
  const [savedViews, setSavedViews] = useState<SavedViewWithFilters[]>([]);
  const [savedViewsLoaded, setSavedViewsLoaded] = useState(false);
  const [membersByProject, setMembersByProject] = useState<
    Record<string, ProjectMember[]>
  >({});

  // ----- selection -----
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const updateQuery = useCallback(
    (patch: {
      state?: string;
      assigneeId?: string;
      priority?: string;
      sortKey?: SortKey;
      offset?: number;
    }) => {
      const params = new URLSearchParams();
      if (!fixedProjectId && projectId) params.set('projectId', projectId);
      const nextState = patch.state !== undefined ? patch.state : (state ?? '');
      const nextAssignee =
        patch.assigneeId !== undefined ? patch.assigneeId : (assigneeId ?? '');
      const nextPriority = patch.priority !== undefined ? patch.priority : (priority ?? '');
      const nextSort =
        patch.sortKey !== undefined
          ? SORT_OPTIONS.find((o) => o.value === patch.sortKey)!
          : SORT_OPTIONS.find((o) => o.sortBy === sortBy && o.order === order)!;
      const nextOffset = patch.offset !== undefined ? patch.offset : offset;
      if (nextState) params.set('state', nextState);
      if (nextAssignee) params.set('assigneeId', nextAssignee);
      if (nextPriority) params.set('priority', nextPriority);
      if (nextSort.sortBy === 'priority') params.set('sortBy', 'priority');
      if (nextSort.order === 'asc') params.set('order', 'asc');
      if (nextOffset > 0) params.set('offset', String(nextOffset));
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [router, pathname, fixedProjectId, projectId, state, assigneeId, priority, sortBy, order, offset]
  );

  const selectPreset = useCallback(
    (key: PresetViewKey | null) => {
      const query = key ? `?view=${key}` : '';
      router.replace(`${pathname}${query}`, { scroll: false });
    },
    [router, pathname]
  );

  const selectSavedView = useCallback(
    (id: string | null) => {
      const query = id ? `?sv=${id}` : '';
      router.replace(`${pathname}${query}`, { scroll: false });
    },
    [router, pathname]
  );

  const clearFilters = useCallback(() => {
    router.replace(pathname, { scroll: false });
  }, [router, pathname]);

  const reload = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  const reloadSavedViews = useCallback(async () => {
    try {
      const result = await fetchSavedViews();
      setSavedViews(Array.isArray(result?.items) ? result.items : []);
    } catch {
      // Chips stay as-is; nothing destructive.
    } finally {
      setSavedViewsLoaded(true);
    }
  }, []);

  // ----- list loading (mode-dependent) -----
  useEffect(() => {
    let cancelled = false;

    setStatus('loading');
    setViewName(null);

    const load = ((): Promise<{ items: Issue[]; total: number; name?: string }> => {
      if (mode === 'preset' && presetKey) {
        return fetchPresetViewResults(presetKey, { limit: PAGE_SIZE, offset }).then(
          (r) => ({ items: r.items, total: r.total, name: r.view.name })
        );
      }
      if (mode === 'saved' && savedViewId) {
        return fetchSavedViewIssues(savedViewId, { limit: PAGE_SIZE, offset });
      }
      return fetchIssues({
        projectId,
        state,
        priority,
        assigneeId,
        limit: PAGE_SIZE,
        offset,
        sortBy,
        order,
      });
    })();

    load
      .then((data) => {
        if (cancelled) return;
        setItems(data.items);
        setTotal(data.total);
        setViewName(data.name ?? null);
        setStatus('ready');
        setSelected(new Set()); // page changed — stale selections are dangerous
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [mode, presetKey, savedViewId, projectId, state, priority, assigneeId, sortBy, order, offset, attempt]);

  // ----- reference data -----
  useEffect(() => {
    let cancelled = false;

    fetchProjects()
      .then((list) => {
        if (!cancelled) setProjects(list);
      })
      .catch(() => {
        // Filter degrades to plain ids; the list itself still works.
      });

    reloadSavedViews();

    return () => {
      cancelled = true;
    };
  }, []);

  const wantedProjectIds = useMemo(() => {
    const ids = new Set<string>();
    if (projectId) ids.add(projectId);
    items.forEach((issue) => ids.add(issue.projectId));
    return Array.from(ids);
  }, [projectId, items]);

  useEffect(() => {
    let cancelled = false;

    const missing = wantedProjectIds.filter((id) => membersByProject[id] === undefined);
    if (missing.length === 0) return;

    missing.forEach((id) => {
      fetchProjectMembers(id)
        .then((res) => {
          if (cancelled) return;
          setMembersByProject((prev) => ({ ...prev, [id]: res.items }));
        })
        .catch(() => {
          if (cancelled) return;
          setMembersByProject((prev) => ({ ...prev, [id]: [] }));
        });
    });

    return () => {
      cancelled = true;
    };
  }, [wantedProjectIds, membersByProject]);

  // ----- helpers -----
  const memberName = useCallback(
    (projectId_: string, userId: string) =>
      membersByProject[projectId_]?.find((m) => m.userId === userId)?.name ??
      userId,
    [membersByProject]
  );
  const projectKey = useCallback(
    (id: string) => projects.find((p) => p.id === id)?.key ?? id,
    [projects]
  );
  // Batch selection and write entries follow the backend rule:
  // ADMIN in any project, MEMBER in their projects, VIEWER never
  const isSelectable = useCallback(
    (projectId_: string) =>
      canWriteInProject(
        user,
        (membersByProject[projectId_] ?? []).some((m) => m.userId === user?.id)
      ),
    [membersByProject, user]
  );

  const selectableItems = useMemo(
    () => items.filter((issue) => isSelectable(issue.projectId)),
    [items, isSelectable]
  );
  const selectedIssues = useMemo(
    () => items.filter((issue) => selected.has(issue.id)),
    [items, selected]
  );
  const selectionProjectIds = useMemo(
    () => new Set(selectedIssues.map((issue) => issue.projectId)),
    [selectedIssues]
  );
  const singleProjectId =
    selectionProjectIds.size === 1 ? [...selectionProjectIds][0] : null;
  const batchMembers = singleProjectId ? (membersByProject[singleProjectId] ?? []) : [];

  const hasActiveFilters = Boolean(
    projectId || state || priority || assigneeId || order === 'asc' || sortBy === 'priority'
  );
  const currentFilters: SavedViewFilters = useMemo(
    () => ({
      ...(projectId ? { projectId } : {}),
      ...(state ? { state } : {}),
      ...(priority ? { priority } : {}),
      ...(assigneeId ? { assigneeId } : {}),
      sortBy,
      order,
    }),
    [projectId, state, priority, assigneeId, sortBy, order]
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

  function toggleSelectAll() {
    setSelected((prev) => {
      const allSelected = selectableItems.every((issue) => prev.has(issue.id));
      if (allSelected) {
        return new Set();
      }
      return new Set(selectableItems.map((issue) => issue.id));
    });
  }

  const rangeStart = total > 0 ? offset + 1 : 0;
  const rangeEnd = Math.min(offset + PAGE_SIZE, total);
  // Which of the four sort presets is currently active (URL-driven)
  const sortKey: SortKey =
    sortBy === 'priority'
      ? order === 'asc'
        ? 'priority-low'
        : 'priority-high'
      : order === 'asc'
        ? 'oldest'
        : 'newest';
  // In the global list every non-viewer sees the entry (the create page offers
  // the user's projects); inside a project context it requires write access.
  const showCreateEntry = fixedProjectId
    ? isSelectable(fixedProjectId)
    : user?.role === 'ADMIN' || user?.role === 'MEMBER';

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">
          {fixedProjectId
            ? 'Project Issues'
            : viewName
              ? `${viewName} (preset view)`
              : mode === 'saved' && savedViewId
                ? `${savedViews.find((v) => v.id === savedViewId)?.name ?? 'Saved view'}`
                : 'Issues'}
        </h1>
        {showCreateEntry && (
          <Link
            href={projectId ? `/issues/new?projectId=${projectId}` : '/issues/new'}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
            data-testid="create-issue-link"
          >
            New Issue
          </Link>
        )}
      </div>

      {!fixedProjectId && (
        <IssueViewTabs
          presetKey={presetKey}
          savedViewId={savedViewId}
          savedViews={savedViews}
          savedViewsLoaded={savedViewsLoaded}
          canSave={mode === 'filters' && hasActiveFilters}
          currentFilters={currentFilters}
          onReloadSavedViews={reloadSavedViews}
          onSelectPreset={selectPreset}
          onSelectSavedView={selectSavedView}
        />
      )}

      {mode === 'filters' && (
        <div className="mb-4 flex flex-wrap items-center gap-3" data-testid="issue-filters">
          {!fixedProjectId && (
            <label className="flex items-center gap-2 text-sm text-gray-700">
              Project
              <select
                value={projectId ?? ''}
                onChange={(e) => {
                  const params = new URLSearchParams();
                  const nextProject = e.target.value;
                  if (nextProject) params.set('projectId', nextProject);
                  if (state) params.set('state', state);
                  if (order === 'asc') params.set('order', 'asc');
                  const query = params.toString();
                  router.replace(query ? `${pathname}?${query}` : pathname, {
                    scroll: false,
                  });
                }}
                className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
                data-testid="filter-project"
              >
                <option value="">All projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.key} — {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex items-center gap-2 text-sm text-gray-700">
            State
            <select
              value={state ?? ''}
              onChange={(e) => updateQuery({ state: e.target.value, offset: 0 })}
              className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
              data-testid="filter-state"
            >
              {STATE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          {projectId && (membersByProject[projectId] ?? null) && (
            <label className="flex items-center gap-2 text-sm text-gray-700">
              Assignee
              <select
                value={assigneeId ?? ''}
                onChange={(e) => updateQuery({ assigneeId: e.target.value, offset: 0 })}
                className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
                data-testid="filter-assignee"
              >
                <option value="">Anyone</option>
                {membersByProject[projectId].map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex items-center gap-2 text-sm text-gray-700">
            Priority
            <select
              value={priority ?? ''}
              onChange={(e) => updateQuery({ priority: e.target.value, offset: 0 })}
              className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
              data-testid="filter-priority"
            >
              {PRIORITY_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-sm text-gray-700">
            Sort
            <select
              value={sortKey}
              onChange={(e) =>
                updateQuery({ sortKey: e.target.value as SortKey, offset: 0 })
              }
              className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
              data-testid="filter-order"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-sm font-medium text-gray-600 underline-offset-2 hover:text-gray-900 hover:underline"
              data-testid="clear-filters"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {mode === 'filters' && status === 'ready' && (
        <IssueBatchBar
          targets={selectedIssues.map((issue) => ({
            id: issue.id,
            expectedUpdatedAt: issue.updatedAt,
          }))}
          selectedCount={selected.size}
          singleProjectId={singleProjectId}
          members={batchMembers}
          onDone={reload}
        />
      )}

      {status === 'loading' && <LoadingState label="Loading issues…" />}

      {status === 'error' && (
        <ErrorState
          title="Failed to load issues"
          description="Something went wrong while loading issues. Please try again."
          onRetry={reload}
        />
      )}

      {status === 'ready' && items.length === 0 && (
        <EmptyState
          title="No issues found"
          description="Adjust the filters, or create the first issue."
          action={
            showCreateEntry ? (
              <Link
                href={projectId ? `/issues/new?projectId=${projectId}` : '/issues/new'}
                className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
                data-testid="empty-create-issue-link"
              >
                New Issue
              </Link>
            ) : undefined
          }
        />
      )}

      {status === 'ready' && items.length > 0 && (
        <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
          {selectableItems.length > 0 && mode === 'filters' && (
            <li className="flex items-center gap-3 border-b border-gray-200 bg-gray-50 px-4 py-2">
              <input
                type="checkbox"
                aria-label="Select all issues on this page"
                checked={
                  selectableItems.length > 0 &&
                  selectableItems.every((issue) => selected.has(issue.id))
                }
                onChange={toggleSelectAll}
                className="h-4 w-4"
                data-testid="select-all-issues"
              />
              <span className="text-xs text-gray-500">
                {selected.size > 0
                  ? `${selected.size} selected on this page`
                  : 'Select all on this page'}
              </span>
            </li>
          )}
          {items.map((issue) => {
            const selectable = isSelectable(issue.projectId);
            return (
              <li key={issue.id}>
                <div className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
                  {mode === 'filters' &&
                    (selectable ? (
                      <input
                        type="checkbox"
                        aria-label={`Select issue ${issue.title}`}
                        checked={selected.has(issue.id)}
                        onChange={() => toggleSelected(issue.id)}
                        className="h-4 w-4"
                        data-testid={`select-issue-${issue.id}`}
                      />
                    ) : (
                      <span
                        className="h-4 w-4"
                        title="You cannot modify issues in this project"
                        aria-hidden="true"
                      />
                    ))}
                  <Link
                    href={`/issues/${issue.id}?projectId=${issue.projectId}`}
                    data-testid={`issue-list-item-${issue.id}`}
                    className="flex min-w-0 flex-1 items-center gap-4"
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
                    <span
                      className={`w-16 shrink-0 rounded px-2 py-0.5 text-center text-xs font-medium ${
                        issue.priority === 'URGENT'
                          ? 'bg-red-100 text-red-700'
                          : issue.priority === 'HIGH'
                            ? 'bg-orange-100 text-orange-700'
                            : issue.priority === 'MEDIUM'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-gray-100 text-gray-600'
                      }`}
                      data-testid={`issue-priority-${issue.id}`}
                    >
                      {ISSUE_PRIORITY_LABELS[issue.priority] ?? issue.priority}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-gray-900">
                        {issue.title}
                      </span>
                      <span className="block text-xs text-gray-500">
                        {projectKey(issue.projectId)}
                      </span>
                    </span>
                    <span className="max-w-32 shrink-0 truncate text-xs text-gray-500">
                      {issue.assigneeId
                        ? memberName(issue.projectId, issue.assigneeId)
                        : 'Unassigned'}
                    </span>
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {status === 'ready' && total > PAGE_SIZE && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600">
          <span data-testid="issue-range">
            {rangeStart}–{rangeEnd} of {total}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => updateQuery({ offset: Math.max(0, offset - PAGE_SIZE) })}
              className="rounded-md border border-gray-300 px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              data-testid="pagination-prev"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={rangeEnd >= total}
              onClick={() => updateQuery({ offset: offset + PAGE_SIZE })}
              className="rounded-md border border-gray-300 px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              data-testid="pagination-next"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
