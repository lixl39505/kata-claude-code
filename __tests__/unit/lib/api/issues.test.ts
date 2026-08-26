/**
 * Tests for the issue API client (lib/api/issues.ts).
 */

import {
  fetchIssues,
  createIssue,
  fetchIssue,
  updateIssueState,
  updateIssueAssignee,
  fetchComments,
  createComment,
} from '@/lib/api/issues';
import { installFetchMock, jsonResponse } from '@/__tests__/unit/helpers/fetch-mocks';

describe('issue API client', () => {
  let fetchMock: ReturnType<typeof installFetchMock>;

  beforeEach(() => {
    fetchMock = installFetchMock();
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  function calledRequest(): [string, RequestInit] {
    return fetchMock.mock.calls[0] as [string, RequestInit];
  }

  describe('fetchIssues', () => {
    it('GETs /api/issues with filters serialized as query params', async () => {
      const body = {
        items: [],
        total: 0,
        pagination: { limit: 20, offset: 0, hasNextPage: false },
      };
      fetchMock.mockResolvedValue(jsonResponse(body));

      const result = await fetchIssues({
        projectId: 'project-1',
        state: 'OPEN',
        assigneeId: 'user-2',
        limit: 10,
        offset: 30,
      });

      expect(result).toEqual(body);
      const [path, init] = calledRequest();
      expect(path).toBe(
        '/api/issues?projectId=project-1&state=OPEN&assigneeId=user-2&limit=10&offset=30'
      );
      expect(init.method).toBeUndefined();
    });

    it('defaults limit/offset when omitted', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ items: [], total: 0, pagination: { limit: 20, offset: 0, hasNextPage: false } })
      );

      await fetchIssues();

      const [path] = calledRequest();
      expect(path).toBe('/api/issues?limit=20&offset=0');
    });

    it('propagates unauthenticated errors', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'UNAUTHENTICATED', message: 'Authentication required' }, 401)
      );

      await expect(fetchIssues()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    });
  });

  describe('createIssue', () => {
    it('POSTs to the nested project issues endpoint', async () => {
      const issue = {
        id: 'issue-1',
        projectId: 'project-1',
        title: 'T',
        description: null,
        status: 'OPEN',
        closeReason: null,
        createdById: 'user-1',
        assigneeId: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      fetchMock.mockResolvedValue(jsonResponse(issue, 201));

      const result = await createIssue('project-1', { title: 'T' });

      expect(result).toEqual(issue);
      const [path, init] = calledRequest();
      expect(path).toBe('/api/projects/project-1/issues');
      expect(init.method).toBe('POST');
      expect(init.body).toBe(JSON.stringify({ title: 'T' }));
    });

    it('propagates forbidden errors for non-members', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'FORBIDDEN', message: 'No access' }, 403)
      );

      await expect(createIssue('project-1', { title: 'T' })).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    });
  });

  describe('fetchIssue', () => {
    it('GETs the nested issue detail endpoint', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ id: 'issue-1' }));

      await fetchIssue('project-1', 'issue-1');

      const [path, init] = calledRequest();
      expect(path).toBe('/api/projects/project-1/issues/issue-1');
      expect(init.method).toBeUndefined();
    });
  });

  describe('updateIssueState', () => {
    it('PATCHes state with expectedUpdatedAt', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ id: 'issue-1', status: 'CLOSED' }));

      await updateIssueState('project-1', 'issue-1', {
        state: 'CLOSED',
        closeReason: 'NOT_PLANNED',
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
      });

      const [path, init] = calledRequest();
      expect(path).toBe('/api/projects/project-1/issues/issue-1/state');
      expect(init.method).toBe('PATCH');
      expect(init.body).toBe(
        JSON.stringify({
          state: 'CLOSED',
          closeReason: 'NOT_PLANNED',
          expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
        })
      );
    });

    it('propagates conflict errors for stale expectedUpdatedAt', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'CONFLICT', message: 'Stale update' }, 409)
      );

      await expect(
        updateIssueState('project-1', 'issue-1', {
          state: 'CLOSED',
          expectedUpdatedAt: 'old',
        })
      ).rejects.toMatchObject({ code: 'CONFLICT', status: 409 });
    });
  });

  describe('updateIssueAssignee', () => {
    it('PATCHes assignee (null clears)', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ id: 'issue-1', assigneeId: null }));

      await updateIssueAssignee('project-1', 'issue-1', {
        assigneeId: null,
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
      });

      const [path, init] = calledRequest();
      expect(path).toBe('/api/projects/project-1/issues/issue-1/assignee');
      expect(init.method).toBe('PATCH');
      expect(init.body).toBe(
        JSON.stringify({ assigneeId: null, expectedUpdatedAt: '2026-01-01T00:00:00.000Z' })
      );
    });
  });

  describe('fetchComments', () => {
    it('GETs the nested comments endpoint (bare array)', async () => {
      const comments = [
        {
          id: 'comment-1',
          issueId: 'issue-1',
          projectId: 'project-1',
          authorId: 'user-1',
          content: 'hello',
          createdAt: '2026-01-01T00:00:00.000Z',
          mentions: [],
        },
      ];
      fetchMock.mockResolvedValue(jsonResponse(comments));

      const result = await fetchComments('project-1', 'issue-1');

      expect(result).toEqual(comments);
      const [path] = calledRequest();
      expect(path).toBe('/api/projects/project-1/issues/issue-1/comments');
    });
  });

  describe('createComment', () => {
    it('POSTs a comment', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ id: 'comment-2', mentions: [] }, 201));

      await createComment('project-1', 'issue-1', { content: 'hi @alice' });

      const [path, init] = calledRequest();
      expect(path).toBe('/api/projects/project-1/issues/issue-1/comments');
      expect(init.method).toBe('POST');
      expect(init.body).toBe(JSON.stringify({ content: 'hi @alice' }));
    });

    it('propagates validation errors', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'VALIDATION_ERROR', message: 'Invalid' }, 400)
      );

      await expect(
        createComment('project-1', 'issue-1', { content: '' })
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    });
  });
});
