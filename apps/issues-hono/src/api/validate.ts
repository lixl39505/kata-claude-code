import { sValidator } from '@hono/standard-validator'
import type { StandardSchemaV1 } from '@standard-schema/spec'
import type { Context, ValidationTargets } from 'hono'
import { errorBody } from '../lib/errors.ts'
import { validationDetails } from '../lib/schemas.ts'
import type { ApiEnv } from './types.ts'

/**
 * sValidator + 信封 hook（docs/architecture.md §2）：校验失败统一转
 * VALIDATION_ERROR 信封（details 逐字段）, 不走默认 400 形态。
 */
export function validated<Schema extends StandardSchemaV1, Target extends keyof ValidationTargets>(
  target: Target,
  schema: Schema,
) {
  return sValidator(target, schema, (result, context): Response | undefined => {
    if (!result.success) {
      const c = context as Context<ApiEnv>
      return c.json(
        errorBody('VALIDATION_ERROR', '请求参数不合法', validationDetails(result.error), c.get('requestId')),
        400,
      )
    }
    return undefined
  })
}
