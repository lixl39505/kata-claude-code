/**
 * Tests for the primary navigation (components/layout/MainNav.tsx).
 */

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MainNav } from '@/components/layout/MainNav';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

let mockPathname = '/';


// Auth context mock: role is switchable per test via mockAuthRole
let mockAuthRole: 'ADMIN' | 'MEMBER' | 'VIEWER' = 'MEMBER';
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

jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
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
    'aria-current'?: 'page';
    'data-active'?: string;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

function renderNav() {
  return render(<MainNav />);
}

describe('MainNav', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
    fetchMock.mockResolvedValue(jsonResponse({ count: 0 })); // badge hidden by default
    mockPathname = '/';
    mockAuthRole = 'MEMBER';
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('renders all four navigation entries with correct hrefs', () => {
    renderNav();

    const links = screen.getAllByRole('link');
    const hrefs = links.map((link) => link.getAttribute('href'));

    expect(hrefs).toContain('/projects');
    expect(hrefs).toContain('/issues');
    expect(hrefs).toContain('/notifications');
    expect(hrefs).toContain('/dashboard');

    expect(
      links.map((link) => link.textContent?.replace('99+', '').trim())
    ).toEqual(['Projects', 'Issues', 'Notifications', 'Dashboard']);
  });

  it('marks the current page entry as active', () => {
    mockPathname = '/issues';
    renderNav();

    const active = screen.getByRole('link', { name: /Issues/ });
    expect(active).toHaveAttribute('aria-current', 'page');
    expect(active).toHaveAttribute('data-active', 'true');

    const inactive = screen.getByRole('link', { name: /Projects/ });
    expect(inactive).not.toHaveAttribute('aria-current');
    expect(inactive).toHaveAttribute('data-active', 'false');
  });

  it('marks a nested path under a section as active', () => {
    mockPathname = '/projects/abc';
    renderNav();

    expect(screen.getByRole('link', { name: /Projects/ })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.getByRole('link', { name: /Issues/ })).not.toHaveAttribute('aria-current');
  });

  it('marks nothing active for an unrelated path', () => {
    mockPathname = '/login';
    renderNav();

    const activeLinks = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page');
    expect(activeLinks).toHaveLength(0);
  });
  it('shows the admin-only Users entry for admins', () => {
    mockAuthRole = 'ADMIN';
    renderNav();

    const adminLink = screen.getByTestId('main-nav-users');
    expect(adminLink).toHaveAttribute('href', '/admin/users');
    expect(screen.getByTestId('main-nav-users').textContent).toBe('Users');
  });

  it('hides the Users entry for members and viewers', () => {
    mockAuthRole = 'MEMBER';
    renderNav();
    expect(screen.queryByTestId('main-nav-users')).toBeNull();

    cleanup();

    mockAuthRole = 'VIEWER';
    renderNav();
    expect(screen.queryByTestId('main-nav-users')).toBeNull();
  });
});
