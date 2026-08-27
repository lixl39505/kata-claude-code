/**
 * Tests for the project detail (components/projects/ProjectDetail.tsx).
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { FeedbackProvider } from '@/components/ui/feedback';
import { ProjectDetail } from '@/components/projects/ProjectDetail';
import {
  installFetchMock,
  jsonResponse,
  fakeCurrentUser,
} from '@/__tests__/unit/helpers/fetch-mocks';

jest.mock('next/navigation', () => ({
  usePathname: () => '/projects/project-1',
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

function makeMember(overrides: Record<string, unknown> = {}) {
  return {
    id: 'member-1',
    projectId: 'project-1',
    userId: 'user-1',
    role: 'OWNER',
    name: 'Alice',
    email: 'alice@example.com',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

/**
 * Route fetch responses by path: /api/auth/me (AuthProvider), project detail,
 * members, and the archive endpoint.
 */
function mockApi(responses: {
  project?: unknown;
  projectStatus?: number;
  members?: unknown;
  membersStatus?: number;
  archive?: unknown;
  archiveStatus?: number;
  me?: unknown;
}) {
  return (path: string, init?: RequestInit): Promise<Response> => {
    if (path === '/api/auth/me') {
      return Promise.resolve(
        jsonResponse(responses.me ?? { ...fakeCurrentUser, role: 'ADMIN' })
      );
    }
    if (path === '/api/projects/project-1') {
      return Promise.resolve(
        jsonResponse(responses.project ?? makeProject(), responses.projectStatus ?? 200)
      );
    }
    if (path === '/api/projects/project-1/members') {
      return Promise.resolve(
        jsonResponse(
          responses.members ?? { items: [makeMember()], total: 1 },
          responses.membersStatus ?? 200
        )
      );
    }
    if (path === '/api/projects/project-1/archive' && init?.method === 'PATCH') {
      return Promise.resolve(
        jsonResponse(responses.archive ?? { id: 'project-1', archived: true }, responses.archiveStatus ?? 200)
      );
    }
    if (path === '/api/users') {
      return Promise.resolve(jsonResponse({ items: [], total: 0 }));
    }
    return Promise.resolve(jsonResponse({}));
  };
}

function renderDetail() {
  return render(
    <AuthProvider>
      <FeedbackProvider>
        <ProjectDetail projectId="project-1" />
      </FeedbackProvider>
    </AuthProvider>
  );
}

describe('ProjectDetail', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
    jest.restoreAllMocks();
  });

  it('renders project info and the member list', async () => {
    fetchMock.mockImplementation(
      mockApi({
        members: { items: [makeMember(), makeMember({ id: 'member-2', userId: 'user-2', role: 'MEMBER', name: 'Bob', email: 'bob@example.com' })], total: 2 },
      })
    );

    renderDetail();

    expect(await screen.findByText('Project One')).toBeInTheDocument();
    expect(screen.getByText('First project')).toBeInTheDocument();
    expect(screen.getByText('ONE')).toBeInTheDocument();

    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getAllByText('OWNER')).toHaveLength(1);
    expect(screen.getAllByText('MEMBER')).toHaveLength(1);
  });

  it('links to the project issues list', async () => {
    fetchMock.mockImplementation(mockApi({}));

    renderDetail();

    const issuesLink = await screen.findByTestId('view-issues-link');
    expect(issuesLink).toHaveAttribute('href', '/projects/project-1/issues');
  });

  it('lets the owner archive the project after confirming, with a success toast', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(mockApi({}));

    renderDetail();

    const archiveButton = await screen.findByTestId('archive-project-button');
    await user.click(archiveButton);

    // Confirmation dialog first
    const dialog = await screen.findByTestId('confirm-dialog');
    expect(dialog).toHaveTextContent('Archive this project?');
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(screen.getByTestId('archived-badge')).toHaveTextContent('Archived');
    });
    expect(await screen.findByTestId('toast')).toHaveTextContent('Project archived.');

    const archiveCall = fetchMock.mock.calls.find(
      ([path, init]) => path === '/api/projects/project-1/archive' && init?.method === 'PATCH'
    );
    expect(archiveCall).toBeDefined();
    expect(screen.queryByTestId('archive-project-button')).toBeNull();
  });

  it('does not run the archive request when the user cancels the confirmation', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(mockApi({}));

    renderDetail();

    const archiveButton = await screen.findByTestId('archive-project-button');
    await user.click(archiveButton);

    await screen.findByTestId('confirm-dialog');
    await user.click(screen.getByTestId('confirm-dialog-cancel'));

    const archiveCall = fetchMock.mock.calls.find(
      ([path, init]) => path === '/api/projects/project-1/archive' && init?.method === 'PATCH'
    );
    expect(archiveCall).toBeUndefined();
    expect(screen.queryByTestId('archived-badge')).toBeNull();
  });

  it('hides the archive action for non-admin members (even project owners)', async () => {
    fetchMock.mockImplementation(
      mockApi({
        me: fakeCurrentUser, // MEMBER
        members: { items: [makeMember({ userId: 'user-1', role: 'OWNER' })], total: 1 },
      })
    );

    renderDetail();

    await screen.findByText('Project One');
    expect(screen.queryByTestId('archive-project-button')).toBeNull();
  });

  it('shows a unified error state when access is forbidden', async () => {
    fetchMock.mockImplementation(
      mockApi({
        project: { code: 'FORBIDDEN', message: 'You do not have access to this project' },
        projectStatus: 403,
      })
    );

    renderDetail();

    expect(await screen.findByTestId('error-state')).toHaveTextContent('No access');
    expect(screen.queryByTestId('project-members')).toBeNull();
  });

  it('shows a unified error state when the project does not exist', async () => {
    fetchMock.mockImplementation(
      mockApi({
        project: { code: 'NOT_FOUND', message: 'Project not found' },
        projectStatus: 404,
      })
    );

    renderDetail();

    expect(await screen.findByTestId('error-state')).toHaveTextContent('Project not found');
  });

  it('shows a retryable error state on unexpected API failure', async () => {
    fetchMock.mockImplementation(
      mockApi({
        project: { code: 'INTERNAL', message: 'Something went wrong' },
        projectStatus: 500,
      })
    );

    renderDetail();

    expect(await screen.findByTestId('error-state')).toHaveTextContent('Failed to load project');
  });

  it('keeps the dialog open with an error when archiving fails, without crashing', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      mockApi({
        archive: { code: 'INTERNAL', message: 'Something went wrong' },
        archiveStatus: 500,
      })
    );

    renderDetail();

    const archiveButton = await screen.findByTestId('archive-project-button');
    await user.click(archiveButton);
    await user.click(await screen.findByTestId('confirm-dialog-confirm'));

    // Failure surfaces inside the dialog — no fake success state
    expect(await screen.findByTestId('confirm-dialog-error')).toHaveTextContent(
      'Something went wrong. Please try again.'
    );
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    expect(screen.queryByTestId('archived-badge')).toBeNull();
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('marks already archived projects with a badge and no archive action', async () => {
    fetchMock.mockImplementation(
      mockApi({ project: makeProject({ archived: true }) })
    );

    renderDetail();

    expect(await screen.findByTestId('archived-badge')).toHaveTextContent('Archived');
    expect(screen.queryByTestId('archive-project-button')).toBeNull();
  });
});
