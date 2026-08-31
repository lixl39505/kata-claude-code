import { NextRequest, NextResponse } from 'next/server';
import { archiveProjectForCurrentUser } from '@/lib/services/project';
import { projectIdSchema } from '@/lib/validators/project';
import { handleApiError } from '@/lib/errors';

/**
 * PATCH /api/projects/:projectId/archive
 * Archive a project (project owners only, idempotent)
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string }> }
): Promise<NextResponse> {
  try {
    // Validate params
    const { projectId } = await params;
    const validatedParams = projectIdSchema.parse({ projectId });

    // Archive project
    const project = await archiveProjectForCurrentUser(validatedParams.projectId);

    return NextResponse.json({ id: project.id, archived: project.archived });
  } catch (error) {
    return handleApiError(error, 'archiveProject');
  }
}
