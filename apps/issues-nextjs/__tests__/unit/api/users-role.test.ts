/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tests for PATCH /api/users/:id/role
 */

import { PATCH } from '@/app/api/users/[id]/role/route';
import { updateUserRoleForCurrentUser } from '@/lib/services/users';
import {
  UnauthenticatedError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '@/lib/errors';
import { ZodError } from 'zod';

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
  updateUserRoleForCurrentUser: jest.fn(),
}));

const mockUpdateUserRole =
  updateUserRoleForCurrentUser as jest.MockedFunction<typeof updateUserRoleForCurrentUser>;

function makeRequest(body: unknown): any {
  return {
    json: async () => body,
  };
}

function makeParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

// A stable UUID-shaped id for valid-path tests
const TARGET_ID = '11111111-1111-4111-8111-111111111111';

describe('PATCH /api/users/:id/role', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('updates the role and returns the persisted result', async () => {
    mockUpdateUserRole.mockResolvedValue({
      id: TARGET_ID,
      role: 'VIEWER',
      updatedAt: '2026-02-01T00:00:00.000Z',
    });

    const response = await PATCH(
      makeRequest({ role: 'VIEWER' }),
      makeParams(TARGET_ID)
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({
      id: TARGET_ID,
      role: 'VIEWER',
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    expect(mockUpdateUserRole).toHaveBeenCalledWith(TARGET_ID, {
      role: 'VIEWER',
    });
  });

  it('returns 400 VALIDATION_ERROR for an illegal role value (e.g. OTHER-like input)', async () => {
    const response = await PATCH(
      makeRequest({ role: 'SUPERUSER' }),
      makeParams(TARGET_ID)
    );
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.code).toBe('VALIDATION_ERROR');
    expect(mockUpdateUserRole).not.toHaveBeenCalled();
  });

  it('returns 400 for an invalid user id', async () => {
    const response = await PATCH(
      makeRequest({ role: 'MEMBER' }),
      makeParams('not-a-uuid')
    );
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.code).toBe('VALIDATION_ERROR');
  });

  it('returns 401 when not authenticated', async () => {
    mockUpdateUserRole.mockRejectedValue(new UnauthenticatedError());

    const response = await PATCH(
      makeRequest({ role: 'MEMBER' }),
      makeParams(TARGET_ID)
    );

    expect(response.status).toBe(401);
  });

  it('returns 403 when the caller is not an admin', async () => {
    mockUpdateUserRole.mockRejectedValue(new ForbiddenError('Only admins can perform this action'));

    const response = await PATCH(
      makeRequest({ role: 'MEMBER' }),
      makeParams(TARGET_ID)
    );
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.code).toBe('FORBIDDEN');
  });

  it('returns 404 when the target user does not exist', async () => {
    mockUpdateUserRole.mockRejectedValue(new NotFoundError('User'));

    const response = await PATCH(
      makeRequest({ role: 'MEMBER' }),
      makeParams(TARGET_ID)
    );

    expect(response.status).toBe(404);
  });

  it('returns 400 when demoting the last admin', async () => {
    mockUpdateUserRole.mockRejectedValue(
      new ValidationError('Cannot demote the last admin of the system')
    );

    const response = await PATCH(
      makeRequest({ role: 'MEMBER' }),
      makeParams(TARGET_ID)
    );
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.code).toBe('VALIDATION_ERROR');
  });

  it('maps unexpected validation issues to VALIDATION_ERROR', async () => {
    mockUpdateUserRole.mockRejectedValue(new ZodError([]));

    const response = await PATCH(
      makeRequest({ role: 'MEMBER' }),
      makeParams(TARGET_ID)
    );

    expect(response.status).toBe(400);
  });
});
