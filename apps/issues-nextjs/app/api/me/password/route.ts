import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/errors';
import { changeOwnPassword } from '@/lib/services/auth';
import { changeOwnPasswordSchema } from '@/lib/validators/users';

/**
 * PATCH /api/me/password
 * Change the current user's own password. Strictly bound to the session
 * user; requires the current password. Never returns password material.
 */
export async function PATCH(request: NextRequest): Promise<NextResponse> {
  try {
    const body = await request.json();

    const validatedData = changeOwnPasswordSchema.parse(body);

    const result = await changeOwnPassword(validatedData);

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'changeOwnPassword');
  }
}
