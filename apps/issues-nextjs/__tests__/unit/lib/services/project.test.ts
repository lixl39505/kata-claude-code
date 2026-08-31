import {
  createProject,
  listProjectsForCurrentUser,
  getProjectByIdForCurrentUser,
  archiveProjectForCurrentUser,
} from '@/lib/services/project';
import { getDb } from '@/lib/db';
import {
  requireAuthenticatedUser,
} from '@/lib/services/auth';
import {
  UnauthenticatedError,
  NotFoundError,
  ConflictError,
  ForbiddenError,
} from '@/lib/errors';
import type { CreateProjectInput } from '@/lib/validators/project';

// Mock dependencies
jest.mock('@/lib/db', () => ({
  getDb: jest.fn(),
}));

jest.mock('@/lib/db/transaction', () => ({
  executeInTransactionAsync: jest.fn((db, callback) => callback(db)),
}));

jest.mock('@/lib/services/auth', () => ({
  requireAuthenticatedUser: jest.fn(),
}));

jest.mock('@/lib/db/projects', () => ({
  createProject: jest.fn(),
  findProjectById: jest.fn(),
  findProjectsByOwnerId: jest.fn(),
  findProjectByOwnerAndKey: jest.fn(),
  listProjects: jest.fn(),
  setProjectArchived: jest.fn(),
}));

jest.mock('@/lib/db/project-members', () => ({
  addProjectMember: jest.fn(),
  findProjectIdsByUserId: jest.fn(() => []),
  isProjectMember: jest.fn(),
  isProjectOwner: jest.fn(),
}));

jest.mock('@/lib/db/issue-audit-logs', () => ({
  createIssueAuditLog: jest.fn(),
}));

jest.mock('@/lib/logger', () => ({
  logInfo: jest.fn(),
  getRequestId: jest.fn(() => 'test-request-id'),
}));

const mockGetDb = getDb as jest.MockedFunction<typeof getDb>;
const mockRequireAuthenticatedUser = requireAuthenticatedUser as jest.MockedFunction<typeof requireAuthenticatedUser>;

import {
  createProject as createProjectDb,
  findProjectById,
  findProjectByOwnerAndKey,
  listProjects,
  setProjectArchived,
} from '@/lib/db/projects';
import {
  findProjectIdsByUserId,
  isProjectMember,
  isProjectOwner,
} from '@/lib/db/project-members';
import { createIssueAuditLog } from '@/lib/db/issue-audit-logs';

const mockCreateProjectDb = createProjectDb as jest.MockedFunction<typeof createProjectDb>;
const mockFindProjectById = findProjectById as jest.MockedFunction<typeof findProjectById>;
const mockFindProjectByOwnerAndKey = findProjectByOwnerAndKey as jest.MockedFunction<typeof findProjectByOwnerAndKey>;
const mockListProjects = listProjects as jest.MockedFunction<typeof listProjects>;
const mockFindProjectIdsByUserId = findProjectIdsByUserId as jest.MockedFunction<typeof findProjectIdsByUserId>;
const mockIsProjectMember = isProjectMember as jest.MockedFunction<typeof isProjectMember>;
const mockIsProjectOwner = isProjectOwner as jest.MockedFunction<typeof isProjectOwner>;
const mockSetProjectArchived = setProjectArchived as jest.MockedFunction<typeof setProjectArchived>;
const mockCreateIssueAuditLog = createIssueAuditLog as jest.MockedFunction<typeof createIssueAuditLog>;

describe('Project Service', () => {
  const mockAdminUser = {
    id: 'admin-123',
    email: 'admin@example.com',
    name: 'Admin User',
    role: 'ADMIN' as const,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  const mockUser = {
    id: 'user-123',
    email: 'test@example.com',
    name: 'Test User',
    role: 'MEMBER' as const,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  const mockProject = {
    id: 'project-123',
    ownerId: 'user-123',
    name: 'Test Project',
    key: 'TEST',
    description: 'A test project',
    archived: false,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  const mockDb = {} as ReturnType<typeof getDb>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetDb.mockReturnValue(mockDb);
    mockIsProjectMember.mockReturnValue(true); // Default: user is a member
  });

  describe('createProject', () => {
    it('should create project successfully for an admin', async () => {
      const input: CreateProjectInput = {
        name: 'Test Project',
        key: 'TEST',
        description: 'A test project',
      };

      mockRequireAuthenticatedUser.mockResolvedValue(mockAdminUser);
      mockFindProjectByOwnerAndKey.mockReturnValue(null);
      mockCreateProjectDb.mockReturnValue(mockProject);

      const result = await createProject(input);

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectByOwnerAndKey).toHaveBeenCalledWith(mockDb, 'admin-123', 'TEST');
      expect(mockCreateProjectDb).toHaveBeenCalledWith(mockDb, {
        ownerId: 'admin-123',
        name: 'Test Project',
        key: 'TEST',
        description: 'A test project',
      });
      expect(result).toEqual(mockProject);
    });

    it('should throw ForbiddenError when a MEMBER tries to create a project', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);

      await expect(
        createProject({
          name: 'Test Project',
          key: 'TEST',
          description: 'A test project',
        })
      ).rejects.toThrow(ForbiddenError);
      expect(mockCreateProjectDb).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenError when a VIEWER tries to create a project', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue({
        ...mockUser,
        role: 'VIEWER' as const,
      });

      await expect(
        createProject({
          name: 'Test Project',
          key: 'TEST',
          description: 'A test project',
        })
      ).rejects.toThrow(ForbiddenError);
      expect(mockCreateProjectDb).not.toHaveBeenCalled();
    });

    it('should throw UnauthenticatedError when user is not authenticated', async () => {
      const input: CreateProjectInput = {
        name: 'Test Project',
        key: 'TEST',
        description: 'A test project',
      };

      mockRequireAuthenticatedUser.mockRejectedValue(
        new UnauthenticatedError()
      );

      await expect(createProject(input)).rejects.toThrow(UnauthenticatedError);
    });

    it('should throw ConflictError when key already exists for user', async () => {
      const input: CreateProjectInput = {
        name: 'Test Project',
        key: 'TEST',
        description: 'A test project',
      };

      mockRequireAuthenticatedUser.mockResolvedValue(mockAdminUser);
      mockFindProjectByOwnerAndKey.mockReturnValue(mockProject);

      await expect(createProject(input)).rejects.toThrow(ConflictError);
      await expect(createProject(input)).rejects.toThrow(
        'A project with this key already exists'
      );
    });

    it('should create project with null description', async () => {
      const input: CreateProjectInput = {
        name: 'Test Project',
        key: 'TEST',
        description: null,
      };

      mockRequireAuthenticatedUser.mockResolvedValue(mockAdminUser);
      mockFindProjectByOwnerAndKey.mockReturnValue(null);
      mockCreateProjectDb.mockReturnValue({
        ...mockProject,
        description: null,
      });

      const result = await createProject(input);

      expect(mockCreateProjectDb).toHaveBeenCalledWith(mockDb, {
        ownerId: 'admin-123',
        name: 'Test Project',
        key: 'TEST',
        description: null,
      });
      expect(result.description).toBeNull();
    });
  });

  describe('listProjectsForCurrentUser', () => {
    it('should return all projects for current user', async () => {
      const mockProjects = [
        mockProject,
        {
          ...mockProject,
          id: 'project-456',
          name: 'Another Project',
          key: 'ANOTHER',
        },
      ];

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectIdsByUserId.mockReturnValue(['project-123', 'project-456']);
      mockFindProjectById.mockReturnValueOnce(mockProject).mockReturnValueOnce(mockProjects[1]);

      const result = await listProjectsForCurrentUser();

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectIdsByUserId).toHaveBeenCalledWith(mockDb, 'user-123');
      expect(result).toHaveLength(2);
    });

    it('should return empty array when user has no projects', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectIdsByUserId.mockReturnValue([]);

      const result = await listProjectsForCurrentUser();

      expect(result).toEqual([]);
    });

    it('should return every project for an admin (membership not required)', async () => {
      const allProjects = [
        mockProject,
        { ...mockProject, id: 'project-456', key: 'ANOTHER' },
      ];

      mockRequireAuthenticatedUser.mockResolvedValue(mockAdminUser);
      mockListProjects.mockReturnValue(allProjects);

      const result = await listProjectsForCurrentUser();

      expect(mockListProjects).toHaveBeenCalledWith(mockDb);
      expect(mockFindProjectIdsByUserId).not.toHaveBeenCalled();
      expect(result).toEqual(allProjects);
    });

    it('should throw UnauthenticatedError when user is not authenticated', async () => {
      mockRequireAuthenticatedUser.mockRejectedValue(
        new UnauthenticatedError()
      );

      await expect(listProjectsForCurrentUser()).rejects.toThrow(
        UnauthenticatedError
      );
    });
  });

  describe('getProjectByIdForCurrentUser', () => {
    it('should return project when user owns it', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);

      const result = await getProjectByIdForCurrentUser('project-123');

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectById).toHaveBeenCalledWith(mockDb, 'project-123');
      expect(result).toEqual(mockProject);
    });

    it('should throw NotFoundError when project does not exist', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(null);

      await expect(
        getProjectByIdForCurrentUser('non-existent-id')
      ).rejects.toThrow(NotFoundError);
      await expect(
        getProjectByIdForCurrentUser('non-existent-id')
      ).rejects.toThrow('Project not found');
    });

    it('should throw NotFoundError when project belongs to different user', async () => {
      const otherUsersProject = {
        ...mockProject,
        ownerId: 'user-456',
      };

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(otherUsersProject);
      mockIsProjectMember.mockReturnValue(false); // User is not a member

      await expect(
        getProjectByIdForCurrentUser('project-123')
      ).rejects.toThrow(ForbiddenError);
    });

    it('should return any project for an admin without membership', async () => {
      const foreignProject = { ...mockProject, ownerId: 'user-999' };

      mockRequireAuthenticatedUser.mockResolvedValue(mockAdminUser);
      mockFindProjectById.mockReturnValue(foreignProject);
      mockIsProjectMember.mockReturnValue(false); // not a member — admin bypass

      const result = await getProjectByIdForCurrentUser('project-123');

      expect(result).toEqual(foreignProject);
    });

    it('should throw UnauthenticatedError when user is not authenticated', async () => {
      mockRequireAuthenticatedUser.mockRejectedValue(
        new UnauthenticatedError()
      );

      await expect(
        getProjectByIdForCurrentUser('project-123')
      ).rejects.toThrow(UnauthenticatedError);
    });
  });

  describe('archiveProjectForCurrentUser', () => {
    it('should archive any project and write audit log for an admin', async () => {
      const archivedProject = { ...mockProject, archived: true };

      mockRequireAuthenticatedUser.mockResolvedValue(mockAdminUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockSetProjectArchived.mockReturnValue(archivedProject);

      const result = await archiveProjectForCurrentUser('project-123');

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectById).toHaveBeenCalledWith(mockDb, 'project-123');
      expect(mockSetProjectArchived).toHaveBeenCalledWith(mockDb, 'project-123');
      expect(mockCreateIssueAuditLog).toHaveBeenCalledWith(mockDb, {
        projectId: 'project-123',
        actorId: 'admin-123',
        action: 'PROJECT_ARCHIVED',
      });
      expect(result.archived).toBe(true);
      expect(result.id).toBe('project-123');
    });

    it('should throw ForbiddenError when a MEMBER (even the project owner) tries to archive', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockIsProjectOwner.mockReturnValue(true); // still MEMBER at system level

      await expect(
        archiveProjectForCurrentUser('project-123')
      ).rejects.toThrow(ForbiddenError);
      expect(mockSetProjectArchived).not.toHaveBeenCalled();
      expect(mockCreateIssueAuditLog).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenError when a VIEWER tries to archive', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue({ ...mockUser, role: 'VIEWER' as const });
      mockFindProjectById.mockReturnValue(mockProject);

      await expect(
        archiveProjectForCurrentUser('project-123')
      ).rejects.toThrow(ForbiddenError);
      expect(mockSetProjectArchived).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError when project does not exist', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockAdminUser);
      mockFindProjectById.mockReturnValue(null);

      await expect(
        archiveProjectForCurrentUser('non-existent-id')
      ).rejects.toThrow(NotFoundError);
      expect(mockSetProjectArchived).not.toHaveBeenCalled();
    });

    it('should be idempotent when project is already archived', async () => {
      const alreadyArchived = { ...mockProject, archived: true };

      mockRequireAuthenticatedUser.mockResolvedValue(mockAdminUser);
      mockFindProjectById.mockReturnValue(alreadyArchived);

      const result = await archiveProjectForCurrentUser('project-123');

      expect(mockSetProjectArchived).not.toHaveBeenCalled();
      expect(mockCreateIssueAuditLog).not.toHaveBeenCalled();
      expect(result).toEqual(alreadyArchived);
    });

    it('should throw UnauthenticatedError when user is not authenticated', async () => {
      mockRequireAuthenticatedUser.mockRejectedValue(
        new UnauthenticatedError()
      );

      await expect(
        archiveProjectForCurrentUser('project-123')
      ).rejects.toThrow(UnauthenticatedError);
    });
  });
});
