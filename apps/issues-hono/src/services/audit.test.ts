import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { insertUser, setupDb } from '../db/testing.ts'
import { auditLogs, users } from '../db/schema.ts'
import { listAuditLogs, recordAudit } from './audit.ts'
import { AppError } from '../lib/errors.ts'

test('recordAudit + listAuditLogs: 记录与读取（ADMIN / VIEWER 可读, MEMBER 403, 时间倒序）', async () => {
  const db = await setupDb()
  const adminRow = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const viewer = await insertUser(db, { role: 'VIEWER' })
  const member = await insertUser(db, { role: 'MEMBER' })

  await recordAudit(db, adminRow, 'ISSUE_CREATED', { type: 'issue', id: '1' })
  await recordAudit(db, viewer, 'ISSUE_STATE_CHANGED', { type: 'issue', id: '1' }, { from: 'OPEN', to: 'CLOSED' })
  // 钉住时间戳, 使倒序断言不受真实时钟抖动影响
  await db
    .update(auditLogs)
    .set({ createdAt: '2026-01-01T00:00:00.000Z' })
    .where(eq(auditLogs.action, 'ISSUE_CREATED'))
  await db
    .update(auditLogs)
    .set({ createdAt: '2026-06-01T00:00:00.000Z' })
    .where(eq(auditLogs.action, 'ISSUE_STATE_CHANGED'))

  const adminView = await listAuditLogs(db, adminRow, { page: 1, perPage: 20, offset: 0 })
  assert.equal(adminView.total, 2)
  assert.equal(adminView.items[0]!.action, 'ISSUE_STATE_CHANGED', '时间倒序, 后写者在前')
  assert.equal(adminView.items[0]!.actor.id, viewer.id)
  assert.deepEqual(adminView.items[0]!.details, { from: 'OPEN', to: 'CLOSED' })
  assert.equal(adminView.items[1]!.targetType, 'issue')

  const viewerView = await listAuditLogs(db, viewer, { page: 1, perPage: 20, offset: 0 })
  assert.equal(viewerView.total, 2, 'VIEWER 可读审计')

  await assert.rejects(listAuditLogs(db, member, { page: 1, perPage: 20, offset: 0 }), (error) => {
    assert.equal((error as AppError).code, 'FORBIDDEN')
    return true
  })

  assert.equal((await db.select().from(auditLogs)).length, 2)
})
