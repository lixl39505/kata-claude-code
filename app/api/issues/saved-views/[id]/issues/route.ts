import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/errors';
import { getFiltersFromSavedView } from '@/lib/services/saved-view';
import { listIssuesWithFilters } from '@/lib/services/issue';
import { savedViewIssuesQuerySchema } from '@/lib/validators/saved-view';

// GET /api/issues/saved-views/:id/issues - Get issues using a saved view's filters
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Extract query parameters
    const searchParams = request.nextUrl.searchParams;
    const queryParams = {
      limit: searchParams.get('limit') || undefined,
      offset: searchParams.get('offset') || undefined,
    };

    // Validate query parameters
    const validatedQuery = savedViewIssuesQuerySchema.parse(queryParams);

    // Get filters from saved view (includes ownership check)
    const filters = await getFiltersFromSavedView(id);

    // Merge saved view filters with query parameters for pagination.
    // Saved filters are parsed straight from JSON (no Zod defaults applied),
    // so absent sort fields must be defaulted here.
    const mergedFilters = {
      ...filters,
      sortBy: filters.sortBy ?? 'createdAt',
      order: filters.order ?? 'desc',
      limit: validatedQuery.limit,
      offset: validatedQuery.offset,
    };

    // Query issues with filters
    const result = await listIssuesWithFilters(mergedFilters);

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'getIssuesBySavedView');
  }
}
