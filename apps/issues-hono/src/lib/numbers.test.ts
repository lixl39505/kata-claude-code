import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AppError } from './errors.ts'
import { positiveNumber } from './numbers.ts'

test('positiveNumber: 正整数收（数字与字符串形态）, 非正整数 → VALIDATION_ERROR details 指明字段', () => {
  assert.equal(positiveNumber('42', 'number'), 42)
  assert.equal(positiveNumber(7, 'child'), 7)
  for (const bad of ['abc', '0', '-1', '1.5', '', undefined, null]) {
    assert.throws(() => positiveNumber(bad, 'blocker'), (e) => {
      assert.equal((e as AppError).code, 'VALIDATION_ERROR')
      assert.deepEqual((e as AppError).details, { blocker: '必须为正整数' })
      return true
    })
  }
})
