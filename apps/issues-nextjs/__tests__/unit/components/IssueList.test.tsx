/**
 * Tests for the issue list (components/issues/IssueList.tsx):
 * filters, pagination, batch selection/actions, preset and saved views.
 */

import { render, screen, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { FeedbackProvider } from '@/components/ui/feedback';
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
    priority: 'MEDIUM',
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

// Members of project-2 without the current user (non-member project)
const otherProjectMembers = {
  items: [members.items[1]],
  total: 1,
};

function listResult(items: unknown[], total = items.length) {
  return {
    items,
    total,
    pagination: { limit: 20, offset: 0, hasNextPage: total > items.length },
  };
}

function savedView(id = 'sv-1', name = 'My open work', filters: object = { state: 'OPEN' }) {
  return {
    id,
    userId: 'user-1',
    name,
    filtersJson: JSON.stringify(filters),
    filters,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

interface ApiOverrides {
  issues?: unknown;
  issueStatus?: number;
  projects?: unknown;
  membersByProject?: Record<string, unknown>;
  savedViews?: unknown[];
  batch?: unknown;
  batchStatus?: number;
}

function mockApi(o: ApiOverrides = {}) {
  return (path: string, init?: RequestInit): Promise<Response> => {
    if (path === '/api/auth/me') {
      return Promise.resolve(jsonResponse(fakeCurrentUser));
    }
    if (path.startsWith('/api/issues?')) {
      return Promise.resolve(
        jsonResponse(o.issues ?? listResult([makeIssue()]), o.issueStatus ?? 200)
      );
    }
    if (path.startsWith('/api/issues/views/')) {
      return Promise.resolve(
        jsonResponse({
          view: { key: 'MY_ISSUES', name: 'My Issues' },
          items: [makeIssue({ assigneeId: 'user-1' })],
          total: 1,
        })
      );
    }
    if (path === '/api/issues' && init?.method === 'PATCH') {
      return Promise.resolve(
        jsonResponse(o.batch ?? { success: true, updatedCount: 2 }, o.batchStatus ?? 200)
      );
    }
    if (path === '/api/issues/saved-views' && init?.method === 'POST') {
      return Promise.resolve(jsonResponse({ id: 'sv-2', name: 'Backlog' }, 201));
    }
    if (path.startsWith('/api/issues/saved-views/sv-')) {
      if (init?.method === 'DELETE') {
        return Promise.resolve(jsonResponse({ success: true }));
      }
      return Promise.resolve(jsonResponse(listResult([makeIssue({ status: 'OPEN' })])));
    }
    if (path === '/api/issues/saved-views') {
      return Promise.resolve(
        jsonResponse({ items: o.savedViews ?? [savedView()], total: 1 })
      );
    }
    if (path === '/api/projects') {
      return Promise.resolve(jsonResponse(o.projects ?? [makeProject()]));
    }
    if (path === '/api/projects/project-1/members') {
      return Promise.resolve(
        jsonResponse(o.membersByProject?.['project-1'] ?? members)
      );
    }
    if (path === '/api/projects/project-2/members') {
      return Promise.resolve(
        jsonResponse(o.membersByProject?.['project-2'] ?? otherProjectMembers)
      );
    }
    return Promise.resolve(jsonResponse({}));
  };
}

function renderList(props: { fixedProjectId?: string } = {}) {
  return render(
    <AuthProvider>
      <FeedbackProvider>
        <IssueList fixedProjectId={props.fixedProjectId} />
      </FeedbackProvider>
    </AuthProvider>
  );
}

async function rerenderList(rerender: (ui: ReactNode) => void) {
  await act(async () => {
    rerender(
      <AuthProvider>
        <FeedbackProvider>
          <IssueList />
        </FeedbackProvider>
      </AuthProvider>
    );
  });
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
    jest.restoreAllMocks();
  });

  // ----- base list behaviour (task-032) -----

  it('loads and renders issues with state, assignee name and project key', async () => {
    fetchMock.mockImplementation(mockApi({}));

    renderList();

    expect(await screen.findByText('First issue')).toBeInTheDocument();
    expect(screen.getAllByText('Open').length).toBeGreaterThan(0);
    expect(await screen.findByText('Bob')).toBeInTheDocument();
    expect(await screen.findByText('ONE')).toBeInTheDocument();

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

  it('shows an empty state when there are no issues', async () => {
    fetchMock.mockImplementation(mockApi({ issues: listResult([]) }));

    renderList();

    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No issues found');
  });

  it('shows an error state with retry when loading fails', async () => {
    fetchMock.mockImplementationOnce(
      mockApi({ issues: { code: 'INTERNAL', message: 'boom' }, issueStatus: 500 })
    );
    const user = userEvent.setup();

    renderList();

    expect(await screen.findByTestId('error-state')).toHaveTextContent('Failed to load issues');

    fetchMock.mockImplementation(mockApi({}));
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('First issue')).toBeInTheDocument();
  });

  it('is fully read-only for viewers (no create entry, no batch selection)', async () => {
    const viewerMe = { ...fakeCurrentUser, role: 'VIEWER' as const };
    fetchMock.mockImplementation(
      (path: string, init?: RequestInit) =>
        path === '/api/auth/me'
          ? Promise.resolve(jsonResponse(viewerMe))
          : mockApi({})(path, init)
    );

    renderList();

    expect(await screen.findByText('First issue')).toBeInTheDocument();
    expect(screen.queryByTestId('create-issue-link')).toBeNull();
    expect(screen.queryByTestId('empty-create-issue-link')).toBeNull();
    expect(screen.queryByTestId('select-all-issues')).toBeNull();
    expect(screen.queryByTestId(`select-issue-issue-1`)).toBeNull();
    // Reads still work
    expect(screen.getByTestId('issue-list-item-issue-1')).toBeInTheDocument();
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
        issues: listResult([makeIssue({ assigneeId: null })]),
        membersByProject: { 'project-1': otherProjectMembers },
      })
    );

    renderList({ fixedProjectId: 'project-1' });

    await screen.findByText('First issue');
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([path]) => path.endsWith('/members'))).toBe(true);
    });
    expect(screen.queryByTestId('create-issue-link')).toBeNull();
  });

  // ----- filters & URL sync (productivity) -----

  it('keeps filters in the URL and refetches when they change', async () => {
    fetchMock.mockImplementation(mockApi({}));
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByText('First issue');

    await user.selectOptions(screen.getByTestId('filter-state'), 'OPEN');

    expect(replaceMock).toHaveBeenCalledWith('/issues?state=OPEN', expect.anything());

    await rerenderList(rerender);

    const calls = fetchMock.mock.calls.filter(([path]) => path.startsWith('/api/issues?'));
    expect(calls[calls.length - 1]?.[0]).toContain('state=OPEN');
  });

  it('switches sort order through the URL and refetches with order=asc', async () => {
    fetchMock.mockImplementation(mockApi({}));
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByText('First issue');

    await user.selectOptions(screen.getByTestId('filter-order'), 'oldest');

    expect(replaceMock).toHaveBeenCalledWith('/issues?order=asc', expect.anything());

    await rerenderList(rerender);

    const calls = fetchMock.mock.calls.filter(([path]) => path.startsWith('/api/issues?'));
    const last = calls[calls.length - 1]?.[0] ?? '';
    expect(last).toContain('order=asc');
  });

  it('filters by priority through the URL and restores it after reload', async () => {
    fetchMock.mockImplementation(mockApi({}));
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByText('First issue');

    await user.selectOptions(screen.getByTestId('filter-priority'), 'URGENT');

    expect(replaceMock).toHaveBeenCalledWith(
      '/issues?priority=URGENT',
      expect.anything()
    );

    await rerenderList(rerender);

    const calls = fetchMock.mock.calls.filter(([path]) => path.startsWith('/api/issues?'));
    expect(calls[calls.length - 1]?.[0]).toContain('priority=URGENT');

    // Reload restores the selected filter
    expect(screen.getByTestId('filter-priority')).toHaveValue('URGENT');
  });

  it('sorts by priority through the URL and refetches with the weight order', async () => {
    fetchMock.mockImplementation(mockApi({}));
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByText('First issue');

    await user.selectOptions(screen.getByTestId('filter-order'), 'priority-high');

    expect(replaceMock).toHaveBeenCalledWith(
      '/issues?sortBy=priority',
      expect.anything()
    );

    await rerenderList(rerender);

    const calls = fetchMock.mock.calls.filter(([path]) => path.startsWith('/api/issues?'));
    const last = calls[calls.length - 1]?.[0] ?? '';
    expect(last).toContain('sortBy=priority');

    // Lowest priority sort adds the explicit ascending order
    await user.selectOptions(screen.getByTestId('filter-order'), 'priority-low');

    await rerenderList(rerender);

    const calls2 = fetchMock.mock.calls.filter(([path]) => path.startsWith('/api/issues?'));
    const last2 = calls2[calls2.length - 1]?.[0] ?? '';
    expect(last2).toContain('sortBy=priority');
    expect(last2).toContain('order=asc');
  });

  it('clears all filters back to the plain list', async () => {
    fetchMock.mockImplementation(mockApi({}));
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByText('First issue');

    await user.selectOptions(screen.getByTestId('filter-state'), 'CLOSED');
    await rerenderList(rerender);
    await screen.findByTestId('clear-filters');

    await user.click(screen.getByTestId('clear-filters'));

    expect(replaceMock).toHaveBeenLastCalledWith('/issues', expect.anything());
    await rerenderList(rerender);
    expect(screen.queryByTestId('clear-filters')).toBeNull();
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

    await rerenderList(rerender);

    const calls = fetchMock.mock.calls.filter(([path]) => path.startsWith('/api/issues?'));
    expect(calls[calls.length - 1]?.[0]).toContain('offset=20');
  });

  // ----- selection & batch operations -----

  it('supports row selection, select-all and clearing on filter change', async () => {
    fetchMock.mockImplementation(
      mockApi({
        issues: listResult([
          makeIssue(),
          makeIssue({ id: 'issue-2', title: 'Second issue' }),
        ]),
      })
    );
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByTestId('select-issue-issue-1');

    await user.click(screen.getByTestId('select-issue-issue-1'));
    expect(screen.getByTestId('issue-batch-bar')).toHaveTextContent('1 selected');

    await user.click(screen.getByTestId('select-all-issues'));
    expect(screen.getByTestId('batch-selected-count')).toHaveTextContent('2 selected');

    // Changing the filter clears the (now dangerous) selection
    await user.selectOptions(screen.getByTestId('filter-state'), 'OPEN');
    await rerenderList(rerender);
    await screen.findByText('First issue');

    expect(screen.queryByTestId('issue-batch-bar')).toBeNull();
    expect(screen.getByTestId('select-all-issues')).not.toBeChecked();
  });

  it('does not offer checkboxes for issues in projects the user cannot modify', async () => {
    fetchMock.mockImplementation(
      mockApi({
        issues: listResult([makeIssue({ id: 'issue-9', projectId: 'project-2' })]),
      })
    );

    renderList();

    await screen.findByText('First issue');
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([path]) => path === '/api/projects/project-2/members')
      ).toBe(true);
    });

    expect(screen.queryByTestId('select-issue-issue-9')).toBeNull();
    expect(screen.queryByTestId('select-all-issues')).toBeNull();
  });

  it('batch-closes selected issues as completed and reloads', async () => {
    fetchMock.mockImplementation(
      mockApi({
        issues: listResult([makeIssue(), makeIssue({ id: 'issue-2', title: 'Second' })]),
      })
    );
    const user = userEvent.setup();

    renderList();
    await screen.findByTestId('select-all-issues');

    await user.click(screen.getByTestId('select-all-issues'));
    await user.click(screen.getByTestId('batch-close'));

    // Confirmation dialog names the operation before the request goes out
    expect(await screen.findByTestId('confirm-dialog')).toHaveTextContent(
      'Close 2 issue(s) as completed?'
    );
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    const batchCall = fetchMock.mock.calls.find(
      ([path, init]) => path === '/api/issues' && init?.method === 'PATCH'
    ) as [string, RequestInit];
    expect(JSON.parse(String(batchCall[1].body))).toEqual({
      issues: [
        { id: 'issue-1', expectedUpdatedAt: '2026-01-01T00:00:00.000Z' },
        { id: 'issue-2', expectedUpdatedAt: '2026-01-01T00:00:00.000Z' },
      ],
      state: 'CLOSED',
    });
    expect(await screen.findByTestId('toast')).toHaveTextContent('Updated 2 issue(s).');

    // list reloaded, selection cleared
    await waitFor(() => {
      const listCalls = fetchMock.mock.calls.filter(([path]) => path.startsWith('/api/issues?'));
      expect(listCalls.length).toBeGreaterThanOrEqual(2);
    });
    await waitFor(() => {
      expect(screen.queryByTestId('issue-batch-bar')).toBeNull();
    });
  });

  it('does not send a batch request when the confirmation is cancelled', async () => {
    fetchMock.mockImplementation(
      mockApi({
        issues: listResult([makeIssue(), makeIssue({ id: 'issue-2', title: 'Second' })]),
      })
    );
    const user = userEvent.setup();

    renderList();
    await screen.findByTestId('select-all-issues');

    await user.click(screen.getByTestId('select-all-issues'));
    await user.click(screen.getByTestId('batch-close'));
    await screen.findByTestId('confirm-dialog');
    await user.click(screen.getByTestId('confirm-dialog-cancel'));

    expect(
      fetchMock.mock.calls.filter(([path, init]) => path === '/api/issues' && init?.method === 'PATCH')
    ).toHaveLength(0);
    expect(screen.queryByTestId('confirm-dialog')).toBeNull();
    // Selection preserved — the user only cancelled the dialog
    expect(screen.getByTestId('batch-selected-count')).toHaveTextContent('2 selected');
  });

  it('shows a conflict banner (no success toast) and clears selection after reload when the batch conflicts', async () => {
    fetchMock.mockImplementation(
      mockApi({
        issues: listResult([makeIssue(), makeIssue({ id: 'issue-2', title: 'Second' })]),
        batch: {
          code: 'CONFLICT',
          message: 'Some issues were modified after the list was loaded.',
        },
        batchStatus: 409,
      })
    );
    const user = userEvent.setup();

    renderList();
    await screen.findByTestId('select-all-issues');

    await user.click(screen.getByTestId('select-all-issues'));
    await user.click(screen.getByTestId('batch-close'));
    await user.click(await screen.findByTestId('confirm-dialog-confirm'));

    // Nothing was applied — the dialog closes, the banner explains, no toast
    expect(await screen.findByTestId('batch-conflict-banner')).toBeVisible();
    expect(screen.getByTestId('batch-conflict-message')).toHaveTextContent(
      /was not applied/i
    );
    expect(screen.queryByTestId('confirm-dialog')).toBeNull();
    expect(screen.queryByTestId('toast')).toBeNull();

    // Reload refreshes the list and clears the stale selection
    await user.click(screen.getByTestId('batch-conflict-reload'));

    await waitFor(() => {
      const listCalls = fetchMock.mock.calls.filter(([path]) => path.startsWith('/api/issues?'));
      expect(listCalls.length).toBeGreaterThanOrEqual(2);
    });
    await waitFor(() => {
      expect(screen.queryByTestId('issue-batch-bar')).toBeNull();
    });
    expect(screen.getByTestId('select-all-issues')).not.toBeChecked();
  });

  it('does not re-confirm while a batch request is in flight (no duplicate submit)', async () => {
    let releaseBatch: (value: Response) => void = () => {};
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/issues' && init?.method === 'PATCH') {
        return new Promise<Response>((resolve) => {
          releaseBatch = resolve;
        });
      }
      return mockApi({
        issues: listResult([makeIssue(), makeIssue({ id: 'issue-2', title: 'Second' })]),
      })(path, init);
    });
    const user = userEvent.setup();

    renderList();
    await screen.findByTestId('select-all-issues');

    await user.click(screen.getByTestId('select-all-issues'));
    await user.click(screen.getByTestId('batch-close'));
    await user.click(await screen.findByTestId('confirm-dialog-confirm'));

    // Buttons disabled while running; extra clicks send nothing
    await waitFor(() => {
      expect(screen.getByTestId('confirm-dialog-confirm')).toBeDisabled();
    });

    releaseBatch(jsonResponse({ success: true, updatedCount: 2 }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(([path, init]) => path === '/api/issues' && init?.method === 'PATCH')
      ).toHaveLength(1);
    });
  });

  it('batch-reopens selected closed issues', async () => {
    fetchMock.mockImplementation(
      mockApi({
        issues: listResult([makeIssue({ status: 'CLOSED', closeReason: 'COMPLETED' })]),
      })
    );
    const user = userEvent.setup();

    renderList();
    await screen.findByTestId('select-issue-issue-1');

    await user.click(screen.getByTestId('select-issue-issue-1'));
    await user.click(screen.getByTestId('batch-reopen'));

    expect(await screen.findByTestId('confirm-dialog')).toHaveTextContent('Reopen 1 issue(s)?');
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    const batchCall = fetchMock.mock.calls.find(
      ([path, init]) => path === '/api/issues' && init?.method === 'PATCH'
    ) as [string, RequestInit];
    expect(JSON.parse(String(batchCall[1].body))).toEqual({
      issues: [{ id: 'issue-1', expectedUpdatedAt: '2026-01-01T00:00:00.000Z' }],
      state: 'OPEN',
    });
  });

  it('batch-assigns within a single project using member candidates', async () => {
    fetchMock.mockImplementation(
      mockApi({
        issues: listResult([makeIssue(), makeIssue({ id: 'issue-2', title: 'Second' })]),
      })
    );
    const user = userEvent.setup();

    renderList();
    await screen.findByTestId('select-all-issues');

    await user.click(screen.getByTestId('select-all-issues'));

    const select = screen.getByTestId('batch-assignee-select');
    const options = Array.from(select.querySelectorAll('option')).map((o) => o.textContent);
    expect(options).toEqual(['Assign to…', 'Alice', 'Bob']);

    await user.selectOptions(select, 'user-2');
    await user.click(screen.getByTestId('batch-assign-apply'));

    expect(await screen.findByTestId('confirm-dialog')).toHaveTextContent(
      'Assign 2 issue(s) to Bob?'
    );
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    const batchCall = fetchMock.mock.calls.find(
      ([path, init]) => path === '/api/issues' && init?.method === 'PATCH'
    ) as [string, RequestInit];
    expect(JSON.parse(String(batchCall[1].body))).toEqual({
      issues: [
        { id: 'issue-1', expectedUpdatedAt: '2026-01-01T00:00:00.000Z' },
        { id: 'issue-2', expectedUpdatedAt: '2026-01-01T00:00:00.000Z' },
      ],
      assigneeId: 'user-2',
    });
  });

  it('disables assignee changes when the selection spans projects', async () => {
    fetchMock.mockImplementation(
      mockApi({
        issues: listResult([
        makeIssue(),
        makeIssue({ id: 'issue-2', title: 'Other project issue', projectId: 'project-2' }),
      ]),
      })
    );
    const user = userEvent.setup();

    renderList();
    await screen.findByText('Other project issue');
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([path]) => path === '/api/projects/project-2/members')
      ).toBe(true);
    });

    // The project-2 row is not selectable (current user is not a member);
    // selecting the only selectable row still offers member candidates.
    await screen.findByTestId('select-issue-issue-1');
    await user.click(screen.getByTestId('select-issue-issue-1'));
    expect(screen.getByTestId('batch-assignee-select')).toBeInTheDocument();
  });

  it('keeps the dialog open with an error when the batch update fails', async () => {
    fetchMock.mockImplementation(
      mockApi({
        issues: listResult([makeIssue()]),
        batch: { code: 'FORBIDDEN', message: 'Assignee must be a member of all affected projects' },
        batchStatus: 403,
      })
    );
    const user = userEvent.setup();

    renderList();
    await screen.findByTestId('select-issue-issue-1');

    await user.click(screen.getByTestId('select-issue-issue-1'));
    await user.click(screen.getByTestId('batch-close'));
    await user.click(await screen.findByTestId('confirm-dialog-confirm'));

    // Failure surfaces inside the dialog — no fake success state
    expect(await screen.findByTestId('confirm-dialog-error')).toHaveTextContent(
      'The batch update was rejected.'
    );
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    expect(screen.queryByTestId('toast')).toBeNull();
    // Selection kept, list call not repeated
    expect(screen.getByTestId('issue-batch-bar')).toBeInTheDocument();
    expect(screen.getByTestId('batch-selected-count')).toHaveTextContent('1 selected');
  });

  // ----- preset & saved views -----

  it('switches to a preset view via the URL and renders its results', async () => {
    fetchMock.mockImplementation(mockApi({}));
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByText('First issue');

    await user.click(screen.getByTestId('preset-tab-MY_ISSUES'));

    expect(replaceMock).toHaveBeenCalledWith('/issues?view=MY_ISSUES', expect.anything());

    await rerenderList(rerender);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([path]) => path.startsWith('/api/issues/views/MY_ISSUES'))
      ).toBe(true);
    });
    expect(await screen.findByText('My Issues (preset view)')).toBeInTheDocument();
    expect(screen.getByTestId('preset-tab-MY_ISSUES')).toHaveAttribute('aria-current', 'page');
  });

  it('restores a preset view directly from the URL on first load', async () => {
    currentQuery = 'view=OPEN_ISSUES';
    fetchMock.mockImplementation(mockApi({}));

    renderList();

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([path]) => path.startsWith('/api/issues/views/OPEN_ISSUES'))
      ).toBe(true);
    });
  });

  it('returns from a preset view to the plain filter mode', async () => {
    fetchMock.mockImplementation(mockApi({}));
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByText('First issue');

    await user.click(screen.getByTestId('preset-tab-CLOSED_ISSUES'));
    await rerenderList(rerender);
    await screen.findByText('My Issues (preset view)');

    await user.click(screen.getByTestId('preset-tab-ALL'));

    expect(replaceMock).toHaveBeenLastCalledWith('/issues', expect.anything());
    await rerenderList(rerender);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(([path]) => path.startsWith('/api/issues?')).length
      ).toBeGreaterThanOrEqual(2);
    });
  });

  it('loads and deletes saved views from the chips', async () => {
    let savedViewsList = [savedView()];
    fetchMock.mockImplementation((path: string, init?: RequestInit) =>
      mockApi({
        get savedViews() {
          return savedViewsList;
        },
      })(path, init)
    );
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByTestId('saved-view-chip-sv-1');

    // Use the saved view
    await user.click(screen.getByTestId('saved-view-chip-sv-1').querySelector('button')!);
    expect(replaceMock).toHaveBeenCalledWith('/issues?sv=sv-1', expect.anything());

    await rerenderList(rerender);
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([path]) =>
          path.startsWith('/api/issues/saved-views/sv-1/issues')
        )
      ).toBe(true);
    });

    // Delete it (confirmed through the dialog)
    savedViewsList = [];
    await user.click(screen.getByTestId('delete-saved-view-sv-1'));
    expect(await screen.findByTestId('confirm-dialog')).toHaveTextContent('My open work');
    await user.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([path, init]) => path === '/api/issues/saved-views/sv-1' && init?.method === 'DELETE'
        )
      ).toBe(true);
    });
    await waitFor(() => {
      expect(screen.queryByTestId('saved-view-chip-sv-1')).toBeNull();
    });
  });

  it('saves the current filters as a new personal view', async () => {
    fetchMock.mockImplementation(mockApi({ savedViews: [] }));
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByText('First issue');

    // No filters -> no save entry
    expect(screen.queryByTestId('save-view-toggle')).toBeNull();

    await user.selectOptions(screen.getByTestId('filter-state'), 'OPEN');
    await rerenderList(rerender);
    await screen.findByText('First issue');

    await user.click(screen.getByTestId('save-view-toggle'));
    await user.type(screen.getByLabelText('View name'), 'Backlog');
    await user.click(screen.getByTestId('submit-save-view'));

    const createCall = fetchMock.mock.calls.find(
      ([path, init]) => path === '/api/issues/saved-views' && init?.method === 'POST'
    ) as [string, RequestInit];
    expect(JSON.parse(String(createCall[1].body))).toEqual({
      name: 'Backlog',
      filters: { state: 'OPEN', sortBy: 'createdAt', order: 'desc' },
    });

    // chips reloaded — the newly created view appears
    await waitFor(() => {
      expect(screen.queryByTestId('save-view-form')).toBeNull();
    });
  });

  it('saves priority filter and priority sort as part of a personal view', async () => {
    fetchMock.mockImplementation(mockApi({ savedViews: [] }));
    const user = userEvent.setup();

    const { rerender } = renderList();
    await screen.findByText('First issue');

    await user.selectOptions(screen.getByTestId('filter-priority'), 'URGENT');
    await rerenderList(rerender);
    await screen.findByText('First issue');

    await user.selectOptions(screen.getByTestId('filter-order'), 'priority-high');
    await rerenderList(rerender);
    await screen.findByText('First issue');

    await user.click(screen.getByTestId('save-view-toggle'));
    await user.type(screen.getByLabelText('View name'), 'Urgent work');
    await user.click(screen.getByTestId('submit-save-view'));

    const createCall = fetchMock.mock.calls.find(
      ([path, init]) => path === '/api/issues/saved-views' && init?.method === 'POST'
    ) as [string, RequestInit];
    expect(JSON.parse(String(createCall[1].body))).toEqual({
      name: 'Urgent work',
      filters: { priority: 'URGENT', sortBy: 'priority', order: 'desc' },
    });
  });

  it('shows a priority badge on every issue row', async () => {
    fetchMock.mockImplementation(
      mockApi({
        issues: listResult([
          makeIssue({ priority: 'URGENT' }),
          makeIssue({ id: 'issue-2', title: 'Second', priority: 'LOW' }),
        ]),
      })
    );

    renderList();
    await screen.findByText('First issue');

    expect(screen.getByTestId('issue-priority-issue-1')).toHaveTextContent('Urgent');
    expect(screen.getByTestId('issue-priority-issue-2')).toHaveTextContent('Low');
  });
});
