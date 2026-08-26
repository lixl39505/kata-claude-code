/**
 * Tests for the notification API client (lib/api/notifications.ts).
 */

import { fetchUnreadCount } from '@/lib/api/notifications';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

describe('notification API client', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  describe('fetchUnreadCount', () => {
    it('GETs /api/notifications/unread-count and returns the count', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ count: 7 }));

      const count = await fetchUnreadCount();

      expect(count).toBe(7);
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/notifications/unread-count');
      expect(init.method).toBeUndefined();
    });

    it('propagates unauthenticated errors', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'UNAUTHENTICATED', message: 'Authentication required' }, 401)
      );

      await expect(fetchUnreadCount()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    });
  });
});
