/**
 * Tests for the issue list (components/issues/IssueList.tsx).
 */

import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { IssueList } from '@/components/issues/IssueList';
import {
  installFetchMock,
  jsonResponse,
  fakeCurrentUser,
} from '@/__tests__/unit/helpers/fetch-mocks';

// Simulated URL state: router.replace updates currentQuery, and the test
// re-renders with rerender() so useSearchParams picks the new value up.
let currentQuery = '';
const replaceMock = jest.fn((url: string) => {
  currentQuery = url.split('?')[1] ?? '';
});

jest.mock('next/navigation', () => ({
  usePathname: () => '/issues',
  useRouter: () => ({ replace: replaceMock, push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(currentQuery),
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

function makeIssue(overrides: Record<string, unknown> = {}) {
  return {
    id: 'issue-1',
    projectId: 'project-1',
    title: 'First issue',
    description: null,
    status: 'OPEN',
    closeReason: null,
    createdById: 'user-1',
    assigneeId: 'user-2',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeProject(overrides: Record<string, unknown> = {}) {
  return {
    id: 'project-1',
    ownerId: 'user-1',
    name: 'Project One',
    key: 'ONE',
    description: null,
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const members = {
  items: [
    {
      id: 'member-1',
      projectId: 'project-1',
      userId: 'user-1',
      role: 'OWNER',
      displayName: 'Alice',
      email: 'alice@example.com',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'member-2',
      projectId: 'project-1',
      userId: 'user-2',
      role: 'MEMBER',
      displayName: 'Bob',
      email: 'bob@example.com',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  total: 2,
};

function listResult(items: unknown[], total = items.length) {
  return {
    items,
    total,
    pagination: { limit: 20, offset: 0, hasNextPage: total > items.length },
  };
}

function mockApi(responses: {
  issues?: unknown;
  issueStatus?: number;
  projects?: unknown;
}) {
  return (path: string): Promise<Response> => {
    if (path === '/api/auth/me') {
      return Promise.resolve(jsonResponse(fakeCurrentUser));
    }
    if (path.startsWith('/api/issues?')) {
      return Promise.resolve(
        jsonResponse(responses.issues ?? listResult([makeIssue()]), responses.issueStatus ?? 200)
      );
    }
    if (path === '/api/projects') {
      return Promise.resolve(jsonResponse(responses.projects ?? [makeProject()]));
    }
    if (path === '/api/projects/project-1/members') {
      return Promise.resolve(jsonResponse(members));
    }
    return Promise.resolve(jsonResponse({}));
  };
}

function renderList(props: { fixedProjectId?: string } = {}) {
  return render(
    <AuthProvider>
      <IssueList fixedProjectId={props.fixedProjectId} />
    </AuthProvider>
  );
}

describe('IssueList', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
    currentQuery = '';
    replaceMock.mockClear();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('loads and renders issues with state, assignee name and project key', async () => {
    fetchMock.mockImplementation(mockApi({}));

    renderList();

    expect(await screen.findByText('First issue')).toBeInTheDocument();
    expect(screen.getAllByText('Open').length).toBeGreaterThan(0); // state badge + filter option
    expect(await screen.findByText('Bob')).toBeInTheDocument(); // assignee resolved from members
    expect(await screen.findByText('ONE')).toBeInTheDocument(); // project key resolved from projects

    const link = screen.getByTestId('issue-list-item-issue-1');
    expect(link).toHaveAttribute('href', '/issues/issue-1?projectId=project-1');
  });

  it('scopes the request to the project in fixed mode', async () => {
    fetchMock.mockImplementation(mockApi({}));

    renderList({ fixedProjectId: 'project-1' });

    await screen.findByText('First issue');

    const issueCall = fetchMock.mock.calls.find(([path]) => path.startsWith('/api/issues?'));
    expect(issueCall?.[0]).toContain('projectId=project-1');
  });

  it('keeps filters in the URL and refetches when they change', async () => {
    fetchMock.mockImplementation(mockApi({}));
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByText('First issue');

    await user.selectOptions(screen.getByTestId('filter-state'), 'OPEN');

    expect(replaceMock).toHaveBeenCalledWith('/issues?state=OPEN', expect.anything());

    // Simulate navigation taking effect
    await act(async () => {
      rerender(
        <AuthProvider>
          <IssueList />
        </AuthProvider>
      );
    });

    const calls = fetchMock.mock.calls.filter(([path]) => path.startsWith('/api/issues?'));
    const lastCall = calls[calls.length - 1];
    expect(lastCall?.[0]).toContain('state=OPEN');
  });

  it('paginates with offset when there are more issues than the page size', async () => {
    fetchMock.mockImplementation(
      mockApi({
        issues: listResult(
          Array.from({ length: 20 }, (_, i) => makeIssue({ id: `issue-${i}`, title: `Issue ${i}` })),
          25
        ),
      })
    );
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByText('Issue 0');

    expect(screen.getByTestId('issue-range')).toHaveTextContent('1–20 of 25');

    await user.click(screen.getByTestId('pagination-next'));
    expect(replaceMock).toHaveBeenCalledWith('/issues?offset=20', expect.anything());

    await act(async () => {
      rerender(
        <AuthProvider>
          <IssueList />
        </AuthProvider>
      );
    });

    const calls = fetchMock.mock.calls.filter(([path]) => path.startsWith('/api/issues?'));
    expect(calls[calls.length - 1]?.[0]).toContain('offset=20');
  });

  it('shows an empty state when there are no issues', async () => {
    fetchMock.mockImplementation(mockApi({ issues: listResult([]) }));

    renderList();

    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No issues found');
  });

  it('shows an error state with retry when loading fails', async () => {
    fetchMock.mockImplementation(
      mockApi({ issues: { code: 'INTERNAL', message: 'boom' }, issueStatus: 500 })
    );
    const user = userEvent.setup();

    renderList();

    expect(await screen.findByTestId('error-state')).toHaveTextContent('Failed to load issues');

    fetchMock.mockImplementation(mockApi({}));
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('First issue')).toBeInTheDocument();
  });

  it('shows the create entry in global mode', async () => {
    fetchMock.mockImplementation(mockApi({}));

    renderList();

    const createLink = await screen.findByTestId('create-issue-link');
    expect(createLink).toHaveAttribute('href', '/issues/new');
  });

  it('hides the create entry in fixed mode when the current user is not a member', async () => {
    fetchMock.mockImplementation(
      mockApi({
        issues: listResult([
          makeIssue({ assigneeId: null }),
        ]),
      })
    );
    // members list without the current user
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/auth/me') {
        return Promise.resolve(jsonResponse(fakeCurrentUser));
      }
      if (path.startsWith('/api/issues?')) {
        return Promise.resolve(jsonResponse(listResult([makeIssue({ assigneeId: null })])));
      }
      if (path === '/api/projects') {
        return Promise.resolve(jsonResponse([makeProject()]));
      }
      if (path === '/api/projects/project-1/members') {
        return Promise.resolve(jsonResponse({ items: [members.items[1]], total: 1 }));
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderList({ fixedProjectId: 'project-1' });

    await screen.findByText('First issue');
    expect(screen.queryByTestId('create-issue-link')).toBeNull();
  });
});
