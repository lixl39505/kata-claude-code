import { AppError } from './errors.ts'

/**
 * 编号解析两轨共用（api 层 pathNumber 与 UI 轨路径 / 表单字段同型）:
 * 非正整数 → VALIDATION_ERROR, details 指明字段。
 */
export function positiveNumber(value: unknown, field: string): number {
  const raw = Number(value)
  if (!Number.isInteger(raw) || raw < 1) {
    throw new AppError('VALIDATION_ERROR', `${field} 编号不合法`, { [field]: '必须为正整数' })
  }
  return raw
}
