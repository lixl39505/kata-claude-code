'use client';

/**
 * Project detail page body.
 * Shows project info, read-only member list, an entry to the project's issues,
 * and an archive action for project owners.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth/AuthProvider';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { archiveProject, fetchProject, fetchProjectMembers } from '@/lib/api/projects';
import type { Project, ProjectMember } from '@/lib/api/projects';
import { ApiClientError } from '@/lib/api/client';

type LoadStatus = 'loading' | 'ready' | 'error' | 'no-access' | 'not-found';

interface DetailData {
  project: Project;
  members: ProjectMember[];
}

const ARCHIVE_CONFIRM = 'Archive this project? Archived projects are marked read-only.';

export function ProjectDetail({ projectId }: { projectId: string }) {
  const { user } = useAuth();
  const [data, setData] = useState<DetailData | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    setStatus('loading');
    setData(null);

    Promise.all([fetchProject(projectId), fetchProjectMembers(projectId)])
      .then(([project, membersResult]) => {
        if (cancelled) return;
        setData({ project, members: membersResult.items });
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
  }, [projectId, attempt]);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  const isOwner = useMemo(
    () => data?.members.some((m) => m.userId === user?.id && m.role === 'OWNER') ?? false,
    [data, user]
  );

  async function handleArchive() {
    if (!data || archiving) return;
    if (!window.confirm(ARCHIVE_CONFIRM)) return;

    setArchiving(true);
    setArchiveError(null);

    try {
      await archiveProject(projectId);
      setData((prev) =>
        prev ? { ...prev, project: { ...prev.project, archived: true } } : prev
      );
    } catch {
      setArchiveError('Failed to archive the project. Please try again.');
    } finally {
      setArchiving(false);
    }
  }

  if (status === 'loading') {
    return <LoadingState label="Loading project…" />;
  }

  if (status === 'no-access') {
    return (
      <ErrorState
        title="No access"
        description="You do not have access to this project."
      />
    );
  }

  if (status === 'not-found') {
    return (
      <ErrorState title="Project not found" description="This project does not exist." />
    );
  }

  if (status === 'error' || !data) {
    return (
      <ErrorState
        title="Failed to load project"
        description="Something went wrong while loading the project. Please try again."
        onRetry={retry}
      />
    );
  }

  const { project, members } = data;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-gray-900">{project.name}</h1>
            <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs text-gray-600">
              {project.key}
            </span>
            {project.archived && (
              <span
                className="rounded bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700"
                data-testid="archived-badge"
              >
                Archived
              </span>
            )}
          </div>
          {project.description && (
            <p className="mt-1 max-w-2xl text-sm text-gray-500">{project.description}</p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <Link
            href={`/issues?projectId=${project.id}`}
            className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            data-testid="view-issues-link"
          >
            View Issues
          </Link>
          {isOwner && !project.archived && (
            <button
              type="button"
              onClick={() => {
                void handleArchive();
              }}
              disabled={archiving}
              className="rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
              data-testid="archive-project-button"
            >
              {archiving ? 'Archiving…' : 'Archive'}
            </button>
          )}
        </div>
      </div>

      {archiveError && (
        <p className="mb-4 text-sm text-red-600" role="alert" data-testid="archive-error">
          {archiveError}
        </p>
      )}

      <section
        className={`rounded-lg border bg-white p-6 ${
          project.archived ? 'border-orange-200 opacity-70' : 'border-gray-200'
        }`}
        data-testid="project-info"
      >
        <h2 className="mb-4 text-base font-semibold text-gray-900">Members</h2>
        {members.length === 0 ? (
          <p className="text-sm text-gray-500">No members.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {members.map((member) => (
              <li
                key={member.id}
                className="flex items-center justify-between py-3"
                data-testid={`project-member-${member.userId}`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-900">
                    {member.displayName}
                  </p>
                  <p className="truncate text-sm text-gray-500">{member.email}</p>
                </div>
                <span
                  className={`ml-4 rounded px-2 py-0.5 text-xs font-medium ${
                    member.role === 'OWNER'
                      ? 'bg-gray-900 text-white'
                      : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {member.role}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
