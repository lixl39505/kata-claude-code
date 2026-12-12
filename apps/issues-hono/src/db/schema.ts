import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * drizzle schema —— 数据模型的单一事实来源（docs/architecture.md §7）。
 * 时间戳一律 ISO 8601 UTC 字符串存储（docs/api-contract.md §1）；
 * 对外主键为不透明字符串 id，内部主键形态不进入合同。
 */

/** 系统角色固定三枚举（requirements「角色」，role 不可为空） */
export type Role = 'ADMIN' | 'MEMBER' | 'VIEWER'

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  // name 组织内唯一（requirements「User」规则, @提及与展示依赖 name 定位用户）
  name: text('name').notNull().unique(),
  role: text('role', { enum: ['ADMIN', 'MEMBER', 'VIEWER'] }).notNull(),
  passwordHash: text('password_hash').notNull(),
  // 软删除（requirements「用户管理」）：删除置时间戳，历史业务数据保留
  deletedAt: text('deleted_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const sessions = sqliteTable(
  'sessions',
  {
    // 随机会话 id（requirements「认证」：登录成功创建会话记录）
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: text('expires_at').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)],
)

export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // 对外唯一标识（requirements「Project」, 重复 → 409）
  key: text('key').notNull().unique(),
  description: text('description'),
  // 归档单向动作（requirements「项目」, 本规格不含取消归档）
  archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
})

export const projectMembers = sqliteTable(
  'project_members',
  {
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // Owner 来源（requirements / 用户裁断）：创建 Project 者自动成为 Owner 成员,
    // POST members 可设 owner
    owner: integer('owner', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.userId] }),
    index('project_members_user_id_idx').on(table.userId),
  ],
)

export const issues = sqliteTable(
  'issues',
  {
    // 对外全局自增编号（requirements「Issue」：跨 Project 唯一稳定, 内部 id 不外露）
    number: integer('number').primaryKey({ autoIncrement: true }),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    // 描述正文原文存储与透传, 不解析（requirements「Issue」）
    body: text('body').notNull(),
    state: text('state', { enum: ['OPEN', 'CLOSED'] }).notNull().default('OPEN'),
    // OPEN 必空, CLOSED 必有（requirements「Issue 状态」）
    closeReason: text('close_reason', { enum: ['COMPLETED', 'NOT_PLANNED', 'DUPLICATE'] }),
    priority: text('priority', { enum: ['URGENT', 'HIGH', 'MEDIUM', 'LOW'] })
      .notNull()
      .default('MEDIUM'),
    assigneeId: text('assignee_id').references(() => users.id, { onDelete: 'set null' }),
    createdById: text('created_by_id')
      .notNull()
      .references(() => users.id),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('issues_project_id_idx').on(table.projectId),
    index('issues_assignee_id_idx').on(table.assigneeId),
    index('issues_state_idx').on(table.state),
  ],
)

export const comments = sqliteTable(
  'comments',
  {
    id: text('id').primaryKey(),
    issueNumber: integer('issue_number')
      .notNull()
      .references(() => issues.number, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
    content: text('content').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('comments_issue_number_idx').on(table.issueNumber)],
)

export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    // 动作词表见 requirements「审计」清单（USER_ROLE_CHANGED 等）
    action: text('action').notNull(),
    actorId: text('actor_id')
      .notNull()
      .references(() => users.id),
    targetType: text('target_type'),
    targetId: text('target_id'),
    // 结构化补充（合同 AuditEntry.details?: object）
    details: text('details', { mode: 'json' }),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('audit_logs_created_at_idx').on(table.createdAt)],
)

export const notifications = sqliteTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // 仅两类（requirements「通知」）：评论 @ 提及 / 指派变更
    type: text('type', { enum: ['MENTION', 'ASSIGNEE_CHANGED'] }).notNull(),
    issueNumber: integer('issue_number')
      .notNull()
      .references(() => issues.number, { onDelete: 'cascade' }),
    // MENTION 携带评论锚点（comment-<id>）; ASSIGNEE_CHANGED 为 null。
    // 不设 FK：评论删除后通知保留, 跳转按 Issue 详情统一状态兜底（requirements「通知」）
    commentId: text('comment_id'),
    read: integer('read', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('notifications_user_id_idx').on(table.userId),
    index('notifications_issue_number_idx').on(table.issueNumber),
  ],
)

export const savedViews = sqliteTable(
  'saved_views',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    // 合法 issues 列表参数集合（对象形式, docs/api-contract.md §5 SavedView.query）
    query: text('query', { mode: 'json' }).notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('saved_views_user_id_idx').on(table.userId)],
)

/** Issue 标签（requirements「labels 规则」）：字符串集合, 无预定义词表; 写入 = 整体替换 */
export const issueLabels = sqliteTable(
  'issue_labels',
  {
    issueNumber: integer('issue_number')
      .notNull()
      .references(() => issues.number, { onDelete: 'cascade' }),
    label: text('label').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.issueNumber, table.label] }),
    index('issue_labels_label_idx').on(table.label),
  ],
)

/** 阻塞边（requirements「阻塞边（Blocked-by）」）：issueNumber 被 blockerNumber 阻塞的有向依赖 */
export const blockedEdges = sqliteTable(
  'blocked_edges',
  {
    issueNumber: integer('issue_number')
      .notNull()
      .references(() => issues.number, { onDelete: 'cascade' }),
    blockerNumber: integer('blocker_number')
      .notNull()
      .references(() => issues.number, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.issueNumber, table.blockerNumber] }),
    index('blocked_edges_blocker_number_idx').on(table.blockerNumber),
  ],
)

/** 子票关系（requirements「子票关系」）：一票至多一个父票（child 主键）, 同父保序（挂载顺序 position） */
export const subIssues = sqliteTable(
  'sub_issues',
  {
    childNumber: integer('child_number')
      .primaryKey()
      .references(() => issues.number, { onDelete: 'cascade' }),
    parentNumber: integer('parent_number')
      .notNull()
      .references(() => issues.number, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
  },
  (table) => [index('sub_issues_parent_number_idx').on(table.parentNumber)],
)

/** API Token（requirements「API Token」）：明文仅创建时返回一次, 此后仅存 hash */
export const apiTokens = sqliteTable(
  'api_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    // Bearer 凭证 secret 部分的 argon2 hash（token 的 id 段为查找键, 非 secret）
    tokenHash: text('token_hash').notNull(),
    lastUsedAt: text('last_used_at'),
    // 撤销立即失效（requirements「API Token」）：置时间戳, 行保留供列表展示
    revokedAt: text('revoked_at'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('api_tokens_user_id_idx').on(table.userId)],
)
