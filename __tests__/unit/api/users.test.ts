/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tests for GET /api/users
 */

import { GET } from '@/app/api/users/route';
import { listUsersForCurrentUser } from '@/lib/services/users';
import { UnauthenticatedError } from '@/lib/errors';

jest.mock('next/server', () => ({
  NextRequest: class MockNextRequest {
    url: string;
    constructor(url: string) {
      this.url = url;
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

jest.mock('@/lib/services/users', () => ({
  listUsersForCurrentUser: jest.fn(),
}));

const mockListUsersForCurrentUser =
  listUsersForCurrentUser as jest.MockedFunction<typeof listUsersForCurrentUser>;

describe('Users API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns the user list (with roles) for authenticated callers', async () => {
    mockListUsersForCurrentUser.mockResolvedValue({
      items: [
        {
          id: 'user-1',
          email: 'alice@example.com',
          name: 'Alice',
          role: 'MEMBER',
          isSystemAdmin: false,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      total: 1,
    });

    const response = await GET({} as any);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({
      items: [
        {
          id: 'user-1',
          email: 'alice@example.com',
          name: 'Alice',
          role: 'MEMBER',
          isSystemAdmin: false,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      total: 1,
    });
  });

  it('returns 401 when not authenticated', async () => {
    mockListUsersForCurrentUser.mockRejectedValue(new UnauthenticatedError());

    const response = await GET({} as any);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.code).toBe('UNAUTHENTICATED');
  });
});
