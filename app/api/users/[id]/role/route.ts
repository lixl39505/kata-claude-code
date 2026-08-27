import { NextRequest, NextResponse } from 'next/server';
import { updateUserRoleForCurrentUser } from '@/lib/services/users';
import { userIdParamsSchema, updateUserRoleSchema } from '@/lib/validators/users';
import { handleApiError } from '@/lib/errors';

/**
 * PATCH /api/users/:id/role
 * Update a user's system role (ADMIN only).
 *
 * Body: { role: "ADMIN" | "MEMBER" | "VIEWER" }
 * Response: { id, role, updatedAt }
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const { id } = await params;
    const validatedParams = userIdParamsSchema.parse({ id });

    // Parse request body
    const body = await request.json();

    // Validate input
    const validatedData = updateUserRoleSchema.parse(body);

    // Update the role (service checks admin permission, target existence
    // and last-admin protection, and writes the audit log)
    const result = await updateUserRoleForCurrentUser(
      validatedParams.id,
      validatedData
    );

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'updateUserRole');
  }
}
