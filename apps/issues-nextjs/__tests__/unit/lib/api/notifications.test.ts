/**
 * Tests for the notification API client (lib/api/notifications.ts).
 */

import {
  fetchUnreadCount,
  fetchNotifications,
  markNotificationRead,
  markNotificationsRead,
} from '@/lib/api/notifications';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

describe('notification API client', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  describe('fetchNotifications', () => {
    it('GETs /api/notifications with limit/offset and optional isRead', async () => {
      const body = { items: [], total: 0 };
      fetchMock.mockResolvedValue(jsonResponse(body));

      const result = await fetchNotifications({ limit: 10, offset: 20, isRead: false });

      expect(result).toEqual(body);
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/notifications?limit=10&offset=20&isRead=false');
      expect(init.method).toBeUndefined();
    });

    it('defaults limit/offset and omits isRead when not provided', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ items: [], total: 0 }));

      await fetchNotifications();

      const [path] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/notifications?limit=20&offset=0');
    });
  });

  describe('markNotificationRead', () => {
    it('PATCHs the single-read endpoint', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ success: true, notification: { id: 'n-1', isRead: true } })
      );

      const result = await markNotificationRead('n-1');

      expect(result.success).toBe(true);
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/notifications/n-1/read');
      expect(init.method).toBe('PATCH');
    });

    it('propagates forbidden errors for other users notifications', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'FORBIDDEN', message: 'Not yours' }, 403)
      );

      await expect(markNotificationRead('n-1')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
  });

  describe('markNotificationsRead', () => {
    it('PATCHes ids for a bulk read', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ success: true, updatedCount: 2 }));

      const result = await markNotificationsRead(['n-1', 'n-2']);

      expect(result.updatedCount).toBe(2);
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/notifications/read');
      expect(init.method).toBe('PATCH');
      expect(init.body).toBe(JSON.stringify({ ids: ['n-1', 'n-2'] }));
    });

    it('sends an empty body to mark everything as read', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ success: true, updatedCount: 5 }));

      await markNotificationsRead();

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(init.body).toBe(JSON.stringify({}));
    });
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
