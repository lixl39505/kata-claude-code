import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/errors';
import { resetUserPassword } from '@/lib/services/users';
import { userIdParamsSchema, resetUserPasswordSchema } from '@/lib/validators/users';

/**
 * POST /api/users/:id/reset-password
 * Reset another user's password (admin-only, no old password required).
 * The bootstrap admin's password can only be reset by itself. Never returns
 * password material.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const { id } = await params;
    const validatedParams = userIdParamsSchema.parse({ id });

    const body = await request.json();
    const validatedData = resetUserPasswordSchema.parse(body);

    const result = await resetUserPassword(validatedParams.id, validatedData);

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'resetUserPassword');
  }
}
