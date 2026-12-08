import type { UserRow } from '../services/auth.ts'
import type { ProjectRow } from '../services/projects.ts'

/** User 行 → 合同 User 形状（docs/api-contract.md §5）：不含密码 hash 与会话内部字段 */
export function toUserPayload(user: UserRow) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

/** Project 行 → 合同 Project 形状：description 仅在存在时输出（可选字段） */
export function toProjectPayload(project: ProjectRow) {
  return {
    id: project.id,
    name: project.name,
    key: project.key,
    ...(project.description !== null ? { description: project.description } : {}),
    archived: project.archived,
    createdAt: project.createdAt,
  }
}
