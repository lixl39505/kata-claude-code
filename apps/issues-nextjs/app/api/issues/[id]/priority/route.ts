import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/errors';
import { updateIssuePriority, getIssueByIdForUpdate } from '@/lib/services/issue';
import { updateIssuePrioritySchema } from '@/lib/validators/issue';

// PATCH /api/issues/:id/priority - change the issue priority
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Get issueId from params
    const { id: issueId } = await params;

    // First, fetch the issue using service layer (includes authorization)
    const issue = await getIssueByIdForUpdate(issueId);
    const projectId = issue.projectId;

    // Parse request body
    const body = await request.json();

    // Validate input
    const validatedData = updateIssuePrioritySchema.parse(body);

    // Call service layer to update the priority
    const updatedIssue = await updateIssuePriority(projectId, issueId, validatedData);

    // Return the persisted issue (same contract as the state / assignee /
    // title endpoints) so clients refresh priority and optimistic-lock token
    // in one round trip.
    return NextResponse.json(updatedIssue);
  } catch (error) {
    return handleApiError(error, 'updateIssuePriority');
  }
}
