'use client';

/**
 * Project members section: read-only list for everyone, management controls
 * (add / remove) for project owners. Errors from the backend (duplicate member,
 * unclosed-issue assignments, last-owner protection) are surfaced explicitly.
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
import { ApiClientError } from '@/lib/api/client';

const DEFAULT_ERROR = 'The operation failed. Please try again.';

function friendlyApiError(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.code === 'CONFLICT') {
      return 'This user is already a member of the project.';
    }
    if (error.code === 'VALIDATION_ERROR') {
      // Backend messages are user-facing (unclosed issues / last owner)
      return error.message;
    }
    if (error.code === 'FORBIDDEN') {
      return 'Only project owners can manage members.';
    }
    if (error.code === 'NOT_FOUND') {
      return 'This user or project no longer exists.';
    }
  }
  return DEFAULT_ERROR;
}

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
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [candidateId, setCandidateId] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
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
      await onRefresh();
    } catch (error) {
      setAddError(friendlyApiError(error));
    } finally {
      setAdding(false);
    }
  }

  async function handleRemove(member: ProjectMember) {
    if (removingUserId) return;

    const confirmed = window.confirm(
      `Remove ${member.displayName} from this project?`
    );
    if (!confirmed) return;

    setRemovingUserId(member.userId);
    setRemoveError(null);

    try {
      await removeProjectMember(projectId, member.userId);
      await onRefresh();
    } catch (error) {
      setRemoveError(friendlyApiError(error));
    } finally {
      setRemovingUserId(null);
    }
  }

  return (
    <section
      className={`rounded-lg border bg-white p-6 ${'border-gray-200'}`}
      data-testid="project-members"
    >
      <div className="mb-4 flex items-center justify-between">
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
          <div className="space-y-1">
            <label
              htmlFor="member-candidate"
              className="block text-sm font-medium text-gray-700"
            >
              User
            </label>
            {candidates.length > 0 ? (
              <select
                id="member-candidate"
                value={candidateId}
                onChange={(e) => setCandidateId(e.target.value)}
                disabled={adding}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                data-testid="member-candidate-select"
              >
                <option value="">Select a user…</option>
                {candidates.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-sm text-gray-500" data-testid="no-candidates">
                No other registered users to add.
              </p>
            )}
          </div>

          {addError && (
            <p className="text-sm text-red-600" role="alert" data-testid="add-member-error">
              {addError}
            </p>
          )}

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

      {removeError && (
        <p className="mb-4 text-sm text-red-600" role="alert" data-testid="remove-member-error">
          {removeError}
        </p>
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
                        void handleRemove(member);
                      }}
                      disabled={removingUserId === member.userId}
                      className="rounded-md border border-red-300 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                      data-testid={`remove-member-${member.userId}`}
                    >
                      {removingUserId === member.userId ? 'Removing…' : 'Remove'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
