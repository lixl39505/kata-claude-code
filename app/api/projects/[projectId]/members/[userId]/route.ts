import { NextRequest, NextResponse } from 'next/server';
import { removeProjectMember } from '@/lib/services/project-members';
import { projectIdSchema } from '@/lib/validators/project';
import { removeProjectMemberSchema } from '@/lib/validators/project-members';
import { handleApiError } from '@/lib/errors';

/**
 * DELETE /api/projects/:projectId/members/:userId
 * Remove a member from a project
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string; userId: string }> }
): Promise<NextResponse> {
  try {
    const { projectId, userId } = await params;
    const validatedParams = {
      ...projectIdSchema.parse({ projectId }),
      ...removeProjectMemberSchema.parse({ userId }),
    };

    // Remove member
    await removeProjectMember(validatedParams.projectId, validatedParams.userId);

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error, 'removeProjectMember');
  }
}
