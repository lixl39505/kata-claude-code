import { NextRequest, NextResponse } from 'next/server';
import { listUsersForCurrentUser } from '@/lib/services/users';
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
