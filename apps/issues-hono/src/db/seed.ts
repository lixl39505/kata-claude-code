import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { users } from './schema.ts'
import { hashPassword } from '../lib/hash.ts'

/**
 * Bootstrap Admin（requirements「系统初始化」）：登录名 `admin`、初始密码 `admin123`、
 * 名称 Admin、角色 ADMIN。种子是应用启动逻辑而非迁移内嵌数据：
 * 查无则 INSERT，已存在则完全跳过（不重置密码、不覆盖 name / role）。
 */
const BOOTSTRAP_ADMIN_EMAIL = 'admin'
const BOOTSTRAP_ADMIN_NAME = 'Admin'
const BOOTSTRAP_INITIAL_PASSWORD = 'admin123'

export async function ensureBootstrapAdmin(db: NodeSQLiteDatabase): Promise<void> {
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, BOOTSTRAP_ADMIN_EMAIL))
    .limit(1)
  if (existing.length > 0) return
  await db.insert(users).values({
    id: randomUUID(),
    email: BOOTSTRAP_ADMIN_EMAIL,
    name: BOOTSTRAP_ADMIN_NAME,
    role: 'ADMIN',
    passwordHash: await hashPassword(BOOTSTRAP_INITIAL_PASSWORD),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  })
}
