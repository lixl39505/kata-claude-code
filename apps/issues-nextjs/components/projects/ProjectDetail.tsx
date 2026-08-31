'use client';

/**
 * Project detail page body.
 * Shows project info, the member list, an entry to the project's issues,
 * and an archive action for admins.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth/AuthProvider';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useFeedback } from '@/components/ui/feedback';
import { ProjectMembers } from '@/components/projects/ProjectMembers';
import { archiveProject, fetchProject, fetchProjectMembers } from '@/lib/api/projects';
import type { Project, ProjectMember } from '@/lib/api/projects';
import { ApiClientError } from '@/lib/api/client';
import { friendlyApiError } from '@/lib/ui/errors';
import { isAdmin } from '@/lib/ui/permissions';

type LoadStatus = 'loading' | 'ready' | 'error' | 'no-access' | 'not-found';

interface DetailData {
  project: Project;
  members: ProjectMember[];
}

const ARCHIVE_ERROR = 'Failed to archive the project. Please try again.';

export function ProjectDetail({ projectId }: { projectId: string }) {
  const { user } = useAuth();
  const { showToast } = useFeedback();
  const [data, setData] = useState<DetailData | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const [archiving, setArchiving] = useState(false);
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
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

  /** Re-fetch the member list after add / remove mutations. */
  const refreshMembers = useCallback(async () => {
    if (!projectId) return;
    try {
      const membersResult = await fetchProjectMembers(projectId);
      setData((prev) => (prev ? { ...prev, members: membersResult.items } : prev));
    } catch {
      // Keep the current list; the next full page load will re-sync.
    }
  }, [projectId]);

  // Archive and member management are admin-only capabilities
  const canManage = useMemo(() => isAdmin(user), [user]);

  async function handleArchive() {
    if (!data || archiving) return;

    setArchiving(true);
    setArchiveError(null);

    try {
      await archiveProject(projectId);
      setData((prev) =>
        prev ? { ...prev, project: { ...prev.project, archived: true } } : prev
      );
      setShowArchiveConfirm(false);
      showToast('Project archived.');
    } catch (error) {
      // Keep the dialog open with the failure — never imply success.
      setArchiveError(friendlyApiError(error, ARCHIVE_ERROR));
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
            href={`/projects/${project.id}/issues`}
            className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            data-testid="view-issues-link"
          >
            View Issues
          </Link>
          {canManage && !project.archived && (
            <button
              type="button"
              onClick={() => {
                setArchiveError(null);
                setShowArchiveConfirm(true);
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

      <ProjectMembers
        projectId={project.id}
        members={members}
        canManage={canManage}
        onRefresh={refreshMembers}
      />

      <ConfirmDialog
        open={showArchiveConfirm}
        title="Archive this project?"
        description={
          <>
            <span className="font-medium">{project.name}</span> will be marked
            read-only. This cannot be undone from the UI.
          </>
        }
        confirmLabel="Archive"
        danger
        busy={archiving}
        error={archiveError}
        onConfirm={() => {
          void handleArchive();
        }}
        onCancel={() => {
          if (archiving) return;
          setShowArchiveConfirm(false);
          setArchiveError(null);
        }}
      />
    </div>
  );
}
