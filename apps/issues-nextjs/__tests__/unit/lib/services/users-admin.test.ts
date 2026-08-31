/**
 * Admin user management service tests: user creation, password resets and
 * the membership-scoped project listing, plus the bootstrap-admin
 * protections around role changes.
 */

import {
  createUserForAdmin,
  resetUserPassword,
  listMyProjectsForCurrentUser,
  updateUserRoleForCurrentUser,
} from '@/lib/services/users';
import { getDb } from '@/lib/db';
import {
  findUserByEmailIncludingDeleted,
  findUserById,
  createUser,
  updateUser,
  updateUserRole,
  countUsersByRole,
} from '@/lib/db/users';
import { findProjectIdsByUserId } from '@/lib/db/project-members';
import { findProjectsByIds } from '@/lib/db/projects';
import { BOOTSTRAP_ADMIN_EMAIL } from '@/lib/db/bootstrap';
import { verifyPassword } from '@/lib/auth/password';
import { requireAuthenticatedUser } from '@/lib/services/auth';
import { createIssueAuditLog } from '@/lib/db/issue-audit-logs';
import {
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
} from '@/lib/errors';

jest.mock('@/lib/db', () => ({ getDb: jest.fn() }));
jest.mock('@/lib/db/transaction', () => ({
  executeInTransactionAsync: jest.fn((db, callback) => callback(db)),
}));
jest.mock('@/lib/db/users', () => ({
  listUsers: jest.fn(),
  findUserByEmailIncludingDeleted: jest.fn(),
  findUserById: jest.fn(),
  createUser: jest.fn(),
  updateUser: jest.fn(),
  updateUserRole: jest.fn(),
  softDeleteUser: jest.fn(),
  purgeDeletedUserData: jest.fn(),
  countUsersByRole: jest.fn(),
}));
jest.mock('@/lib/db/project-members', () => ({
  findProjectIdsByUserId: jest.fn(),
}));
jest.mock('@/lib/db/projects', () => ({
  findProjectsByIds: jest.fn(),
}));
jest.mock('@/lib/db/issue-audit-logs', () => ({
  createIssueAuditLog: jest.fn(),
}));
jest.mock('@/lib/services/auth', () => ({
  requireAuthenticatedUser: jest.fn(),
}));

const mockGetDb = getDb as jest.MockedFunction<typeof getDb>;
const mockFindEmail = findUserByEmailIncludingDeleted as jest.MockedFunction<typeof findUserByEmailIncludingDeleted>;
const mockFindUserById = findUserById as jest.MockedFunction<typeof findUserById>;
const mockCreateUser = createUser as jest.MockedFunction<typeof createUser>;
const mockUpdateUser = updateUser as jest.MockedFunction<typeof updateUser>;
const mockUpdateUserRole = updateUserRole as jest.MockedFunction<typeof updateUserRole>;
const mockCountUsersByRole = countUsersByRole as jest.MockedFunction<typeof countUsersByRole>;
const mockFindProjectIds = findProjectIdsByUserId as jest.MockedFunction<typeof findProjectIdsByUserId>;
const mockFindProjectsByIds = findProjectsByIds as jest.MockedFunction<typeof findProjectsByIds>;
const mockRequireAuthenticatedUser = requireAuthenticatedUser as jest.MockedFunction<typeof requireAuthenticatedUser>;
const mockCreateIssueAuditLog = createIssueAuditLog as jest.MockedFunction<typeof createIssueAuditLog>;

const admin = {
  id: 'admin-1',
  email: 'admin@x.com',
  name: 'Admin',
  role: 'ADMIN' as const,
  createdAt: 'T',
  updatedAt: 'T',
};
const member = { ...admin, id: 'member-1', role: 'MEMBER' as const };
const viewer = { ...admin, id: 'viewer-1', role: 'VIEWER' as const };
const bootstrap = { ...admin, id: 'bootstrap-1', email: BOOTSTRAP_ADMIN_EMAIL };

const fullUser = (u: Omit<typeof admin, 'role'> & { role: 'ADMIN' | 'MEMBER' | 'VIEWER' }) => ({
  ...u,
  passwordHash: 'hash',
  deletedAt: null,
});

describe('createUserForAdmin', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetDb.mockReturnValue({} as never);
    mockRequireAuthenticatedUser.mockResolvedValue(admin);
    mockFindEmail.mockReturnValue(null);
    mockCreateUser.mockImplementation(((_db, data) => ({
      id: 'new-1',
      ...data,
      createdAt: 'T',
      updatedAt: 'T',
      deletedAt: null,
    })) as typeof createUser);
  });

  it('creates MEMBER / VIEWER / ADMIN users with a hashed password and audits the creation', async () => {
    for (const role of ['MEMBER', 'VIEWER', 'ADMIN'] as const) {
      const result = await createUserForAdmin({
        name: 'New',
        email: `new-${role}@x.com`,
        role,
        password: 'long-enough-password',
      });
      expect(result.role).toBe(role);
      expect(result.isSystemAdmin).toBe(false);
    }

    expect(mockCreateUser).toHaveBeenCalledTimes(3);
    // Password is hashed, never stored raw
    for (const call of mockCreateUser.mock.calls) {
      expect(call[1].passwordHash).not.toBe('long-enough-password');
      await expect(verifyPassword('long-enough-password', call[1].passwordHash)).resolves.toBe(true);
    }
    expect(mockCreateIssueAuditLog).toHaveBeenCalledWith(expect.anything(), {
      actorId: 'admin-1',
      targetUserId: 'new-1',
      action: 'USER_CREATED',
      fromRole: null,
      toRole: 'MEMBER',
    });
  });

  it('rejects a duplicate email (including soft-deleted rows)', async () => {
    mockFindEmail.mockReturnValue(fullUser(member));

    await expect(
      createUserForAdmin({ name: 'Dup', email: member.email, role: 'MEMBER', password: 'long-enough-password' })
    ).rejects.toThrow(ConflictError);
    expect(mockCreateUser).not.toHaveBeenCalled();
  });

  it('rejects non-admin callers', async () => {
    mockRequireAuthenticatedUser.mockResolvedValue(member);

    await expect(
      createUserForAdmin({ name: 'N', email: 'n@x.com', role: 'VIEWER', password: 'long-enough-password' })
    ).rejects.toThrow(ForbiddenError);
  });
});

describe('resetUserPassword', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetDb.mockReturnValue({} as never);
    mockRequireAuthenticatedUser.mockResolvedValue(admin);
    mockUpdateUser.mockImplementation(((_db, id) => fullUser({ ...member, id })) as typeof updateUser);
  });

  it('resets a regular user password without the old one and audits it', async () => {
    mockFindUserById.mockReturnValue(fullUser(member));

    await resetUserPassword(member.id, { newPassword: 'brand-new-password' });

    expect(mockUpdateUser).toHaveBeenCalledWith(expect.anything(), member.id, {
      passwordHash: expect.any(String),
    });
    const storedHash = mockUpdateUser.mock.calls[0][2].passwordHash as string;
    await expect(verifyPassword('brand-new-password', storedHash)).resolves.toBe(true);

    expect(mockCreateIssueAuditLog).toHaveBeenCalledWith(expect.anything(), {
      actorId: 'admin-1',
      targetUserId: member.id,
      action: 'USER_PASSWORD_RESET',
    });
    // No password material in the audit payload
    expect(JSON.stringify(mockCreateIssueAuditLog.mock.calls)).not.toContain('brand-new-password');
  });

  it('allows the bootstrap admin to reset its own password', async () => {
    mockRequireAuthenticatedUser.mockResolvedValue(bootstrap);
    mockFindUserById.mockReturnValue(fullUser(bootstrap));

    await expect(
      resetUserPassword(bootstrap.id, { newPassword: 'brand-new-password' })
    ).resolves.toMatchObject({ success: true });
  });

  it('forbids other admins from resetting the bootstrap admin password', async () => {
    mockFindUserById.mockReturnValue(fullUser(bootstrap));

    await expect(
      resetUserPassword(bootstrap.id, { newPassword: 'brand-new-password' })
    ).rejects.toThrow(ForbiddenError);
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it('rejects non-admin callers and unknown users', async () => {
    mockRequireAuthenticatedUser.mockResolvedValue(viewer);
    mockFindUserById.mockReturnValue(fullUser(member));
    await expect(
      resetUserPassword(member.id, { newPassword: 'brand-new-password' })
    ).rejects.toThrow(ForbiddenError);

    mockRequireAuthenticatedUser.mockResolvedValue(admin);
    mockFindUserById.mockReturnValue(null);
    await expect(
      resetUserPassword('missing', { newPassword: 'brand-new-password' })
    ).rejects.toThrow(NotFoundError);
  });
});

describe('updateUserRoleForCurrentUser bootstrap protection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetDb.mockReturnValue({} as never);
    mockRequireAuthenticatedUser.mockResolvedValue(admin);
  });

  it('refuses to demote the bootstrap admin', async () => {
    mockFindUserById.mockReturnValue(fullUser(bootstrap));

    await expect(
      updateUserRoleForCurrentUser(bootstrap.id, { role: 'MEMBER' })
    ).rejects.toThrow(ForbiddenError);
    expect(mockUpdateUserRole).not.toHaveBeenCalled();
  });

  it('keeps the last-admin protection for regular admins', async () => {
    mockFindUserById.mockReturnValue(fullUser(admin));
    mockCountUsersByRole.mockReturnValue(1);

    await expect(
      updateUserRoleForCurrentUser(admin.id, { role: 'MEMBER' })
    ).rejects.toThrow(ValidationError);
  });
});

describe('listMyProjectsForCurrentUser', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetDb.mockReturnValue({} as never);
  });

  it('returns only explicit memberships — even for an ADMIN', async () => {
    mockRequireAuthenticatedUser.mockResolvedValue(admin);
    mockFindProjectIds.mockReturnValue(['p1']);
    mockFindProjectsByIds.mockReturnValue([
      { id: 'p1', ownerId: 'x', name: 'Alpha', key: 'A', description: null, archived: false, createdAt: 'T', updatedAt: 'T' },
    ] as never);

    const result = await listMyProjectsForCurrentUser();

    expect(result.items).toEqual([{ id: 'p1', name: 'Alpha', key: 'A', archived: false }]);
    expect(mockFindProjectIds).toHaveBeenCalledWith(expect.anything(), admin.id);
  });

  it('returns an empty list for a user without memberships', async () => {
    mockRequireAuthenticatedUser.mockResolvedValue(viewer);
    mockFindProjectIds.mockReturnValue([]);
    mockFindProjectsByIds.mockReturnValue([]);

    const result = await listMyProjectsForCurrentUser();
    expect(result).toEqual({ items: [], total: 0 });
  });
});
