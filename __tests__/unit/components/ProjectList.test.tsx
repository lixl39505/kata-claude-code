/**
 * Tests for the project list (components/projects/ProjectList.tsx).
 */

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { ProjectList } from '@/components/projects/ProjectList';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';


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

jest.mock('next/navigation', () => ({
  usePathname: () => '/projects',
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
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

function makeProject(overrides: Record<string, unknown> = {}) {
  return {
    id: 'project-1',
    ownerId: 'user-1',
    name: 'Project One',
    key: 'ONE',
    description: 'First project',
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('ProjectList', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
    mockAuthRole = 'ADMIN';
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('loads and renders the projects accessible to the current user', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse([
        makeProject(),
        makeProject({
          id: 'project-2',
          name: 'Project Two',
          key: 'TWO',
          description: 'Second project',
        }),
      ])
    );

    render(<ProjectList />);

    expect(await screen.findByText('Project One')).toBeInTheDocument();
    expect(screen.getByText('Project Two')).toBeInTheDocument();
    expect(screen.getByText('ONE')).toBeInTheDocument();
    expect(screen.getByText('First project')).toBeInTheDocument();

    const link = screen.getByTestId('project-list-item-project-1');
    expect(link).toHaveAttribute('href', '/projects/project-1');
  });

  it('marks archived projects with a badge', async () => {
    fetchMock.mockResolvedValue(jsonResponse([makeProject({ archived: true })]));

    render(<ProjectList />);

    expect(await screen.findByTestId('archived-badge-project-1')).toHaveTextContent('Archived');
  });

  it('shows an empty state when there are no projects', async () => {
    fetchMock.mockResolvedValue(jsonResponse([]));

    render(<ProjectList />);

    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No projects yet');
  });

  it('shows an error state with retry when loading fails', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    render(<ProjectList />);

    expect(await screen.findByTestId('error-state')).toHaveTextContent('Failed to load projects');

    fetchMock.mockResolvedValue(jsonResponse([makeProject()]));
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Project One')).toBeInTheDocument();
  });

  it('shows the create project entry for admins', async () => {
    fetchMock.mockResolvedValue(jsonResponse([makeProject()]));

    render(<ProjectList />);

    const createLink = await screen.findByTestId('create-project-link');
    expect(createLink).toHaveAttribute('href', '/projects/new');
  });

  it('hides the create project entry for members and viewers', async () => {
    mockAuthRole = 'MEMBER';
    fetchMock.mockResolvedValue(jsonResponse([makeProject()]));

    render(<ProjectList />);

    expect(await screen.findByText('Project One')).toBeInTheDocument();
    expect(screen.queryByTestId('create-project-link')).toBeNull();

    cleanup();

    mockAuthRole = 'VIEWER';
    render(<ProjectList />);
    expect(await screen.findByText('Project One')).toBeInTheDocument();
    expect(screen.queryByTestId('create-project-link')).toBeNull();
    expect(screen.queryByTestId('empty-create-project-link')).toBeNull();
  });
});
