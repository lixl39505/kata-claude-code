import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { insertUser, setupDb } from '../db/testing.ts'
import { savedViews as savedViewsTable, users } from '../db/schema.ts'
import { AppError } from '../lib/errors.ts'
import type { UserRow } from './auth.ts'
import { createSavedView, deleteSavedView, listSavedViews, parseSavedViewQuery } from './saved-views.ts'

async function fixture(): Promise<{ db: Awaited<ReturnType<typeof setupDb>>; admin: UserRow; member: UserRow }> {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  const member = await insertUser(db, { name: 'Member' })
  return { db, admin, member }
}

function assertCode(error: unknown, code: string): boolean {
  assert.equal((error as AppError).code, code)
  return true
}

test('parseSavedViewQuery: 白名单外键整体拒绝, 已知键收, 空对象收', () => {
  assert.deepEqual(parseSavedViewQuery({ project: 'p1', state: 'open', assignee: 'me', priority: 'HIGH', sort: 'priority', order: 'desc' }), {
    project: 'p1',
    state: 'open',
    assignee: 'me',
    priority: 'HIGH',
    sort: 'priority',
    order: 'desc',
  })
  assert.deepEqual(parseSavedViewQuery({}), {})
  // M6 起 labels / no_open_blockers 为合法列表参数, 入视图白名单（M5 裁定的增量扩展）;
  // closeReason 为列表参数（合同 §4）, 同入白名单
  assert.deepEqual(parseSavedViewQuery({ labels: 'bug,ui', no_open_blockers: 'true', closeReason: 'NOT_PLANNED' }), {
    labels: 'bug,ui',
    no_open_blockers: 'true',
    closeReason: 'NOT_PLANNED',
  })
  assert.throws(() => parseSavedViewQuery({ unknown_key: 'x' }), (error) => assertCode(error, 'VALIDATION_ERROR'), '白名单外键整体拒绝')
  assert.throws(() => parseSavedViewQuery({ page: '2' }), (error) => assertCode(error, 'VALIDATION_ERROR'), '分页参数不入视图')
})

test('createSavedView + listSavedViews: 仅自己, 创建时间升序, query 存对象', async () => {
  const { db, admin, member } = await fixture()
  await createSavedView(db, admin, '高优待办', { priority: 'HIGH', sort: 'priority' })
  await createSavedView(db, admin, '全部', {})
  await createSavedView(db, member, '别人的视图', { state: 'open' })
  // 钉死 createdAt 再断言顺序（防同毫秒时间戳抖动, 见 handoff 实录）
  await db.update(savedViewsTable).set({ createdAt: '2026-01-01T00:00:00.000Z' }).where(eq(savedViewsTable.name, '高优待办'))
  await db.update(savedViewsTable).set({ createdAt: '2026-02-01T00:00:00.000Z' }).where(eq(savedViewsTable.name, '全部'))

  const { items, total } = await listSavedViews(db, admin, { page: 1, perPage: 10, offset: 0 })
  assert.equal(total, 2, '仅自己的视图')
  assert.deepEqual(items.map((view) => view.name), ['高优待办', '全部'])
  assert.deepEqual(items[0]!.query, { priority: 'HIGH', sort: 'priority' }, 'query 以对象存储与返回')
  assert.equal(items[0]!.userId, admin.id)
})

test('deleteSavedView: 自己可删; 他人 / 不存在统一 NOT_FOUND', async () => {
  const { db, admin, member } = await fixture()
  const mine = await createSavedView(db, admin, '我的', { state: 'open' })
  const theirs = await createSavedView(db, member, '他人的', { state: 'open' })

  await assert.rejects(deleteSavedView(db, admin, theirs.id), (error) => assertCode(error, 'NOT_FOUND'), '他人视图不可删')
  await assert.rejects(deleteSavedView(db, admin, 'no-such'), (error) => assertCode(error, 'NOT_FOUND'))
  await deleteSavedView(db, admin, mine.id)
  const { total } = await listSavedViews(db, admin, { page: 1, perPage: 10, offset: 0 })
  assert.equal(total, 0)
})
