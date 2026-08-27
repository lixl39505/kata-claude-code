'use client';

/**
 * Project members section: read-only list for everyone, management controls
 * (add / remove) for project owners. Errors from the backend (duplicate member,
 * unclosed-issue assignments, last-owner protection) are surfaced explicitly.
 * Removal goes through the shared ConfirmDialog.
 */

import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  addProjectMember,
  removeProjectMember,
} from '@/lib/api/projects';
import type { ProjectMember } from '@/lib/api/projects';
import { fetchUsers } from '@/lib/api/users';
import type { UserSummary } from '@/lib/api/users';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useFeedback } from '@/components/ui/feedback';
import { FormError, FormSelect } from '@/components/ui/form';
import { friendlyApiError } from '@/lib/ui/errors';

const DEFAULT_ERROR = 'The operation failed. Please try again.';

// Business-specific copy on top of the shared base mapping. VALIDATION_ERROR
// messages from this endpoint are user-facing (unclosed issues / last owner).
const MEMBER_ERROR_OVERRIDES = {
  CONFLICT: 'This user is already a member of the project.',
  VALIDATION_ERROR: (error: { message: string }) => error.message,
  FORBIDDEN: 'Only project owners can manage members.',
  NOT_FOUND: 'This user or project no longer exists.',
} as const;

function initials(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || '?';
}

export function ProjectMembers({
  projectId,
  members,
  isOwner,
  onRefresh,
}: {
  projectId: string;
  members: ProjectMember[];
  isOwner: boolean;
  onRefresh: () => Promise<void> | void;
}) {
  const { showToast } = useFeedback();
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [candidateId, setCandidateId] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [pendingMember, setPendingMember] = useState<ProjectMember | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const isLastOwner = useMemo(
    () => members.filter((m) => m.role === 'OWNER').length <= 1,
    [members]
  );

  // Candidate users: everyone who is not already a member
  const memberUserIds = useMemo(
    () => new Set(members.map((m) => m.userId)),
    [members]
  );
  const candidates = useMemo(
    () => users.filter((u) => !memberUserIds.has(u.id)),
    [users, memberUserIds]
  );

  useEffect(() => {
    if (!isOwner) return;

    let cancelled = false;
    fetchUsers()
      .then((items) => {
        if (!cancelled) setUsers(Array.isArray(items) ? items : []);
      })
      .catch(() => {
        // The add form stays empty; submitting will surface the API error.
      });
    return () => {
      cancelled = true;
    };
  }, [isOwner]);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding) return;

    if (!candidateId) {
      setAddError('Please select a user.');
      return;
    }

    setAdding(true);
    setAddError(null);

    try {
      await addProjectMember(projectId, { userId: candidateId });
      setCandidateId('');
      setShowAddForm(false);
      showToast('Member added.');
      await onRefresh();
    } catch (error) {
      setAddError(friendlyApiError(error, DEFAULT_ERROR, MEMBER_ERROR_OVERRIDES));
    } finally {
      setAdding(false);
    }
  }

  async function handleRemoveConfirmed() {
    if (!pendingMember || removing) return;

    setRemoving(true);
    setRemoveError(null);

    try {
      await removeProjectMember(projectId, pendingMember.userId);
      setPendingMember(null);
      showToast('Member removed.');
      await onRefresh();
    } catch (error) {
      // Keep the dialog open with the failure — never imply success.
      setRemoveError(friendlyApiError(error, DEFAULT_ERROR, MEMBER_ERROR_OVERRIDES));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <section
      className={`rounded-lg border bg-white p-6 ${'border-gray-200'}`}
      data-testid="project-members"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900">
          Members ({members.length})
        </h2>
        {isOwner && (
          <button
            type="button"
            onClick={() => {
              setShowAddForm((v) => !v);
              setAddError(null);
            }}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            data-testid="add-member-toggle"
          >
            {showAddForm ? 'Cancel' : 'Add member'}
          </button>
        )}
      </div>

      {isOwner && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="mb-4 space-y-3 rounded-md border border-gray-200 bg-gray-50 p-4"
          data-testid="add-member-form"
        >
          {candidates.length > 0 ? (
            <FormSelect
              id="member-candidate"
              label="User"
              required
              value={candidateId}
              onChange={(e) => setCandidateId(e.target.value)}
              disabled={adding}
              data-testid="member-candidate-select"
            >
              <option value="">Select a user…</option>
              {candidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </FormSelect>
          ) : (
            <p className="text-sm text-gray-500" data-testid="no-candidates">
              No other registered users to add.
            </p>
          )}

          <FormError error={addError} testId="add-member-error" />

          <button
            type="submit"
            disabled={adding || candidates.length === 0}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
            data-testid="submit-add-member"
          >
            {adding ? 'Adding…' : 'Add member'}
          </button>
        </form>
      )}

      {members.length === 0 ? (
        <p className="text-sm text-gray-500">No members.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {members.map((member) => {
            const hideRemove =
              !isOwner || (member.role === 'OWNER' && isLastOwner);
            return (
              <li
                key={member.id}
                className="flex items-center justify-between py-3"
                data-testid={`project-member-${member.userId}`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-200 text-sm font-semibold text-gray-600"
                  >
                    {initials(member.displayName)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-900">
                      {member.displayName}
                    </p>
                    <p className="truncate text-sm text-gray-500">{member.email}</p>
                  </div>
                </div>
                <div className="ml-4 flex items-center gap-2">
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-medium ${
                      member.role === 'OWNER'
                        ? 'bg-gray-900 text-white'
                        : 'bg-gray-100 text-gray-700'
                    }`}
                  >
                    {member.role}
                  </span>
                  {!hideRemove && (
                    <button
                      type="button"
                      onClick={() => {
                        setRemoveError(null);
                        setPendingMember(member);
                      }}
                      className="rounded-md border border-red-300 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      data-testid={`remove-member-${member.userId}`}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={pendingMember !== null}
        title="Remove this member?"
        description={
          pendingMember ? (
            <>
              <span className="font-medium">{pendingMember.displayName}</span> will
              lose access to this project.
            </>
          ) : undefined
        }
        confirmLabel="Remove"
        danger
        busy={removing}
        error={removeError}
        onConfirm={() => {
          void handleRemoveConfirmed();
        }}
        onCancel={() => {
          if (removing) return;
          setPendingMember(null);
          setRemoveError(null);
        }}
      />
    </section>
  );
}
