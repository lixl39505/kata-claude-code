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

/** M6 新表基建（labels / 阻塞边 / 子票 / API Token） */
test('迁移：M6 表建出且约束正确', () => {
  const { sqlite, db } = createDbClient(':memory:')
  migrate(db)
  const names = tableNames(sqlite)
  for (const expected of ['issue_labels', 'blocked_edges', 'sub_issues', 'api_tokens']) {
    assert.ok(names.includes(expected), `${expected} 表缺失, 实际: ${names.join(', ')}`)
  }

  const user = "(id, email, name, role, password_hash, created_at, updated_at) VALUES"
  const issue = "(number, project_id, title, body, state, priority, created_by_id, created_at, updated_at) VALUES"
  sqlite.exec(`INSERT INTO users ${user} ('u1', 'a@b.c', 'A', 'MEMBER', 'h', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`)
  sqlite.exec(`INSERT INTO projects (id, name, key, archived, created_at) VALUES ('p1', 'P', 'P', false, '2026-01-01T00:00:00.000Z')`)
  sqlite.exec(`INSERT INTO issues ${issue} (1, 'p1', 't', 'b', 'OPEN', 'MEDIUM', 'u1', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`)
  sqlite.exec(`INSERT INTO issues ${issue} (2, 'p1', 't', 'b', 'OPEN', 'MEDIUM', 'u1', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`)
  sqlite.exec(`INSERT INTO issues ${issue} (3, 'p1', 't', 'b', 'OPEN', 'MEDIUM', 'u1', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`)

  // 标签：同票同标签唯一
  sqlite.exec("INSERT INTO issue_labels (issue_number, label) VALUES (1, 'bug')")
  assert.throws(() => sqlite.exec("INSERT INTO issue_labels (issue_number, label) VALUES (1, 'bug')"), '重复标签应被主键拒绝')

  // 阻塞边：同向同边唯一
  sqlite.exec("INSERT INTO blocked_edges (issue_number, blocker_number) VALUES (1, 2)")
  assert.throws(() => sqlite.exec("INSERT INTO blocked_edges (issue_number, blocker_number) VALUES (1, 2)"), '重复阻塞边应被主键拒绝')

  // 子票：一票至多一个父票
  sqlite.exec("INSERT INTO sub_issues (child_number, parent_number, position) VALUES (3, 1, 0)")
  assert.throws(() => sqlite.exec("INSERT INTO sub_issues (child_number, parent_number, position) VALUES (3, 2, 0)"), '一票至多一个父票')

  // 删除 Issue 级联清掉其标签 / 阻塞边 / 子票行
  sqlite.exec("DELETE FROM issue_labels")
  sqlite.exec("DELETE FROM blocked_edges")
  sqlite.exec("INSERT INTO issue_labels (issue_number, label) VALUES (1, 'bug')")
  sqlite.exec("INSERT INTO blocked_edges (issue_number, blocker_number) VALUES (1, 2)")
  sqlite.exec("DELETE FROM issues WHERE number = 1")
  for (const table of ['issue_labels', 'blocked_edges', 'sub_issues']) {
    const rows = sqlite.prepare(`SELECT * FROM ${table}`).all() as Array<Record<string, unknown>>
    assert.equal(rows.length, 0, `删除 Issue 应级联清空 ${table}`)
  }

  // API Token：删除用户级联删除其名下 Token
  sqlite.exec(`INSERT INTO users ${user} ('u2', 'd@e.f', 'B', 'ADMIN', 'h', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`)
  sqlite.exec("INSERT INTO api_tokens (id, user_id, name, token_hash, created_at) VALUES ('t1', 'u2', 'ci', 'h', '2026-01-01T00:00:00.000Z')")
  sqlite.exec("DELETE FROM users WHERE id = 'u2'")
  const tokens = sqlite.prepare('SELECT id FROM api_tokens').all() as Array<Record<string, unknown>>
  assert.equal(tokens.length, 0, '删除用户应级联删除其 API Token')
})
