import {
  createCommentInIssue,
  listCommentsForIssue,
  deleteCommentFromIssue,
} from '@/lib/services/issue-comment';
import { createComment, findCommentsByIssueId } from '@/lib/db/issue-comments';
import { createCommentMentions, findMentionsByCommentId } from '@/lib/db/issue-comment-mentions';
import { findProjectById } from '@/lib/db/projects';
import { findIssueById } from '@/lib/db/issues';
import { requireAuthenticatedUser } from '@/lib/services/auth';
import { UnauthenticatedError, ValidationError, ForbiddenError } from '@/lib/errors';
import type { CreateCommentInput } from '@/lib/validators/issue-comment';
import Database from 'better-sqlite3';

// Mock all dependencies
jest.mock('@/lib/db', () => ({
  getDb: jest.fn(),
}));

jest.mock('@/lib/db/transaction', () => ({
  executeInTransactionAsync: jest.fn(),
}));

jest.mock('@/lib/services/auth', () => ({
  requireAuthenticatedUser: jest.fn(),
}));

jest.mock('@/lib/db/issue-comments', () => ({
  createComment: jest.fn(),
  findCommentsByIssueId: jest.fn(),
  findCommentById: jest.fn(),
  deleteComment: jest.fn(),
}));

jest.mock('@/lib/db/issue-audit-logs', () => ({
  createIssueAuditLog: jest.fn(),
}));

jest.mock('@/lib/db/issue-comment-mentions', () => ({
  createCommentMentions: jest.fn(),
  findMentionsByCommentId: jest.fn(),
}));

jest.mock('@/lib/db/projects', () => ({
  findProjectById: jest.fn(),
}));

jest.mock('@/lib/db/issues', () => ({
  findIssueById: jest.fn(),
}));

jest.mock('@/lib/services/comment-mention-parser', () => ({
  parseMentions: jest.fn(),
}));

jest.mock('@/lib/services/comment-mention-validator', () => ({
  validateAndResolveMentions: jest.fn(),
}));

jest.mock('@/lib/services/notification', () => ({
  createMentionNotifications: jest.fn(),
}));

jest.mock('@/lib/services/project-members', () => ({
  isProjectMember: jest.fn(),
  isProjectOwner: jest.fn(),
}));

// The permission helpers read membership from the db layer directly
jest.mock('@/lib/db/project-members', () => ({
  isProjectMember: jest.fn(),
  findProjectIdsByUserId: jest.fn(() => []),
}));

import { getDb } from '@/lib/db';
import { executeInTransactionAsync } from '@/lib/db/transaction';
import { isProjectMember as isProjectMemberDb } from '@/lib/db/project-members';
import { findCommentById, deleteComment as deleteCommentDb } from '@/lib/db/issue-comments';
import { createIssueAuditLog } from '@/lib/db/issue-audit-logs';
import { parseMentions } from '@/lib/services/comment-mention-parser';
import { validateAndResolveMentions } from '@/lib/services/comment-mention-validator';
import { createMentionNotifications } from '@/lib/services/notification';

// Type the mocks
const mockGetDb = getDb as jest.MockedFunction<typeof getDb>;
const mockIsProjectMemberDb = isProjectMemberDb as jest.MockedFunction<typeof isProjectMemberDb>;
const mockFindCommentById = findCommentById as jest.MockedFunction<typeof findCommentById>;
const mockDeleteCommentDb = deleteCommentDb as jest.MockedFunction<typeof deleteCommentDb>;
const mockCreateIssueAuditLog = createIssueAuditLog as jest.MockedFunction<typeof createIssueAuditLog>;
const mockExecuteInTransactionAsync = executeInTransactionAsync as jest.MockedFunction<typeof executeInTransactionAsync>;
const mockRequireAuthenticatedUser =
  requireAuthenticatedUser as jest.MockedFunction<typeof requireAuthenticatedUser>;
const mockCreateComment = createComment as jest.MockedFunction<typeof createComment>;
const mockFindCommentsByIssueId = findCommentsByIssueId as jest.MockedFunction<
  typeof findCommentsByIssueId
>;
const mockCreateCommentMentions = createCommentMentions as jest.MockedFunction<typeof createCommentMentions>;
const mockFindMentionsByCommentId = findMentionsByCommentId as jest.MockedFunction<
  typeof findMentionsByCommentId
>;
const mockFindProjectById = findProjectById as jest.MockedFunction<typeof findProjectById>;
const mockFindIssueById = findIssueById as jest.MockedFunction<typeof findIssueById>;
const mockParseMentions = parseMentions as jest.MockedFunction<typeof parseMentions>;
const mockValidateAndResolveMentions = validateAndResolveMentions as jest.MockedFunction<typeof validateAndResolveMentions>;
const mockCreateMentionNotifications = createMentionNotifications as jest.MockedFunction<typeof createMentionNotifications>;

describe('Issue Comment Service', () => {
  const mockDb = {
    transaction: jest.fn((callback: (db: Database.Database) => unknown) => callback),
  } as unknown as ReturnType<typeof mockGetDb>;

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

  const mockIssue = {
    id: 'issue-123',
    projectId: 'project-123',
    title: 'Test Issue',
    description: 'A test issue',
    status: 'OPEN',
    closeReason: null,
    priority: 'MEDIUM',
    createdById: 'user-123',
    assigneeId: null,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  const mockComment = {
    id: 'comment-123',
    issueId: 'issue-123',
    projectId: 'project-123',
    authorId: 'user-123',
    content: 'This is a test comment',
    createdAt: '2024-01-01T00:00:00.000Z',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetDb.mockReturnValue(mockDb);
    mockIsProjectMemberDb.mockReturnValue(true); // Default: user is a project member
    mockExecuteInTransactionAsync.mockImplementation((db, callback) => {
      // Directly execute the callback with the db, bypassing transaction
      // This is fine for unit tests since we're testing business logic, not transaction behavior
      return Promise.resolve(callback(db));
    });
    mockParseMentions.mockReturnValue([]);
    mockValidateAndResolveMentions.mockReturnValue([]);
    mockFindMentionsByCommentId.mockReturnValue([]);
    mockCreateMentionNotifications.mockReturnValue([]);
  });

  describe('createCommentInIssue', () => {
    const validInput: CreateCommentInput = {
      content: 'This is a test comment',
    };

    it('should create comment successfully for authenticated user', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(mockIssue);
      mockCreateComment.mockReturnValue(mockComment);

      const result = await createCommentInIssue('project-123', 'issue-123', validInput);

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectById).toHaveBeenCalledWith(mockDb, 'project-123');
      expect(mockFindIssueById).toHaveBeenCalledWith(mockDb, 'issue-123');
      expect(mockExecuteInTransactionAsync).toHaveBeenCalled();
      expect(result).toEqual({
        ...mockComment,
        mentions: [],
      });
    });

    it('should create comment with mentions when @ users are mentioned', async () => {
      const inputWithMentions: CreateCommentInput = {
        content: '@john please review this',
      };

      const mentionedUsers = [
        { userId: 'user-456', name: 'John Doe' },
      ];

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(mockIssue);
      mockParseMentions.mockReturnValue(['john']);
      mockValidateAndResolveMentions.mockReturnValue(mentionedUsers);
      mockCreateComment.mockReturnValue(mockComment);

      const result = await createCommentInIssue('project-123', 'issue-123', inputWithMentions);

      expect(mockParseMentions).toHaveBeenCalledWith(inputWithMentions.content);
      expect(mockValidateAndResolveMentions).toHaveBeenCalledWith(mockDb, 'project-123', ['john']);
      expect(mockCreateCommentMentions).toHaveBeenCalledWith(mockDb, [
        {
          commentId: mockComment.id,
          issueId: 'issue-123',
          projectId: 'project-123',
          mentionedUserId: 'user-456',
        },
      ]);
      expect(result).toEqual({
        ...mockComment,
        mentions: mentionedUsers,
      });
    });

    it('should throw ValidationError when mentions are invalid', async () => {
      const inputWithInvalidMention: CreateCommentInput = {
        content: '@nonexistent please review',
      };

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(mockIssue);
      mockParseMentions.mockReturnValue(['nonexistent']);
      mockValidateAndResolveMentions.mockImplementation(() => {
        throw new ValidationError('Invalid mentions');
      });

      await expect(
        createCommentInIssue('project-123', 'issue-123', inputWithInvalidMention)
      ).rejects.toThrow(ValidationError);

      expect(mockExecuteInTransactionAsync).not.toHaveBeenCalled();
    });

    it('should throw UnauthenticatedError when user is not authenticated', async () => {
      mockRequireAuthenticatedUser.mockRejectedValue(new UnauthenticatedError());

      await expect(
        createCommentInIssue('project-123', 'issue-123', validInput)
      ).rejects.toThrow(UnauthenticatedError);

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectById).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError when project does not exist', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(null);

      await expect(
        createCommentInIssue('project-123', 'issue-123', validInput)
      ).rejects.toThrow('Project');

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectById).toHaveBeenCalledWith(mockDb, 'project-123');
    });

    it('should throw ForbiddenError when user is not a project member', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockIsProjectMemberDb.mockReturnValue(false);

      await expect(
        createCommentInIssue('project-123', 'issue-123', validInput)
      ).rejects.toThrow(ForbiddenError);

      expect(mockIsProjectMemberDb).toHaveBeenCalledWith(mockDb, 'project-123', 'user-123');
      expect(mockExecuteInTransactionAsync).not.toHaveBeenCalled();
    });

    it('should allow any project member (not only the owner) to comment', async () => {
      const memberProject = { ...mockProject, ownerId: 'user-456' };

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(memberProject);
      mockIsProjectMemberDb.mockReturnValue(true);
      mockFindIssueById.mockReturnValue(mockIssue);
      mockCreateComment.mockReturnValue(mockComment);

      const result = await createCommentInIssue('project-123', 'issue-123', validInput);

      expect(result).toEqual({ ...mockComment, mentions: [] });
    });

    it('should throw NotFoundError when issue does not exist', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(null);

      await expect(
        createCommentInIssue('project-123', 'issue-123', validInput)
      ).rejects.toThrow('Issue');

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectById).toHaveBeenCalledWith(mockDb, 'project-123');
      expect(mockFindIssueById).toHaveBeenCalledWith(mockDb, 'issue-123');
    });

    it('should throw NotFoundError when issue belongs to different project', async () => {
      const otherProjectsIssue = { ...mockIssue, projectId: 'project-456' };

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(otherProjectsIssue);

      await expect(
        createCommentInIssue('project-123', 'issue-123', validInput)
      ).rejects.toThrow('Issue');

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectById).toHaveBeenCalledWith(mockDb, 'project-123');
      expect(mockFindIssueById).toHaveBeenCalledWith(mockDb, 'issue-123');
    });

    it('should create comment with minimum content length (1 character)', async () => {
      const input: CreateCommentInput = { content: 'a' };

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(mockIssue);
      mockCreateComment.mockReturnValue({ ...mockComment, content: 'a' });

      const result = await createCommentInIssue('project-123', 'issue-123', input);

      expect(result.content).toBe('a');
      expect(mockExecuteInTransactionAsync).toHaveBeenCalled();
    });

    it('should create comment with maximum content length (5000 characters)', async () => {
      const longContent = 'a'.repeat(5000);
      const input: CreateCommentInput = { content: longContent };

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(mockIssue);
      mockCreateComment.mockReturnValue({ ...mockComment, content: longContent });

      const result = await createCommentInIssue('project-123', 'issue-123', input);

      expect(result.content).toBe(longContent);
    });
  });

  describe('listCommentsForIssue', () => {
    it('should list comments successfully for authenticated user', async () => {
      const mockComments = [mockComment];

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(mockIssue);
      mockFindCommentsByIssueId.mockReturnValue(mockComments);

      const result = await listCommentsForIssue('project-123', 'issue-123');

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectById).toHaveBeenCalledWith(mockDb, 'project-123');
      expect(mockFindIssueById).toHaveBeenCalledWith(mockDb, 'issue-123');
      expect(mockFindCommentsByIssueId).toHaveBeenCalledWith(mockDb, 'issue-123');
      expect(result).toEqual([
        {
          ...mockComment,
          mentions: [],
        },
      ]);
    });

    it('should list comments with mentions', async () => {
      const mockComments = [mockComment];
      const mockMentions = [
        {
          id: 'mention-1',
          commentId: 'comment-123',
          issueId: 'issue-123',
          projectId: 'project-123',
          mentionedUserId: 'user-456',
          createdAt: '2024-01-01T00:00:00.000Z',
          name: 'John Doe',
          email: 'john@example.com',
        },
      ];

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(mockIssue);
      mockFindCommentsByIssueId.mockReturnValue(mockComments);
      mockFindMentionsByCommentId.mockReturnValue(mockMentions);

      const result = await listCommentsForIssue('project-123', 'issue-123');

      expect(result).toEqual([
        {
          ...mockComment,
          mentions: [
            {
              userId: 'user-456',
              name: 'John Doe',
            },
          ],
        },
      ]);
    });

    it('should throw UnauthenticatedError when user is not authenticated', async () => {
      mockRequireAuthenticatedUser.mockRejectedValue(new UnauthenticatedError());

      await expect(listCommentsForIssue('project-123', 'issue-123')).rejects.toThrow(
        UnauthenticatedError
      );

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectById).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError when project does not exist', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(null);

      await expect(listCommentsForIssue('project-123', 'issue-123')).rejects.toThrow(
        'Project'
      );

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectById).toHaveBeenCalledWith(mockDb, 'project-123');
    });

    it('should throw ForbiddenError when user is not a project member', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockIsProjectMemberDb.mockReturnValue(false);

      await expect(listCommentsForIssue('project-123', 'issue-123')).rejects.toThrow(
        ForbiddenError
      );

      expect(mockIsProjectMemberDb).toHaveBeenCalledWith(mockDb, 'project-123', 'user-123');
      expect(mockFindCommentsByIssueId).not.toHaveBeenCalled();
    });

    it('should allow any project member (not only the owner) to list comments', async () => {
      const memberProject = { ...mockProject, ownerId: 'user-456' };

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(memberProject);
      mockIsProjectMemberDb.mockReturnValue(true);
      mockFindIssueById.mockReturnValue(mockIssue);
      mockFindCommentsByIssueId.mockReturnValue([]);

      const result = await listCommentsForIssue('project-123', 'issue-123');

      expect(result).toEqual([]);
    });

    it('should throw NotFoundError when issue does not exist', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(null);

      await expect(listCommentsForIssue('project-123', 'issue-123')).rejects.toThrow(
        'Issue'
      );

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectById).toHaveBeenCalledWith(mockDb, 'project-123');
      expect(mockFindIssueById).toHaveBeenCalledWith(mockDb, 'issue-123');
    });

    it('should throw NotFoundError when issue belongs to different project', async () => {
      const otherProjectsIssue = { ...mockIssue, projectId: 'project-456' };

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(otherProjectsIssue);

      await expect(listCommentsForIssue('project-123', 'issue-123')).rejects.toThrow(
        'Issue'
      );

      expect(mockRequireAuthenticatedUser).toHaveBeenCalled();
      expect(mockFindProjectById).toHaveBeenCalledWith(mockDb, 'project-123');
      expect(mockFindIssueById).toHaveBeenCalledWith(mockDb, 'issue-123');
    });

    it('should return empty array when issue has no comments', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(mockIssue);
      mockFindCommentsByIssueId.mockReturnValue([]);

      const result = await listCommentsForIssue('project-123', 'issue-123');

      expect(result).toEqual([]);
    });

    it('should return multiple comments in order', async () => {
      const mockComments = [
        { ...mockComment, id: 'comment-1', content: 'First' },
        { ...mockComment, id: 'comment-2', content: 'Second' },
      ];

      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(mockIssue);
      mockFindCommentsByIssueId.mockReturnValue(mockComments);

      const result = await listCommentsForIssue('project-123', 'issue-123');

      expect(result).toHaveLength(2);
      expect(result[0].content).toBe('First');
      expect(result[1].content).toBe('Second');
    });
  });

  describe('deleteCommentFromIssue', () => {
    beforeEach(() => {
      mockFindProjectById.mockReturnValue(mockProject);
      mockFindIssueById.mockReturnValue(mockIssue);
      mockFindCommentById.mockReturnValue(mockComment);
      mockDeleteCommentDb.mockReturnValue(true);
    });

    it('lets a MEMBER delete their own comment and writes an audit log', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser); // author of mockComment

      const result = await deleteCommentFromIssue('project-123', 'issue-123', 'comment-123');

      expect(result).toEqual({ success: true });
      expect(mockDeleteCommentDb).toHaveBeenCalled();
      expect(mockCreateIssueAuditLog).toHaveBeenCalledWith(mockDb, {
        issueId: 'issue-123',
        projectId: 'project-123',
        actorId: 'user-123',
        action: 'ISSUE_COMMENT_DELETED',
      });
    });

    it('lets a non-owner MEMBER delete their own comment (author rule, not owner rule)', async () => {
      const foreignProject = { ...mockProject, ownerId: 'user-999' };
      mockFindProjectById.mockReturnValue(foreignProject);
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser); // still the author

      const result = await deleteCommentFromIssue('project-123', 'issue-123', 'comment-123');

      expect(result).toEqual({ success: true });
    });

    it('rejects a MEMBER deleting someone else comment', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue(mockUser);
      mockFindCommentById.mockReturnValue({ ...mockComment, authorId: 'user-456' });

      await expect(
        deleteCommentFromIssue('project-123', 'issue-123', 'comment-123')
      ).rejects.toThrow(ForbiddenError);
      expect(mockDeleteCommentDb).not.toHaveBeenCalled();
    });

    it('lets an ADMIN delete any comment', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue({ ...mockUser, id: 'admin-1', role: 'ADMIN' as const });
      mockFindCommentById.mockReturnValue({ ...mockComment, authorId: 'user-456' });

      const result = await deleteCommentFromIssue('project-123', 'issue-123', 'comment-123');

      expect(result).toEqual({ success: true });
      expect(mockDeleteCommentDb).toHaveBeenCalled();
    });

    it('rejects a VIEWER deleting comments', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue({ ...mockUser, role: 'VIEWER' as const });

      await expect(
        deleteCommentFromIssue('project-123', 'issue-123', 'comment-123')
      ).rejects.toThrow(ForbiddenError);
      expect(mockDeleteCommentDb).not.toHaveBeenCalled();
    });

    it('rejects a VIEWER creating comments', async () => {
      mockRequireAuthenticatedUser.mockResolvedValue({ ...mockUser, role: 'VIEWER' as const });

      await expect(
        createCommentInIssue('project-123', 'issue-123', { content: 'hi' })
      ).rejects.toThrow(ForbiddenError);
      expect(mockCreateComment).not.toHaveBeenCalled();
    });
  });
});
