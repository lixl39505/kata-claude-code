import { getDb, executeInTransactionAsync } from '@/lib/db';
import {
  createIssue as createIssueDb,
  findIssuesByProjectId,
  findIssueById,
  updateIssue as updateIssueDb,
  findIssuesWithFilters,
  countIssuesWithFilters,
  getCloseReasonStats as getCloseReasonStatsDb,
} from '@/lib/db/issues';
import { findProjectById } from '@/lib/db/projects';
import { findUserById } from '@/lib/db/users';
import { isProjectMember as isProjectMemberDb } from '@/lib/db/project-members';
import { createIssueAuditLog } from '@/lib/db/issue-audit-logs';
import { requireAuthenticatedUser } from './auth';
import {
  canAccessProject,
  isAdmin,
  readableProjectIds,
  requireProjectAccess,
  requireWriteAccess,
} from './permissions';
import { createAssigneeChangedNotification } from './notification';
import { NotFoundError, InvalidStateTransitionError, InternalError, ForbiddenError, ConflictError } from '@/lib/errors';
import type { CreateIssueInput, IssueState, CloseReason, UpdateIssueStateInput, UpdateIssueAssigneeInput, UpdateIssuePriorityInput, UpdateIssueInput, IssueFiltersInput, BatchUpdateIssuesInput, PresetViewKey, PresetViewParamsInput, PresetViewDefinition, CloseReasonStatsInput, CloseReasonStatsResult, DashboardStatsInput, DashboardStatsResult } from '@/lib/validators/issue';
import { PRESET_VIEWS } from '@/lib/validators/issue';
import { logInfo, getRequestId } from '@/lib/logger';

export interface Issue {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: string;
  closeReason: string | null;
  priority: string;
  createdById: string;
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function createIssueInProject(
  projectId: string,
  data: CreateIssueInput
): Promise<Issue> {
  const db = getDb();

  // Get current user
  const user = await requireAuthenticatedUser();

  // VIEWER is read-only
  requireWriteAccess(user);

  // Verify project exists
  const project = findProjectById(db, projectId);
  if (!project) {
    throw new NotFoundError('Project');
  }

  // ADMIN can create issues in any project; MEMBER must be a project member
  requireProjectAccess(user, projectId);

  // Use transaction to ensure atomicity of issue creation and audit logging
  const issue = executeInTransactionAsync(db, (txnDb) => {
    // Create issue with fixed status; priority defaults to MEDIUM when absent
    const issue = createIssueDb(txnDb, {
      projectId,
      title: data.title,
      description: data.description ?? null,
      status: 'OPEN',
      priority: data.priority ?? 'MEDIUM',
      createdById: user.id,
    });

    // Write audit log for issue creation
    createIssueAuditLog(txnDb, {
      issueId: issue.id,
      projectId: projectId,
      actorId: user.id,
      action: 'ISSUE_CREATED',
      fromStatus: null,
      toStatus: 'OPEN',
    });

    return issue;
  });

  // Log issue creation
  logInfo('Issue created', {
    issueId: (await issue).id,
    projectId,
    title: data.title,
    createdById: user.id,
    requestId: getRequestId(),
  });

  return issue;
}

export async function listIssuesForProject(projectId: string): Promise<Issue[]> {
  const db = getDb();

  // Get current user
  const user = await requireAuthenticatedUser();

  // Verify project exists
  const project = findProjectById(db, projectId);
  if (!project) {
    throw new NotFoundError('Project');
  }

  // ADMIN sees every project; MEMBER / VIEWER must be project members
  requireProjectAccess(user, projectId);

  // List all issues for the project
  const issues = findIssuesByProjectId(db, projectId);

  return issues;
}

export async function getIssueByIdForProject(
  projectId: string,
  issueId: string
): Promise<Issue> {
  const db = getDb();

  // Get current user
  const user = await requireAuthenticatedUser();

  // Verify project exists
  const project = findProjectById(db, projectId);
  if (!project) {
    throw new NotFoundError('Project');
  }

  // ADMIN sees every project; MEMBER / VIEWER must be project members
  requireProjectAccess(user, projectId);

  // Find issue by ID
  const issue = findIssueById(db, issueId);

  if (!issue) {
    throw new NotFoundError('Issue');
  }

  // Verify issue belongs to the specified project
  if (issue.projectId !== projectId) {
    throw new NotFoundError('Issue');
  }

  return issue;
}

/**
 * Get issue by ID with authorization check.
 * This function is used by API routes that need to fetch issue data
 * while verifying the user has access to the issue's project.
 *
 * @param issueId - The ID of the issue
 * @returns The issue with projectId for further processing
 * @throws {NotFoundError} If issue not found
 * @throws {ForbiddenError} If user doesn't have access to the issue's project
 */
export async function getIssueByIdForUpdate(issueId: string): Promise<Issue & { projectId: string }> {
  const db = getDb();
  const user = await requireAuthenticatedUser();

  // Find issue by ID
  const issue = findIssueById(db, issueId);
  if (!issue) {
    throw new NotFoundError('Issue');
  }

  // ADMIN accesses every project; MEMBER / VIEWER must be project members
  requireProjectAccess(user, issue.projectId);

  return issue;
}

// State transition matrix
const VALID_TRANSITIONS: Record<IssueState, IssueState[]> = {
  OPEN: ['CLOSED'],
  CLOSED: ['OPEN'],
};

function validateStateTransition(from: IssueState, to: IssueState): void {
  const allowedTargets = VALID_TRANSITIONS[from];
  if (!allowedTargets.includes(to)) {
    throw new InvalidStateTransitionError(from, to);
  }
}

function getCloseReasonForState(state: IssueState, providedReason?: CloseReason): CloseReason | null {
  if (state === 'OPEN') {
    return null;
  }
  // For CLOSED state, default to COMPLETED if not provided
  return providedReason || 'COMPLETED';
}

export async function updateIssueState(
  projectId: string,
  issueId: string,
  data: UpdateIssueStateInput
): Promise<Issue> {
  const db = getDb();
  const user = await requireAuthenticatedUser();

  // VIEWER is read-only
  requireWriteAccess(user);

  // Verify project exists
  const project = findProjectById(db, projectId);
  if (!project) {
    throw new NotFoundError('Project');
  }

  // ADMIN can update any issue; MEMBER must be a project member
  requireProjectAccess(user, projectId);

  // Find current issue
  const currentIssue = findIssueById(db, issueId);
  if (!currentIssue) {
    throw new NotFoundError('Issue');
  }

  // Verify issue belongs to the specified project
  if (currentIssue.projectId !== projectId) {
    throw new NotFoundError('Issue');
  }

  // MEMBER may only change the state of issues assigned to them
  // (ADMIN can change any issue's state)
  if (!isAdmin(user) && currentIssue.assigneeId !== user.id) {
    throw new ForbiddenError('Only the assignee or an admin can change this issue state');
  }

  // Validate state transition
  validateStateTransition(
    currentIssue.status as IssueState,
    data.state
  );

  // Determine closeReason based on state and provided value
  const closeReason = getCloseReasonForState(data.state, data.closeReason);

  // Use transaction to ensure atomicity of status update and audit logging
  try {
    const updatedIssue = executeInTransactionAsync(db, (txnDb) => {
      // Update issue state and closeReason with optimistic locking
      const updatedIssue = updateIssueDb(txnDb, issueId, {
        status: data.state,
        closeReason: closeReason,
      }, data.expectedUpdatedAt);

      if (!updatedIssue) {
        throw new InternalError('Failed to update issue state');
      }

      // Write audit log for state change
      createIssueAuditLog(txnDb, {
        issueId: issueId,
        projectId: projectId,
        actorId: user.id,
        action: 'ISSUE_STATUS_CHANGED',
        fromStatus: currentIssue.status,
        toStatus: data.state,
      });

      return updatedIssue;
    });

    // Log issue state change
    logInfo('Issue status changed', {
      issueId,
      projectId,
      fromStatus: currentIssue.status,
      toStatus: data.state,
      closeReason,
      actorUserId: user.id,
      requestId: getRequestId(),
    });

    return updatedIssue;
  } catch (error) {
    // Handle optimistic locking conflict
    if (error instanceof Error && 'code' in error && error.code === 'CONFLICT') {
      const conflictError = error as Error & { code: string; currentIssue?: Issue };
      throw new ConflictError('Issue has been modified by another user. Please refresh and try again.', {
        currentIssue: conflictError.currentIssue,
      });
    }
    throw error;
  }
}

export async function updateIssueAssignee(
  projectId: string,
  issueId: string,
  data: UpdateIssueAssigneeInput
): Promise<Issue> {
  const db = getDb();
  const user = await requireAuthenticatedUser();

  // VIEWER is read-only
  requireWriteAccess(user);

  // Verify project exists
  const project = findProjectById(db, projectId);
  if (!project) {
    throw new NotFoundError('Project');
  }

  // ADMIN can update any issue; MEMBER must be a project member
  requireProjectAccess(user, projectId);

  // Find current issue
  const currentIssue = findIssueById(db, issueId);
  if (!currentIssue) {
    throw new NotFoundError('Issue');
  }

  // Verify issue belongs to the specified project
  if (currentIssue.projectId !== projectId) {
    throw new NotFoundError('Issue');
  }

  // If setting an assignee, verify the user exists and is a project member
  if (data.assigneeId !== null) {
    const assignee = findUserById(db, data.assigneeId);
    if (!assignee) {
      throw new NotFoundError('Assignee');
    }

    // Check if assignee is a project member
    if (!isProjectMemberDb(db, projectId, data.assigneeId)) {
      throw new ForbiddenError('Assignee must be a member of this project');
    }
  }

  // Use transaction to ensure atomicity
  try {
    const updatedIssue = executeInTransactionAsync(db, (txnDb) => {
      const updatedIssue = updateIssueDb(txnDb, issueId, {
        assigneeId: data.assigneeId,
      }, data.expectedUpdatedAt);

      if (!updatedIssue) {
        throw new InternalError('Failed to update issue assignee');
      }

      // Write audit log for assignee change
      createIssueAuditLog(txnDb, {
        issueId: issueId,
        projectId: projectId,
        actorId: user.id,
        action: 'ISSUE_ASSIGNEE_CHANGED',
        fromStatus: null,
        toStatus: null,
        fromAssigneeId: currentIssue.assigneeId,
        toAssigneeId: data.assigneeId,
      });

      // Create notification for the new assignee if assignee actually changed
      // Only notify when assignee is different from current assignee
      if (data.assigneeId !== null && data.assigneeId !== currentIssue.assigneeId) {
        createAssigneeChangedNotification(data.assigneeId, issueId, projectId, txnDb);
      }

      return updatedIssue;
    });

    // Log assignee change
    logInfo('Issue assignee changed', {
      issueId,
      projectId,
      fromAssigneeId: currentIssue.assigneeId,
      toAssigneeId: data.assigneeId,
      actorUserId: user.id,
      requestId: getRequestId(),
    });

    return updatedIssue;
  } catch (error) {
    // Handle optimistic locking conflict
    if (error instanceof Error && 'code' in error && error.code === 'CONFLICT') {
      const conflictError = error as Error & { code: string; currentIssue?: Issue };
      throw new ConflictError('Issue has been modified by another user. Please refresh and try again.', {
        currentIssue: conflictError.currentIssue,
      });
    }
    throw error;
  }
}

/**
 * Update the issue priority with optimistic locking.
 *
 * Priority is a team-coordination attribute, not personal content: ADMIN may
 * change any accessible issue, MEMBER any issue inside a project they belong
 * to (no creator or assignee requirement — unlike title / description edits),
 * VIEWER is read-only.
 */
export async function updateIssuePriority(
  projectId: string,
  issueId: string,
  data: UpdateIssuePriorityInput
): Promise<Issue> {
  const db = getDb();
  const user = await requireAuthenticatedUser();

  // VIEWER is read-only
  requireWriteAccess(user);

  // Verify project exists
  const project = findProjectById(db, projectId);
  if (!project) {
    throw new NotFoundError('Project');
  }

  // ADMIN accesses every project; MEMBER / VIEWER must be project members
  requireProjectAccess(user, projectId);

  // Find current issue
  const currentIssue = findIssueById(db, issueId);
  if (!currentIssue) {
    throw new NotFoundError('Issue');
  }

  // Verify issue belongs to the specified project
  if (currentIssue.projectId !== projectId) {
    throw new NotFoundError('Issue');
  }

  // Use transaction to ensure atomicity of update and audit logging
  try {
    return executeInTransactionAsync(db, (txnDb) => {
      // Update priority with optimistic locking
      const updatedIssue = updateIssueDb(txnDb, issueId, {
        priority: data.priority,
      }, data.expectedUpdatedAt);

      if (!updatedIssue) {
        throw new InternalError('Failed to update issue priority');
      }

      // Only a real change produces a change event (idempotent semantics)
      if (data.priority !== currentIssue.priority) {
        createIssueAuditLog(txnDb, {
          issueId: issueId,
          projectId: projectId,
          actorId: user.id,
          action: 'ISSUE_PRIORITY_CHANGED',
          fromPriority: currentIssue.priority,
          toPriority: data.priority,
        });
      }

      return updatedIssue;
    });
  } catch (error) {
    // Handle optimistic locking conflict
    if (error instanceof Error && 'code' in error && error.code === 'CONFLICT') {
      const conflictError = error as Error & { code: string; currentIssue?: Issue };
      throw new ConflictError('Issue has been modified by another user. Please refresh and try again.', {
        currentIssue: conflictError.currentIssue,
      });
    }
    throw error;
  }
}

/**
 * Update issue fields (title, description) with optimistic locking
 */
export async function updateIssue(
  projectId: string,
  issueId: string,
  data: UpdateIssueInput
): Promise<Issue> {
  const db = getDb();
  const user = await requireAuthenticatedUser();

  // VIEWER is read-only
  requireWriteAccess(user);

  // Verify project exists
  const project = findProjectById(db, projectId);
  if (!project) {
    throw new NotFoundError('Project');
  }

  // ADMIN can edit any issue; MEMBER must be a project member
  requireProjectAccess(user, projectId);

  // Find current issue
  const currentIssue = findIssueById(db, issueId);
  if (!currentIssue) {
    throw new NotFoundError('Issue');
  }

  // Verify issue belongs to the specified project
  if (currentIssue.projectId !== projectId) {
    throw new NotFoundError('Issue');
  }

  // MEMBER may only edit issues they created (ADMIN can edit any issue)
  if (!isAdmin(user) && currentIssue.createdById !== user.id) {
    throw new ForbiddenError('Only the issue creator or an admin can edit this issue');
  }

  // Use transaction to ensure atomicity of update and audit logging
  try {
    return executeInTransactionAsync(db, (txnDb) => {
      // Build update object
      const updateFields: {
        title?: string;
        description?: string | null;
      } = {};

      if (data.title !== undefined) {
        updateFields.title = data.title;
      }

      if (data.description !== undefined) {
        updateFields.description = data.description;
      }

      // Update issue with optimistic locking
      const updatedIssue = updateIssueDb(txnDb, issueId, updateFields, data.expectedUpdatedAt);

      if (!updatedIssue) {
        throw new InternalError('Failed to update issue');
      }

      // Write audit log for title/description changes
      const titleChanged = data.title !== undefined && data.title !== currentIssue.title;
      const descriptionChanged = data.description !== undefined && data.description !== currentIssue.description;

      if (titleChanged) {
        createIssueAuditLog(txnDb, {
          issueId: issueId,
          projectId: projectId,
          actorId: user.id,
          action: 'ISSUE_TITLE_CHANGED',
        });
      }

      if (descriptionChanged) {
        createIssueAuditLog(txnDb, {
          issueId: issueId,
          projectId: projectId,
          actorId: user.id,
          action: 'ISSUE_DESCRIPTION_CHANGED',
        });
      }

      return updatedIssue;
    });
  } catch (error) {
    // Handle optimistic locking conflict
    if (error instanceof Error && 'code' in error && error.code === 'CONFLICT') {
      const conflictError = error as Error & { code: string; currentIssue?: Issue };
      throw new ConflictError('Issue has been modified by another user. Please refresh and try again.', {
        currentIssue: conflictError.currentIssue,
      });
    }
    throw error;
  }
}

export interface IssueListResult {
  items: Issue[];
  total: number;
  pagination: {
    limit: number;
    offset: number;
    hasNextPage: boolean;
  };
}

export async function listIssuesWithFilters(
  filters: IssueFiltersInput
): Promise<IssueListResult> {
  const db = getDb();
  const user = await requireAuthenticatedUser();

  // Get pagination parameters
  const limit = filters.limit;
  const offset = filters.offset;

  // ADMIN reads every project (null = no restriction);
  // MEMBER / VIEWER are restricted to their project memberships
  const userProjectIds = readableProjectIds(user);

  // If user has no projects, return empty result
  if (userProjectIds !== null && userProjectIds.length === 0) {
    return {
      items: [],
      total: 0,
      pagination: {
        limit,
        offset,
        hasNextPage: false,
      },
    };
  }

  // Build filters with project permission constraint
  const dbFilters: { projectId?: string; status?: string; priority?: string; assigneeId?: string; projectIds?: string[] } = {};

  if (filters.projectId) {
    // If projectId filter is provided, verify the user can access that project
    if (!canAccessProject(user, filters.projectId)) {
      // User requested specific project they don't have access to - return empty
      return {
        items: [],
        total: 0,
        pagination: {
          limit,
          offset,
          hasNextPage: false,
        },
      };
    }
    dbFilters.projectId = filters.projectId;
  } else if (userProjectIds !== null) {
    // No projectId filter - restrict to user's projects for permission isolation
    dbFilters.projectIds = userProjectIds;
  }

  if (filters.state) {
    dbFilters.status = filters.state;
  }

  if (filters.priority) {
    dbFilters.priority = filters.priority;
  }

  if (filters.assigneeId) {
    dbFilters.assigneeId = filters.assigneeId;
  }

  // Get total count (before pagination)
  const totalCount = countIssuesWithFilters(db, dbFilters);

  // Get paginated results with sorting
  const issues = findIssuesWithFilters(db, dbFilters, { offset, limit }, {
    sortBy: filters.sortBy,
    order: filters.order,
  });

  return {
    items: issues,
    total: totalCount,
    pagination: {
      limit,
      offset,
      hasNextPage: offset + limit < totalCount,
    },
  };
}

/**
 * Batch update multiple issues.
 *
 * Every target carries its own expectedUpdatedAt (optimistic locking). The
 * updates run in a single transaction: if any target's version is stale the
 * whole batch — including issues already updated inside the transaction and
 * their audit logs — is rolled back and a CONFLICT is returned. Partial
 * success is never possible.
 */
export async function batchUpdateIssues(data: BatchUpdateIssuesInput): Promise<{
  success: true;
  updatedCount: number;
}> {
  const db = getDb();
  const user = await requireAuthenticatedUser();

  // VIEWER is read-only (batch operations are business writes)
  requireWriteAccess(user);

  // Validate all issue IDs exist and user has access to them
  const issuesToUpdate: Array<{ issue: Issue; expectedUpdatedAt: string }> = [];
  const projectsMap = new Map<string, boolean>(); // Cache project access checks

  for (const target of data.issues) {
    const issue = findIssueById(db, target.id);
    if (!issue) {
      throw new NotFoundError(`Issue ${target.id} not found`);
    }

    // ADMIN can update any issue; MEMBER must be a member of the project
    // (use cache if available)
    let hasAccess = projectsMap.get(issue.projectId);
    if (hasAccess === undefined) {
      hasAccess = canAccessProject(user, issue.projectId);
      projectsMap.set(issue.projectId, hasAccess);
    }

    if (!hasAccess) {
      throw new ForbiddenError(`You do not have access to issue ${target.id}`);
    }

    // MEMBER state changes follow the single-issue rule: assignee only
    if (data.state !== undefined && !isAdmin(user) && issue.assigneeId !== user.id) {
      throw new ForbiddenError(`Only the assignee or an admin can change the state of issue ${target.id}`);
    }

    issuesToUpdate.push({ issue, expectedUpdatedAt: target.expectedUpdatedAt });
  }

  // If setting an assignee, verify the user exists and is a member of all affected projects
  if (data.assigneeId !== undefined) {
    if (data.assigneeId !== null) {
      const assignee = findUserById(db, data.assigneeId);
      if (!assignee) {
        throw new NotFoundError('Assignee');
      }

      // Verify assignee is a member of all unique projects affected by this batch
      const uniqueProjectIds = [...new Set(issuesToUpdate.map(({ issue }) => issue.projectId))];
      for (const projectId of uniqueProjectIds) {
        if (!isProjectMemberDb(db, projectId, data.assigneeId)) {
          throw new ForbiddenError('Assignee must be a member of all affected projects');
        }
      }
    }
  }

  // Validate state transitions and prepare updates
  const updates: Array<{
    issue: Issue;
    expectedUpdatedAt: string;
    newState?: IssueState;
    newCloseReason: CloseReason | null;
  }> = [];

  for (const { issue, expectedUpdatedAt } of issuesToUpdate) {
    const updateData: {
      state?: IssueState;
      closeReason?: CloseReason | null;
    } = {};

    // Handle state update
    if (data.state !== undefined) {
      validateStateTransition(issue.status as IssueState, data.state);
      updateData.state = data.state;
      updateData.closeReason = getCloseReasonForState(data.state);
    }

    updates.push({
      issue,
      expectedUpdatedAt,
      newState: updateData.state,
      newCloseReason: updateData.closeReason ?? null,
    });
  }

  // Use transaction to ensure atomicity: every update carries its own
  // expectedUpdatedAt so a stale version on any target rolls back everything.
  // The promise must be awaited: otherwise a rejection inside the transaction
  // would be discarded and the batch would falsely report success.
  let updatedCount = 0;
  try {
    await executeInTransactionAsync(db, (txnDb) => {
      for (const { issue, expectedUpdatedAt, newState, newCloseReason } of updates) {
        const updateFields: {
          status?: IssueState;
          closeReason?: CloseReason | null;
          assigneeId?: string | null;
        } = {};

        if (newState !== undefined) {
          updateFields.status = newState;
          updateFields.closeReason = newCloseReason;
        }

        if (data.assigneeId !== undefined) {
          updateFields.assigneeId = data.assigneeId;
        }

        // Update the issue with optimistic locking (per-target version)
        const updatedIssue = updateIssueDb(txnDb, issue.id, updateFields, expectedUpdatedAt);
        if (!updatedIssue) {
          throw new InternalError(`Failed to update issue ${issue.id}`);
        }

        // Write audit logs for changes
        if (newState !== undefined && newState !== issue.status) {
          createIssueAuditLog(txnDb, {
            issueId: issue.id,
            projectId: issue.projectId,
            actorId: user.id,
            action: 'ISSUE_STATUS_CHANGED',
            fromStatus: issue.status,
            toStatus: newState,
          });
        }

        if (data.assigneeId !== undefined && data.assigneeId !== issue.assigneeId) {
          createIssueAuditLog(txnDb, {
            issueId: issue.id,
            projectId: issue.projectId,
            actorId: user.id,
            action: 'ISSUE_ASSIGNEE_CHANGED',
            fromAssigneeId: issue.assigneeId,
            toAssigneeId: data.assigneeId,
            fromStatus: null,
            toStatus: null,
          });
        }

        updatedCount++;
      }
    });
  } catch (error) {
    // Optimistic locking conflict: the transaction has been rolled back —
    // no issue update, no audit log of this batch survived
    if (error instanceof Error && 'code' in error && error.code === 'CONFLICT') {
      const conflictError = error as Error & { code: string; currentIssue?: Issue };
      throw new ConflictError(
        'Some issues were modified after the list was loaded. The batch update was not applied. Please reload and try again.',
        {
          currentIssue: conflictError.currentIssue,
        }
      );
    }
    throw error;
  }

  // Log batch update
  logInfo('Issues batch updated', {
    issueCount: data.issues.length,
    updatedCount,
    state: data.state,
    assigneeId: data.assigneeId,
    actorUserId: user.id,
    requestId: getRequestId(),
  });

  return {
    success: true,
    updatedCount,
  };
}

/**
 * Get all available preset view definitions
 * Requires authentication to ensure consistent security policy
 */
export async function getPresetViews(): Promise<PresetViewDefinition[]> {
  // Ensure authentication for consistent security policy
  await requireAuthenticatedUser();
  return Object.values(PRESET_VIEWS);
}

/**
 * Get preset view results by key
 */
export async function getPresetViewResults(
  params: PresetViewParamsInput
): Promise<{
  view: PresetViewDefinition;
  items: Issue[];
  total: number;
}> {
  const user = await requireAuthenticatedUser();

  // Map preset view keys to their corresponding filters
  const viewFiltersMap: Record<PresetViewKey, Omit<IssueFiltersInput, 'limit' | 'offset' | 'sortBy' | 'order'>> = {
    MY_ISSUES: {
      assigneeId: user.id, // Only issues assigned to current user
    },
    OPEN_ISSUES: {
      state: 'OPEN', // Only open issues
    },
    CLOSED_ISSUES: {
      state: 'CLOSED', // Only closed issues
    },
  };

  // Get the filters for the requested view
  const baseFilters = viewFiltersMap[params.key];

  // Create full filter params with pagination
  const filters: IssueFiltersInput = {
    ...baseFilters,
    limit: params.limit,
    offset: params.offset,
    sortBy: 'createdAt',
    order: 'desc',
  };

  // Get view definition
  const viewDefinition = PRESET_VIEWS[params.key];

  // Reuse existing listIssuesWithFilters functionality
  const result = await listIssuesWithFilters(filters);

  return {
    view: viewDefinition,
    items: result.items,
    total: result.total,
  };
}

/**
 * Get close reason statistics for issues
 * Supports both project-specific and global statistics
 */
export async function getCloseReasonStats(
  filters: CloseReasonStatsInput
): Promise<CloseReasonStatsResult> {
  const db = getDb();
  const user = await requireAuthenticatedUser();

  // Build filters with project permission constraint
  const dbFilters: { projectId?: string; projectIds?: string[] } = {};

  if (filters.projectId) {
    // If projectId filter is provided, verify the user can access that project
    if (!canAccessProject(user, filters.projectId)) {
      // User requested specific project they don't have access to - return empty
      return {
        items: [],
        total: 0,
      };
    }
    dbFilters.projectId = filters.projectId;
  } else {
    // No projectId filter - get statistics for user's accessible projects
    const userProjectIds = readableProjectIds(user);

    // If user has no projects, return empty result
    if (userProjectIds !== null && userProjectIds.length === 0) {
      return {
        items: [],
        total: 0,
      };
    }
    if (userProjectIds !== null) {
      dbFilters.projectIds = userProjectIds;
    }
  }

  // Get close reason statistics from database
  return getCloseReasonStatsDb(db, dbFilters);
}

/**
 * Get dashboard statistics for issues
 * Provides aggregated metrics: total counts, status distribution, and close reason statistics
 * Supports both project-specific and global statistics
 */
export async function getDashboardStats(
  filters: DashboardStatsInput
): Promise<DashboardStatsResult> {
  const db = getDb();
  const user = await requireAuthenticatedUser();

  // Build base filters with project permission constraint
  const baseFilters: { projectId?: string; projectIds?: string[] } = {};

  if (filters.projectId) {
    // If projectId filter is provided, verify the user can access that project
    if (!canAccessProject(user, filters.projectId)) {
      // User requested specific project they don't have access to - return empty stats
      return {
        total: 0,
        openCount: 0,
        closedCount: 0,
        closeReasonStats: {
          items: [],
          total: 0,
        },
      };
    }
    baseFilters.projectId = filters.projectId;
  } else {
    // No projectId filter - get statistics for user's accessible projects
    const userProjectIds = readableProjectIds(user);

    // If user has no projects, return empty result
    if (userProjectIds !== null && userProjectIds.length === 0) {
      return {
        total: 0,
        openCount: 0,
        closedCount: 0,
        closeReasonStats: {
          items: [],
          total: 0,
        },
      };
    }
    if (userProjectIds !== null) {
      baseFilters.projectIds = userProjectIds;
    }
  }

  // Get total count (all statuses)
  const total = countIssuesWithFilters(db, baseFilters);

  // Get open issues count
  const openCount = countIssuesWithFilters(db, {
    ...baseFilters,
    status: 'OPEN',
  });

  // Get closed issues count
  const closedCount = countIssuesWithFilters(db, {
    ...baseFilters,
    status: 'CLOSED',
  });

  // Get close reason statistics (only for closed issues)
  const closeReasonStats = await getCloseReasonStats({
    projectId: filters.projectId,
  });

  return {
    total,
    openCount,
    closedCount,
    closeReasonStats,
  };
}
