/**
 * Tests for the issue detail (components/issues/IssueDetail.tsx).
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { IssueDetail } from '@/components/issues/IssueDetail';
import {
  installFetchMock,
  jsonResponse,
  fakeCurrentUser,
} from '@/__tests__/unit/helpers/fetch-mocks';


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
  // Pass-through for tests that still wrap the component in a provider
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('next/navigation', () => ({
  usePathname: () => '/issues/issue-1',
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSearchParams: () => new URLSearchParams('projectId=project-1'),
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
    description: 'Something is broken',
    status: 'OPEN',
    closeReason: null,
    createdById: 'user-1',
    assigneeId: 'user-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeProject() {
  return {
    id: 'project-1',
    ownerId: 'user-1',
    name: 'Project One',
    key: 'ONE',
    description: null,
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

const members = {
  items: [
    {
      id: 'member-1',
      projectId: 'project-1',
      userId: 'user-1',
      role: 'OWNER',
      name: 'Alice',
      email: 'alice@example.com',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'member-2',
      projectId: 'project-1',
      userId: 'user-2',
      role: 'MEMBER',
      name: 'Bob',
      email: 'bob@example.com',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  total: 2,
};

function makeComment(overrides: Record<string, unknown> = {}) {
  return {
    id: 'comment-1',
    issueId: 'issue-1',
    projectId: 'project-1',
    authorId: 'user-2',
    content: 'I can reproduce this',
    createdAt: '2026-01-02T00:00:00.000Z',
    mentions: [],
    ...overrides,
  };
}

function makeAuditLog(overrides: Record<string, unknown> = {}) {
  return {
    id: 'log-1',
    action: 'ISSUE_CREATED',
    actorId: 'user-2',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

interface ApiOverrides {
  issue?: unknown;
  comments?: unknown;
  members?: unknown;
  auditLogs?: unknown;
  stateResponse?: unknown;
  stateStatus?: number;
  assigneeResponse?: unknown;
  assigneeStatus?: number;
  newComment?: unknown;
  newCommentStatus?: number;
}

function mockApi(o: ApiOverrides = {}) {
  return (path: string, init?: RequestInit): Promise<Response> => {
    if (path === '/api/auth/me') {
      return Promise.resolve(jsonResponse(fakeCurrentUser));
    }
    if (path === '/api/projects/project-1') {
      return Promise.resolve(jsonResponse(makeProject()));
    }
    if (path === '/api/projects/project-1/members') {
      return Promise.resolve(jsonResponse(o.members ?? members));
    }
    if (path === '/api/projects/project-1/issues/issue-1') {
      return Promise.resolve(jsonResponse(o.issue ?? makeIssue()));
    }
    if (
      path === '/api/projects/project-1/issues/issue-1/state' &&
      init?.method === 'PATCH'
    ) {
      return Promise.resolve(
        jsonResponse(o.stateResponse ?? makeIssue(), o.stateStatus ?? 200)
      );
    }
    if (
      path === '/api/projects/project-1/issues/issue-1/assignee' &&
      init?.method === 'PATCH'
    ) {
      return Promise.resolve(
        jsonResponse(o.assigneeResponse ?? makeIssue(), o.assigneeStatus ?? 200)
      );
    }
    if (path === '/api/projects/project-1/issues/issue-1/comments') {
      if (init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse(o.newComment ?? makeComment(), o.newCommentStatus ?? 201)
        );
      }
      return Promise.resolve(jsonResponse(o.comments ?? [makeComment()]));
    }
    if (path.startsWith('/api/projects/project-1/issues/issue-1/audit-logs')) {
      // Default is non-empty so the activity section does not add a second
      // empty-state alongside the comments empty-state.
      return Promise.resolve(
        jsonResponse(o.auditLogs ?? { items: [makeAuditLog()], total: 1 })
      );
    }
    return Promise.resolve(jsonResponse({}));
  };
}

function renderDetail() {
  return render(
    <AuthProvider>
      <IssueDetail issueId="issue-1" projectId="project-1" />
    </AuthProvider>
  );
}

describe('IssueDetail', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  function findPatchCall(url: string): [string, RequestInit] | undefined {
    return fetchMock.mock.calls.find(
      ([path, init]) => path === url && init?.method === 'PATCH'
    ) as [string, RequestInit] | undefined;
  }

  it('renders issue info with resolved reporter / assignee / project names and comments', async () => {
    fetchMock.mockImplementation(
      mockApi({
        comments: [
          makeComment(),
          makeComment({
            id: 'comment-2',
            authorId: 'user-1',
            content: 'Thanks @bob for the report',
            mentions: [{ userId: 'user-2', name: 'Bob' }],
          }),
        ],
      })
    );

    renderDetail();

    expect(await screen.findByText('First issue')).toBeInTheDocument();
    expect(screen.getByText('Open')).toBeInTheDocument();
    expect(screen.getByText('Something is broken')).toBeInTheDocument();
    expect(screen.getByText('ONE — Project One')).toBeInTheDocument(); // project link
    expect(screen.getByText(/Alice opened this issue/)).toBeInTheDocument(); // reporter
    expect(screen.getByText('I can reproduce this')).toBeInTheDocument();
    expect(screen.getByTestId('mention-comment-2-user-2')).toHaveTextContent('@Bob');

    // assignee select shows the current assignee
    expect(screen.getByTestId('assignee-select')).toHaveValue('user-1');
  });

  it('closes an open issue with the chosen close reason', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      mockApi({
        stateResponse: makeIssue({
          status: 'CLOSED',
          closeReason: 'NOT_PLANNED',
          updatedAt: '2026-01-03T00:00:00.000Z',
        }),
      })
    );

    renderDetail();
    await screen.findByText('First issue');

    await user.click(screen.getByTestId('close-issue-button'));
    const form = screen.getByTestId('close-reason-form');
    await user.click(form.querySelector('input[value="NOT_PLANNED"]') as HTMLInputElement);
    await user.click(screen.getByTestId('confirm-close-issue'));

    await waitFor(() => {
      expect(screen.getByTestId('issue-state-badge')).toHaveTextContent('Closed');
    });
    expect(screen.getByTestId('issue-close-reason')).toHaveTextContent('Not planned');

    const stateCall = findPatchCall('/api/projects/project-1/issues/issue-1/state');
    expect(stateCall).toBeDefined();
    expect(JSON.parse(String(stateCall![1].body))).toEqual({
      state: 'CLOSED',
      closeReason: 'NOT_PLANNED',
      expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('reopens a closed issue and clears the close reason', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      mockApi({
        issue: makeIssue({ status: 'CLOSED', closeReason: 'DUPLICATE' }),
        stateResponse: makeIssue({ status: 'OPEN', closeReason: null }),
      })
    );

    renderDetail();
    expect(await screen.findByTestId('issue-close-reason')).toHaveTextContent('Duplicate');

    await user.click(screen.getByTestId('reopen-issue-button'));

    await waitFor(() => {
      expect(screen.getByTestId('issue-state-badge')).toHaveTextContent('Open');
    });
    expect(screen.queryByTestId('issue-close-reason')).toBeNull();

    const stateCall = findPatchCall('/api/projects/project-1/issues/issue-1/state');
    expect(JSON.parse(String(stateCall![1].body))).toEqual({
      state: 'OPEN',
      expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('changes the assignee and clears it via Unassigned', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      mockApi({
        assigneeResponse: makeIssue({ assigneeId: null, updatedAt: '2026-01-03T00:00:00.000Z' }),
      })
    );

    renderDetail();
    await screen.findByText('First issue');

    await user.selectOptions(screen.getByTestId('assignee-select'), '');

    await waitFor(() => {
      expect(screen.getByTestId('assignee-select')).toHaveValue('');
    });
    const assigneeCall = findPatchCall('/api/projects/project-1/issues/issue-1/assignee');
    expect(assigneeCall).toBeDefined();
    expect(JSON.parse(String(assigneeCall![1].body))).toEqual({
      assigneeId: null,
      expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('only offers project members as assignee candidates', async () => {
    fetchMock.mockImplementation(mockApi({}));

    renderDetail();
    await screen.findByText('First issue');

    const options = Array.from(
      screen.getByTestId('assignee-select').querySelectorAll('option')
    );
    expect(options.map((o) => o.textContent)).toEqual(['Unassigned', 'Alice', 'Bob']);
  });

  it('shows a conflict banner with reload when the update conflicts', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      mockApi({
        stateStatus: 409,
        stateResponse: { code: 'CONFLICT', message: 'Stale update' },
      })
    );

    renderDetail();
    await screen.findByText('First issue');

    await user.click(screen.getByTestId('close-issue-button'));
    await user.click(screen.getByTestId('confirm-close-issue'));

    expect(await screen.findByTestId('conflict-banner')).toBeInTheDocument();
    expect(screen.getByTestId('issue-state-badge')).toHaveTextContent('Open');

    // Reload refetches everything
    fetchMock.mockImplementation(mockApi({}));
    await user.click(screen.getByTestId('conflict-reload'));
    await waitFor(() => {
      expect(screen.queryByTestId('conflict-banner')).toBeNull();
    });
    expect(await screen.findByText('First issue')).toBeInTheDocument();
  });

  it('exposes a comment anchor id for mention notification deep links', async () => {
    fetchMock.mockImplementation(mockApi({}));

    renderDetail();
    await screen.findByText('First issue');

    expect(document.getElementById('comment-comment-1')).not.toBeNull();
  });

  it('scrolls to and highlights the comment referenced by the URL hash', async () => {
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    window.location.hash = '#comment-comment-1';

    try {
      fetchMock.mockImplementation(mockApi({}));
      renderDetail();

      await screen.findByText('First issue');
      await waitFor(() => {
        expect(scrollIntoView).toHaveBeenCalledWith(
          expect.objectContaining({ behavior: 'smooth' })
        );
      });
      expect(screen.getByTestId('comment-comment-1').className).toContain('ring-2');
    } finally {
      window.location.hash = '';
    }
  });

  it('posts a comment and appends it to the list', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(
      mockApi({
        comments: [],
        newComment: makeComment({
          id: 'comment-9',
          authorId: 'user-1',
          content: 'Fixed in main',
          mentions: [],
        }),
      })
    );

    renderDetail();
    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No comments yet');

    await user.type(screen.getByLabelText('New comment'), 'Fixed in main');
    await user.click(screen.getByTestId('submit-comment'));

    expect(await screen.findByTestId('comment-comment-9')).toHaveTextContent('Fixed in main');
    expect(screen.getByLabelText('New comment')).toHaveValue('');

    const postCall = fetchMock.mock.calls.find(
      ([path, init]) =>
        path === '/api/projects/project-1/issues/issue-1/comments' && init?.method === 'POST'
    ) as [string, RequestInit];
    expect(JSON.parse(String(postCall[1].body))).toEqual({ content: 'Fixed in main' });
  });

  it('shows a fully read-only page for viewers (reads still work)', async () => {
    mockAuthRole = 'VIEWER';
    fetchMock.mockImplementation(mockApi());
    renderDetail();

    await screen.findByText('First issue');

    // Reads work
    expect(screen.getByTestId('issue-description')).toBeInTheDocument();
    expect(screen.getByTestId('issue-comments')).toBeInTheDocument();

    // Every write entry is hidden
    expect(screen.queryByTestId('close-issue-button')).toBeNull();
    expect(screen.queryByTestId('reopen-issue-button')).toBeNull();
    expect(screen.queryByTestId('close-reason-form')).toBeNull();
    expect(screen.queryByTestId('assignee-select')).toBeNull();
    expect(screen.queryByTestId('comment-form')).toBeNull();
    expect(screen.queryByTestId('submit-comment')).toBeNull();
  });

  it('hides write actions for users who are not project members', async () => {
    fetchMock.mockImplementation(
      mockApi({
        members: { items: [members.items[1]], total: 1 }, // current user not a member
      })
    );

    renderDetail();
    await screen.findByText('First issue');

    expect(screen.queryByTestId('close-issue-button')).toBeNull();
    expect(screen.queryByTestId('reopen-issue-button')).toBeNull();
    expect(screen.queryByTestId('assignee-select')).toBeNull();
    expect(screen.queryByTestId('comment-form')).toBeNull();
    expect(screen.getByTestId('issue-comments')).toBeInTheDocument(); // read-only list still visible
  });

  it('shows a unified error state when access is forbidden', async () => {
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/auth/me') return Promise.resolve(jsonResponse(fakeCurrentUser));
      if (path === '/api/projects/project-1/issues/issue-1') {
        return Promise.resolve(
          jsonResponse({ code: 'FORBIDDEN', message: 'no access' }, 403)
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderDetail();

    expect(await screen.findByTestId('error-state')).toHaveTextContent('No access');
  });

  it('shows a retryable error state on unexpected failure', async () => {
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/auth/me') return Promise.resolve(jsonResponse(fakeCurrentUser));
      if (path === '/api/projects/project-1/issues/issue-1') {
        return Promise.resolve(
          jsonResponse({ code: 'INTERNAL', message: 'boom' }, 500)
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderDetail();

    expect(await screen.findByTestId('error-state')).toHaveTextContent('Failed to load issue');
  });

  it('renders the read-only activity section below the comments', async () => {
    fetchMock.mockImplementation(
      mockApi({
        auditLogs: {
          items: [makeAuditLog(), makeAuditLog({ id: 'log-2', action: 'ISSUE_STATUS_CHANGED' })],
          total: 2,
        },
      })
    );

    renderDetail();
    await screen.findByText('First issue');

    const section = await screen.findByTestId('issue-activity');
    expect(section).toHaveTextContent('Bob');
    expect(screen.getByTestId('activity-log-1')).toHaveTextContent('Created issue');
    expect(screen.getByTestId('activity-log-2')).toHaveTextContent('Changed issue state');
    // Read-only: no buttons anywhere in the activity section (2 of 2 loaded)
    expect(section.querySelectorAll('button')).toHaveLength(0);
  });
});
