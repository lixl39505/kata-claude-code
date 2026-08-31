import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/errors';
import { listMyProjectsForCurrentUser } from '@/lib/services/users';

/**
 * GET /api/me/projects
 * The current user's explicitly-joined projects (membership only — an
 * ADMIN's global read access does not list every project here). Strictly
 * bound to the session user.
 */
export async function GET(_request: NextRequest): Promise<NextResponse> {
  try {
    const result = await listMyProjectsForCurrentUser();

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'listMyProjects');
  }
}
