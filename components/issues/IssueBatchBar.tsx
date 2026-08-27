'use client';

/**
 * Batch action bar for the issue list.
 *
 * Close always applies closeReason COMPLETED — the backend batch endpoint
 * does not accept a close reason. Assignee candidates are only offered when
 * every selected issue belongs to the same project (the backend requires the
 * assignee to be a member of all affected projects).
 */

import { useState } from 'react';
import { batchUpdateIssues } from '@/lib/api/issues';
import type { IssueState } from '@/lib/api/issues';
import type { ProjectMember } from '@/lib/api/projects';
import { ApiClientError } from '@/lib/api/client';

export function IssueBatchBar({
  selectedIds,
  selectedCount,
  singleProjectId,
  members,
  onDone,
  onError,
}: {
  selectedIds: string[];
  selectedCount: number;
  /** Project of every selected issue, or null when the selection spans projects */
  singleProjectId: string | null;
  /** Member candidates of that project (empty when unknown yet) */
  members: ProjectMember[];
  onDone: () => Promise<void> | void;
  onError: (message: string) => void;
}) {
  const [assigneeId, setAssigneeId] = useState('');
  const [running, setRunning] = useState(false);

  if (selectedCount === 0) {
    return null;
  }

  async function run(
    update: { state: IssueState } | { assigneeId: string | null },
    confirmMessage: string
  ) {
    if (running) return;
    if (!window.confirm(confirmMessage)) return;

    setRunning(true);
    try {
      await batchUpdateIssues({ issueIds: selectedIds, ...update });
      setAssigneeId('');
      await onDone();
    } catch (error) {
      if (error instanceof ApiClientError && error.code === 'FORBIDDEN') {
        onError(
          'The batch update was rejected. Check that you can access every selected issue and that the assignee is a member of all affected projects.'
        );
      } else {
        onError('The batch update failed. Nothing was changed.');
      }
    } finally {
      setRunning(false);
    }
  }

  return (
    <div
      className="mb-3 flex flex-wrap items-center gap-3 rounded-md border border-gray-300 bg-gray-50 px-4 py-2.5"
      data-testid="issue-batch-bar"
    >
      <span className="text-sm font-medium text-gray-700" data-testid="batch-selected-count">
        {selectedCount} selected
      </span>

      <button
        type="button"
        disabled={running}
        onClick={() => {
          void run(
            { state: 'CLOSED' },
            `Close ${selectedCount} issue(s) as completed?`
          );
        }}
        className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
        data-testid="batch-close"
      >
        Close (as completed)
      </button>

      <button
        type="button"
        disabled={running}
        onClick={() => {
          void run({ state: 'OPEN' }, `Reopen ${selectedCount} issue(s)?`);
        }}
        className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
        data-testid="batch-reopen"
      >
        Reopen
      </button>

      {singleProjectId ? (
        <span className="flex items-center gap-2">
          <select
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            disabled={running}
            aria-label="Batch assignee"
            className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
            data-testid="batch-assignee-select"
          >
            <option value="">Assign to…</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.displayName}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={running || !assigneeId}
            onClick={() => {
              void run(
                { assigneeId },
                `Assign ${selectedCount} issue(s) to ${
                  members.find((m) => m.userId === assigneeId)?.displayName ?? assigneeId
                }?`
              );
            }}
            className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
            data-testid="batch-assign-apply"
          >
            Assign
          </button>
        </span>
      ) : (
        <span className="text-xs text-gray-500" data-testid="batch-cross-project-hint">
          Assignee changes require a single project
        </span>
      )}
    </div>
  );
}
