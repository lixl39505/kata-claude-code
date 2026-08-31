/**
 * Tests for the central RBAC helpers (lib/services/permissions.ts).
 */

import {
  isAdmin,
  isViewer,
  requireWriteAccess,
  requireAdmin,
  canAccessProject,
  requireProjectAccess,
  readableProjectIds,
} from '@/lib/services/permissions';
import { getDb } from '@/lib/db';
import {
  isProjectMember,
  findProjectIdsByUserId,
} from '@/lib/db/project-members';
import { ForbiddenError } from '@/lib/errors';
import type { AuthenticatedUser } from '@/lib/services/auth';

jest.mock('@/lib/db', () => ({
  getDb: jest.fn(),
}));

jest.mock('@/lib/db/project-members', () => ({
  isProjectMember: jest.fn(),
  findProjectIdsByUserId: jest.fn(),
}));

const mockGetDb = getDb as jest.MockedFunction<typeof getDb>;
const mockIsProjectMember = isProjectMember as jest.MockedFunction<typeof isProjectMember>;
const mockFindProjectIdsByUserId =
  findProjectIdsByUserId as jest.MockedFunction<typeof findProjectIdsByUserId>;

function makeUser(role: 'ADMIN' | 'MEMBER' | 'VIEWER'): AuthenticatedUser {
  return {
    id: 'user-1',
    email: 'user@example.com',
    name: 'User One',
    role,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('permissions', () => {
  const mockDb = {} as ReturnType<typeof getDb>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetDb.mockReturnValue(mockDb);
  });

  describe('role predicates', () => {
    it('identifies admins and viewers', () => {
      expect(isAdmin(makeUser('ADMIN'))).toBe(true);
      expect(isAdmin(makeUser('MEMBER'))).toBe(false);
      expect(isViewer(makeUser('VIEWER'))).toBe(true);
      expect(isViewer(makeUser('MEMBER'))).toBe(false);
    });
  });

  describe('requireWriteAccess', () => {
    it('allows ADMIN and MEMBER', () => {
      expect(() => requireWriteAccess(makeUser('ADMIN'))).not.toThrow();
      expect(() => requireWriteAccess(makeUser('MEMBER'))).not.toThrow();
    });

    it('rejects VIEWER', () => {
      expect(() => requireWriteAccess(makeUser('VIEWER'))).toThrow(ForbiddenError);
    });
  });

  describe('requireAdmin', () => {
    it('allows only ADMIN', () => {
      expect(() => requireAdmin(makeUser('ADMIN'))).not.toThrow();
      expect(() => requireAdmin(makeUser('MEMBER'))).toThrow(ForbiddenError);
      expect(() => requireAdmin(makeUser('VIEWER'))).toThrow(ForbiddenError);
    });
  });

  describe('project access', () => {
    it('grants ADMIN access to any project without membership', () => {
      mockIsProjectMember.mockReturnValue(false);

      expect(canAccessProject(makeUser('ADMIN'), 'project-1')).toBe(true);
      expect(() => requireProjectAccess(makeUser('ADMIN'), 'project-1')).not.toThrow();
      expect(mockIsProjectMember).not.toHaveBeenCalled();
    });

    it('grants MEMBER access only to their projects', () => {
      mockIsProjectMember.mockReturnValue(true);
      expect(canAccessProject(makeUser('MEMBER'), 'project-1')).toBe(true);

      mockIsProjectMember.mockReturnValue(false);
      expect(canAccessProject(makeUser('MEMBER'), 'project-2')).toBe(false);
      expect(() => requireProjectAccess(makeUser('MEMBER'), 'project-2')).toThrow(
        ForbiddenError
      );
    });

    it('grants VIEWER read access to their projects (read is not write)', () => {
      mockIsProjectMember.mockReturnValue(true);
      expect(canAccessProject(makeUser('VIEWER'), 'project-1')).toBe(true);
    });
  });

  describe('readableProjectIds', () => {
    it('returns null (no restriction) for ADMIN', () => {
      expect(readableProjectIds(makeUser('ADMIN'))).toBeNull();
      expect(mockFindProjectIdsByUserId).not.toHaveBeenCalled();
    });

    it('returns membership ids for MEMBER / VIEWER', () => {
      mockFindProjectIdsByUserId.mockReturnValue(['project-1']);

      expect(readableProjectIds(makeUser('MEMBER'))).toEqual(['project-1']);
      expect(readableProjectIds(makeUser('VIEWER'))).toEqual(['project-1']);
      expect(mockFindProjectIdsByUserId).toHaveBeenCalledWith(mockDb, 'user-1');
    });
  });
});
