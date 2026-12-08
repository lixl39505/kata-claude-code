import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hashPassword, verifyPassword } from './hash.ts'

test('hash: 正确密码通过校验, 且不以明文存储', async () => {
  const hash = await hashPassword('admin123')
  assert.notEqual(hash, 'admin123')
  assert.equal(await verifyPassword('admin123', hash), true)
})

test('hash: 错误密码不通过校验', async () => {
  const hash = await hashPassword('admin123')
  assert.equal(await verifyPassword('wrong-password', hash), false)
})

test('hash: 同一密码两次 hash 结果不同（盐随机）', async () => {
  assert.notEqual(await hashPassword('admin123'), await hashPassword('admin123'))
})

test('hash: 畸形存储串返回 false 而非抛错', async () => {
  assert.equal(await verifyPassword('admin123', 'not-a-hash'), false)
  assert.equal(await verifyPassword('admin123', ''), false)
})
