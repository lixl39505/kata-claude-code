/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tests for POST /api/auth/login
 *
 * Route-level coverage of the schema → service boundary: the bootstrap admin
 * login name must pass validation and reach the auth service (the alias →
 * placeholder-email resolution itself lives in the service tests).
 */

import { POST } from '@/app/api/auth/login/route';
import { login } from '@/lib/services/auth';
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

jest.mock('@/lib/services/auth', () => ({
  login: jest.fn(),
}));

const mockLogin = login as jest.MockedFunction<typeof login>;

function makeRequest(body: unknown): any {
  return {
    json: async () => body,
  };
}

const fakeUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'admin',
  name: 'Admin',
  role: 'ADMIN' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('POST /api/auth/login', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('accepts the bootstrap admin login name and returns the user', async () => {
    mockLogin.mockResolvedValue(fakeUser);

    const response = await POST(makeRequest({ email: 'admin', password: 'admin123' }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual(fakeUser);
    expect(mockLogin).toHaveBeenCalledWith('admin', 'admin123');
  });

  it('passes regular email credentials through to the service', async () => {
    mockLogin.mockResolvedValue({ ...fakeUser, email: 'alice@example.com', name: 'Alice' });

    const response = await POST(
      makeRequest({ email: 'alice@example.com', password: 'secret-password' })
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.email).toBe('alice@example.com');
    expect(mockLogin).toHaveBeenCalledWith('alice@example.com', 'secret-password');
  });

  it('returns 400 VALIDATION_ERROR for a non-email username other than the admin login name', async () => {
    const response = await POST(makeRequest({ email: 'root', password: 'whatever' }));
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.code).toBe('VALIDATION_ERROR');
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('returns 400 VALIDATION_ERROR when the password is missing', async () => {
    const response = await POST(makeRequest({ email: 'admin' }));
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.code).toBe('VALIDATION_ERROR');
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('returns 401 UNAUTHENTICATED for wrong credentials', async () => {
    mockLogin.mockRejectedValue(new UnauthenticatedError('Invalid email or password'));

    const response = await POST(makeRequest({ email: 'admin', password: 'wrong-password' }));
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.code).toBe('UNAUTHENTICATED');
  });
});
