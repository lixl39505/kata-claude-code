'use client';

/**
 * Project list page body.
 * Shows the projects accessible to the current user with loading / empty / error states.
 * Data comes exclusively from the Project API client.
 */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth/AuthProvider';
import { fetchProjects } from '@/lib/api/projects';
import type { Project } from '@/lib/api/projects';
import { isAdmin } from '@/lib/ui/permissions';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';

type LoadStatus = 'loading' | 'ready' | 'error';

export function ProjectList() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  const canCreate = isAdmin(user);

  useEffect(() => {
    let cancelled = false;

    setStatus('loading');

    fetchProjects()
      .then((items) => {
        if (cancelled) return;
        setProjects(items);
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

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Projects</h1>
        {canCreate && (
          <Link
            href="/projects/new"
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
            data-testid="create-project-link"
          >
            New Project
          </Link>
        )}
      </div>

      {status === 'loading' && <LoadingState label="Loading projects…" />}

      {status === 'error' && (
        <ErrorState
          title="Failed to load projects"
          description="Something went wrong while loading your projects. Please try again."
          onRetry={retry}
        />
      )}

      {status === 'ready' && projects.length === 0 && (
        <EmptyState
          title="No projects yet"
          description={
            canCreate
              ? 'Create your first project to start tracking issues.'
              : 'No projects are shared with you yet. Ask an admin to add you to a project.'
          }
          action={
            canCreate ? (
              <Link
                href="/projects/new"
                className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
                data-testid="empty-create-project-link"
              >
                New Project
              </Link>
            ) : undefined
          }
        />
      )}

      {status === 'ready' && projects.length > 0 && (
        <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/projects/${project.id}`}
                data-testid={`project-list-item-${project.id}`}
                className="flex items-center gap-4 px-4 py-4 hover:bg-gray-50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-gray-900">
                      {project.name}
                    </span>
                    <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs text-gray-600">
                      {project.key}
                    </span>
                    {project.archived && (
                      <span
                        className="rounded bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700"
                        data-testid={`archived-badge-${project.id}`}
                      >
                        Archived
                      </span>
                    )}
                  </div>
                  {project.description && (
                    <p className="mt-1 truncate text-sm text-gray-500">
                      {project.description}
                    </p>
                  )}
                </div>
                <span aria-hidden="true" className="text-gray-400">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
