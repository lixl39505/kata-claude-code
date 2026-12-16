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

export const IssueState = type("'OPEN' | 'CLOSED' | 'open' | 'closed'")
// docs/api-contract.md §5 的 IssueState 为大写, 而 §6 示例与 Tracker Doc 用小写, 两者均收
export type IssueStateInput = typeof IssueState.infer

/** 关闭原因枚举（合同 §4）——数组为单一事实源, CloseReason validator 由其派生（勿另抄字面量联合） */
export const CLOSE_REASONS = ['COMPLETED', 'NOT_PLANNED', 'DUPLICATE'] as const
export const CloseReason = type.enumerated(...CLOSE_REASONS)
export type CloseReason = typeof CloseReason.infer

export const Priority = type("'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW'")
export type Priority = typeof Priority.infer

export const CreateIssueInput = type({
  project: 'string>0',
  title: 'string>0',
  body: 'string',
  'priority?': Priority, // 缺省 MEDIUM
  'assignee?': 'string', // user id | 'me'
  'labels?': 'string[]', // 整体替换语义, 创建即设
  'parent?': 'number', // 父票 number
  'blockedBy?': 'number[]', // blocker numbers
})

export const PatchIssueInput = type({
  'title?': 'string>0',
  'body?': 'string',
  'labels?': 'string[]', // 整体替换（创建者或 ADMIN）
  'priority?': Priority,
  'assignee?': 'string | null', // user id | 'me' | null(解除)
  'state?': IssueState,
  'closeReason?': CloseReason,
})

export const AddBlockedByInput = type({ blocker: 'number' })
export const AttachSubIssueInput = type({ child: 'number' })

export const BatchIssuesInput = type({
  ids: 'number>0[]',
  patch: type({
    'state?': IssueState,
    'closeReason?': CloseReason,
    'assignee?': 'string | null',
  }),
})

export const IssueEditInput = type({
  title: 'string>0',
  body: 'string',
})

export const CreateCommentInput = type({
  content: 'string>0',
})

/** Saved View 存储的合法 issues 列表参数集合（合同 §5：对象形式; 分页参数不入——视图保存筛选而非滚动位置） */
export const SavedViewQuery = type({
  'project?': 'string>0',
  'state?': IssueState,
  'closeReason?': CloseReason, // 关闭原因精确匹配（合同 §4）
  'assignee?': 'string>0',
  'priority?': Priority,
  'labels?': 'string', // 逗号分隔多值 / 'none'（合同 §4）
  'no_open_blockers?': "'true'", // Frontier 组合件, 仅字面 true
  "sort?": "'number' | 'created_at' | 'updated_at' | 'priority'",
  "order?": "'asc' | 'desc'",
})

export const CreateSavedViewInput = type({
  name: 'string>0',
  query: SavedViewQuery,
})

export const BatchReadNotificationsInput = type({
  ids: type('string>0[]').atLeastLength(1),
})

export const IssueListQuery = type({
  'project?': 'string>0',
  'state?': IssueState,
  'closeReason?': CloseReason, // 关闭原因精确匹配（合同 §4, Dashboard 统计卡片逐卡跳转）
  'assignee?': 'string>0', // user id | 'me' | 'none'
  'priority?': Priority,
  'labels?': 'string', // 逗号分隔多值交集 / 'none' 无标签桶（合同 §4）
  'no_open_blockers?': "'true'", // Frontier 组合件
  "sort?": "'number' | 'created_at' | 'updated_at' | 'priority'",
  "order?": "'asc' | 'desc'",
})

/** 合同 §5 大写与 §6 / Tracker Doc 小写并存, 两轨统一归一化 */
export function normalizeIssueState(value: 'OPEN' | 'CLOSED' | 'open' | 'closed'): 'OPEN' | 'CLOSED' {
  return value.toUpperCase() as 'OPEN' | 'CLOSED'
}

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
