/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tests for PATCH /api/issues/:id (title / description edit).
 */

import { PATCH } from '@/app/api/issues/[id]/route';
import {
  updateIssue as updateIssueService,
  getIssueByIdForUpdate,
} from '@/lib/services/issue';
import { UnauthenticatedError, ForbiddenError } from '@/lib/errors';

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

jest.mock('@/lib/services/issue', () => ({
  updateIssue: jest.fn(),
  getIssueByIdForUpdate: jest.fn(),
}));

const mockGetIssueByIdForUpdate =
  getIssueByIdForUpdate as jest.MockedFunction<typeof getIssueByIdForUpdate>;
const mockUpdateIssueService =
  updateIssueService as jest.MockedFunction<typeof updateIssueService>;

function makeRequest(body: unknown): any {
  return {
    json: async () => body,
  };
}

function makeParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

describe('PATCH /api/issues/:id', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetIssueByIdForUpdate.mockResolvedValue({
      id: 'issue-1',
      projectId: 'project-1',
      title: 'Old title',
      description: 'Old description',
      status: 'OPEN',
      closeReason: null,
      priority: 'MEDIUM',
    createdById: 'user-1',
      assigneeId: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('returns the persisted issue directly (no wrapper)', async () => {
    const updated = {
      id: 'issue-1',
      projectId: 'project-1',
      title: 'New title',
      description: 'New description',
      status: 'OPEN',
      closeReason: null,
      priority: 'MEDIUM',
    createdById: 'user-1',
      assigneeId: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-02-01T00:00:00.000Z',
    };
    mockUpdateIssueService.mockResolvedValue(updated);

    const response = await PATCH(
      makeRequest({
        title: 'New title',
        description: 'New description',
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
      }),
      makeParams('issue-1')
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    // Bare issue — same contract as the state / assignee endpoints, so the
    // client can refresh its optimistic-lock token in one round trip.
    expect(data).toEqual(updated);
    expect(data).not.toHaveProperty('success');
    expect(mockUpdateIssueService).toHaveBeenCalledWith('project-1', 'issue-1', {
      title: 'New title',
      description: 'New description',
      expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('maps empty description to null (backend schema parity)', async () => {
    mockUpdateIssueService.mockResolvedValue({
      id: 'issue-1',
      title: 'New title',
      description: null,
      updatedAt: '2026-02-01T00:00:00.000Z',
    } as never);

    await PATCH(
      makeRequest({
        description: '',
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
      }),
      makeParams('issue-1')
    );

    expect(mockUpdateIssueService).toHaveBeenCalledWith('project-1', 'issue-1', {
      description: null,
      expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('returns 400 VALIDATION_ERROR when no editable field is provided', async () => {
    const response = await PATCH(
      makeRequest({ expectedUpdatedAt: '2026-01-01T00:00:00.000Z' }),
      makeParams('issue-1')
    );
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.code).toBe('VALIDATION_ERROR');
    expect(mockUpdateIssueService).not.toHaveBeenCalled();
  });

  it('returns 401 when not authenticated', async () => {
    mockGetIssueByIdForUpdate.mockRejectedValue(new UnauthenticatedError());

    const response = await PATCH(
      makeRequest({
        title: 'New title',
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
      }),
      makeParams('issue-1')
    );

    expect(response.status).toBe(401);
  });

  it('returns 403 when a MEMBER edits someone else issue (service auth)', async () => {
    mockUpdateIssueService.mockRejectedValue(
      new ForbiddenError('Only the issue creator or an admin can edit this issue')
    );

    const response = await PATCH(
      makeRequest({
        title: 'New title',
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
      }),
      makeParams('issue-1')
    );
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.code).toBe('FORBIDDEN');
  });
});
