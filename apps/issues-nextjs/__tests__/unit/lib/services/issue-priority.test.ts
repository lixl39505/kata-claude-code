/**
 * Issue priority service tests: creation defaults, RBAC on updates,
 * optimistic locking, and audit semantics of ISSUE_PRIORITY_CHANGED.
 */

import { createIssueInProject, updateIssuePriority } from '@/lib/services/issue';
import { getDb } from '@/lib/db';
import { requireAuthenticatedUser } from '@/lib/services/auth';
import { ConflictError, ForbiddenError } from '@/lib/errors';
import type { UpdateIssuePriorityInput } from '@/lib/validators/issue';

jest.mock('@/lib/db', () => ({
  getDb: jest.fn(),
  executeInTransactionAsync: jest.fn((db, callback) => callback(db)),
}));

jest.mock('@/lib/services/auth', () => ({
  requireAuthenticatedUser: jest.fn(),
}));

jest.mock('@/lib/db/issues', () => ({
  createIssue: jest.fn(),
  findIssuesByProjectId: jest.fn(),
  findIssueById: jest.fn(),
  updateIssue: jest.fn(),
  findIssuesWithFilters: jest.fn(),
  countIssuesWithFilters: jest.fn(),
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
  isProjectMember: jest.fn(),
}));

jest.mock('@/lib/services/notification', () => ({
  createAssigneeChangedNotification: jest.fn(),
}));

const mockGetDb = getDb as jest.MockedFunction<typeof getDb>;
const mockRequireAuthenticatedUser = requireAuthenticatedUser as jest.MockedFunction<typeof requireAuthenticatedUser>;

import { createIssue as createIssueDb, findIssueById, updateIssue as updateIssueDb } from '@/lib/db/issues';
import { findProjectById } from '@/lib/db/projects';
import { createIssueAuditLog } from '@/lib/db/issue-audit-logs';
import { isProjectMember } from '@/lib/db/project-members';

const mockCreateIssueDb = createIssueDb as jest.MockedFunction<typeof createIssueDb>;
const mockFindIssueById = findIssueById as jest.MockedFunction<typeof findIssueById>;
const mockUpdateIssueDb = updateIssueDb as jest.MockedFunction<typeof updateIssueDb>;
const mockFindProjectById = findProjectById as jest.MockedFunction<typeof findProjectById>;
const mockCreateIssueAuditLog = createIssueAuditLog as jest.MockedFunction<typeof createIssueAuditLog>;
const mockIsProjectMember = isProjectMember as jest.MockedFunction<typeof isProjectMember>;

describe('Issue Priority', () => {
  const admin = {
    id: 'admin-1',
    email: 'admin@test.com',
    name: 'Admin',
    role: 'ADMIN' as const,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  const member = { ...admin, id: 'member-1', email: 'member@test.com', role: 'MEMBER' as const };
  const viewer = { ...admin, id: 'viewer-1', email: 'viewer@test.com', role: 'VIEWER' as const };

  const project = {
    id: 'project-1',
    ownerId: 'admin-1',
    name: 'Project',
    key: 'P1',
    description: null,
    archived: false,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  // An issue the member did NOT create and is NOT assigned to — priority
  // remains editable for project members (team attribute)
  const issue = {
    id: 'issue-1',
    projectId: 'project-1',
    title: 'Some issue',
    description: null,
    status: 'OPEN',
    closeReason: null,
    priority: 'LOW',
    createdById: 'someone-else',
    assigneeId: 'someone-else',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  const mockDb = {} as ReturnType<typeof getDb>;

  const input = (priority: UpdateIssuePriorityInput['priority']): UpdateIssuePriorityInput => ({
    priority,
    expectedUpdatedAt: issue.updatedAt,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetDb.mockReturnValue(mockDb);
    mockFindProjectById.mockReturnValue(project);
    mockFindIssueById.mockReturnValue(issue);
    mockIsProjectMember.mockReturnValue(true);
    mockUpdateIssueDb.mockImplementation((_db, id, fields) => ({
      ...issue,
      id,
      ...fields,
      updatedAt: '2024-01-02T00:00:00.000Z',
    }));
  });

  describe('createIssueInProject priority', () => {
    it('defaults to MEDIUM when no priority is provided', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(member);
      mockCreateIssueDb.mockReturnValue({ ...issue, priority: 'MEDIUM' });

      await createIssueInProject('project-1', { title: 'T' });

      expect(mockCreateIssueDb).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ priority: 'MEDIUM' })
      );
    });

    it('passes an explicitly provided priority through', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(member);
      mockCreateIssueDb.mockReturnValue({ ...issue, priority: 'URGENT' });

      await createIssueInProject('project-1', { title: 'T', priority: 'URGENT' });

      expect(mockCreateIssueDb).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ priority: 'URGENT' })
      );
    });
  });

  describe('updateIssuePriority RBAC', () => {
    it('allows an ADMIN to change any accessible issue priority', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(admin);

      const result = await updateIssuePriority('project-1', 'issue-1', input('HIGH'));

      expect(result.priority).toBe('HIGH');
      expect(mockUpdateIssueDb).toHaveBeenCalledWith(
        mockDb,
        'issue-1',
        { priority: 'HIGH' },
        issue.updatedAt
      );
    });

    it('allows a MEMBER to change priority inside their project (no creator/assignee requirement)', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(member);

      const result = await updateIssuePriority('project-1', 'issue-1', input('URGENT'));

      expect(result.priority).toBe('URGENT');
    });

    it('rejects a MEMBER outside their project', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(member);
      mockIsProjectMember.mockReturnValue(false);

      await expect(
        updateIssuePriority('project-1', 'issue-1', input('HIGH'))
      ).rejects.toThrow(ForbiddenError);
      expect(mockUpdateIssueDb).not.toHaveBeenCalled();
    });

    it('rejects a VIEWER (read-only)', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(viewer);

      await expect(
        updateIssuePriority('project-1', 'issue-1', input('HIGH'))
      ).rejects.toThrow(ForbiddenError);
      expect(mockUpdateIssueDb).not.toHaveBeenCalled();
    });
  });

  describe('updateIssuePriority optimistic locking', () => {
    it('succeeds with the matching expectedUpdatedAt', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(admin);

      const result = await updateIssuePriority('project-1', 'issue-1', input('HIGH'));

      expect(result.updatedAt).toBe('2024-01-02T00:00:00.000Z');
    });

    it('throws ConflictError on a stale version and writes no audit log', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(admin);
      const conflictError = new Error('Issue has been modified by another user') as Error & {
        code: string;
        currentIssue?: unknown;
      };
      conflictError.code = 'CONFLICT';
      conflictError.currentIssue = { ...issue, priority: 'HIGH' }; // someone else won
      mockUpdateIssueDb.mockImplementation(() => {
        throw conflictError;
      });

      await expect(
        updateIssuePriority('project-1', 'issue-1', input('HIGH'))
      ).rejects.toThrow(ConflictError);
      expect(mockCreateIssueAuditLog).not.toHaveBeenCalled();
    });
  });

  describe('ISSUE_PRIORITY_CHANGED audit semantics', () => {
    it('records from/to on a real change', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(admin);

      await updateIssuePriority('project-1', 'issue-1', input('HIGH'));

      expect(mockCreateIssueAuditLog).toHaveBeenCalledWith(expect.anything(), {
        issueId: 'issue-1',
        projectId: 'project-1',
        actorId: 'admin-1',
        action: 'ISSUE_PRIORITY_CHANGED',
        fromPriority: 'LOW',
        toPriority: 'HIGH',
      });
    });

    it('does not record a change event when the value stays the same', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(admin);

      await updateIssuePriority('project-1', 'issue-1', input('LOW'));

      expect(mockCreateIssueAuditLog).not.toHaveBeenCalled();
    });
  });
});
