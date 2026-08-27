/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tests for GET /api/issues (list route parameter handling).
 */

import { GET } from '@/app/api/issues/route';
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

jest.mock('@/lib/services/issue', () => ({
  listIssuesWithFilters: jest.fn(),
  batchUpdateIssues: jest.fn(),
}));

const mockListIssuesWithFilters =
  listIssuesWithFilters as jest.MockedFunction<typeof listIssuesWithFilters>;

function request(query: string): any {
  return {
    url: `http://localhost:3000/api/issues${query}`,
    nextUrl: { searchParams: new URLSearchParams(query.replace(/^\?/, '')) },
  };
}

describe('Issue list API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockListIssuesWithFilters.mockResolvedValue({
      items: [],
      total: 0,
      pagination: { limit: 20, offset: 0, hasNextPage: false },
    });
  });

  it('passes absent optional filters as undefined (not null)', async () => {
    const response = await GET(request('?limit=5'));

    expect(response.status).toBe(200);
    const filters = mockListIssuesWithFilters.mock.calls[0][0];
    expect(filters.state).toBeUndefined();
    expect(filters.sortBy).toBe('createdAt'); // schema default applied
    expect(filters.order).toBe('desc'); // schema default applied
    expect(filters.limit).toBe(5);
  });

  it('passes through provided optional filters', async () => {
    const response = await GET(
      request('?projectId=11111111-1111-4111-8111-111111111111&state=CLOSED&order=asc')
    );
    expect(response.status).toBe(200);

    const filters = mockListIssuesWithFilters.mock.calls[0][0];
    expect(filters.projectId).toBe('11111111-1111-4111-8111-111111111111');
    expect(filters.state).toBe('CLOSED');
    expect(filters.order).toBe('asc');
  });

  it('returns 400 for an invalid state value', async () => {
    const response = await GET(request('?state=BOGUS'));

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.code).toBe('VALIDATION_ERROR');
    expect(mockListIssuesWithFilters).not.toHaveBeenCalled();
  });
});
