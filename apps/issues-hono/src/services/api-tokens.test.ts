import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { insertUser, setupDb } from '../db/testing.ts'
import { apiTokens, auditLogs, users } from '../db/schema.ts'
import type { UserRow } from './auth.ts'
import { authenticateToken, createApiToken, listApiTokens, revokeApiToken } from './api-tokens.ts'
import { AppError } from '../lib/errors.ts'

/** API Token service（requirements「API Token」）: 明文仅一次 / 仅存 hash / 撤销立即失效 / 创建撤销入审计 */

async function fixture(): Promise<{ db: Awaited<ReturnType<typeof setupDb>>; admin: UserRow; member: UserRow }> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { role: 'MEMBER', name: 'Member' })
  return { db, admin, member }
}

test('createApiToken: 明文仅返回一次, 库中只存 hash; 创建入审计', async () => {
  const { db, member } = await fixture()
  const { token, row } = await createApiToken(db, member, 'ci')
  assert.match(token, /^[0-9a-f-]{36}\.[A-Za-z0-9_-]+$/, 'token = <uuid>.<secret>')
  assert.equal(row.name, 'ci')

  const stored = (await db.select().from(apiTokens).where(eq(apiTokens.id, row.id)))[0]!
  assert.notEqual(stored.tokenHash, token, '不存明文')
  assert.ok(!stored.tokenHash.includes(token.split('.')[1]!), '不含 secret 段')

  const audits = await db.select().from(auditLogs).where(eq(auditLogs.action, 'API_TOKEN_CREATED'))
  assert.equal(audits.length, 1)
  assert.equal(audits[0]!.actorId, member.id)
  assert.equal(audits[0]!.targetType, 'api_token')
  assert.equal(audits[0]!.targetId, row.id)
})

test('authenticateToken: 有效 token → 归属用户 + lastUsedAt; 错误 secret / 已撤销 / 用户已删除 → null', async () => {
  const { db, member } = await fixture()
  const { token, row } = await createApiToken(db, member)

  const user = await authenticateToken(db, token)
  assert.equal(user?.id, member.id)
  const after = (await db.select().from(apiTokens).where(eq(apiTokens.id, row.id)))[0]!
  assert.ok(after.lastUsedAt !== null, '认证成功记录 lastUsedAt')

  assert.equal(await authenticateToken(db, `${row.id}.wrong-secret`), null)
  assert.equal(await authenticateToken(db, 'not-a-token'), null)
  assert.equal(await authenticateToken(db, `${row.id}.`), null)

  await revokeApiToken(db, member, row.id)
  assert.equal(await authenticateToken(db, token), null, '撤销后立即失效')

  const other = await createApiToken(db, member)
  await db.update(users).set({ deletedAt: new Date().toISOString() }).where(eq(users.id, member.id))
  assert.equal(await authenticateToken(db, other.token), null, '归属用户软删除后失效')
})

function assertCode(error: unknown, code: string): boolean {
  assert.equal((error as AppError).code, code)
  return true
}

test('listApiTokens 仅自己的; revokeApiToken 他人 / 不存在统一 NOT_FOUND, 重复撤销幂等且不重复入审计', async () => {
  const { db, admin, member } = await fixture()
  await createApiToken(db, member, 'm1')
  const mine = await createApiToken(db, admin, 'a1')
  const theirs = await createApiToken(db, member, 'm2')

  const own = await listApiTokens(db, admin)
  assert.deepEqual(own.items.map((row) => row.name), ['a1'])

  await assert.rejects(revokeApiToken(db, admin, theirs.row.id), (e) => assertCode(e, 'NOT_FOUND'))
  await assert.rejects(revokeApiToken(db, admin, 'no-such'), (e) => assertCode(e, 'NOT_FOUND'))

  await revokeApiToken(db, admin, mine.row.id)
  await revokeApiToken(db, admin, mine.row.id) // 重复撤销幂等
  const audits = await db.select().from(auditLogs).where(eq(auditLogs.action, 'API_TOKEN_REVOKED'))
  assert.equal(audits.length, 1)
  const revoked = (await listApiTokens(db, admin)).items[0]!
  assert.ok(revoked.revokedAt !== null)
})
