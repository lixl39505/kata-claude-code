'use client';

/**
 * Issue list page body.
 *
 * - Global mode: reads filters (projectId / state / assigneeId / offset) from
 *   the URL query and keeps them in sync on change, so filters survive reload.
 * - Project mode: pass fixedProjectId to pin the list to one project.
 *
 * Assignee display names are resolved by lazily loading the member list of
 * each distinct project on the current page (there is no global user API).
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { fetchIssues, PAGE_SIZE } from '@/lib/api/issues';
import type { IssueListResult, IssueState } from '@/lib/api/issues';
import { fetchProjects } from '@/lib/api/projects';
import type { Project, ProjectMember } from '@/lib/api/projects';
import { fetchProjectMembers } from '@/lib/api/projects';

type LoadStatus = 'loading' | 'ready' | 'error';

const STATE_OPTIONS: Array<{ value: '' | IssueState; label: string }> = [
  { value: '', label: 'All states' },
  { value: 'OPEN', label: 'Open' },
  { value: 'CLOSED', label: 'Closed' },
];

function toOffsetParam(value: string | null): number {
  const parsed = Number(value ?? '0');
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

export function IssueList({ fixedProjectId }: { fixedProjectId?: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Filters: fixed project wins over URL query
  const projectId = fixedProjectId ?? searchParams.get('projectId') ?? undefined;
  const state = (searchParams.get('state') as IssueState | null) ?? undefined;
  const assigneeId = searchParams.get('assigneeId') ?? undefined;
  const offset = toOffsetParam(searchParams.get('offset'));

  const [result, setResult] = useState<IssueListResult | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  const [projects, setProjects] = useState<Project[]>([]);
  const [membersByProject, setMembersByProject] = useState<
    Record<string, ProjectMember[]>
  >({});

  const updateQuery = useCallback(
    (patch: { state?: string; assigneeId?: string; offset?: number }) => {
      const params = new URLSearchParams();
      if (!fixedProjectId && projectId) params.set('projectId', projectId);
      const nextState = patch.state !== undefined ? patch.state : (state ?? '');
      const nextAssignee =
        patch.assigneeId !== undefined ? patch.assigneeId : (assigneeId ?? '');
      const nextOffset = patch.offset !== undefined ? patch.offset : offset;
      if (nextState) params.set('state', nextState);
      if (nextAssignee) params.set('assigneeId', nextAssignee);
      if (nextOffset > 0) params.set('offset', String(nextOffset));
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [router, pathname, fixedProjectId, projectId, state, assigneeId, offset]
  );

  // Load the issue list whenever filters change
  useEffect(() => {
    let cancelled = false;

    setStatus('loading');

    fetchIssues({ projectId, state, assigneeId, limit: PAGE_SIZE, offset })
      .then((data) => {
        if (cancelled) return;
        setResult(data);
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, state, assigneeId, offset, attempt]);

  // Load the projects the current user can access (for the filter / header)
  useEffect(() => {
    let cancelled = false;

    fetchProjects()
      .then((items) => {
        if (!cancelled) setProjects(items);
      })
      .catch(() => {
        // Filter stays degraded to a plain id; the list itself still works.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Resolve member lists for assignee names / filter candidates
  const wantedProjectIds = useMemo(() => {
    const ids = new Set<string>();
    if (projectId) ids.add(projectId);
    result?.items.forEach((issue) => ids.add(issue.projectId));
    return Array.from(ids);
  }, [projectId, result]);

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

  const projectName = useCallback(
    (id: string) => projects.find((p) => p.id === id)?.key ?? id,
    [projects]
  );
  const memberName = useCallback(
    (projectId_: string, userId: string) =>
      membersByProject[projectId_]?.find((m) => m.userId === userId)?.displayName ??
      userId,
    [membersByProject]
  );

  const isMemberOfFixedProject =
    fixedProjectId && user
      ? (membersByProject[fixedProjectId] ?? []).some((m) => m.userId === user.id)
      : true;

  const showCreateEntry = fixedProjectId ? isMemberOfFixedProject : true;
  const filterMembers = projectId ? (membersByProject[projectId] ?? null) : null;

  const rangeStart = result && result.total > 0 ? offset + 1 : 0;
  const rangeEnd = result ? Math.min(offset + PAGE_SIZE, result.total) : 0;

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">
          {fixedProjectId ? 'Project Issues' : 'Issues'}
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

      <div className="mb-4 flex flex-wrap items-center gap-3" data-testid="issue-filters">
        {!fixedProjectId && (
          <label className="flex items-center gap-2 text-sm text-gray-700">
            Project
            <select
              value={projectId ?? ''}
              onChange={(e) => {
                // Changing the project invalidates the assignee filter
                const params = new URLSearchParams();
                const nextProject = e.target.value;
                if (nextProject) params.set('projectId', nextProject);
                if (state) params.set('state', state);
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

        {filterMembers && (
          <label className="flex items-center gap-2 text-sm text-gray-700">
            Assignee
            <select
              value={assigneeId ?? ''}
              onChange={(e) =>
                updateQuery({ assigneeId: e.target.value, offset: 0 })
              }
              className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
              data-testid="filter-assignee"
            >
              <option value="">Anyone</option>
              {filterMembers.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.displayName}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {status === 'loading' && <LoadingState label="Loading issues…" />}

      {status === 'error' && (
        <ErrorState
          title="Failed to load issues"
          description="Something went wrong while loading issues. Please try again."
          onRetry={() => setAttempt((n) => n + 1)}
        />
      )}

      {status === 'ready' && result && result.items.length === 0 && (
        <EmptyState
          title="No issues found"
          description="Adjust the filters, or create the first issue."
        />
      )}

      {status === 'ready' && result && result.items.length > 0 && (
        <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
          {result.items.map((issue) => (
            <li key={issue.id}>
              <Link
                href={`/issues/${issue.id}?projectId=${issue.projectId}`}
                data-testid={`issue-list-item-${issue.id}`}
                className="flex items-center gap-4 px-4 py-3 hover:bg-gray-50"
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
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900">
                    {issue.title}
                  </p>
                  <p className="text-xs text-gray-500">
                    {projectName(issue.projectId)}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-gray-500">
                  {issue.assigneeId
                    ? memberName(issue.projectId, issue.assigneeId)
                    : 'Unassigned'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {status === 'ready' && result && result.total > PAGE_SIZE && (
        <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
          <span data-testid="issue-range">
            {rangeStart}–{rangeEnd} of {result.total}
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
              disabled={!result.pagination.hasNextPage}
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
