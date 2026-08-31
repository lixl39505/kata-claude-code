/**
 * Tests for the shared error → message mapping (lib/ui/errors.ts).
 */

import { friendlyApiError } from '@/lib/ui/errors';
import { ApiClientError } from '@/lib/api/client';

function apiError(code: string, message = 'boom', status = 500): ApiClientError {
  return new ApiClientError(code as never, message, status);
}

describe('friendlyApiError', () => {
  it('maps base codes to friendly copy without internal details', () => {
    expect(friendlyApiError(apiError('UNAUTHENTICATED'), 'fallback')).toBe(
      'Your session has expired. Please sign in again.'
    );
    expect(friendlyApiError(apiError('FORBIDDEN'), 'fallback')).toBe(
      'You do not have permission to do this.'
    );
    expect(friendlyApiError(apiError('VALIDATION_ERROR'), 'fallback')).toBe(
      'Please check your input and try again.'
    );
    expect(friendlyApiError(apiError('NOT_FOUND'), 'fallback')).toBe(
      'This item no longer exists.'
    );
    expect(friendlyApiError(apiError('CONFLICT'), 'fallback')).toBe(
      'This was changed by someone else. Please reload and try again.'
    );
    expect(friendlyApiError(apiError('INTERNAL'), 'fallback')).toBe(
      'Something went wrong. Please try again.'
    );
    expect(friendlyApiError(apiError('NETWORK_ERROR'), 'fallback')).toBe(
      'Unable to reach the server. Please try again.'
    );
  });

  it('maps the UNKNOWN code to the generic base copy', () => {
    expect(friendlyApiError(apiError('UNKNOWN'), 'Context fallback.')).toBe(
      'Something went wrong. Please try again.'
    );
  });

  it('returns the context fallback for non-ApiClientError errors', () => {
    expect(friendlyApiError(new Error('TypeError: x is not a function'), 'Context fallback.')).toBe(
      'Context fallback.'
    );
    expect(friendlyApiError('string error', 'Context fallback.')).toBe('Context fallback.');
  });

  it('applies string overrides for business semantics', () => {
    expect(
      friendlyApiError(apiError('CONFLICT'), 'fallback', {
        CONFLICT: 'A project with this key already exists.',
      })
    ).toBe('A project with this key already exists.');
  });

  it('applies function overrides (e.g. backend user-facing validation copy)', () => {
    expect(
      friendlyApiError(apiError('VALIDATION_ERROR', 'Cannot remove member with 2 issues'), 'fb', {
        VALIDATION_ERROR: (error) => error.message,
      })
    ).toBe('Cannot remove member with 2 issues');
  });

  it('never leaks internal details like request ids or stack traces', () => {
    const error = new ApiClientError(
      'INTERNAL',
      'SQLITE_CONSTRAINT: foreign key constraint failed',
      500,
      { table: 'issues' },
      'req-abc-123'
    );

    const message = friendlyApiError(error, 'fallback');
    expect(message).toBe('Something went wrong. Please try again.');
    expect(message).not.toContain('SQLITE');
    expect(message).not.toContain('req-abc-123');
  });
});
