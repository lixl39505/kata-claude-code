/**
 * Tests for the user service (lib/services/users.ts).
 */

import { listUsersForCurrentUser, updateUserRoleForCurrentUser } from '@/lib/services/users';
import { getDb } from '@/lib/db';
import { listUsers, findUserById, updateUserRole, countUsersByRole } from '@/lib/db/users';
import { requireAuthenticatedUser } from '@/lib/services/auth';
import { createIssueAuditLog } from '@/lib/db/issue-audit-logs';
import { UnauthenticatedError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors';

jest.mock('@/lib/db', () => ({
  getDb: jest.fn(),
}));

jest.mock('@/lib/db/users', () => ({
  listUsers: jest.fn(),
  findUserById: jest.fn(),
  updateUserRole: jest.fn(),
  countUsersByRole: jest.fn(),
}));

jest.mock('@/lib/db/transaction', () => ({
  executeInTransactionAsync: jest.fn((db, callback) => callback(db)),
}));

jest.mock('@/lib/db/issue-audit-logs', () => ({
  createIssueAuditLog: jest.fn(),
}));

jest.mock('@/lib/services/auth', () => ({
  requireAuthenticatedUser: jest.fn(),
}));

const mockGetDb = getDb as jest.MockedFunction<typeof getDb>;
const mockListUsers = listUsers as jest.MockedFunction<typeof listUsers>;
const mockFindUserById = findUserById as jest.MockedFunction<typeof findUserById>;
const mockUpdateUserRole = updateUserRole as jest.MockedFunction<typeof updateUserRole>;
const mockCountUsersByRole = countUsersByRole as jest.MockedFunction<typeof countUsersByRole>;
const mockRequireAuthenticatedUser =
  requireAuthenticatedUser as jest.MockedFunction<typeof requireAuthenticatedUser>;
const mockCreateIssueAuditLog = createIssueAuditLog as jest.MockedFunction<typeof createIssueAuditLog>;

describe('User Service', () => {
  const mockUser = {
    id: 'user-1',
    email: 'alice@example.com',
    name: 'Alice',
    role: 'MEMBER' as const,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const mockAdminUser = {
    ...mockUser,
    id: 'admin-1',
    email: 'admin@example.com',
    role: 'ADMIN' as const,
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
          role: 'MEMBER' as const,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: null,
},
        {
          id: 'user-2',
          email: 'bob@example.com',
          passwordHash: 'another-hash',
          name: 'Bob',
          role: 'VIEWER' as const,
          createdAt: '2026-01-02T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
  deletedAt: null,
},
      ]);

      const result = await listUsersForCurrentUser();

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockListUsers).toHaveBeenCalledWith(mockDb);
      expect(result).toEqual({
        total: 2,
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
          {
            id: 'user-2',
            email: 'bob@example.com',
            name: 'Bob',
            role: 'VIEWER',
            isSystemAdmin: false,
            createdAt: '2026-01-02T00:00:00.000Z',
            updatedAt: '2026-01-02T00:00:00.000Z',
          },
        ],
      });
    });

    it('never leaks password hashes', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockListUsers.mockReturnValue([
        {
          id: 'user-1',
          email: 'alice@example.com',
          passwordHash: 'secret-hash',
          name: 'Alice',
          role: 'MEMBER' as const,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: null,
},
      ]);

      const result = await listUsersForCurrentUser();

      expect(result.items).toHaveLength(1);
      expect(JSON.stringify(result)).not.toContain('secret-hash');
      expect(JSON.stringify(result)).not.toContain('passwordHash');
    });

    it('throws UnauthenticatedError when not signed in', async () => {
      mockRequireAuthenticatedUser.mockRejectedValue(new UnauthenticatedError());

      await expect(listUsersForCurrentUser()).rejects.toThrow(UnauthenticatedError);
      expect(mockListUsers).not.toHaveBeenCalled();
    });
  });

  describe('updateUserRoleForCurrentUser', () => {
    it('lets an admin change another user role and writes an audit log', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockAdminUser);
      mockFindUserById.mockReturnValue({ ...mockUser, id: 'user-2', passwordHash: 'hash', role: 'MEMBER',
  deletedAt: null,
});
      mockUpdateUserRole.mockReturnValue({
        ...mockUser,
        id: 'user-2',
        passwordHash: 'hash',
        role: 'VIEWER',
        updatedAt: '2026-02-01T00:00:00.000Z',
  deletedAt: null,
});

      const result = await updateUserRoleForCurrentUser('user-2', { role: 'VIEWER' });

      expect(result).toEqual({
        id: 'user-2',
        role: 'VIEWER',
        updatedAt: '2026-02-01T00:00:00.000Z',
      });
      expect(mockCreateIssueAuditLog).toHaveBeenCalledWith(mockDb, {
        actorId: 'admin-1',
        targetUserId: 'user-2',
        action: 'USER_ROLE_CHANGED',
        fromRole: 'MEMBER',
        toRole: 'VIEWER',
      });
    });

    it('throws ForbiddenError when the caller is not an admin', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindUserById.mockReturnValue({ ...mockUser, id: 'user-2', passwordHash: 'hash', role: 'MEMBER',
  deletedAt: null,
});

      await expect(
        updateUserRoleForCurrentUser('user-2', { role: 'VIEWER' })
      ).rejects.toThrow(ForbiddenError);
      expect(mockUpdateUserRole).not.toHaveBeenCalled();
    });

    it('throws ForbiddenError when the caller is a viewer', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue({ ...mockUser, role: 'VIEWER' as const });

      await expect(
        updateUserRoleForCurrentUser('user-2', { role: 'MEMBER' })
      ).rejects.toThrow(ForbiddenError);
    });

    it('throws NotFoundError when the target user does not exist', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockAdminUser);
      mockFindUserById.mockReturnValue(null);

      await expect(
        updateUserRoleForCurrentUser('user-404', { role: 'MEMBER' })
      ).rejects.toThrow(NotFoundError);
    });

    it('throws ValidationError when demoting the last admin', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockAdminUser);
      mockFindUserById.mockReturnValue({ ...mockAdminUser, passwordHash: 'hash',
  deletedAt: null,
});
      mockCountUsersByRole.mockReturnValue(1); // only one admin left

      await expect(
        updateUserRoleForCurrentUser('admin-1', { role: 'MEMBER' })
      ).rejects.toThrow(ValidationError);
      expect(mockUpdateUserRole).not.toHaveBeenCalled();
    });

    it('allows demoting an admin while another admin remains', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockAdminUser);
      mockFindUserById.mockReturnValue({ ...mockAdminUser, id: 'admin-2', passwordHash: 'hash', role: 'ADMIN',
  deletedAt: null,
});
      mockCountUsersByRole.mockReturnValue(2);
      mockUpdateUserRole.mockReturnValue({
        ...mockAdminUser,
        id: 'admin-2',
        passwordHash: 'hash',
        role: 'MEMBER',
        updatedAt: '2026-02-01T00:00:00.000Z',
  deletedAt: null,
});

      const result = await updateUserRoleForCurrentUser('admin-2', { role: 'MEMBER' });

      expect(result.role).toBe('MEMBER');
    });
  });
});
