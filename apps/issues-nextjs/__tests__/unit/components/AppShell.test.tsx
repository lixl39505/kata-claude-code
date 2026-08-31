/**
 * Tests for the application shell (components/layout/AppShell.tsx).
 */

import { render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { AppShell } from '@/components/layout/AppShell';
import {
  installFetchMock,
  jsonResponse,
  fakeCurrentUser,
} from '@/__tests__/unit/helpers/fetch-mocks';

jest.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ replace: jest.fn() }),
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

function renderShell() {
  return render(
    <AuthProvider>
      <AppShell>
        <div data-testid="page-content">page body</div>
      </AppShell>
    </AuthProvider>
  );
}

describe('AppShell', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
    // Default: authenticated user, no unread notifications.
    fetchMock.mockImplementation((_path: string) =>
      Promise.resolve(jsonResponse(fakeCurrentUser))
    );
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  function mockUnreadCount(count: number) {
    fetchMock.mockImplementation((path: string) =>
      path === '/api/notifications/unread-count'
        ? Promise.resolve(jsonResponse({ count }))
        : Promise.resolve(jsonResponse(fakeCurrentUser))
    );
  }

  it('renders the shell with the current user info from the Auth API', async () => {
    renderShell();

    await waitFor(() => {
      expect(screen.getByTestId('current-user-name')).toHaveTextContent('Alice');
    });
    expect(screen.getByTestId('current-user-email')).toHaveTextContent('alice@example.com');
    // The system role is part of the unified User model and shown in the shell
    expect(screen.getByTestId('current-user-role')).toHaveTextContent('Member');
    expect(screen.getByTestId('page-content')).toBeInTheDocument();
  });

  it('provides clickable navigation entries for all sections', async () => {
    renderShell();

    await screen.findByTestId('current-user-name');

    const hrefs = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));

    expect(hrefs).toEqual(
      expect.arrayContaining(['/projects', '/issues', '/notifications', '/dashboard'])
    );
  });

  it('shows the unread notification count in the navigation', async () => {
    mockUnreadCount(3);
    renderShell();

    expect(await screen.findByTestId('unread-count-badge')).toHaveTextContent('3');
  });

  it('calls the logout API when Sign out is clicked and clears the user', async () => {
    fetchMock.mockImplementation((path: string) =>
      path === '/api/auth/logout'
        ? Promise.resolve(jsonResponse({ success: true }))
        : Promise.resolve(jsonResponse(fakeCurrentUser))
    );

    renderShell();
    await screen.findByTestId('current-user-name');

    screen.getByRole('button', { name: 'Sign out' }).click();

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.anything())
    );
    await waitFor(() => {
      expect(screen.getByTestId('current-user-name')).toHaveTextContent('');
    });
  });

  it('does not expose sensitive fields anywhere in the rendered output', async () => {
    renderShell();

    await screen.findByTestId('current-user-name');
    const html = document.body.innerHTML;

    expect(html).not.toContain('passwordHash');
    expect(html).not.toContain('password_hash');
    expect(html).not.toContain('token');
    expect(html).not.toContain('sessionId');
  });

  it('does not render a hardcoded/fake user when the API returns another user', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        jsonResponse({ ...fakeCurrentUser, name: 'Bob', email: 'bob@example.com' })
      )
    );

    renderShell();

    expect(await screen.findByTestId('current-user-name')).toHaveTextContent('Bob');
    expect(screen.getByTestId('current-user-email')).toHaveTextContent('bob@example.com');
    expect(screen.queryByText('Alice')).not.toBeInTheDocument();
  });
});
