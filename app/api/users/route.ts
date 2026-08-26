import { NextRequest, NextResponse } from 'next/server';
import { listUsersForCurrentUser } from '@/lib/services/users';
import { handleApiError } from '@/lib/errors';

/**
 * GET /api/users
 * List registered users (authenticated callers only; used as the candidate
 * source when adding project members). Never returns password hashes.
 */
export async function GET(_request: NextRequest): Promise<NextResponse> {
  try {
    const users = await listUsersForCurrentUser();

    return NextResponse.json(users);
  } catch (error) {
    return handleApiError(error, 'listUsers');
  }
}
