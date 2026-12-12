import type { UserRow } from '../services/auth.ts'
import type { ProjectRow } from '../services/projects.ts'
import type { IssueDetail, IssueSummaryDetail } from '../services/issues.ts'
import type { CommentDetail } from '../services/comments.ts'
import type { AuditEntryDetail } from '../services/audit.ts'
import type { NotificationRow } from '../services/notifications.ts'
import type { SavedViewRow } from '../services/saved-views.ts'
import type { ApiTokenRow } from '../services/api-tokens.ts'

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

/** 合同 IssueSummary（docs/api-contract.md §5） */
export function toIssueSummaryPayload(detail: IssueSummaryDetail) {
  const { issue, project, assignee } = detail
  return {
    number: issue.number,
    title: issue.title,
    state: issue.state,
    ...(issue.closeReason !== null ? { closeReason: issue.closeReason } : {}),
    priority: issue.priority,
    labels: detail.labels,
    assignee: assignee ? { id: assignee.id, name: assignee.name } : null,
    project: { id: project.id, key: project.key, name: project.name },
    createdAt: issue.createdAt,
    updatedAt: issue.updatedAt,
  }
}

/** 合同 Issue = IssueSummary + body + createdBy + parent/openBlockers（详情 hydrate 时输出） */
export function toIssuePayload(detail: IssueDetail) {
  return {
    ...toIssueSummaryPayload(detail),
    body: detail.issue.body,
    createdBy: { id: detail.createdBy.id, name: detail.createdBy.name },
    ...(detail.parentNumber !== undefined && detail.parentNumber !== null ? { parent: { number: detail.parentNumber } } : {}),
    ...(detail.openBlockers !== undefined ? { openBlockers: detail.openBlockers } : {}),
  }
}

/** 合同 Comment（docs/api-contract.md §5） */
export function toCommentPayload(detail: CommentDetail) {
  return {
    id: detail.comment.id,
    issueNumber: detail.comment.issueNumber,
    author: { id: detail.author.id, name: detail.author.name },
    content: detail.comment.content,
    createdAt: detail.comment.createdAt,
  }
}

/** 合同 AuditEntry：target 仅在存在时输出（可选字段） */
export function toAuditEntryPayload(entry: AuditEntryDetail) {
  return {
    id: entry.id,
    action: entry.action,
    actor: { id: entry.actor.id, name: entry.actor.name },
    ...(entry.targetType !== null && entry.targetId !== null
      ? { target: { type: entry.targetType, id: entry.targetId } }
      : {}),
    ...(entry.details !== null && entry.details !== undefined ? { details: entry.details } : {}),
    createdAt: entry.createdAt,
  }
}

/** 合同 Notification（docs/api-contract.md §5）：commentId 仅 MENTION 携带（评论锚点） */
export function toNotificationPayload(row: NotificationRow) {
  return {
    id: row.id,
    type: row.type,
    issueNumber: row.issueNumber,
    ...(row.commentId !== null ? { commentId: row.commentId } : {}),
    read: row.read,
    createdAt: row.createdAt,
  }
}

/** 合同 SavedView：query 为存储的参数对象 */
export function toSavedViewPayload(row: SavedViewRow) {
  return {
    id: row.id,
    name: row.name,
    query: row.query,
    createdAt: row.createdAt,
  }
}

/** 合同 ApiTokenView：不含 token 明文或 hash; lastUsedAt / revokedAt 仅存在时输出 */
export function toApiTokenViewPayload(row: ApiTokenRow) {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.createdAt,
    ...(row.lastUsedAt !== null ? { lastUsedAt: row.lastUsedAt } : {}),
    ...(row.revokedAt !== null ? { revokedAt: row.revokedAt } : {}),
  }
}
