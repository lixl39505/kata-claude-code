/**
 * Tests for the project API client (lib/api/projects.ts).
 */

import {
  fetchProjects,
  createProject,
  fetchProject,
  fetchProjectMembers,
  archiveProject,
  addProjectMember,
  removeProjectMember,
} from '@/lib/api/projects';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

describe('project API client', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  describe('fetchProjects', () => {
    it('GETs /api/projects and returns the bare array', async () => {
      const items = [
        {
          id: 'project-1',
          ownerId: 'user-1',
          name: 'Project One',
          key: 'ONE',
          description: null,
          archived: false,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ];
      fetchMock.mockResolvedValue(jsonResponse(items));

      const result = await fetchProjects();

      expect(result).toEqual(items);
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/projects');
      expect(init.method).toBeUndefined();
    });

    it('propagates unauthenticated errors', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'UNAUTHENTICATED', message: 'Authentication required' }, 401)
      );

      await expect(fetchProjects()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    });
  });

  describe('createProject', () => {
    it('POSTs /api/projects with the input as JSON body', async () => {
      const created = {
        id: 'project-1',
        ownerId: 'user-1',
        name: 'Project One',
        key: 'ONE',
        description: null,
        archived: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      fetchMock.mockResolvedValue(jsonResponse(created, 201));

      const result = await createProject({ name: 'Project One', key: 'ONE' });

      expect(result).toEqual(created);
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/projects');
      expect(init.method).toBe('POST');
      expect(init.body).toBe(JSON.stringify({ name: 'Project One', key: 'ONE' }));
    });

    it('propagates conflict errors (duplicate key)', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          { code: 'CONFLICT', message: 'A project with this key already exists' },
          409
        )
      );

      await expect(
        createProject({ name: 'Project One', key: 'ONE' })
      ).rejects.toMatchObject({ code: 'CONFLICT', status: 409 });
    });

    it('propagates validation errors', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'VALIDATION_ERROR', message: 'Invalid input' }, 400)
      );

      await expect(
        createProject({ name: '', key: 'ONE' })
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    });
  });

  describe('fetchProject', () => {
    it('GETs /api/projects/:id and returns the project', async () => {
      const project = {
        id: 'project-1',
        ownerId: 'user-1',
        name: 'Project One',
        key: 'ONE',
        description: 'desc',
        archived: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      fetchMock.mockResolvedValue(jsonResponse(project));

      const result = await fetchProject('project-1');

      expect(result).toEqual(project);
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/projects/project-1');
      expect(init.method).toBeUndefined();
    });

    it('propagates forbidden errors', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'FORBIDDEN', message: 'No access' }, 403)
      );

      await expect(fetchProject('project-1')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });

    it('propagates not-found errors', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404)
      );

      await expect(fetchProject('project-1')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
  });

  describe('fetchProjectMembers', () => {
    it('GETs /api/projects/:id/members and returns { items, total }', async () => {
      const result_body = {
        items: [
          {
            id: 'member-1',
            projectId: 'project-1',
            userId: 'user-1',
            role: 'OWNER',
            displayName: 'Alice',
            email: 'alice@example.com',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        total: 1,
      };
      fetchMock.mockResolvedValue(jsonResponse(result_body));

      const result = await fetchProjectMembers('project-1');

      expect(result).toEqual(result_body);
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/projects/project-1/members');
      expect(init.method).toBeUndefined();
    });
  });

  describe('addProjectMember', () => {
    it('POSTs the user to the members endpoint', async () => {
      const member = {
        id: 'member-2',
        projectId: 'project-1',
        userId: 'user-2',
        role: 'MEMBER',
        displayName: 'Bob',
        email: 'bob@example.com',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      fetchMock.mockResolvedValue(jsonResponse(member, 201));

      const result = await addProjectMember('project-1', { userId: 'user-2' });

      expect(result).toEqual(member);
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/projects/project-1/members');
      expect(init.method).toBe('POST');
      expect(init.body).toBe(JSON.stringify({ userId: 'user-2' }));
    });

    it('propagates conflict errors for duplicate members', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          { code: 'CONFLICT', message: 'User is already a member of this project' },
          409
        )
      );

      await expect(
        addProjectMember('project-1', { userId: 'user-2' })
      ).rejects.toMatchObject({ code: 'CONFLICT', status: 409 });
    });
  });

  describe('removeProjectMember', () => {
    it('DELETEs the member and returns the success result', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ success: true }));

      const result = await removeProjectMember('project-1', 'user-2');

      expect(result).toEqual({ success: true });
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/projects/project-1/members/user-2');
      expect(init.method).toBe('DELETE');
    });

    it('propagates validation errors (unclosed issues / last owner)', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          {
            code: 'VALIDATION_ERROR',
            message: 'Cannot remove member with 2 unclosed issue(s) assigned',
          },
          400
        )
      );

      await expect(
        removeProjectMember('project-1', 'user-2')
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    });
  });

  describe('archiveProject', () => {
    it('PATCHes /api/projects/:id/archive and returns { id, archived }', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ id: 'project-1', archived: true }));

      const result = await archiveProject('project-1');

      expect(result).toEqual({ id: 'project-1', archived: true });
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe('/api/projects/project-1/archive');
      expect(init.method).toBe('PATCH');
    });

    it('propagates forbidden errors for non-owners', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'FORBIDDEN', message: 'Only project owners can archive' }, 403)
      );

      await expect(archiveProject('project-1')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
  });
});
