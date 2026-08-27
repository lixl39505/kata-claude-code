'use client';

/**
 * Batch action bar for the issue list.
 *
 * Close always applies closeReason COMPLETED — the backend batch endpoint
 * does not accept a close reason. Assignee candidates are only offered when
 * every selected issue belongs to the same project (the backend requires the
 * assignee to be a member of all affected projects). Every action goes
 * through the shared ConfirmDialog.
 */

import { useState } from 'react';
import { batchUpdateIssues } from '@/lib/api/issues';
import type { IssueState } from '@/lib/api/issues';
import type { ProjectMember } from '@/lib/api/projects';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useFeedback } from '@/components/ui/feedback';
import { friendlyApiError } from '@/lib/ui/errors';

const DEFAULT_ERROR = 'The batch update failed. Nothing was changed.';

const FORBIDDEN_HINT =
  'The batch update was rejected. Check that you can access every selected issue and that the assignee is a member of all affected projects.';

type PendingAction =
  | { kind: 'close' }
  | { kind: 'reopen' }
  | { kind: 'assign'; assigneeId: string; assigneeName: string };

export function IssueBatchBar({
  selectedIds,
  selectedCount,
  singleProjectId,
  members,
  onDone,
}: {
  selectedIds: string[];
  selectedCount: number;
  /** Project of every selected issue, or null when the selection spans projects */
  singleProjectId: string | null;
  /** Member candidates of that project (empty when unknown yet) */
  members: ProjectMember[];
  onDone: () => Promise<void> | void;
}) {
  const { showToast } = useFeedback();
  const [assigneeId, setAssigneeId] = useState('');
  const [running, setRunning] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (selectedCount === 0) {
    return null;
  }

  async function runConfirmed(action: PendingAction) {
    if (running) return;

    const update =
      action.kind === 'close'
        ? { state: 'CLOSED' as IssueState }
        : action.kind === 'reopen'
          ? { state: 'OPEN' as IssueState }
          : { assigneeId: action.assigneeId };

    setRunning(true);
    setActionError(null);

    try {
      await batchUpdateIssues({ issueIds: selectedIds, ...update });
      setAssigneeId('');
      setPending(null);
      showToast(`Updated ${selectedCount} issue(s).`);
      await onDone();
    } catch (error) {
      // Keep the dialog open with the failure — never imply success.
      setActionError(friendlyApiError(error, DEFAULT_ERROR, { FORBIDDEN: FORBIDDEN_HINT }));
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
          setActionError(null);
          setPending({ kind: 'close' });
        }}
        className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
        data-testid="batch-close"
      >
        {running && pending?.kind === 'close' ? 'Closing…' : 'Close (as completed)'}
      </button>

      <button
        type="button"
        disabled={running}
        onClick={() => {
          setActionError(null);
          setPending({ kind: 'reopen' });
        }}
        className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
        data-testid="batch-reopen"
      >
        {running && pending?.kind === 'reopen' ? 'Reopening…' : 'Reopen'}
      </button>

      {singleProjectId ? (
        <span className="flex flex-wrap items-center gap-2">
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
              setActionError(null);
              setPending({
                kind: 'assign',
                assigneeId,
                assigneeName:
                  members.find((m) => m.userId === assigneeId)?.displayName ?? assigneeId,
              });
            }}
            className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
            data-testid="batch-assign-apply"
          >
            {running && pending?.kind === 'assign' ? 'Assigning…' : 'Assign'}
          </button>
        </span>
      ) : (
        <span className="text-xs text-gray-500" data-testid="batch-cross-project-hint">
          Assignee changes require a single project
        </span>
      )}

      <ConfirmDialog
        open={pending !== null}
        title={dialogTitle(pending, selectedCount)}
        description={dialogDescription(pending)}
        confirmLabel={dialogConfirmLabel(pending)}
        danger={pending?.kind === 'close'}
        busy={running}
        error={actionError}
        onCancel={() => {
          if (running) return;
          setPending(null);
          setActionError(null);
        }}
        onConfirm={() => {
          if (!pending) return;
          void runConfirmed(pending);
        }}
      />
    </div>
  );
}

function dialogTitle(action: PendingAction | null, selectedCount: number): string {
  switch (action?.kind) {
    case 'close':
      return `Close ${selectedCount} issue(s) as completed?`;
    case 'reopen':
      return `Reopen ${selectedCount} issue(s)?`;
    case 'assign':
      return `Assign ${selectedCount} issue(s) to ${action.assigneeName}?`;
    default:
      return '';
  }
}

function dialogDescription(action: PendingAction | null): string {
  switch (action?.kind) {
    case 'close':
      return 'Batch closing always uses the reason "completed".';
    case 'reopen':
      return 'These issues will go back to the open state.';
    case 'assign':
      return 'The assignee must be a member of every affected project.';
    default:
      return '';
  }
}

function dialogConfirmLabel(action: PendingAction | null): string {
  switch (action?.kind) {
    case 'close':
      return 'Close';
    case 'reopen':
      return 'Reopen';
    case 'assign':
      return 'Assign';
    default:
      return 'Confirm';
  }
}
