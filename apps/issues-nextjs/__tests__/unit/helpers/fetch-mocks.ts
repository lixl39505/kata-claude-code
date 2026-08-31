/**
 * Shared fetch mocking helpers for frontend API client / component tests.
 */

type FetchImplementation = (input: string, init?: RequestInit) => Promise<Response>;

export type FetchMock = jest.MockedFunction<FetchImplementation>;

/**
 * Install a resettable global.fetch mock. Returns the mock for per-test setup.
 */
export function installFetchMock(): FetchMock {
  const fetchMock = jest.fn() as unknown as FetchMock;
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

/**
 * Build a minimal JSON Response-like object.
 */
export function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

/**
 * Build a Response-like object whose json() rejects (non-JSON body).
 */
export function nonJsonResponse(status: number): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      throw new SyntaxError('Unexpected token');
    },
  } as unknown as Response;
}

/**
 * Standard fake user matching the actual /api/auth/me response shape.
 */
export const fakeCurrentUser = {
  id: 'user-1',
  email: 'alice@example.com',
  name: 'Alice',
  role: 'MEMBER',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
} as const;
