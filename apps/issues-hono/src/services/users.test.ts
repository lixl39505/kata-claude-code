import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createDbClient } from '../db/client.ts'
import { migrate } from '../db/migrate.ts'
import { ensureBootstrapAdmin } from '../db/seed.ts'
import { hashPassword, verifyPassword } from '../lib/hash.ts'
import { issues, notifications, projects, savedViews, sessions, users } from '../db/schema.ts'
import { login } from './auth.ts'
import type { UserRow } from './auth.ts'
import {
  createUser,
  listUsers,
  changeUserRole,
  softDeleteUser,
  resetUserPassword,
  changeOwnPassword,
} from './users.ts'
import { AppError } from '../lib/errors.ts'

function setupDb(options: { seed?: boolean } = {}) {
  const { db } = createDbClient(':memory:')
  migrate(db)
  if (options.seed !== false) return ensureBootstrapAdmin(db).then(() => db)
  return db
}

async function insertUser(db: Parameters<typeof createUser>[0], overrides: Partial<UserRow> = {}): Promise<UserRow> {
  const now = new Date().toISOString()
  const row: UserRow = {
    id: overrides.id ?? crypto.randomUUID(),
    email: overrides.email ?? `${crypto.randomUUID()}@x.dev`,
    name: overrides.name ?? `Test ${crypto.randomUUID().slice(0, 8)}`,
    role: overrides.role ?? 'MEMBER',
    passwordHash: overrides.passwordHash ?? (await hashPassword('password-8a')),
    deletedAt: overrides.deletedAt ?? null,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
  }
  await db.insert(users).values(row)
  return row
}

function assertCode(error: unknown, code: string): boolean {
  assert.equal((error as AppError).code, code)
  return true
}

// ---------- createUser ----------

test('createUser: ADMIN 创建用户成功（密码仅存 hash）', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const created = await createUser(db, admin, {
    name: 'Ada',
    email: 'ada@x.dev',
    role: 'MEMBER',
    password: 'password-8a',
  })
  assert.equal(created.role, 'MEMBER')
  assert.notEqual(created.passwordHash, 'password-8a')
  assert.equal(await verifyPassword('password-8a', created.passwordHash), true)
})

test('createUser: MEMBER / VIEWER 无权创建 → FORBIDDEN', async () => {
  const db = await setupDb()
  const member = await insertUser(db, { role: 'MEMBER' })
  const viewer = await insertUser(db, { role: 'VIEWER' })
  const input = { name: 'X', email: 'x@x.dev', role: 'MEMBER', password: 'password-8a' } as const
  await assert.rejects(createUser(db, member, input), (error) => assertCode(error, 'FORBIDDEN'))
  await assert.rejects(createUser(db, viewer, input), (error) => assertCode(error, 'FORBIDDEN'))
})

test('createUser: 邮箱已存在 → CONFLICT', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  await assert.rejects(
    createUser(db, admin, { name: 'Dup', email: 'admin', role: 'VIEWER', password: 'password-8a' }),
    (error) => assertCode(error, 'CONFLICT'),
  )
})

test('createUser: name 已存在 → CONFLICT（name 组织内唯一, 含 Bootstrap Admin 的 Admin）', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  await createUser(db, admin, { name: 'Ada', email: 'ada@x.dev', role: 'MEMBER', password: 'password-8a' })
  await assert.rejects(
    createUser(db, admin, { name: 'Ada', email: 'other@x.dev', role: 'MEMBER', password: 'password-8a' }),
    (error) => assertCode(error, 'CONFLICT'),
  )
  await assert.rejects(
    createUser(db, admin, { name: 'Admin', email: 'another@x.dev', role: 'MEMBER', password: 'password-8a' }),
    (error) => assertCode(error, 'CONFLICT'),
    'Bootstrap Admin 的 name 同样占位',
  )
})

// ---------- listUsers ----------

test('listUsers: 分页与 total, 软删除用户不出现, 非 ADMIN 禁止', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  await insertUser(db, { name: 'A' })
  await insertUser(db, { name: 'B' })
  await insertUser(db, { name: 'Deleted', deletedAt: '2026-01-01T00:00:00.000Z' })
  const page1 = await listUsers(db, admin, { page: 1, perPage: 2, offset: 0 })
  assert.equal(page1.total, 3, 'bootstrap admin + 2 个活跃用户')
  assert.equal(page1.items.length, 2)
  const page2 = await listUsers(db, admin, { page: 2, perPage: 2, offset: 2 })
  assert.equal(page2.items.length, 1)
  assert.ok(!page2.items.some((user) => user.deletedAt !== null), '软删除用户不可见')
  const member = await insertUser(db, { role: 'MEMBER' })
  await assert.rejects(listUsers(db, member, { page: 1, perPage: 20, offset: 0 }), (error) =>
    assertCode(error, 'FORBIDDEN'),
  )
})

// ---------- changeUserRole ----------

test('changeUserRole: ADMIN 变更角色成功', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { role: 'MEMBER' })
  const updated = await changeUserRole(db, admin, member.id, 'VIEWER')
  assert.equal(updated.role, 'VIEWER')
})

test('changeUserRole: 非 ADMIN → FORBIDDEN, 目标不存在 → NOT_FOUND', async () => {
  const db = await setupDb()
  const member = await insertUser(db, { role: 'MEMBER' })
  await assert.rejects(changeUserRole(db, member, member.id, 'ADMIN'), (error) =>
    assertCode(error, 'FORBIDDEN'),
  )
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  await assert.rejects(changeUserRole(db, admin, 'no-such-id', 'VIEWER'), (error) =>
    assertCode(error, 'NOT_FOUND'),
  )
})

test('changeUserRole: Bootstrap Admin 不可降级 → FORBIDDEN', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  await assert.rejects(changeUserRole(db, admin, admin.id, 'MEMBER'), (error) =>
    assertCode(error, 'FORBIDDEN'),
  )
})

test('changeUserRole: 不可降级最后一名 ADMIN → FORBIDDEN（无种子库）', async () => {
  const db = await setupDb({ seed: false })
  const soleAdmin = await insertUser(db, { role: 'ADMIN' })
  await assert.rejects(changeUserRole(db, soleAdmin, soleAdmin.id, 'VIEWER'), (error) =>
    assertCode(error, 'FORBIDDEN'),
  )
})

// ---------- softDeleteUser ----------

test('softDeleteUser: 正常软删除且会话全部失效', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { role: 'MEMBER' })
  await db.insert(sessions).values({ id: 's-1', userId: member.id, expiresAt: '2099-01-01T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z' })
  // 通知与 Saved View 属于随删除清理的个人数据（requirements「用户管理」）
  await db.insert(projects).values({ id: 'p-1', name: 'P', key: 'sd', createdAt: '2026-01-01T00:00:00.000Z' })
  await db.insert(issues).values({ projectId: 'p-1', title: 'T', body: '', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', createdById: admin.id })
  await db.insert(notifications).values({ id: 'n-1', userId: member.id, type: 'MENTION', issueNumber: 1, commentId: null, read: false, createdAt: '2026-01-01T00:00:00.000Z' })
  await db.insert(savedViews).values({ id: 'sv-1', userId: member.id, name: '我的视图', query: {}, createdAt: '2026-01-01T00:00:00.000Z' })
  await softDeleteUser(db, admin, member.id)
  const [after] = await db.select().from(users).where(eq(users.id, member.id))
  assert.notEqual(after!.deletedAt, null)
  assert.equal((await db.select().from(sessions).where(eq(sessions.userId, member.id))).length, 0)
  assert.equal((await db.select().from(notifications).where(eq(notifications.userId, member.id))).length, 0, '通知删除')
  assert.equal((await db.select().from(savedViews).where(eq(savedViews.userId, member.id))).length, 0, 'Saved View 删除')
})

test('softDeleteUser: Bootstrap Admin / 自己 / 最后一名 ADMIN 均不可删', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  await assert.rejects(softDeleteUser(db, admin, admin.id), (error) => assertCode(error, 'FORBIDDEN'), 'Bootstrap Admin')
  const secondAdmin = await insertUser(db, { role: 'ADMIN' })
  await assert.rejects(softDeleteUser(db, secondAdmin, secondAdmin.id), (error) =>
    assertCode(error, 'FORBIDDEN'),
  '登录管理员自己')
  const db2 = await setupDb({ seed: false })
  const soleAdmin = await insertUser(db2, { role: 'ADMIN' })
  const member = await insertUser(db2, { role: 'MEMBER' })
  await softDeleteUser(db2, soleAdmin, member.id)
  assert.equal((await db2.select().from(users).where(eq(users.id, member.id)))[0]!.deletedAt !== null, true, '普通成员可删')
  await assert.rejects(softDeleteUser(db2, soleAdmin, soleAdmin.id), (error) =>
    assertCode(error, 'FORBIDDEN'),
  '最后一名 ADMIN')
})

test('softDeleteUser: 目标不存在 → NOT_FOUND', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  await assert.rejects(softDeleteUser(db, admin, 'no-such-id'), (error) => assertCode(error, 'NOT_FOUND'))
})

// ---------- resetUserPassword ----------

test('resetUserPassword: ADMIN 重置后旧密码失效新密码生效', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { role: 'MEMBER' })
  await resetUserPassword(db, admin, member.id, 'fresh-pw-99')
  const [after] = await db.select().from(users).where(eq(users.id, member.id))
  assert.equal(await verifyPassword('fresh-pw-99', after!.passwordHash), true)
  assert.equal(await verifyPassword('password-8a', after!.passwordHash), false)
})

test('resetUserPassword: Bootstrap Admin 密码仅本人可改 → FORBIDDEN, 本人可改', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const otherAdmin = await insertUser(db, { role: 'ADMIN' })
  await assert.rejects(resetUserPassword(db, otherAdmin, admin.id, 'hijack-pw-1'), (error) =>
    assertCode(error, 'FORBIDDEN'),
  )
  await resetUserPassword(db, admin, admin.id, 'new-admin-pw-1')
  const { user } = await login(db, { email: 'admin', password: 'new-admin-pw-1' })
  assert.equal(user.id, admin.id)
})

// ---------- changeOwnPassword ----------

test('changeOwnPassword: 验证旧密码后可修改', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  await changeOwnPassword(db, admin.id, 'admin123', 'new-pw-1234')
  const [after] = await db.select().from(users).where(eq(users.id, admin.id))
  assert.equal(await verifyPassword('new-pw-1234', after!.passwordHash), true)
})

test('changeOwnPassword: 旧密码错误 → VALIDATION_ERROR 且指明字段', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  await assert.rejects(changeOwnPassword(db, admin.id, 'wrong-old', 'new-pw-1234'), (error) => {
    assert.equal((error as AppError).code, 'VALIDATION_ERROR')
    assert.equal(((error as AppError).details as Record<string, string>).currentPassword, '旧密码错误')
    return true
  })
})

test('changeOwnPassword: 新旧相同 → VALIDATION_ERROR 且指明字段', async () => {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  await assert.rejects(changeOwnPassword(db, admin.id, 'admin123', 'admin123'), (error) => {
    assert.equal((error as AppError).code, 'VALIDATION_ERROR')
    assert.equal(((error as AppError).details as Record<string, string>).newPassword, '新旧密码不能相同')
    return true
  })
})
