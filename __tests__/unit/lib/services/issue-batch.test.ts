import { batchUpdateIssues } from '@/lib/services/issue';
import { getDb } from '@/lib/db';
import { requireAuthenticatedUser } from '@/lib/services/auth';
import {
  NotFoundError,
  ForbiddenError,
  InvalidStateTransitionError,
  ConflictError,
} from '@/lib/errors';
import type { BatchUpdateIssuesInput } from '@/lib/validators/issue';

// Mock dependencies
jest.mock('@/lib/db', () => ({
  getDb: jest.fn(),
  executeInTransactionAsync: jest.fn((db, callback) => callback(db)),
}));

jest.mock('@/lib/services/auth', () => ({
  requireAuthenticatedUser: jest.fn(),
}));

jest.mock('@/lib/db/issues', () => ({
  findIssueById: jest.fn(),
  updateIssue: jest.fn(),
}));

jest.mock('@/lib/db/projects', () => ({
  findProjectById: jest.fn(),
}));

jest.mock('@/lib/db/users', () => ({
  findUserById: jest.fn(),
}));

jest.mock('@/lib/db/issue-audit-logs', () => ({
  createIssueAuditLog: jest.fn(),
}));

jest.mock('@/lib/db/project-members', () => ({
  isProjectMember: jest.fn(() => true),
}));

const mockGetDb = getDb as jest.MockedFunction<typeof getDb>;
const mockRequireAuthenticatedUser = requireAuthenticatedUser as jest.MockedFunction<typeof requireAuthenticatedUser>;

import { findIssueById, updateIssue } from '@/lib/db/issues';
import { findUserById } from '@/lib/db/users';
import { createIssueAuditLog } from '@/lib/db/issue-audit-logs';
import { isProjectMember } from '@/lib/db/project-members';

const mockFindIssueById = findIssueById as jest.MockedFunction<typeof findIssueById>;
const mockUpdateIssue = updateIssue as jest.MockedFunction<typeof updateIssue>;
const mockFindUserById = findUserById as jest.MockedFunction<typeof findUserById>;
const mockCreateIssueAuditLog = createIssueAuditLog as jest.MockedFunction<typeof createIssueAuditLog>;
const mockIsProjectMember = isProjectMember as jest.MockedFunction<typeof isProjectMember>;

describe('Issue Batch Operations', () => {
  const mockUser = {
    id: 'user-123',
    email: 'test@example.com',
    name: 'Test User',
    role: 'ADMIN' as const,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  const mockIssue1 = {
    id: 'issue-1',
    projectId: 'project-123',
    title: 'First Issue',
    description: 'Description 1',
    status: 'OPEN',
    closeReason: null,
    priority: 'MEDIUM',
    createdById: 'user-123',
    assigneeId: null,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  const mockIssue2 = {
    id: 'issue-2',
    projectId: 'project-123',
    title: 'Second Issue',
    description: 'Description 2',
    status: 'OPEN',
    closeReason: null,
    priority: 'MEDIUM',
    createdById: 'user-123',
    assigneeId: 'user-456',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-02T00:00:00.000Z',
  };

  const mockIssue3 = {
    id: 'issue-3',
    projectId: 'project-123',
    title: 'Third Issue',
    description: 'Description 3',
    status: 'CLOSED',
    closeReason: 'COMPLETED',
    priority: 'MEDIUM',
    createdById: 'user-123',
    assigneeId: null,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-03T00:00:00.000Z',
  };

  const mockAssignee = {
    id: 'user-789',
    email: 'assignee@example.com',
    passwordHash: 'hashed-password',
    name: 'Assignee User',
    role: 'MEMBER' as const,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  deletedAt: null,
};

  const mockDb = {} as ReturnType<typeof getDb>;

  /** Build a batch target from an issue fixture (the version the user saw). */
  const target = (issue: { id: string; updatedAt: string }) => ({
    id: issue.id,
    expectedUpdatedAt: issue.updatedAt,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetDb.mockReturnValue(mockDb);
    mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
    mockIsProjectMember.mockReturnValue(true);

    // Default mock implementation for updateIssue
    mockUpdateIssue.mockImplementation((db, id, fields) => ({
      id,
      projectId: 'project-123',
      title: 'Updated Issue',
      description: null,
      status: fields.status || 'OPEN',
      closeReason: fields.closeReason || null,
      priority: 'MEDIUM',
    createdById: 'user-123',
      assigneeId: fields.assigneeId !== undefined ? fields.assigneeId : null,
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-02T00:00:00.000Z',
    }));
  });

  describe('batchUpdateIssues - State Updates', () => {
    it('should batch update issue states successfully', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1), target(mockIssue2)],
        state: 'CLOSED',
      };

      // Clear previous mocks and set up fresh
      mockFindIssueById.mockClear();
      mockFindIssueById.mockImplementation((db, id) => {
        if (id === 'issue-1') return mockIssue1;
        if (id === 'issue-2') return mockIssue2;
        return null;
      });

      const result = await batchUpdateIssues(input);

      expect(result).toEqual({
        success: true,
        updatedCount: 2,
      });
      expect(mockCreateIssueAuditLog).toHaveBeenCalledTimes(2);
    });

    it('should pass each target expectedUpdatedAt to the optimistic lock', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1), target(mockIssue2)],
        state: 'CLOSED',
      };

      mockFindIssueById.mockClear();
      mockFindIssueById.mockImplementation((db, id) => {
        if (id === 'issue-1') return mockIssue1;
        if (id === 'issue-2') return mockIssue2;
        return null;
      });

      await batchUpdateIssues(input);

      expect(mockUpdateIssue).toHaveBeenCalledTimes(2);
      expect(mockUpdateIssue).toHaveBeenNthCalledWith(
        1,
        mockDb,
        'issue-1',
        { status: 'CLOSED', closeReason: 'COMPLETED' },
        mockIssue1.updatedAt
      );
      expect(mockUpdateIssue).toHaveBeenNthCalledWith(
        2,
        mockDb,
        'issue-2',
        { status: 'CLOSED', closeReason: 'COMPLETED' },
        mockIssue2.updatedAt
      );
    });

    it('should reopen multiple issues successfully', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue3)],
        state: 'OPEN',
      };

      mockFindIssueById.mockReturnValue(mockIssue3);

      const result = await batchUpdateIssues(input);

      expect(result).toEqual({
        success: true,
        updatedCount: 1,
      });
      expect(mockCreateIssueAuditLog).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'ISSUE_STATUS_CHANGED',
          fromStatus: 'CLOSED',
          toStatus: 'OPEN',
        })
      );
    });

    it('should throw InvalidStateTransitionError for invalid transitions', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue3)],
        state: 'CLOSED',
      };

      mockFindIssueById.mockReturnValue(mockIssue3);

      await expect(batchUpdateIssues(input)).rejects.toThrow(InvalidStateTransitionError);
    });
  });

  describe('batchUpdateIssues - Assignee Updates', () => {
    it('should batch update assignees successfully', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1), target(mockIssue3)],
        assigneeId: 'user-789',
      };

      mockFindIssueById.mockClear();
      mockFindIssueById.mockImplementation((db, id) => {
        if (id === 'issue-1') return mockIssue1;
        if (id === 'issue-3') return mockIssue3;
        return null;
      });

      mockFindUserById.mockReturnValue(mockAssignee);
      mockIsProjectMember.mockReturnValue(true);

      const result = await batchUpdateIssues(input);

      expect(result).toEqual({
        success: true,
        updatedCount: 2,
      });
      expect(mockCreateIssueAuditLog).toHaveBeenCalledTimes(2);
    });

    it('should clear assignees when set to null', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue2)],
        assigneeId: null,
      };

      mockFindIssueById.mockReturnValue(mockIssue2);

      const result = await batchUpdateIssues(input);

      expect(result).toEqual({
        success: true,
        updatedCount: 1,
      });
      expect(mockCreateIssueAuditLog).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'ISSUE_ASSIGNEE_CHANGED',
          fromAssigneeId: 'user-456',
          toAssigneeId: null,
        })
      );
    });

    it('should throw NotFoundError when assignee does not exist', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1)],
        assigneeId: 'non-existent-user',
      };

      mockFindIssueById.mockReturnValue(mockIssue1);
      mockFindUserById.mockReturnValue(null);

      await expect(batchUpdateIssues(input)).rejects.toThrow(NotFoundError);
    });

    it('should throw ForbiddenError when assignee is not project member', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1)],
        assigneeId: 'user-789',
      };

      mockFindIssueById.mockReturnValue(mockIssue1);
      mockFindUserById.mockReturnValue(mockAssignee);
      mockIsProjectMember.mockReturnValue(false);

      await expect(batchUpdateIssues(input)).rejects.toThrow(ForbiddenError);
    });
  });

  describe('batchUpdateIssues - Mixed Updates', () => {
    it('should update both state and assignee in single batch', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1)],
        state: 'CLOSED',
        assigneeId: 'user-789',
      };

      mockFindIssueById.mockReturnValue(mockIssue1);
      mockFindUserById.mockReturnValue(mockAssignee);
      mockIsProjectMember.mockReturnValue(true);

      const result = await batchUpdateIssues(input);

      expect(result).toEqual({
        success: true,
        updatedCount: 1,
      });
      expect(mockCreateIssueAuditLog).toHaveBeenCalledTimes(2); // One for state, one for assignee
    });
  });

  describe('batchUpdateIssues - Optimistic Locking', () => {
    const conflictOn = (issueId: string) => {
      const error = new Error('Issue has been modified by another user') as Error & {
        code: string;
        currentIssue?: unknown;
      };
      error.code = 'CONFLICT';
      error.currentIssue = { ...mockIssue2, updatedAt: '2024-01-09T00:00:00.000Z' };
      mockUpdateIssue.mockImplementation((db, id) => {
        if (id === issueId) throw error;
        return { ...mockIssue1, updatedAt: '2024-01-05T00:00:00.000Z' };
      });
      return error;
    };

    it('should throw ConflictError when the first target has a stale version', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1), target(mockIssue2)],
        state: 'CLOSED',
      };

      mockFindIssueById.mockClear();
      mockFindIssueById.mockImplementation((db, id) => {
        if (id === 'issue-1') return mockIssue1;
        if (id === 'issue-2') return mockIssue2;
        return null;
      });
      conflictOn('issue-1');

      await expect(batchUpdateIssues(input)).rejects.toThrow(ConflictError);
      // The first update already conflicted — the second must never run
      expect(mockUpdateIssue).toHaveBeenCalledTimes(1);
    });

    it('should throw ConflictError when a middle target has a stale version', async () => {
      const mockIssue0 = { ...mockIssue1, id: 'issue-0', updatedAt: '2024-01-04T00:00:00.000Z' };
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue0), target(mockIssue1), target(mockIssue2)],
        state: 'CLOSED',
      };

      mockFindIssueById.mockClear();
      mockFindIssueById.mockImplementation((db, id) => {
        if (id === 'issue-0') return mockIssue0;
        if (id === 'issue-1') return mockIssue1;
        if (id === 'issue-2') return mockIssue2;
        return null;
      });
      conflictOn('issue-1');

      await expect(batchUpdateIssues(input)).rejects.toThrow(ConflictError);
      // issue-0 ran before the conflict; the transaction rollback is verified
      // against a real database in issue-batch-rollback.test.ts
      expect(mockUpdateIssue).toHaveBeenCalledTimes(2);
      expect(mockUpdateIssue).not.toHaveBeenCalledWith(
        expect.anything(),
        'issue-2',
        expect.anything(),
        expect.anything()
      );
    });

    it('should throw ConflictError when the last target has a stale version', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1), target(mockIssue2)],
        state: 'CLOSED',
      };

      mockFindIssueById.mockClear();
      mockFindIssueById.mockImplementation((db, id) => {
        if (id === 'issue-1') return mockIssue1;
        if (id === 'issue-2') return mockIssue2;
        return null;
      });
      conflictOn('issue-2');

      await expect(batchUpdateIssues(input)).rejects.toThrow(
        'Some issues were modified after the list was loaded. The batch update was not applied. Please reload and try again.'
      );
    });

    it('should reject even for an ADMIN with a stale version (no bypass)', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1)],
        state: 'CLOSED',
      };

      mockFindIssueById.mockReturnValue(mockIssue1);
      conflictOn('issue-1');

      expect(mockUser.role).toBe('ADMIN'); // the batch user is an admin
      await expect(batchUpdateIssues(input)).rejects.toThrow(ConflictError);
    });
  });

  describe('batchUpdateIssues - Role rules', () => {
    it('should reject batch operations from a VIEWER', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue({ ...mockUser, role: 'VIEWER' as const });

      await expect(
        batchUpdateIssues({ issues: [target(mockIssue1)], state: 'CLOSED' })
      ).rejects.toThrow(ForbiddenError);
    });

    it('should reject a MEMBER batch state change on an issue not assigned to them', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue({ ...mockUser, role: 'MEMBER' as const });
      mockFindIssueById.mockReturnValue({
        ...mockIssue1,
        assigneeId: 'user-456', // assigned to someone else
      });

      await expect(
        batchUpdateIssues({ issues: [target(mockIssue1)], state: 'CLOSED' })
      ).rejects.toThrow(ForbiddenError);
      expect(mockUpdateIssue).not.toHaveBeenCalled();
    });

    it('should allow a MEMBER batch state change on issues assigned to them', async () => {
      const memberIssue = { ...mockIssue1, assigneeId: mockUser.id };
      mockRequireAuthenticatedUser.mockResolvedValue({ ...mockUser, role: 'MEMBER' as const });
      mockFindIssueById.mockReturnValue(memberIssue);
      mockUpdateIssue.mockImplementation((_db, _id, fields) => ({
        ...mockIssue1,
        ...fields,
      }));

      const result = await batchUpdateIssues({
        issues: [target(memberIssue)],
        state: 'CLOSED',
      });

      expect(result.updatedCount).toBe(1);
    });
  });

  describe('batchUpdateIssues - Permission Control', () => {
    it('should throw ForbiddenError when user lacks access to issue', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1)],
        state: 'CLOSED',
      };

      mockFindIssueById.mockReturnValue(mockIssue1);
      mockRequireAuthenticatedUser.mockResolvedValue({ ...mockUser, role: 'MEMBER' as const });
      mockIsProjectMember.mockReturnValue(false);

      await expect(batchUpdateIssues(input)).rejects.toThrow(ForbiddenError);
    });

    it('should validate access for each issue individually', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1), target(mockIssue2)],
        state: 'CLOSED',
      };

      mockFindIssueById.mockClear();
      mockFindIssueById.mockImplementation((db, id) => {
        if (id === 'issue-1') return mockIssue1;
        if (id === 'issue-2') return mockIssue2;
        return null;
      });

      mockIsProjectMember.mockClear();
      mockIsProjectMember.mockReturnValue(true); // All tests pass for access

      const result = await batchUpdateIssues(input);

      expect(result).toEqual({
        success: true,
        updatedCount: 2,
      });
    });
  });

  describe('batchUpdateIssues - Error Handling', () => {
    it('should throw NotFoundError when issue does not exist', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [{ id: 'non-existent-issue', expectedUpdatedAt: '2024-01-01T00:00:00.000Z' }],
        state: 'CLOSED',
      };

      mockFindIssueById.mockReturnValue(null);

      await expect(batchUpdateIssues(input)).rejects.toThrow(NotFoundError);
    });

    it('should throw ValidationError when issues is empty', async () => {
      const input = {
        issues: [],
        state: 'CLOSED',
      } as BatchUpdateIssuesInput;

      // This should be caught by schema validation before reaching service
      const { batchUpdateIssuesSchema } = await import('@/lib/validators/issue');
      expect(() => batchUpdateIssuesSchema.parse(input)).toThrow();
    });

    it('should fail when no update fields are provided', async () => {
      const input = {
        issues: [target(mockIssue1)],
      } as BatchUpdateIssuesInput;

      // This should be caught by schema validation before reaching service
      const { batchUpdateIssuesSchema } = await import('@/lib/validators/issue');
      expect(() => batchUpdateIssuesSchema.parse(input)).toThrow();
    });
  });

  describe('batchUpdateIssues - Edge Cases', () => {
    it('should handle single issue in batch', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1)],
        state: 'CLOSED',
      };

      mockFindIssueById.mockReturnValue(mockIssue1);

      const result = await batchUpdateIssues(input);

      expect(result).toEqual({
        success: true,
        updatedCount: 1,
      });
    });

    it('should handle multiple issues from different projects', async () => {
      const mockIssueFromOtherProject = {
        ...mockIssue1,
        id: 'issue-4',
        projectId: 'project-456',
      };

      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue1), target(mockIssueFromOtherProject)],
        state: 'CLOSED',
      };

      mockFindIssueById.mockClear();
      mockFindIssueById.mockImplementation((db, id) => {
        if (id === 'issue-1') return mockIssue1;
        if (id === 'issue-4') return mockIssueFromOtherProject;
        return null;
      });

      mockIsProjectMember.mockReturnValue(true);

      const result = await batchUpdateIssues(input);

      expect(result).toEqual({
        success: true,
        updatedCount: 2,
      });
    });

    it('should not write audit logs when values do not change', async () => {
      const input: BatchUpdateIssuesInput = {
        issues: [target(mockIssue3)],
        assigneeId: null,
      };

      mockFindIssueById.mockReturnValue(mockIssue3);

      const result = await batchUpdateIssues(input);

      expect(result).toEqual({
        success: true,
        updatedCount: 1,
      });
      // Should not write audit log since assignee was already null
      expect(mockCreateIssueAuditLog).not.toHaveBeenCalled();
    });
  });
});
