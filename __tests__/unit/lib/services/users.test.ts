/**
 * Tests for the user service (lib/services/users.ts).
 */

import { listUsersForCurrentUser } from '@/lib/services/users';
import { getDb } from '@/lib/db';
import { listUsers } from '@/lib/db/users';
import { requireAuthenticatedUser } from '@/lib/services/auth';
import { UnauthenticatedError } from '@/lib/errors';

jest.mock('@/lib/db', () => ({
  getDb: jest.fn(),
}));

jest.mock('@/lib/db/users', () => ({
  listUsers: jest.fn(),
}));

jest.mock('@/lib/services/auth', () => ({
  requireAuthenticatedUser: jest.fn(),
}));

const mockGetDb = getDb as jest.MockedFunction<typeof getDb>;
const mockListUsers = listUsers as jest.MockedFunction<typeof listUsers>;
const mockRequireAuthenticatedUser =
  requireAuthenticatedUser as jest.MockedFunction<typeof requireAuthenticatedUser>;

describe('User Service', () => {
  const mockUser = {
    id: 'user-1',
    email: 'alice@example.com',
    name: 'Alice',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const mockDb = {} as ReturnType<typeof getDb>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetDb.mockReturnValue(mockDb);
  });

  describe('listUsersForCurrentUser', () => {
    it('returns all users for an authenticated caller', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockListUsers.mockReturnValue([
        {
          id: 'user-1',
          email: 'alice@example.com',
          passwordHash: 'secret-hash',
          name: 'Alice',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'user-2',
          email: 'bob@example.com',
          passwordHash: 'another-hash',
          name: 'Bob',
          createdAt: '2026-01-02T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
        },
      ]);

      const result = await listUsersForCurrentUser();

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockListUsers).toHaveBeenCalledWith(mockDb);
      expect(result).toEqual([
        {
          id: 'user-1',
          email: 'alice@example.com',
          name: 'Alice',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'user-2',
          email: 'bob@example.com',
          name: 'Bob',
          createdAt: '2026-01-02T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
        },
      ]);
    });

    it('never leaks password hashes', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockListUsers.mockReturnValue([
        {
          id: 'user-1',
          email: 'alice@example.com',
          passwordHash: 'secret-hash',
          name: 'Alice',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ]);

      const result = await listUsersForCurrentUser();

      expect(result).toHaveLength(1);
      expect(JSON.stringify(result)).not.toContain('secret-hash');
      expect(JSON.stringify(result)).not.toContain('passwordHash');
    });

    it('throws UnauthenticatedError when not signed in', async () => {
      mockRequireAuthenticatedUser.mockRejectedValue(new UnauthenticatedError());

      await expect(listUsersForCurrentUser()).rejects.toThrow(UnauthenticatedError);
      expect(mockListUsers).not.toHaveBeenCalled();
    });
  });
});
