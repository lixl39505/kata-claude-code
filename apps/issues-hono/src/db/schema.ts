import { index, sqliteTable, text } from 'drizzle-orm/sqlite-core'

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
  name: text('name').notNull(),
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
