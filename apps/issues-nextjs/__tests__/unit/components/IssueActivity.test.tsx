/**
 * Tests for the issue activity section (components/issues/IssueActivity.tsx):
 * audit log rendering, action mapping, actor fallback, load-more and states.
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IssueActivity } from '@/components/issues/IssueActivity';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

function makeLog(overrides: Record<string, unknown> = {}) {
  return {
    id: 'log-1',
    action: 'ISSUE_CREATED',
    actorId: 'user-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function auditResult(items: unknown[], total = items.length) {
  return { items, total };
}

// Mirrors the resolver IssueDetail passes in: members first, raw id fallback.
const names: Record<string, string> = { 'user-1': 'Alice', 'user-2': 'Bob' };
const resolveActorName = (actorId: string) => names[actorId] ?? actorId;

interface ApiOverrides {
  logs?: unknown;
  logsByIssue?: Record<string, unknown>;
  status?: number;
}

function mockApi(o: ApiOverrides = {}) {
  return (path: string): Promise<Response> => {
    const match = path.match(/\/issues\/([^/]+)\/audit-logs/);
    if (match) {
      const logs = o.logsByIssue?.[match[1]] ?? o.logs ?? auditResult([makeLog()]);
      return Promise.resolve(jsonResponse(logs, o.status ?? 200));
    }
    return Promise.resolve(jsonResponse({}));
  };
}

function renderActivity(props: { projectId?: string; issueId?: string } = {}) {
  return render(
    <IssueActivity
      projectId={props.projectId ?? 'project-1'}
      issueId={props.issueId ?? 'issue-1'}
      resolveActorName={resolveActorName}
    />
  );
}

describe('IssueActivity', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('loads and renders actor, action copy and formatted time', async () => {
    fetchMock.mockImplementation(
      mockApi({ logs: auditResult([makeLog({ action: 'ISSUE_STATUS_CHANGED', actorId: 'user-2' })]) })
    );

    renderActivity();

    const row = await screen.findByTestId('activity-log-1');
    expect(row).toHaveTextContent('Bob');
    expect(row).toHaveTextContent('Changed issue state');
    const time = screen.getByTestId('activity-log-1-time');
    expect(time).toHaveTextContent(new Date('2026-01-01T00:00:00.000Z').toLocaleString());
    expect(time).toHaveAttribute('title', '2026-01-01T00:00:00.000Z');
  });

  it('renders entries in the order returned by the API (newest first)', async () => {
    fetchMock.mockImplementation(
      mockApi({
        logs: auditResult([
          makeLog({ id: 'log-2', createdAt: '2026-01-02T00:00:00.000Z' }),
          makeLog({ id: 'log-1', createdAt: '2026-01-01T00:00:00.000Z' }),
        ]),
      })
    );

    renderActivity();

    await screen.findByTestId('activity-list');
    const ids = Array.from(screen.getByTestId('activity-list').querySelectorAll('li')).map(
      (li) => li.getAttribute('data-testid')
    );
    expect(ids).toEqual(['activity-log-2', 'activity-log-1']);
  });

  it('maps every known audit action to readable copy', async () => {
    const cases: Array<[string, string]> = [
      ['ISSUE_CREATED', 'Created issue'],
      ['ISSUE_STATUS_CHANGED', 'Changed issue state'],
      ['ISSUE_ASSIGNEE_CHANGED', 'Changed assignee'],
      ['ISSUE_TITLE_CHANGED', 'Updated title'],
      ['ISSUE_DESCRIPTION_CHANGED', 'Updated description'],
      ['ISSUE_COMMENT_DELETED', 'Deleted comment'],
      ['PROJECT_MEMBER_ADDED', 'Added project member'],
      ['PROJECT_MEMBER_REMOVED', 'Removed project member'],
      ['PROJECT_ARCHIVED', 'Archived project'],
    ];
    fetchMock.mockImplementation(
      mockApi({
        logs: auditResult(
          cases.map(([action], i) => makeLog({ id: `log-${i}`, action }))
        ),
      })
    );

    renderActivity();

    for (let i = 0; i < cases.length; i += 1) {
      expect(await screen.findByTestId(`activity-log-${i}`)).toHaveTextContent(cases[i][1]);
    }
  });

  it('falls back to the raw action name for unknown actions without crashing', async () => {
    fetchMock.mockImplementation(
      mockApi({ logs: auditResult([makeLog({ action: 'SOMETHING_NEW' })]) })
    );

    renderActivity();

    expect(await screen.findByTestId('activity-log-1')).toHaveTextContent('SOMETHING_NEW');
  });

  it('shows the member name when known and degrades to the raw actorId when not', async () => {
    fetchMock.mockImplementation(
      mockApi({
        logs: auditResult([makeLog({ id: 'log-a', actorId: 'user-2' }), makeLog({ id: 'log-b', actorId: 'user-gone' })]),
      })
    );

    renderActivity();

    expect(await screen.findByTestId('activity-log-a')).toHaveTextContent('Bob');
    expect(screen.getByTestId('activity-log-b')).toHaveTextContent('user-gone');
  });

  it('loads earlier entries and stops at the end', async () => {
    const firstPage = Array.from({ length: 20 }, (_, i) => makeLog({ id: `log-${i}` }));
    const secondPage = Array.from({ length: 5 }, (_, i) => makeLog({ id: `log-${20 + i}` }));
    fetchMock.mockImplementation((path: string) => {
      if (path.includes('offset=0')) {
        return Promise.resolve(jsonResponse(auditResult(firstPage, 25)));
      }
      return Promise.resolve(jsonResponse(auditResult(secondPage, 25)));
    });
    const user = userEvent.setup();

    renderActivity();

    expect(await screen.findByTestId('activity-log-0')).toBeInTheDocument();

    await user.click(screen.getByTestId('activity-load-more'));

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([p]) => p.includes('offset=20'))).toBe(true);
    });
    expect(await screen.findByTestId('activity-log-24')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByTestId('activity-load-more')).toBeNull();
    });
  });

  it('keeps loaded entries and shows a retryable error when loading more fails', async () => {
    const firstPage = Array.from({ length: 20 }, (_, i) => makeLog({ id: `log-${i}` }));
    fetchMock.mockImplementation((path: string) => {
      if (path.includes('offset=0')) {
        return Promise.resolve(jsonResponse(auditResult(firstPage, 25)));
      }
      return Promise.resolve(jsonResponse({ code: 'INTERNAL', message: 'boom' }, 500));
    });
    const user = userEvent.setup();

    renderActivity();
    await screen.findByTestId('activity-log-19');

    await user.click(screen.getByTestId('activity-load-more'));

    expect(await screen.findByTestId('activity-more-error')).toBeInTheDocument();
    expect(screen.getByTestId('activity-load-more')).toBeInTheDocument();
    expect(screen.getByTestId('activity-list').querySelectorAll('li')).toHaveLength(20);
  });

  it('shows an empty state when the issue has no audit entries', async () => {
    fetchMock.mockImplementation(mockApi({ logs: auditResult([]) }));

    renderActivity();

    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No activity yet');
  });

  it('shows a scoped error state with retry when loading fails', async () => {
    fetchMock.mockImplementationOnce(
      mockApi({ logs: { code: 'INTERNAL', message: 'boom' }, status: 500 })
    );
    const user = userEvent.setup();

    renderActivity();

    expect(await screen.findByTestId('error-state')).toHaveTextContent('Failed to load activity');
    expect(screen.queryByTestId('activity-list')).toBeNull();

    fetchMock.mockImplementation(mockApi({}));
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByTestId('activity-log-1')).toBeInTheDocument();
  });

  it('clears the previous issue’s entries when the issue changes', async () => {
    fetchMock.mockImplementation(
      mockApi({
        logsByIssue: {
          'issue-1': auditResult([makeLog({ id: 'log-a' })]),
          'issue-2': auditResult([makeLog({ id: 'log-b', action: 'ISSUE_TITLE_CHANGED' })]),
        },
      })
    );

    const { rerender } = renderActivity();
    await screen.findByTestId('activity-log-a');

    rerender(
      <IssueActivity
        projectId="project-1"
        issueId="issue-2"
        resolveActorName={resolveActorName}
      />
    );

    expect(await screen.findByTestId('activity-log-b')).toHaveTextContent('Updated title');
    expect(screen.queryByTestId('activity-log-a')).toBeNull();
    const statsCall = fetchMock.mock.calls.find(([p]) => p.includes('/issues/issue-2/audit-logs'));
    expect(statsCall?.[0]).toContain('offset=0');
  });

  it('renders no edit or delete affordances (read-only)', async () => {
    fetchMock.mockImplementation(mockApi({ logs: auditResult([makeLog()]) }));

    renderActivity();

    await screen.findByTestId('activity-list');

    const section = screen.getByTestId('issue-activity');
    expect(section.querySelectorAll('button')).toHaveLength(0);
    expect(section.querySelectorAll('a')).toHaveLength(0);
    expect(screen.queryByTestId('activity-load-more')).toBeNull();
  });
});
