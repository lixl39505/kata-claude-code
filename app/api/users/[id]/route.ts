import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/errors';
import { deleteUserForCurrentUser } from '@/lib/services/users';
import { userIdParamsSchema } from '@/lib/validators/users';

/**
 * DELETE /api/users/:id
 * Soft-delete a user (admin-only). Refuses the bootstrap admin, the acting
 * admin themselves and the last remaining ADMIN. Business history (created
 * issues, comments, audit logs) is preserved.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const { id } = await params;
    const validatedParams = userIdParamsSchema.parse({ id });

    const result = await deleteUserForCurrentUser(validatedParams.id);

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'deleteUser');
  }
}
