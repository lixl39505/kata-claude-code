import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createDbClient } from './client.ts'
import { migrate } from './migrate.ts'
import { users } from './schema.ts'
import { ensureBootstrapAdmin } from './seed.ts'
import { hashPassword, verifyPassword } from '../lib/hash.ts'

function setupDb() {
  const { db } = createDbClient(':memory:')
  migrate(db)
  return db
}

test('seed: 首次初始化创建 Bootstrap Admin（登录名 admin / 名称 Admin / 角色 ADMIN）', async () => {
  const db = setupDb()
  await ensureBootstrapAdmin(db)
  const rows = await db.select().from(users).where(eq(users.email, 'admin'))
  assert.equal(rows.length, 1)
  assert.equal(rows[0]!.name, 'Admin')
  assert.equal(rows[0]!.role, 'ADMIN')
  assert.notEqual(rows[0]!.passwordHash, 'admin123', '初始密码仅以 hash 存储')
  assert.equal(await verifyPassword('admin123', rows[0]!.passwordHash), true)
})

test('seed: 重复调用幂等 —— 不重复创建', async () => {
  const db = setupDb()
  await ensureBootstrapAdmin(db)
  await ensureBootstrapAdmin(db)
  assert.equal((await db.select().from(users)).length, 1)
})

test('seed: 已存在则完全跳过 —— 不重置密码、不覆盖 name / role', async () => {
  const db = setupDb()
  await ensureBootstrapAdmin(db)
  const [admin] = await db.select().from(users)
  await db
    .update(users)
    .set({ name: 'Renamed', passwordHash: await hashPassword('changed-pw-9') })
    .where(eq(users.id, admin!.id))
  await ensureBootstrapAdmin(db)
  const [after] = await db.select().from(users)
  assert.equal(after!.name, 'Renamed')
  assert.equal(await verifyPassword('changed-pw-9', after!.passwordHash), true)
})
