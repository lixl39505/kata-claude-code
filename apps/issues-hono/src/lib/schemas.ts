import { type } from 'arktype'

/**
 * 两轨共享的 arktype schema（docs/architecture.md §4）：格式校验在轨道入口完成
 * （API 经 sValidator，UI 表单复用同一 schema），service 只接收已校验数据。
 * 密码不少于 8 字符（requirements「密码」）。
 */

export const Role = type("'ADMIN' | 'MEMBER' | 'VIEWER'")
export type Role = typeof Role.infer

export const LoginInput = type({
  email: 'string>0',
  password: 'string>0',
})

export const CreateUserInput = type({
  name: 'string>0',
  email: 'string.email',
  role: Role,
  password: 'string>7',
})

export const RoleChangeInput = type({ role: Role })

export const ResetPasswordInput = type({ newPassword: 'string>7' })

export const ChangePasswordInput = type({
  currentPassword: 'string>0',
  newPassword: 'string>7',
})

export const ProjectListQuery = type({
  // docs/api-contract.md §6：archived=true|false|all, 缺省 false
  'archived?': "'true' | 'false' | 'all'",
})

export const CreateProjectInput = type({
  name: 'string>0',
  key: 'string>0',
  'description?': 'string',
})

export const AddMemberInput = type({
  userId: 'string>0',
  'owner?': 'boolean',
})

/** 校验错误 → 信封 details 的逐字段形态（docs/api-contract.md §3：details 含逐字段错误）。
 * Standard Schema v1 的 issue.path 可为单键、键数组或缺省, 统一归一化为点分字符串键。 */
export function validationDetails(issues: Iterable<{ path?: unknown; message: string }>): Record<string, string> {
  return Object.fromEntries(
    Array.from(issues, (issue) => {
      const path = Array.isArray(issue.path) ? issue.path.join('.') : String(issue.path ?? '_')
      return [path || '_', issue.message]
    }),
  )
}
