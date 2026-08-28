/**
 * Tests for the issue API client (lib/api/issues.ts).
 */

import {
  fetchIssues,
  createIssue,
  fetchIssue,
  updateIssueState,
  updateIssueAssignee,
  updateIssuePriority,
  updateIssue,
  fetchComments,
  createComment,
  deleteComment,
  batchUpdateIssues,
  fetchDashboardStats,
  fetchIssueAuditLogs,
  fetchPresetViews,
  fetchPresetViewResults,
  fetchSavedViews,
  createSavedView,
  deleteSavedView,
  fetchSavedViewIssues,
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

  describe('updateIssue (title / description)', () => {
    it('PATCHes /api/issues/:id with fields and expectedUpdatedAt', async () => {
      const updated = { id: 'issue-1', title: 'New title', updatedAt: '2026-02-01T00:00:00.000Z' };
      fetchMock.mockResolvedValue(jsonResponse(updated));

      const result = await updateIssue('issue-1', {
        title: 'New title',
        description: null,
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
      });

      const [path, init] = calledRequest();
      expect(path).toBe('/api/issues/issue-1');
      expect(init?.method).toBe('PATCH');
      expect(JSON.parse(init?.body as string)).toEqual({
        title: 'New title',
        description: null,
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
      });
      expect(result).toEqual(updated);
    });

    it('propagates conflict errors for stale expectedUpdatedAt', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'CONFLICT', message: 'stale' }, 409)
      );

      await expect(
        updateIssue('issue-1', {
          title: 'New title',
          expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
        })
      ).rejects.toMatchObject({ code: 'CONFLICT' });
    });
  });

  describe('updateIssuePriority', () => {
    it('PATCHes /api/issues/:id/priority with the enum and version token', async () => {
      const updated = { id: 'issue-1', priority: 'HIGH', updatedAt: '2026-02-01T00:00:00.000Z' };
      fetchMock.mockResolvedValue(jsonResponse(updated));

      const result = await updateIssuePriority('issue-1', {
        priority: 'HIGH',
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
      });

      const [path, init] = calledRequest();
      expect(path).toBe('/api/issues/issue-1/priority');
      expect(init?.method).toBe('PATCH');
      expect(JSON.parse(init?.body as string)).toEqual({
        priority: 'HIGH',
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
      });
      expect(result).toEqual(updated);
    });

    it('propagates conflict errors for stale expectedUpdatedAt', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'CONFLICT', message: 'stale' }, 409)
      );

      await expect(
        updateIssuePriority('issue-1', {
          priority: 'HIGH',
          expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
        })
      ).rejects.toMatchObject({ code: 'CONFLICT' });
    });
  });

  describe('deleteComment', () => {
    it('DELETEs the nested comment endpoint', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ success: true }));

      const result = await deleteComment('project-1', 'issue-1', 'comment-1');

      const [path, init] = calledRequest();
      expect(path).toBe('/api/projects/project-1/issues/issue-1/comments/comment-1');
      expect(init?.method).toBe('DELETE');
      expect(result).toEqual({ success: true });
    });

    it('propagates forbidden errors for comments the user may not delete', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'FORBIDDEN', message: 'no' }, 403)
      );

      await expect(
        deleteComment('project-1', 'issue-1', 'comment-1')
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
  });

  describe('batchUpdateIssues', () => {
    it('PATCHes /api/issues with per-target versions in the payload', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ success: true, updatedCount: 3 }));

      const issues = [
        { id: 'issue-1', expectedUpdatedAt: '2024-01-01T00:00:00.000Z' },
        { id: 'issue-2', expectedUpdatedAt: '2024-01-02T00:00:00.000Z' },
        { id: 'issue-3', expectedUpdatedAt: '2024-01-03T00:00:00.000Z' },
      ];

      const result = await batchUpdateIssues({ issues, state: 'CLOSED' });

      expect(result.updatedCount).toBe(3);
      const [path, init] = calledRequest();
      expect(path).toBe('/api/issues');
      expect(init.method).toBe('PATCH');
      expect(init.body).toBe(JSON.stringify({ issues, state: 'CLOSED' }));
    });

    it('accepts an assignee payload (null clears)', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ success: true, updatedCount: 1 }));

      await batchUpdateIssues({
        issues: [{ id: 'issue-1', expectedUpdatedAt: '2024-01-01T00:00:00.000Z' }],
        assigneeId: null,
      });

      const [, init] = calledRequest();
      expect(JSON.parse(String(init.body))).toEqual({
        issues: [{ id: 'issue-1', expectedUpdatedAt: '2024-01-01T00:00:00.000Z' }],
        assigneeId: null,
      });
    });

    it('propagates CONFLICT when any target is stale', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          {
            code: 'CONFLICT',
            message: 'Some issues were modified after the list was loaded.',
          },
          409
        )
      );

      await expect(
        batchUpdateIssues({
          issues: [{ id: 'issue-1', expectedUpdatedAt: '2024-01-01T00:00:00.000Z' }],
          state: 'CLOSED',
        })
      ).rejects.toMatchObject({ code: 'CONFLICT' });
    });

    it('propagates forbidden errors for cross-project assignees', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          { code: 'FORBIDDEN', message: 'Assignee must be a member of all affected projects' },
          403
        )
      );

      await expect(
        batchUpdateIssues({
          issues: [{ id: 'issue-1', expectedUpdatedAt: '2024-01-01T00:00:00.000Z' }],
          assigneeId: 'user-2',
        })
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
  });

  describe('fetchDashboardStats', () => {
    it('GETs the dashboard stats endpoint without a scope by default', async () => {
      const body = {
        total: 10,
        openCount: 6,
        closedCount: 4,
        closeReasonStats: {
          items: [
            { closeReason: 'COMPLETED', count: 3 },
            { closeReason: 'NOT_PLANNED', count: 1 },
          ],
          total: 4,
        },
      };
      fetchMock.mockResolvedValue(jsonResponse(body));

      const result = await fetchDashboardStats();

      expect(result).toEqual(body);
      const [path, init] = calledRequest();
      expect(path).toBe('/api/issues/stats/dashboard');
      expect(init.method).toBeUndefined();
    });

    it('scopes the request with projectId when provided', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({
          total: 0,
          openCount: 0,
          closedCount: 0,
          closeReasonStats: { items: [], total: 0 },
        })
      );

      await fetchDashboardStats('project-1');

      const [path] = calledRequest();
      expect(path).toBe('/api/issues/stats/dashboard?projectId=project-1');
    });

    it('propagates unauthenticated errors', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'UNAUTHENTICATED', message: 'Authentication required' }, 401)
      );

      await expect(fetchDashboardStats()).rejects.toMatchObject({
        code: 'UNAUTHENTICATED',
      });
    });
  });

  describe('fetchIssueAuditLogs', () => {
    it('GETs the nested audit-logs endpoint with default pagination', async () => {
      const body = {
        items: [
          {
            id: 'log-1',
            action: 'ISSUE_CREATED',
            actorId: 'user-1',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        total: 1,
      };
      fetchMock.mockResolvedValue(jsonResponse(body));

      const result = await fetchIssueAuditLogs('project-1', 'issue-1');

      expect(result).toEqual(body);
      const [path, init] = calledRequest();
      expect(path).toBe('/api/projects/project-1/issues/issue-1/audit-logs?limit=20&offset=0');
      expect(init.method).toBeUndefined();
    });

    it('passes custom limit/offset through as query params', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ items: [], total: 0 }));

      await fetchIssueAuditLogs('project-1', 'issue-1', { limit: 10, offset: 30 });

      const [path] = calledRequest();
      expect(path).toBe('/api/projects/project-1/issues/issue-1/audit-logs?limit=10&offset=30');
    });

    it('propagates forbidden errors for non-members', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'FORBIDDEN', message: 'No access' }, 403)
      );

      await expect(fetchIssueAuditLogs('project-1', 'issue-1')).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    });
  });

  describe('preset views', () => {
    it('fetchPresetViews GETs /api/issues/views', async () => {
      const body = { items: [{ key: 'MY_ISSUES', name: 'My Issues', description: 'd' }] };
      fetchMock.mockResolvedValue(jsonResponse(body));

      const result = await fetchPresetViews();

      expect(result).toEqual(body);
      const [path, init] = calledRequest();
      expect(path).toBe('/api/issues/views');
      expect(init.method).toBeUndefined();
    });

    it('fetchPresetViewResults GETs paginated results by key', async () => {
      const body = {
        view: { key: 'MY_ISSUES', name: 'My Issues' },
        items: [],
        total: 0,
      };
      fetchMock.mockResolvedValue(jsonResponse(body));

      const result = await fetchPresetViewResults('MY_ISSUES', { limit: 10, offset: 20 });

      expect(result).toEqual(body);
      const [path] = calledRequest();
      expect(path).toBe('/api/issues/views/MY_ISSUES?limit=10&offset=20');
    });

    it('propagates validation errors for unknown keys', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'VALIDATION_ERROR', message: 'Invalid key' }, 400)
      );

      await expect(fetchPresetViewResults('MY_ISSUES')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    });
  });

  describe('saved views', () => {
    it('fetchSavedViews GETs the user views with parsed filters', async () => {
      const body = {
        items: [
          {
            id: 'sv-1',
            userId: 'user-1',
            name: 'My open work',
            filtersJson: '{}',
            filters: { state: 'OPEN' },
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        total: 1,
      };
      fetchMock.mockResolvedValue(jsonResponse(body));

      const result = await fetchSavedViews();

      expect(result).toEqual(body);
      const [path, init] = calledRequest();
      expect(path).toBe('/api/issues/saved-views');
      expect(init.method).toBeUndefined();
    });

    it('createSavedView POSTs name and filters', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ id: 'sv-2', name: 'Backlog' }, 201));

      const result = await createSavedView({
        name: 'Backlog',
        filters: { state: 'OPEN', order: 'asc' },
      });

      expect(result).toEqual({ id: 'sv-2', name: 'Backlog' });
      const [path, init] = calledRequest();
      expect(path).toBe('/api/issues/saved-views');
      expect(init.method).toBe('POST');
      expect(JSON.parse(String(init.body))).toEqual({
        name: 'Backlog',
        filters: { state: 'OPEN', order: 'asc' },
      });
    });

    it('propagates duplicate-name validation errors', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'VALIDATION_ERROR', message: 'A view with this name already exists' }, 400)
      );

      await expect(
        createSavedView({ name: 'dup', filters: {} })
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    });

    it('deleteSavedView DELETEs the view', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ success: true }));

      const result = await deleteSavedView('sv-1');

      expect(result).toEqual({ success: true });
      const [path, init] = calledRequest();
      expect(path).toBe('/api/issues/saved-views/sv-1');
      expect(init.method).toBe('DELETE');
    });

    it('fetchSavedViewIssues GETs paginated view results', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ items: [], total: 0 }));

      await fetchSavedViewIssues('sv-1', { limit: 5, offset: 10 });

      const [path] = calledRequest();
      expect(path).toBe('/api/issues/saved-views/sv-1/issues?limit=5&offset=10');
    });

    it('propagates not-found for other users views', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'NOT_FOUND', message: 'Saved view not found' }, 404)
      );

      await expect(fetchSavedViewIssues('sv-404')).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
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
