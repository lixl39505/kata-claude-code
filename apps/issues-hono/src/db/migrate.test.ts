import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Database } from 'node:sqlite'
import { createDbClient } from './client.ts'
import { migrate } from './migrate.ts'

function tableNames(sqlite: Database): string[] {
  const rows = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<
    Record<string, unknown>
  >
  return rows.map((row) => String(row.name))
}

test('迁移：全新 :memory: 库建出 users / sessions 表', () => {
  const { sqlite, db } = createDbClient(':memory:')
  migrate(db)
  const names = tableNames(sqlite)
  assert.ok(names.includes('users'), `users 表缺失, 实际: ${names.join(', ')}`)
  assert.ok(names.includes('sessions'), `sessions 表缺失, 实际: ${names.join(', ')}`)
})

test('迁移：重复执行幂等（不抛错, 表不重复）', () => {
  const { sqlite, db } = createDbClient(':memory:')
  migrate(db)
  assert.doesNotThrow(() => migrate(db))
  assert.equal(tableNames(sqlite).filter((name) => name === 'users').length, 1)
  assert.equal(tableNames(sqlite).filter((name) => name === 'sessions').length, 1)
})

test('迁移：结构正确 —— users.email 唯一, sessions.user_id 外联 users 且级联删除', () => {
  const { sqlite, db } = createDbClient(':memory:')
  migrate(db)
  sqlite.exec("INSERT INTO users (id, email, name, role, password_hash, created_at, updated_at) VALUES ('u1', 'a@b.c', 'A', 'MEMBER', 'h', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')")
  assert.throws(
    () => sqlite.exec("INSERT INTO users (id, email, name, role, password_hash, created_at, updated_at) VALUES ('u2', 'a@b.c', 'B', 'VIEWER', 'h', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')"),
    '重复 email 应被唯一约束拒绝',
  )
  sqlite.exec("INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES ('s1', 'u1', '2026-12-31T00:00:00.000Z', '2026-01-01T00:00:00.000Z')")
  sqlite.exec("DELETE FROM users WHERE id = 'u1'")
  const sessions = sqlite.prepare('SELECT id FROM sessions').all() as Array<Record<string, unknown>>
  assert.equal(sessions.length, 0, '删除用户应级联删除其会话')
})
