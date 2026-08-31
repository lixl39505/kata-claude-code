'use client';

/**
 * Admin user management: list users with their system role, change roles,
 * create users, soft-delete users and reset passwords (ADMIN only — the
 * backend re-checks; the page itself only renders management controls for
 * admins).
 *
 * Destructive actions go through the shared ConfirmDialog and surface
 * backend errors inline (e.g. deleting the system admin or the last admin
 * is rejected with FORBIDDEN / VALIDATION_ERROR). The bootstrap admin row
 * carries a "System Admin" marker and cannot be deleted or demoted.
 */

import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import {
  fetchUsers,
  updateUserRole,
  createUser,
  deleteUser,
  resetUserPassword,
} from '@/lib/api/users';
import type { UserSummary } from '@/lib/api/users';
import type { UserRole } from '@/lib/api/auth';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useFeedback } from '@/components/ui/feedback';
import {
  FormActions,
  FormError,
  FormField,
  FormSelect,
} from '@/components/ui/form';
import { friendlyApiError } from '@/lib/ui/errors';
import { ROLE_LABELS, isAdmin } from '@/lib/ui/permissions';
import { formatTime } from '@/lib/ui/format';

type LoadStatus = 'loading' | 'ready' | 'error';

const DEFAULT_ERROR = 'The operation failed. Please try again.';

// Backend protection messages (last admin, self-delete, …) are user-facing
// and shown verbatim
const ERROR_OVERRIDES = {
  VALIDATION_ERROR: (error: { message: string }) => error.message,
  FORBIDDEN: (error: { message: string }) => error.message,
  NOT_FOUND: 'This user no longer exists.',
} as const;

const ROLE_OPTIONS: UserRole[] = ['ADMIN', 'MEMBER', 'VIEWER'];

export function UserAdmin() {
  const { user } = useAuth();
  const { showToast } = useFeedback();
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  // ----- role change (existing) -----
  const [pendingRole, setPendingRole] = useState<{
    user: UserSummary;
    role: UserRole;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // ----- create user -----
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('MEMBER');
  const [newPassword, setNewPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // ----- delete user -----
  const [pendingDelete, setPendingDelete] = useState<UserSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // ----- reset password -----
  const [pendingReset, setPendingReset] = useState<UserSummary | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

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
      setSaveError(friendlyApiError(error, DEFAULT_ERROR, ERROR_OVERRIDES));
    } finally {
      setSaving(false);
    }
  }

  function requestRoleChange(target: UserSummary, role: UserRole) {
    if (role === target.role) return;
    setSaveError(null);
    setPendingRole({ user: target, role });
  }

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;

    setCreating(true);
    setCreateError(null);

    try {
      await createUser({
        name: newName,
        email: newEmail,
        role: newRole,
        password: newPassword,
      });
      setNewName('');
      setNewEmail('');
      setNewRole('MEMBER');
      setNewPassword('');
      setShowCreate(false);
      showToast('User created.');
      reload();
    } catch (error) {
      setCreateError(friendlyApiError(error, DEFAULT_ERROR, ERROR_OVERRIDES));
    } finally {
      setCreating(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete || deleting) return;

    setDeleting(true);
    setDeleteError(null);

    try {
      await deleteUser(pendingDelete.id);
      setPendingDelete(null);
      showToast('User deleted.');
      reload();
    } catch (error) {
      setDeleteError(friendlyApiError(error, DEFAULT_ERROR, ERROR_OVERRIDES));
    } finally {
      setDeleting(false);
    }
  }

  async function handleConfirmReset() {
    if (!pendingReset || resetting) return;

    if (resetPassword.length < 8) {
      setResetError('Password must be at least 8 characters');
      return;
    }

    setResetting(true);
    setResetError(null);

    try {
      await resetUserPassword(pendingReset.id, resetPassword);
      setPendingReset(null);
      setResetPassword('');
      showToast('Password reset.');
    } catch (error) {
      setResetError(friendlyApiError(error, DEFAULT_ERROR, ERROR_OVERRIDES));
    } finally {
      setResetting(false);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Users</h1>
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-500" data-testid="users-total">
            {status === 'ready' ? `${users.length} user(s)` : ''}
          </span>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setShowCreate((v) => !v);
              }}
              className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
              data-testid="toggle-create-user"
            >
              {showCreate ? 'Close' : 'New user'}
            </button>
          )}
        </div>
      </div>

      {canManage && showCreate && (
        <form
          onSubmit={handleCreateUser}
          className="mb-6 space-y-4 rounded-lg border border-gray-200 bg-white p-6"
          data-testid="create-user-form"
          noValidate
        >
          <h2 className="text-base font-semibold text-gray-900">Create user</h2>
          <FormField
            id="new-user-name"
            label="Name"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            disabled={creating}
          />
          <FormField
            id="new-user-email"
            label="Email"
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            disabled={creating}
          />
          <FormSelect
            id="new-user-role"
            label="Role"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as UserRole)}
            disabled={creating}
          >
            {ROLE_OPTIONS.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </FormSelect>
          <FormField
            id="new-user-password"
            label="Initial password"
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={creating}
            error={
              newPassword.length > 0 && newPassword.length < 8
                ? 'Password must be at least 8 characters'
                : undefined
            }
            autoComplete="new-password"
          />
          <FormError error={createError} testId="create-user-error" />
          <FormActions>
            <button
              type="submit"
              disabled={creating || !newName || !newEmail || newPassword.length < 8}
              className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
              data-testid="submit-create-user"
            >
              {creating ? 'Creating…' : 'Create user'}
            </button>
          </FormActions>
        </form>
      )}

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
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-gray-900">
                    <span className="truncate">{item.name}</span>
                    {isSelf && (
                      <span className="text-xs font-normal text-gray-400">(you)</span>
                    )}
                    {item.isSystemAdmin && (
                      <span
                        className="rounded bg-gray-900 px-1.5 py-0.5 text-xs font-medium text-gray-100"
                        data-testid={`system-admin-${item.id}`}
                      >
                        System Admin
                      </span>
                    )}
                  </p>
                  <p className="truncate text-sm text-gray-500">{item.email}</p>
                  <p className="text-xs text-gray-400">
                    Created {formatTime(item.createdAt)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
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
                  {canManage && (
                    <>
                      <select
                        value={item.role}
                        onChange={(e) => requestRoleChange(item, e.target.value as UserRole)}
                        disabled={saving || deleting || resetting}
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
                      {!isSelf && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setResetError(null);
                              setResetPassword('');
                              setPendingReset(item);
                            }}
                            disabled={deleting || resetting || saving}
                            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                            data-testid={`reset-password-${item.id}`}
                          >
                            Reset password
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setPendingDelete(item);
                            }}
                            disabled={deleting || resetting || saving}
                            className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                            data-testid={`delete-user-${item.id}`}
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!canManage && status === 'ready' && (
        <div className="mt-4">
          <FormError
            error="User management is available to admins only."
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

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Delete ${pendingDelete?.name ?? ''}?`}
        description={
          pendingDelete ? (
            <>
              The account will be removed and its project memberships,
              notifications and saved views deleted. Assigned issues become
              unassigned. Created issues, comments and audit history are kept.
            </>
          ) : undefined
        }
        confirmLabel="Delete user"
        danger
        busy={deleting}
        error={deleteError}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
        onCancel={() => {
          if (deleting) return;
          setPendingDelete(null);
          setDeleteError(null);
        }}
      />

      <ConfirmDialog
        open={pendingReset !== null}
        title={`Reset password for ${pendingReset?.name ?? ''}?`}
        description={
          <span className="block">
            <span className="mb-2 block">
              Set a new password for this account. It takes effect immediately.
            </span>
            <input
              type="password"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              disabled={resetting}
              autoFocus
              aria-label="New password"
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
              data-testid="reset-password-input"
            />
          </span>
        }
        confirmLabel="Reset password"
        busy={resetting}
        error={resetError}
        onConfirm={() => {
          void handleConfirmReset();
        }}
        onCancel={() => {
          if (resetting) return;
          setPendingReset(null);
          setResetPassword('');
          setResetError(null);
        }}
      />
    </div>
  );
}
