/**
 * Tests for the auth API client (lib/api/auth.ts).
 */

import { fetchCurrentUser, loginUser, logoutUser } from '@/lib/api/auth';
import {
  installFetchMock,
  jsonResponse,
  fakeCurrentUser,
} from '@/__tests__/unit/helpers/fetch-mocks';

describe('auth API client', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  describe('fetchCurrentUser', () => {
    it('GETs /api/auth/me and returns the current user', async () => {
      fetchMock.mockResolvedValue(jsonResponse(fakeCurrentUser));

      const user = await fetchCurrentUser();

      expect(user).toEqual(fakeCurrentUser);
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/auth/me');
      expect(init.method).toBeUndefined();
      expect(init.body).toBeUndefined();
    });

    it('propagates unauthenticated errors', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'UNAUTHENTICATED', message: 'Authentication required' }, 401)
      );

      await expect(fetchCurrentUser()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    });
  });

  describe('loginUser', () => {
    it('POSTs credentials to /api/auth/login', async () => {
      fetchMock.mockResolvedValue(jsonResponse(fakeCurrentUser));

      const user = await loginUser({ email: 'alice@example.com', password: 'secret' });

      expect(user).toEqual(fakeCurrentUser);
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/auth/login');
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body as string)).toEqual({
        email: 'alice@example.com',
        password: 'secret',
      });
    });
  });

  describe('logoutUser', () => {
    it('POSTs /api/auth/logout', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ success: true }));

      const result = await logoutUser();

      expect(result).toEqual({ success: true });
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/auth/logout');
      expect(init.method).toBe('POST');
    });
  });
});
