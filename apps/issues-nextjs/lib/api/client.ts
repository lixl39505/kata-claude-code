/**
 * Frontend API client base.
 *
 * All UI code must access backend APIs through this module.
 * Consumes the unified error structure { code, message, details?, requestId? }
 * and converts non-2xx responses into a predictable ApiClientError.
 *
 * A 401 UNAUTHENTICATED on a non-auth endpoint additionally dispatches the
 * 'auth:session-expired' window event so AuthProvider can move the whole app
 * to the signed-out state (unified login handling; login-endpoint failures
 * are wrong credentials, not expiry, and are excluded).
 */

export type ApiErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'INVALID_STATE_TRANSITION'
  | 'CONFLICT'
  | 'INTERNAL'
  | 'NETWORK_ERROR'
  | 'UNKNOWN';

export class ApiClientError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
    public readonly requestId?: string
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

interface ApiErrorBody {
  code?: string;
  message?: string;
  details?: unknown;
  requestId?: string;
}

export interface ApiRequestInit extends Omit<RequestInit, 'body'> {
  /** Plain value serialized as JSON (usually an object). */
  body?: unknown;
}

/**
 * Perform a JSON request against the backend API.
 *
 * - Sends and expects JSON bodies
 * - Parses the unified error structure on non-2xx responses
 * - Falls back to a predictable error on network failures
 *
 * @param path - API path starting with '/', e.g. '/api/auth/me'
 * @param init - Optional fetch init; body can be a plain object (serialized as JSON)
 * @returns Parsed JSON response
 * @throws {ApiClientError} On non-2xx responses or network failures
 */
export async function apiFetch<T>(path: string, init?: ApiRequestInit): Promise<T> {
  const { body, ...rest } = init ?? {};

  const requestInit: RequestInit = {
    credentials: 'same-origin',
    ...rest,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...rest.headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };

  let response: Response;
  try {
    response = await fetch(path, requestInit);
  } catch {
    throw new ApiClientError('NETWORK_ERROR', 'Unable to reach the server. Please try again.', 0);
  }

  if (!response.ok) {
    const error = await toApiClientError(response);
    if (error.code === 'UNAUTHENTICATED' && !path.startsWith('/api/auth/')) {
      window.dispatchEvent(new CustomEvent('auth:session-expired'));
    }
    throw error;
  }

  return (await response.json()) as T;
}

async function toApiClientError(response: Response): Promise<ApiClientError> {
  let errorBody: ApiErrorBody = {};
  try {
    errorBody = (await response.json()) as ApiErrorBody;
  } catch {
    // Non-JSON error body; fall through to generic error
  }

  return new ApiClientError(
    normalizeCode(errorBody.code, response.status),
    errorBody.message ?? defaultMessageForStatus(response.status),
    response.status,
    errorBody.details,
    errorBody.requestId
  );
}

function normalizeCode(code: string | undefined, status: number): ApiErrorCode {
  if (code) {
    return code as ApiErrorCode;
  }

  switch (status) {
    case 401:
      return 'UNAUTHENTICATED';
    case 403:
      return 'FORBIDDEN';
    case 400:
      return 'VALIDATION_ERROR';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    default:
      return 'INTERNAL';
  }
}

function defaultMessageForStatus(status: number): string {
  if (status === 401) {
    return 'You need to sign in to continue.';
  }
  if (status === 403) {
    return 'You do not have permission to perform this action.';
  }
  return 'Something went wrong. Please try again.';
}
