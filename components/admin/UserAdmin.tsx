'use client';

/**
 * Minimal admin user management: list users with their system role and change
 * a user's role (ADMIN only — the backend re-checks; the page itself only
 * renders management controls for admins).
 *
 * Role changes go through the shared ConfirmDialog and surface backend errors
 * inline (e.g. demoting the last admin is rejected with VALIDATION_ERROR).
 */

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { fetchUsers, updateUserRole } from '@/lib/api/users';
import type { UserSummary } from '@/lib/api/users';
import type { UserRole } from '@/lib/api/auth';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useFeedback } from '@/components/ui/feedback';
import { FormError } from '@/components/ui/form';
import { friendlyApiError } from '@/lib/ui/errors';
import { ROLE_LABELS, isAdmin } from '@/lib/ui/permissions';

type LoadStatus = 'loading' | 'ready' | 'error';

const DEFAULT_ERROR = 'Failed to update the role. Please try again.';

const ROLE_ERROR_OVERRIDES = {
  VALIDATION_ERROR: (error: { message: string }) => error.message,
  FORBIDDEN: 'Only admins can change user roles.',
  NOT_FOUND: 'This user no longer exists.',
} as const;

const ROLE_OPTIONS: UserRole[] = ['ADMIN', 'MEMBER', 'VIEWER'];

export function UserAdmin() {
  const { user } = useAuth();
  const { showToast } = useFeedback();
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  const [pendingRole, setPendingRole] = useState<{
    user: UserSummary;
    role: UserRole;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    setStatus('loading');

    fetchUsers()
      .then((result) => {
        if (cancelled) return;
        setUsers(result.items);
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

  const canManage = isAdmin(user);

  async function handleConfirmRoleChange() {
    if (!pendingRole || saving) return;

    setSaving(true);
    setSaveError(null);

    try {
      await updateUserRole(pendingRole.user.id, pendingRole.role);
      setPendingRole(null);
      showToast('Role updated.');
      reload();
    } catch (error) {
      // Keep the dialog open with the failure — never imply success.
      setSaveError(friendlyApiError(error, DEFAULT_ERROR, ROLE_ERROR_OVERRIDES));
    } finally {
      setSaving(false);
    }
  }

  function requestRoleChange(target: UserSummary, role: UserRole) {
    if (role === target.role) return;
    setSaveError(null);
    setPendingRole({ user: target, role });
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Users</h1>
        <span className="text-sm text-gray-500" data-testid="users-total">
          {status === 'ready' ? `${users.length} user(s)` : ''}
        </span>
      </div>

      {status === 'loading' && <LoadingState label="Loading users…" />}

      {status === 'error' && (
        <ErrorState
          title="Failed to load users"
          description="Something went wrong while loading users. Please try again."
          onRetry={reload}
        />
      )}

      {status === 'ready' && users.length === 0 && (
        <EmptyState
          title="No users"
          description="No registered users were found."
          variant="page"
        />
      )}

      {status === 'ready' && users.length > 0 && (
        <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
          {users.map((item) => {
            const isSelf = item.id === user?.id;
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-4"
                data-testid={`user-row-${item.id}`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-900">
                    {item.name}
                    {isSelf && (
                      <span className="ml-2 text-xs font-normal text-gray-400">(you)</span>
                    )}
                  </p>
                  <p className="truncate text-sm text-gray-500">{item.email}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-medium ${
                      item.role === 'ADMIN'
                        ? 'bg-gray-900 text-white'
                        : 'bg-gray-100 text-gray-700'
                    }`}
                    data-testid={`user-role-${item.id}`}
                  >
                    {ROLE_LABELS[item.role]}
                  </span>
                  {canManage ? (
                    <select
                      value={item.role}
                      onChange={(e) => requestRoleChange(item, e.target.value as UserRole)}
                      disabled={saving}
                      aria-label={`Role for ${item.name}`}
                      className="rounded-md border border-gray-300 px-2 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                      data-testid={`role-select-${item.id}`}
                    >
                      {ROLE_OPTIONS.map((role) => (
                        <option key={role} value={role}>
                          {ROLE_LABELS[role]}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!canManage && status === 'ready' && (
        <div className="mt-4">
          <FormError
            error="Role management is available to admins only."
            testId="role-management-readonly"
          />
        </div>
      )}

      <ConfirmDialog
        open={pendingRole !== null}
        title="Change this user's role?"
        description={
          pendingRole ? (
            <>
              <span className="font-medium">{pendingRole.user.name}</span> will change
              from {ROLE_LABELS[pendingRole.user.role]} to{' '}
              {ROLE_LABELS[pendingRole.role]}.
            </>
          ) : undefined
        }
        confirmLabel="Change role"
        busy={saving}
        error={saveError}
        onConfirm={() => {
          void handleConfirmRoleChange();
        }}
        onCancel={() => {
          if (saving) return;
          setPendingRole(null);
          setSaveError(null);
        }}
      />
    </div>
  );
}
