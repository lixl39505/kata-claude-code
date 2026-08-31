'use client';

/**
 * Dashboard page body — issue summary stats for the current scope.
 *
 * The scope lives in the URL query (?projectId=), so it survives reload and
 * matches the issue list convention. Switching the project re-requests the
 * stats; numbers always come from the stats API and are never aggregated on
 * the client. A projectId that is not in the accessible project list (lost
 * access or deleted) renders a unified not-found state instead of zeroes.
 */

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { CloseReasonBreakdown } from './CloseReasonBreakdown';
import { StatCard } from './StatCard';
import { fetchDashboardStats } from '@/lib/api/issues';
import type { DashboardStats } from '@/lib/api/issues';
import { fetchProjects } from '@/lib/api/projects';
import type { Project } from '@/lib/api/projects';

type LoadStatus = 'loading' | 'ready' | 'error';
type ProjectsStatus = 'loading' | 'ready' | 'error';

export function DashboardView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // ----- query-derived scope (single source of truth) -----
  const projectId = searchParams.get('projectId') ?? undefined;

  // ----- reference data: accessible projects (selector candidates only) -----
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsStatus, setProjectsStatus] = useState<ProjectsStatus>('loading');

  useEffect(() => {
    let cancelled = false;

    fetchProjects()
      .then((list) => {
        if (cancelled) return;
        setProjects(list);
        setProjectsStatus('ready');
      })
      .catch(() => {
        // Selector degrades to "All projects"; stats are permission-scoped
        // server-side and keep working.
        if (!cancelled) setProjectsStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // A scoped projectId missing from the accessible list means lost access or
  // a deleted project — only decidable once the list loaded successfully.
  const scopeUnavailable =
    Boolean(projectId) && projectsStatus === 'ready' && !projects.some((p) => p.id === projectId);

  // ----- stats -----
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (scopeUnavailable) return; // the unavailable state replaces the stats

    let cancelled = false;

    setStatus('loading');
    setStats(null); // never show stats from the previous scope

    fetchDashboardStats(projectId)
      .then((data) => {
        if (cancelled) return;
        setStats(data);
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, scopeUnavailable, attempt]);

  // ----- scope selection -----
  const selectProject = useCallback(
    (next: string) => {
      const query = next ? `?projectId=${encodeURIComponent(next)}` : '';
      router.replace(`${pathname}${query}`, { scroll: false });
    },
    [router, pathname]
  );

  const listHref = useCallback(
    (state?: 'OPEN' | 'CLOSED') => {
      const params = new URLSearchParams();
      if (state) params.set('state', state);
      if (projectId) params.set('projectId', projectId);
      const query = params.toString();
      return query ? `/issues?${query}` : '/issues';
    },
    [projectId]
  );

  const scopeName = projectId
    ? (projects.find((p) => p.id === projectId)?.name ?? projectId)
    : 'All projects';

  if (scopeUnavailable) {
    return (
      <div>
        <h1 className="mb-6 text-xl font-semibold text-gray-900">Dashboard</h1>
        <ErrorState
          title="Project not found"
          description="You may not have access to this project, or it no longer exists."
          retryLabel="View all projects"
          onRetry={() => selectProject('')}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Dashboard</h1>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          Project
          <select
            value={projectId ?? ''}
            onChange={(e) => selectProject(e.target.value)}
            className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
            data-testid="dashboard-project"
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.key} — {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="mb-6 text-sm text-gray-500" data-testid="dashboard-scope">
        Showing stats for{' '}
        <span className="font-medium text-gray-700" data-testid="dashboard-scope-name">
          {scopeName}
        </span>
      </p>

      {status === 'loading' && <LoadingState label="Loading dashboard…" />}

      {status === 'error' && (
        <ErrorState
          title="Failed to load dashboard"
          description="Something went wrong while loading the stats. Please try again."
          onRetry={reload}
        />
      )}

      {status === 'ready' && stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Total Issues"
              value={stats.total}
              href={listHref()}
              testId="stat-total"
            />
            <StatCard
              label="Open Issues"
              value={stats.openCount}
              href={listHref('OPEN')}
              testId="stat-open"
            />
            <StatCard
              label="Closed Issues"
              value={stats.closedCount}
              href={listHref('CLOSED')}
              testId="stat-closed"
            />
          </div>

          <div className="mt-6">
            <CloseReasonBreakdown stats={stats.closeReasonStats} />
          </div>

          {stats.total === 0 && (
            <EmptyState
              title="No issues yet"
              description="Issues from projects you can access will show up here."
            />
          )}
        </>
      )}
    </div>
  );
}
