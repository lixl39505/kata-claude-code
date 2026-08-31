/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tests for PATCH /api/projects/:projectId/archive
 */

import { PATCH } from '@/app/api/projects/[projectId]/archive/route';
import { archiveProjectForCurrentUser } from '@/lib/services/project';
import {
  NotFoundError,
  ForbiddenError,
  UnauthenticatedError,
  ValidationError,
} from '@/lib/errors';

// Mock Next.js server dependencies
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

// Mock logger to avoid requestId context issues
jest.mock('@/lib/logger', () => ({
  getRequestId: jest.fn(() => 'test-request-id'),
  logInfo: jest.fn(),
  logError: jest.fn(),
}));

// Mock dependencies
jest.mock('@/lib/services/project', () => ({
  archiveProjectForCurrentUser: jest.fn(),
}));

const mockArchiveProject = archiveProjectForCurrentUser as jest.MockedFunction<
  typeof archiveProjectForCurrentUser
>;

const mockArchivedProject = {
  id: 'project-123',
  ownerId: 'user-123',
  name: 'Test Project',
  key: 'TEST',
  description: 'A test project',
  archived: true,
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-02T00:00:00.000Z',
};

function makeRequestContext(projectId: string) {
  return {
    params: Promise.resolve({ projectId }),
  } as any;
}

describe('Archive Project API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('PATCH /api/projects/:projectId/archive', () => {
    it('should archive a project and return { id, archived }', async () => {
      mockArchiveProject.mockResolvedValue(mockArchivedProject);

      const response = await PATCH(
        {} as any,
        makeRequestContext('project-123')
      );
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ id: 'project-123', archived: true });
      expect(mockArchiveProject).toHaveBeenCalledWith('project-123');
    });

    it('should return 404 when project does not exist', async () => {
      mockArchiveProject.mockRejectedValue(new NotFoundError('Project'));

      const response = await PATCH(
        {} as any,
        makeRequestContext('non-existent-id')
      );
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.code).toBe('NOT_FOUND');
    });

    it('should return 403 when user is not a project owner', async () => {
      mockArchiveProject.mockRejectedValue(
        new ForbiddenError('Only project owners can archive a project')
      );

      const response = await PATCH(
        {} as any,
        makeRequestContext('project-123')
      );
      const data = await response.json();

      expect(response.status).toBe(403);
      expect(data.code).toBe('FORBIDDEN');
    });

    it('should return 401 when user is not authenticated', async () => {
      mockArchiveProject.mockRejectedValue(new UnauthenticatedError());

      const response = await PATCH(
        {} as any,
        makeRequestContext('project-123')
      );
      const data = await response.json();

      expect(response.status).toBe(401);
      expect(data.code).toBe('UNAUTHENTICATED');
    });

    it('should return 400 when projectId is empty (validation error)', async () => {
      const response = await PATCH({} as any, makeRequestContext(''));
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.code).toBe('VALIDATION_ERROR');
      expect(mockArchiveProject).not.toHaveBeenCalled();
    });

    it('should map unexpected service validation errors to 400', async () => {
      mockArchiveProject.mockRejectedValue(
        new ValidationError('Invalid archive request')
      );

      const response = await PATCH(
        {} as any,
        makeRequestContext('project-123')
      );
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.code).toBe('VALIDATION_ERROR');
    });
  });
});
