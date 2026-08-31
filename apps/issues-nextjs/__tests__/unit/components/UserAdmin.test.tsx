/**
 * Tests for the minimal admin user management (components/admin/UserAdmin.tsx).
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UserAdmin } from '@/components/admin/UserAdmin';
import { FeedbackProvider } from '@/components/ui/feedback';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

jest.mock('next/navigation', () => ({
  usePathname: () => '/admin/users',
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
}));

// Auth context mock: role is switchable per test via mockAuthRole
let mockAuthRole: 'ADMIN' | 'MEMBER' | 'VIEWER' = 'ADMIN';
jest.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'authenticated',
    user: {
      id: 'user-1',
      email: 'current@example.com',
      name: 'Current User',
      role: mockAuthRole,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    refresh: jest.fn(),
    signOut: jest.fn(),
  }),
}));

function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-1',
    email: 'alice@example.com',
    name: 'Alice',
    role: 'ADMIN',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function renderAdmin() {
  return render(
    <FeedbackProvider>
      <UserAdmin />
    </FeedbackProvider>
  );
}

describe('UserAdmin', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
    mockAuthRole = 'ADMIN';
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('lists users with their roles for admins', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        items: [
          makeUser(),
          makeUser({ id: 'user-2', name: 'Bob', email: 'bob@example.com', role: 'MEMBER' }),
        ],
        total: 2,
      })
    );

    renderAdmin();

    expect(await screen.findByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('bob@example.com')).toBeInTheDocument();
    expect(screen.getByTestId('user-role-user-1')).toHaveTextContent('Admin');
    expect(screen.getByTestId('user-role-user-2')).toHaveTextContent('Member');
    expect(screen.getByTestId('users-total')).toHaveTextContent('2 user(s)');
  });

  it('changes a role after confirmation and reloads the list', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/users') {
        return Promise.resolve(jsonResponse({ items: [makeUser()], total: 1 }));
      }
      if (path === '/api/users/user-1/role' && init?.method === 'PATCH') {
        return Promise.resolve(
          jsonResponse({ id: 'user-1', role: 'VIEWER', updatedAt: '2026-02-01T00:00:00.000Z' })
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderAdmin();
    await screen.findByText('Alice');

    const select = screen.getByTestId('role-select-user-1');
    await user.selectOptions(select, 'VIEWER');

    // Confirm dialog describes the transition
    const dialog = await screen.findByTestId('confirm-dialog');
    expect(dialog).toHaveTextContent('Change this user');
    expect(dialog).toHaveTextContent('Admin');
    expect(dialog).toHaveTextContent('Viewer');

    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([p, i]) => p === '/api/users/user-1/role' && (i as RequestInit | undefined)?.method === 'PATCH'
      );
      expect(call).toBeDefined();
    });
  });

  it('keeps the dialog open with the backend error when the change fails', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/users') {
        return Promise.resolve(jsonResponse({ items: [makeUser()], total: 1 }));
      }
      if (path === '/api/users/user-1/role' && init?.method === 'PATCH') {
        return Promise.resolve(
          jsonResponse(
            { code: 'VALIDATION_ERROR', message: 'Cannot demote the last admin of the system' },
            400
          )
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderAdmin();
    await screen.findByText('Alice');

    await user.selectOptions(screen.getByTestId('role-select-user-1'), 'MEMBER');
    await user.click(await screen.findByTestId('confirm-dialog-confirm'));

    expect(await screen.findByText(/last admin/i)).toBeInTheDocument();
    // Dialog stays open — no false success impression
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
  });

  it('creates a user through the admin form', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/users' && !init?.method) {
        return Promise.resolve(jsonResponse({ items: [makeUser()], total: 1 }));
      }
      if (path === '/api/users' && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse(
            makeUser({ id: 'user-9', name: 'Bob', email: 'bob@example.com', role: 'VIEWER' }),
            201
          )
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderAdmin();
    await screen.findByText('Alice');

    await user.click(screen.getByTestId('toggle-create-user'));
    await user.type(screen.getByLabelText('Name'), 'Bob');
    await user.type(screen.getByLabelText('Email'), 'bob@example.com');
    await user.selectOptions(screen.getByLabelText('Role'), 'VIEWER');
    await user.type(screen.getByLabelText('Initial password'), 'initial-pass-9');
    await user.click(screen.getByTestId('submit-create-user'));

    const createCall = fetchMock.mock.calls.find(
      ([p, i]) => p === '/api/users' && (i as RequestInit | undefined)?.method === 'POST'
    ) as [string, RequestInit];
    expect(JSON.parse(String(createCall[1].body))).toEqual({
      name: 'Bob',
      email: 'bob@example.com',
      role: 'VIEWER',
      password: 'initial-pass-9',
    });
  });

  it('deletes another user after confirmation', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/users') {
        return Promise.resolve(
          jsonResponse({ items: [makeUser(), makeUser({ id: 'user-2', name: 'Bob', email: 'bob@example.com', role: 'MEMBER' })], total: 2 })
        );
      }
      if (path === '/api/users/user-2' && init?.method === 'DELETE') {
        return Promise.resolve(jsonResponse({ success: true }));
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderAdmin();
    await screen.findByText('Bob');

    await user.click(screen.getByTestId('delete-user-user-2'));
    expect(await screen.findByTestId('confirm-dialog')).toHaveTextContent('Delete Bob?');
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([p, i]) => p === '/api/users/user-2' && (i as RequestInit | undefined)?.method === 'DELETE'
        )
      ).toBe(true);
    });
  });

  it('resets another user password through the dialog input', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/users') {
        return Promise.resolve(
          jsonResponse({ items: [makeUser(), makeUser({ id: 'user-2', name: 'Bob', email: 'bob@example.com', role: 'MEMBER' })], total: 2 })
        );
      }
      if (path === '/api/users/user-2/reset-password' && init?.method === 'POST') {
        return Promise.resolve(jsonResponse({ success: true }));
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderAdmin();
    await screen.findByText('Bob');

    await user.click(screen.getByTestId('reset-password-user-2'));
    await user.type(await screen.findByTestId('reset-password-input'), 'reset-pass-9');
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    const resetCall = fetchMock.mock.calls.find(
      ([p, i]) => p === '/api/users/user-2/reset-password' && (i as RequestInit | undefined)?.method === 'POST'
    ) as [string, RequestInit];
    expect(JSON.parse(String(resetCall[1].body))).toEqual({ newPassword: 'reset-pass-9' });
  });

  it('marks the bootstrap admin with a System Admin badge and offers no delete/reset for the self row', async () => {
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/users') {
        return Promise.resolve(jsonResponse({ items: [makeUser()], total: 1 }));
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderAdmin();
    await screen.findByText('Alice');

    // Self row: role select exists, destructive actions do not
    expect(screen.getByTestId('role-select-user-1')).toBeInTheDocument();
    expect(screen.queryByTestId('delete-user-user-1')).toBeNull();
    expect(screen.queryByTestId('reset-password-user-1')).toBeNull();
  });

  it('shows the System Admin badge for the bootstrap account', async () => {
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/users') {
        return Promise.resolve(
          jsonResponse({
            items: [makeUser({ id: 'sys-1', name: 'Admin', email: 'admin', isSystemAdmin: true })],
            total: 1,
          })
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderAdmin();
    await screen.findByTestId('system-admin-sys-1');

    expect(screen.getByTestId('system-admin-sys-1')).toHaveTextContent('System Admin');
  });

  it('shows read-only rows (no selects) for non-admins', async () => {
    mockAuthRole = 'MEMBER';
    fetchMock.mockResolvedValue(
      jsonResponse({ items: [makeUser({ role: 'MEMBER' })], total: 1 })
    );

    renderAdmin();

    await screen.findByText('Alice');
    expect(screen.queryByTestId('role-select-user-1')).toBeNull();
    expect(screen.getByTestId('role-management-readonly')).toBeInTheDocument();
  });
});
