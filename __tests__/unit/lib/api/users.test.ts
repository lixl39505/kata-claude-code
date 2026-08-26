/**
 * Tests for the user API client (lib/api/users.ts).
 */

import { fetchUsers } from '@/lib/api/users';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

describe('user API client', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('GETs /api/users and returns the bare array', async () => {
    const users = [
      {
        id: 'user-1',
        email: 'alice@example.com',
        name: 'Alice',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    fetchMock.mockResolvedValue(jsonResponse(users));

    const result = await fetchUsers();

    expect(result).toEqual(users);
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(path).toBe('/api/users');
    expect(init.method).toBeUndefined();
  });

  it('propagates unauthenticated errors', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ code: 'UNAUTHENTICATED', message: 'Authentication required' }, 401)
    );

    await expect(fetchUsers()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });
});
