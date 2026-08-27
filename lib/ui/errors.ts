/**
 * Shared API error → user-facing message mapping.
 *
 * Single source of friendly copy for ApiClientError codes. Components pass a
 * context-specific fallback plus optional per-code overrides for business
 * semantics (e.g. CONFLICT meaning "duplicate key"). Never render raw error
 * internals (SQL, stack traces, request ids) here.
 */

import { ApiClientError } from '@/lib/api/client';
import type { ApiErrorCode } from '@/lib/api/client';

type Override = string | ((error: ApiClientError) => string);

const BASE_MESSAGES: Record<ApiErrorCode, string> = {
  UNAUTHENTICATED: 'Your session has expired. Please sign in again.',
  FORBIDDEN: 'You do not have permission to do this.',
  VALIDATION_ERROR: 'Please check your input and try again.',
  NOT_FOUND: 'This item no longer exists.',
  INVALID_STATE_TRANSITION: 'That change is not allowed in the current state.',
  CONFLICT: 'This was changed by someone else. Please reload and try again.',
  INTERNAL: 'Something went wrong. Please try again.',
  NETWORK_ERROR: 'Unable to reach the server. Please try again.',
  UNKNOWN: 'Something went wrong. Please try again.',
};

/**
 * Map an error (usually an ApiClientError from lib/api) to a friendly message.
 *
 * @param error - The caught error; non-ApiClientErrors get the fallback.
 * @param fallback - Context-specific copy for unmapped cases.
 * @param overrides - Optional per-code copy (string or fn of the error),
 *   e.g. `{ CONFLICT: 'A project with this key already exists.' }`.
 */
export function friendlyApiError(
  error: unknown,
  fallback: string,
  overrides?: Partial<Record<ApiErrorCode, Override>>
): string {
  if (error instanceof ApiClientError) {
    const override = overrides?.[error.code];
    if (typeof override === 'function') return override(error);
    if (typeof override === 'string') return override;
    return BASE_MESSAGES[error.code];
  }
  return fallback;
}
