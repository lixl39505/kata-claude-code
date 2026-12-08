import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { createDbClient } from '../db/client.ts'
import { migrate } from '../db/migrate.ts'
import { sessions, users } from '../db/schema.ts'
import { ensureBootstrapAdmin } from '../db/seed.ts'
import { login, getSessionUser, logout, createSession } from './auth.ts'

function setupDb() {
  const { db } = createDbClient(':memory:')
  migrate(db)
  return db
}

test('login: 正确凭证返回用户并创建会话', async () => {
  const db = setupDb()
  await ensureBootstrapAdmin(db)
  const { user, sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  assert.equal(user.role, 'ADMIN')
  const inDb = await db.select().from(sessions).where(eq(sessions.id, sessionId))
  assert.equal(inDb.length, 1, '会话记录应落库')
  assert.equal(inDb[0]!.userId, user.id)
})

test('login: 密码错误 → UNAUTHENTICATED', async () => {
  const db = setupDb()
  await ensureBootstrapAdmin(db)
  await assert.rejects(login(db, { email: 'admin', password: 'wrong' }), (error) => {
    assert.equal((error as { code: string }).code, 'UNAUTHENTICATED')
    return true
  })
})

test('login: 未知邮箱 → UNAUTHENTICATED（不泄露存在性）', async () => {
  const db = setupDb()
  await ensureBootstrapAdmin(db)
  await assert.rejects(login(db, { email: 'nobody@x.dev', password: 'whatever' }), (error) => {
    assert.equal((error as { code: string }).code, 'UNAUTHENTICATED')
    return true
  })
})

test('getSessionUser: 有效会话返回用户, 过期/未知会话返回 null', async () => {
  const db = setupDb()
  await ensureBootstrapAdmin(db)
  const { user, sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  assert.equal((await getSessionUser(db, sessionId))?.id, user.id)
  assert.equal(await getSessionUser(db, 'no-such-session'), null)

  const expiredId = await createSession(db, user.id)
  await db.update(sessions).set({ expiresAt: '2020-01-01T00:00:00.000Z' }).where(eq(sessions.id, expiredId))
  assert.equal(await getSessionUser(db, expiredId), null, '过期会话不可用')
})

test('getSessionUser: 软删除用户的会话失效', async () => {
  const db = setupDb()
  await ensureBootstrapAdmin(db)
  const { user, sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  await db
    .update(users)
    .set({ deletedAt: '2026-01-01T00:00:00.000Z' })
    .where(eq(users.id, user.id))
  assert.equal(await getSessionUser(db, sessionId), null)
})

test('logout: 会话记录删除后不可再用', async () => {
  const db = setupDb()
  await ensureBootstrapAdmin(db)
  const { sessionId } = await login(db, { email: 'admin', password: 'admin123' })
  await logout(db, sessionId)
  assert.equal(await getSessionUser(db, sessionId), null)
})
