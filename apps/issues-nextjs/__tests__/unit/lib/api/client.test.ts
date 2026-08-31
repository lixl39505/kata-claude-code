/**
 * Tests for the frontend API client base (lib/api/client.ts).
 */

import { apiFetch, ApiClientError } from '@/lib/api/client';
import {
  installFetchMock,
  jsonResponse,
  nonJsonResponse,
} from '@/__tests__/unit/helpers/fetch-mocks';

describe('apiFetch', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  describe('happy path', () => {
    it('returns the parsed JSON body', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ count: 3 }));

      const result = await apiFetch<{ count: number }>('/api/notifications/unread-count');

      expect(result).toEqual({ count: 3 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('sends JSON headers and serializes object bodies', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ success: true }));

      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: { email: 'a@example.com', password: 'secret' },
      });

      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/auth/login');
      expect(init.method).toBe('POST');
      expect(init.body).toBe(JSON.stringify({ email: 'a@example.com', password: 'secret' }));
      expect(init.headers).toMatchObject({
        Accept: 'application/json',
        'Content-Type': 'application/json',
      });
    });

    it('does not set Content-Type when no body is sent', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ ok: true }));

      await apiFetch<never>('/api/auth/me');

      const init = fetchMock.mock.calls[0][1] as RequestInit;
      expect(init.headers).toMatchObject({ Accept: 'application/json' });
      expect(init.headers).not.toHaveProperty('Content-Type');
    });
  });

  describe('error paths', () => {
    it('throws ApiClientError with code from the unified error body on 401', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          { code: 'UNAUTHENTICATED', message: 'Authentication required', requestId: 'req-1' },
          401
        )
      );

      const promise = apiFetch<never>('/api/auth/me');

      await expect(promise).rejects.toBeInstanceOf(ApiClientError);
      const error = await promise.catch((err: ApiClientError) => err);
      expect(error.code).toBe('UNAUTHENTICATED');
      expect(error.status).toBe(401);
      expect(error.message).toBe('Authentication required');
      expect(error.requestId).toBe('req-1');
    });

    it('maps status to code when the error body has no code', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ message: 'boom' }, 500));

      const error = await apiFetch<never>('/api/auth/me').catch((err: ApiClientError) => err);

      expect(error).toBeInstanceOf(ApiClientError);
      expect(error.code).toBe('INTERNAL');
      expect(error.status).toBe(500);
    });

    it('keeps the server message and adds a fallback when missing', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ code: 'INTERNAL' }, 500));

      const error = await apiFetch<never>('/api/auth/me').catch((err: ApiClientError) => err);

      expect(error.code).toBe('INTERNAL');
      expect(error.message).toBe('Something went wrong. Please try again.');
    });

    it('handles non-JSON error bodies predictably', async () => {
      fetchMock.mockResolvedValue(nonJsonResponse(502));

      const error = await apiFetch<never>('/api/auth/me').catch((err: ApiClientError) => err);

      expect(error).toBeInstanceOf(ApiClientError);
      expect(error.code).toBe('INTERNAL');
      expect(error.status).toBe(502);
    });

    it('maps network failures to NETWORK_ERROR', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      const error = await apiFetch<never>('/api/auth/me').catch((err: ApiClientError) => err);

      expect(error).toBeInstanceOf(ApiClientError);
      expect(error.code).toBe('NETWORK_ERROR');
      expect(error.status).toBe(0);
    });

    it('maps a bare 403 without code to FORBIDDEN', async () => {
      fetchMock.mockResolvedValue(nonJsonResponse(403));

      const error = await apiFetch<never>('/api/projects').catch((err: ApiClientError) => err);

      expect(error.code).toBe('FORBIDDEN');
      expect(error.status).toBe(403);
    });

    it('dispatches the session-expired event on a non-auth 401 UNAUTHENTICATED', async () => {
      const listener = jest.fn();
      window.addEventListener('auth:session-expired', listener);
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'UNAUTHENTICATED', message: 'Authentication required' }, 401)
      );

      await apiFetch<never>('/api/projects').catch(() => undefined);

      expect(listener).toHaveBeenCalledTimes(1);
      window.removeEventListener('auth:session-expired', listener);
    });

    it('does not dispatch the session-expired event for auth endpoints', async () => {
      const listener = jest.fn();
      window.addEventListener('auth:session-expired', listener);
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'UNAUTHENTICATED', message: 'Authentication required' }, 401)
      );

      // A failed login is a wrong-credentials 401, not session expiry
      await apiFetch<never>('/api/auth/login', { method: 'POST', body: {} }).catch(
        () => undefined
      );

      expect(listener).not.toHaveBeenCalled();
      window.removeEventListener('auth:session-expired', listener);
    });

    it('does not dispatch the session-expired event on other error codes', async () => {
      const listener = jest.fn();
      window.addEventListener('auth:session-expired', listener);
      fetchMock.mockResolvedValue(jsonResponse({ code: 'FORBIDDEN' }, 403));

      await apiFetch<never>('/api/projects').catch(() => undefined);

      expect(listener).not.toHaveBeenCalled();
      window.removeEventListener('auth:session-expired', listener);
    });
  });
});
