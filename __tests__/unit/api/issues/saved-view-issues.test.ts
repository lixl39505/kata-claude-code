/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tests for GET /api/issues/saved-views/:id/issues.
 */

import { GET } from '@/app/api/issues/saved-views/[id]/issues/route';
import { getFiltersFromSavedView } from '@/lib/services/saved-view';
import { listIssuesWithFilters } from '@/lib/services/issue';

jest.mock('next/server', () => ({
  NextRequest: class MockNextRequest {
    url: string;
    constructor(url: string) {
      this.url = url;
    }
    get nextUrl() {
      return {
        searchParams: new URLSearchParams(this.url.split('?')[1] || ''),
      };
    }
  },
  NextResponse: {
    json: (data: unknown, init?: { status?: number }) => ({
      status: init?.status || 200,
      json: async () => data,
    }),
  },
}));

jest.mock('@/lib/logger', () => ({
  getRequestId: jest.fn(() => 'test-request-id'),
  logInfo: jest.fn(),
  logError: jest.fn(),
}));

jest.mock('@/lib/services/saved-view', () => ({
  getFiltersFromSavedView: jest.fn(),
}));

jest.mock('@/lib/services/issue', () => ({
  listIssuesWithFilters: jest.fn(),
}));

const mockGetFilters = getFiltersFromSavedView as jest.MockedFunction<
  typeof getFiltersFromSavedView
>;
const mockListIssuesWithFilters =
  listIssuesWithFilters as jest.MockedFunction<typeof listIssuesWithFilters>;

function request(query: string): any {
  return {
    url: `http://localhost:3000/api/issues/saved-views/sv-1/issues${query}`,
    nextUrl: { searchParams: new URLSearchParams(query.replace(/^\?/, '')) },
  };
}

describe('Saved view issues API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockListIssuesWithFilters.mockResolvedValue({
      items: [],
      total: 0,
      pagination: { limit: 20, offset: 0, hasNextPage: false },
    });
  });

  it('defaults missing sort fields of stored filters', async () => {
    // Stored filters are parsed straight from JSON and may omit sort fields
    mockGetFilters.mockResolvedValue({
      projectId: '11111111-1111-4111-8111-111111111111',
    } as any);

    const response = await GET(request('?limit=10&offset=0'), {
      params: Promise.resolve({ id: 'sv-1' }),
    });

    expect(response.status).toBe(200);
    const filters = mockListIssuesWithFilters.mock.calls[0][0];
    expect(filters.sortBy).toBe('createdAt');
    expect(filters.order).toBe('desc');
    expect(filters.projectId).toBe('11111111-1111-4111-8111-111111111111');
    expect(filters.limit).toBe(10);
  });

  it('keeps explicit sort fields from the saved view', async () => {
    mockGetFilters.mockResolvedValue({
      sortBy: 'createdAt',
      order: 'asc',
    } as any);

    await GET(request(''), { params: Promise.resolve({ id: 'sv-1' }) });

    const filters = mockListIssuesWithFilters.mock.calls[0][0];
    expect(filters.order).toBe('asc');
  });
});
