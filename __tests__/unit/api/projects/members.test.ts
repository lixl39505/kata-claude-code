/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tests for the project members API routes
 * (app/api/projects/[projectId]/members).
 */

import { GET as listMembers, POST as addMember } from '@/app/api/projects/[projectId]/members/route';
import { DELETE as removeMember } from '@/app/api/projects/[projectId]/members/[userId]/route';
import {
  listProjectMembers,
  addProjectMember,
  removeProjectMember,
} from '@/lib/services/project-members';
import {
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
} from '@/lib/errors';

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

jest.mock('@/lib/services/project-members', () => ({
  listProjectMembers: jest.fn(),
  addProjectMember: jest.fn(),
  removeProjectMember: jest.fn(),
}));

const mockListProjectMembers = listProjectMembers as jest.MockedFunction<typeof listProjectMembers>;
const mockAddProjectMember = addProjectMember as jest.MockedFunction<typeof addProjectMember>;
const mockRemoveProjectMember =
  removeProjectMember as jest.MockedFunction<typeof removeProjectMember>;

function makeBody(body: unknown): any {
  return {
    json: async () => body,
  };
}

describe('Project Members API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/projects/:projectId/members', () => {
    it('awaits Promise params and lists members', async () => {
      const membersResult = {
        items: [
          {
            id: 'member-1',
            projectId: 'project-1',
            userId: 'user-1',
            role: 'OWNER' as const,
            displayName: 'Alice',
            email: 'alice@example.com',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        total: 1,
      };
      mockListProjectMembers.mockResolvedValue(membersResult);

      const response = await listMembers({} as any, {
        params: Promise.resolve({ projectId: 'project-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual(membersResult);
      expect(mockListProjectMembers).toHaveBeenCalledWith('project-1');
    });

    it('returns 400 when projectId is empty', async () => {
      const response = await listMembers({} as any, {
        params: Promise.resolve({ projectId: '' }),
      });
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.code).toBe('VALIDATION_ERROR');
      expect(mockListProjectMembers).not.toHaveBeenCalled();
    });

    it('returns 403 when the caller is not a member', async () => {
      mockListProjectMembers.mockRejectedValue(new ForbiddenError('No access'));

      const response = await listMembers({} as any, {
        params: Promise.resolve({ projectId: 'project-1' }),
      });

      expect(response.status).toBe(403);
    });
  });

  describe('POST /api/projects/:projectId/members', () => {
    it('awaits Promise params, validates body and adds a member', async () => {
      const createdMember = {
        id: 'member-2',
        projectId: 'project-1',
        userId: 'user-2',
        role: 'MEMBER' as const,
        displayName: 'Bob',
        email: 'bob@example.com',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      mockAddProjectMember.mockResolvedValue(createdMember);

      const response = await addMember(makeBody({ userId: 'user-2' }), {
        params: Promise.resolve({ projectId: 'project-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(201);
      expect(data).toEqual(createdMember);
      expect(mockAddProjectMember).toHaveBeenCalledWith('project-1', {
        userId: 'user-2',
        role: 'MEMBER' as const,
      });
    });

    it('returns 409 when the user is already a member', async () => {
      mockAddProjectMember.mockRejectedValue(
        new ConflictError('User is already a member of this project')
      );

      const response = await addMember(makeBody({ userId: 'user-2' }), {
        params: Promise.resolve({ projectId: 'project-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(409);
      expect(data.code).toBe('CONFLICT');
    });

    it('returns 404 when the user to add does not exist', async () => {
      mockAddProjectMember.mockRejectedValue(new NotFoundError('User'));

      const response = await addMember(makeBody({ userId: 'missing' }), {
        params: Promise.resolve({ projectId: 'project-1' }),
      });

      expect(response.status).toBe(404);
    });

    it('returns 400 for an empty userId', async () => {
      const response = await addMember(makeBody({ userId: '' }), {
        params: Promise.resolve({ projectId: 'project-1' }),
      });

      expect(response.status).toBe(400);
      expect(mockAddProjectMember).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/projects/:projectId/members/:userId', () => {
    it('awaits Promise params and removes the member', async () => {
      mockRemoveProjectMember.mockResolvedValue({ success: true });

      const response = await removeMember({} as any, {
        params: Promise.resolve({ projectId: 'project-1', userId: 'user-2' }),
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ success: true });
      expect(mockRemoveProjectMember).toHaveBeenCalledWith('project-1', 'user-2');
    });

    it('returns 400 with the backend message when the member has unclosed issues', async () => {
      mockRemoveProjectMember.mockRejectedValue(
        new ValidationError('Cannot remove member with 2 unclosed issue(s) assigned')
      );

      const response = await removeMember({} as any, {
        params: Promise.resolve({ projectId: 'project-1', userId: 'user-2' }),
      });
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.code).toBe('VALIDATION_ERROR');
      expect(data.message).toContain('unclosed issue');
    });

    it('returns 400 when removing the last owner', async () => {
      mockRemoveProjectMember.mockRejectedValue(
        new ValidationError('Cannot remove the last owner of a project')
      );

      const response = await removeMember({} as any, {
        params: Promise.resolve({ projectId: 'project-1', userId: 'user-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.message).toContain('last owner');
    });

    it('returns 403 when the caller is not an owner', async () => {
      mockRemoveProjectMember.mockRejectedValue(
        new ForbiddenError('Only project owners can remove members')
      );

      const response = await removeMember({} as any, {
        params: Promise.resolve({ projectId: 'project-1', userId: 'user-2' }),
      });

      expect(response.status).toBe(403);
    });

    it('returns 400 when userId is empty', async () => {
      const response = await removeMember({} as any, {
        params: Promise.resolve({ projectId: 'project-1', userId: '' }),
      });

      expect(response.status).toBe(400);
      expect(mockRemoveProjectMember).not.toHaveBeenCalled();
    });
  });
});
