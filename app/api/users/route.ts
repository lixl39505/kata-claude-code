import { NextRequest, NextResponse } from 'next/server';
import { listUsersForCurrentUser, createUserForAdmin } from '@/lib/services/users';
import { createUserSchema } from '@/lib/validators/users';
import { handleApiError } from '@/lib/errors';

/**
 * GET /api/users
 * List registered users (authenticated callers only; used as the candidate
 * source when adding project members or managing roles). Never returns
 * password hashes.
 *
 * Response: { items: Array<{ id, email, name, role, createdAt, updatedAt }>, total }
 */
export async function GET(_request: NextRequest): Promise<NextResponse> {
  try {
    const result = await listUsersForCurrentUser();

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'listUsers');
  }
}

/**
 * POST /api/users
 * Create a user as an administrator (role is set by the admin; no session is
 * created for the new account). Admin-only — the service re-checks.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const body = await request.json();

    const validatedData = createUserSchema.parse(body);

    const user = await createUserForAdmin(validatedData);

    return NextResponse.json(user, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'createUser');
  }
}
