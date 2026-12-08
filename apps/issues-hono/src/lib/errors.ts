/**
 * 7 错误码统一信封（docs/api-contract.md §3）：全 API 一致的 code → HTTP 映射，无例外。
 * code 是合同词汇表；HTTP 状态映射与 JSON 序列化住本模块，业务层只抛 AppError。
 */

export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'INVALID_STATE_TRANSITION'
  | 'CONFLICT'
  | 'INTERNAL'

export const ERROR_STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  INVALID_STATE_TRANSITION: 409,
  CONFLICT: 409,
  INTERNAL: 500,
}

export class AppError extends Error {
  code: ErrorCode
  details?: unknown

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message)
    this.code = code
    this.details = details
  }
}

/** 平坦信封：可选字段仅在存在时输出（docs/api-contract.md §3 ErrorBody） */
export function errorBody(
  code: ErrorCode,
  message: string,
  details?: unknown,
  requestId?: string,
): Record<string, unknown> {
  return {
    code,
    message,
    ...(details !== undefined ? { details } : {}),
    ...(requestId !== undefined ? { requestId } : {}),
  }
}
