import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveDbPath } from './client.ts'

test('db 路径: 缺省 ./data/issues.db', () => {
  const original = process.env.ISSUES_DB_PATH
  delete process.env.ISSUES_DB_PATH
  try {
    assert.equal(resolveDbPath(), './data/issues.db')
  } finally {
    if (original !== undefined) process.env.ISSUES_DB_PATH = original
  }
})

test('db 路径: ISSUES_DB_PATH 环境变量生效', () => {
  const original = process.env.ISSUES_DB_PATH
  process.env.ISSUES_DB_PATH = '/tmp/issues-test.db'
  try {
    assert.equal(resolveDbPath(), '/tmp/issues-test.db')
  } finally {
    if (original === undefined) delete process.env.ISSUES_DB_PATH
    else process.env.ISSUES_DB_PATH = original
  }
})
