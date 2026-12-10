import { randomUUID } from 'node:crypto'
import { createDbClient } from './client.ts'
import { migrate } from './migrate.ts'
import { ensureBootstrapAdmin } from './seed.ts'
import { users } from './schema.ts'
import { hashPassword } from '../lib/hash.ts'
import type { UserRow } from '../services/auth.ts'

/** 测试基建：`:memory:` 库 + 程序化迁移 + 种子（docs/architecture.md §7 测试库策略） */
export function setupDb(options: { seed?: boolean } = {}) {
  const { db } = createDbClient(':memory:')
  migrate(db)
  if (options.seed === false) return Promise.resolve(db)
  return ensureBootstrapAdmin(db).then(() => db)
}

/** 造一个测试用户（默认 MEMBER, 活跃）; name 唯一（requirements「User」）, 缺省带随机后缀 */
export async function insertUser(db: Parameters<typeof ensureBootstrapAdmin>[0], overrides: Partial<UserRow> = {}): Promise<UserRow> {
  const now = new Date().toISOString()
  const row: UserRow = {
    id: overrides.id ?? randomUUID(),
    email: overrides.email ?? `${randomUUID()}@x.dev`,
    name: overrides.name ?? `Test ${randomUUID().slice(0, 8)}`,
    role: overrides.role ?? 'MEMBER',
    passwordHash: overrides.passwordHash ?? (await hashPassword('password-8a')),
    deletedAt: overrides.deletedAt ?? null,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
  }
  await db.insert(users).values(row)
  return row
}
