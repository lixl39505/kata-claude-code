import { test } from 'node:test'
import assert from 'node:assert/strict'
import { splitCsv } from './csv.ts'

test('splitCsv: 逗号分隔, 去首尾空白, 丢弃空项', () => {
  assert.deepEqual(splitCsv('bug, ui'), ['bug', 'ui'])
  assert.deepEqual(splitCsv('a,,b'), ['a', 'b'], '连续逗号的空项丢弃')
  assert.deepEqual(splitCsv('  '), [], '纯空白 → 空数组')
  assert.deepEqual(splitCsv(''), [], '空串 → 空数组')
  assert.deepEqual(splitCsv('none'), ['none'], '不做特殊值判定, 语义归调用方')
})
