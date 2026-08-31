/**
 * Tests for the dashboard view (components/dashboard/DashboardView.tsx):
 * stats loading, project scope switching, close reason display, empty /
 * error states and quick links into the issue list.
 */

import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { DashboardView } from '@/components/dashboard/DashboardView';
import {
  installFetchMock,
  jsonResponse,
} from '@/__tests__/unit/helpers/fetch-mocks';

// Simulated URL state: router.replace updates currentQuery, and the test
// re-renders with rerender() so useSearchParams picks the new value up.
let currentQuery = '';
const replaceMock = jest.fn((url: string) => {
  currentQuery = url.split('?')[1] ?? '';
});

jest.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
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

function statsBody(overrides: Record<string, unknown> = {}) {
  return {
    total: 10,
    openCount: 6,
    closedCount: 4,
    closeReasonStats: {
      items: [
        { closeReason: 'COMPLETED', count: 3 },
        { closeReason: 'NOT_PLANNED', count: 1 },
      ],
      total: 4,
    },
    ...overrides,
  };
}

interface ApiOverrides {
  projects?: unknown[];
  stats?: unknown;
  statsStatus?: number;
}

function mockApi(o: ApiOverrides = {}) {
  return (path: string): Promise<Response> => {
    if (path === '/api/projects') {
      return Promise.resolve(
        jsonResponse(o.projects ?? [makeProject(), makeProject({ id: 'project-2', name: 'Project Two', key: 'TWO' })])
      );
    }
    if (path.startsWith('/api/issues/stats/dashboard')) {
      return Promise.resolve(jsonResponse(o.stats ?? statsBody(), o.statsStatus ?? 200));
    }
    return Promise.resolve(jsonResponse({}));
  };
}

function renderView() {
  return render(<DashboardView />);
}

async function rerenderView(rerender: (ui: ReactNode) => void) {
  await act(async () => {
    rerender(<DashboardView />);
  });
}

describe('DashboardView', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
    currentQuery = '';
    replaceMock.mockClear();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  // ----- loading & display -----

  it('loads and renders the total / open / closed numbers from the stats API', async () => {
    fetchMock.mockImplementation(mockApi({}));

    renderView();

    expect(await screen.findByTestId('stat-total')).toHaveTextContent('Total Issues10');
    expect(screen.getByTestId('stat-open')).toHaveTextContent('Open Issues6');
    expect(screen.getByTestId('stat-closed')).toHaveTextContent('Closed Issues4');
  });

  it('requests global stats (no projectId) by default', async () => {
    fetchMock.mockImplementation(mockApi({}));

    renderView();
    await screen.findByTestId('stat-total');

    const statsCall = fetchMock.mock.calls.find(([path]) =>
      path.startsWith('/api/issues/stats/dashboard')
    );
    expect(statsCall?.[0]).toBe('/api/issues/stats/dashboard');
    expect(screen.getByTestId('dashboard-scope-name')).toHaveTextContent('All projects');
  });

  it('renders the close reason distribution with zero-filled enum values', async () => {
    fetchMock.mockImplementation(mockApi({}));

    renderView();

    expect(await screen.findByTestId('stat-total')).toHaveTextContent('Total Issues10');
    expect(screen.getByTestId('close-reason-COMPLETED-count')).toHaveTextContent('3 · 75%');
    expect(screen.getByTestId('close-reason-NOT_PLANNED-count')).toHaveTextContent('1 · 25%');
    expect(screen.getByTestId('close-reason-DUPLICATE-count')).toHaveTextContent('0 · 0%');
  });

  it('shows an empty state with all zeros when there are no issues', async () => {
    fetchMock.mockImplementation(
      mockApi({
        stats: statsBody({
          total: 0,
          openCount: 0,
          closedCount: 0,
          closeReasonStats: { items: [], total: 0 },
        }),
      })
    );

    renderView();

    expect(await screen.findByTestId('stat-total')).toHaveTextContent('Total Issues0');
    expect(screen.getByTestId('stat-open')).toHaveTextContent('Open Issues0');
    expect(screen.getByTestId('stat-closed')).toHaveTextContent('Closed Issues0');
    expect(screen.getByTestId('empty-state')).toHaveTextContent('No issues yet');
    expect(screen.getByTestId('close-reason-COMPLETED-count')).toHaveTextContent('0 · 0%');
  });

  it('shows an error state with retry when the stats API fails', async () => {
    fetchMock.mockImplementationOnce(
      mockApi({ stats: { code: 'INTERNAL', message: 'boom' }, statsStatus: 500 })
    );
    const user = userEvent.setup();

    renderView();

    expect(await screen.findByTestId('error-state')).toHaveTextContent('Failed to load dashboard');
    // No stale or fabricated numbers while in error state
    expect(screen.queryByTestId('stat-total')).toBeNull();

    fetchMock.mockImplementation(mockApi({}));
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByTestId('stat-total')).toHaveTextContent('Total Issues10');
  });

  // ----- project scope -----

  it('offers only accessible projects as selector candidates', async () => {
    fetchMock.mockImplementation(mockApi({}));

    renderView();
    await screen.findByTestId('stat-total');

    const options = Array.from(
      screen.getByTestId('dashboard-project').querySelectorAll('option')
    ).map((o) => o.textContent);

    expect(options).toEqual(['All projects', 'ONE — Project One', 'TWO — Project Two']);
  });

  it('reloads scoped stats when a project is selected', async () => {
    fetchMock.mockImplementation(mockApi({}));
    const user = userEvent.setup();

    const { rerender } = renderView();
    await screen.findByTestId('stat-total');

    await user.selectOptions(screen.getByTestId('dashboard-project'), 'project-2');

    expect(replaceMock).toHaveBeenCalledWith('/dashboard?projectId=project-2', expect.anything());

    await rerenderView(rerender);

    const statsCalls = fetchMock.mock.calls.filter(([path]) =>
      path.startsWith('/api/issues/stats/dashboard')
    );
    expect(statsCalls[statsCalls.length - 1]?.[0]).toBe(
      '/api/issues/stats/dashboard?projectId=project-2'
    );
    expect(await screen.findByTestId('dashboard-scope-name')).toHaveTextContent('Project Two');
  });

  it('shows a unified not-found state for a project outside the accessible list', async () => {
    currentQuery = 'projectId=gone';
    fetchMock.mockImplementation(mockApi({}));
    const user = userEvent.setup();

    const { rerender } = renderView();

    expect(await screen.findByTestId('error-state')).toHaveTextContent('Project not found');
    expect(screen.queryByTestId('stat-total')).toBeNull();

    // Back to the accessible global scope
    await user.click(screen.getByRole('button', { name: 'View all projects' }));
    expect(replaceMock).toHaveBeenLastCalledWith('/dashboard', expect.anything());

    await rerenderView(rerender);
    expect(await screen.findByTestId('stat-total')).toHaveTextContent('Total Issues10');
  });

  // ----- quick links into the issue list -----

  it('links the stat cards to the issue list with the matching state filter', async () => {
    fetchMock.mockImplementation(mockApi({}));

    renderView();
    await screen.findByTestId('stat-total');

    expect(screen.getByTestId('stat-total')).toHaveAttribute('href', '/issues');
    expect(screen.getByTestId('stat-open')).toHaveAttribute('href', '/issues?state=OPEN');
    expect(screen.getByTestId('stat-closed')).toHaveAttribute('href', '/issues?state=CLOSED');
  });

  it('keeps projectId on the stat card links when a project is scoped', async () => {
    currentQuery = 'projectId=project-1';
    fetchMock.mockImplementation(mockApi({}));

    renderView();

    // Scoped from the URL on first load
    await screen.findByTestId('stat-total');
    const statsCalls = fetchMock.mock.calls.filter(([path]) =>
      path.startsWith('/api/issues/stats/dashboard')
    );
    expect(statsCalls[statsCalls.length - 1]?.[0]).toBe(
      '/api/issues/stats/dashboard?projectId=project-1'
    );

    expect(screen.getByTestId('stat-total')).toHaveAttribute('href', '/issues?projectId=project-1');
    expect(screen.getByTestId('stat-open')).toHaveAttribute(
      'href',
      '/issues?state=OPEN&projectId=project-1'
    );
    expect(screen.getByTestId('stat-closed')).toHaveAttribute(
      'href',
      '/issues?state=CLOSED&projectId=project-1'
    );
  });
});
