import { randomBytes, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { argon2 } from 'node:crypto'

/**
 * 密码 / token hash（docs/architecture.md §5）：统一走 node:crypto 内置 argon2。
 * Node 返回原始 tag 而非 PHC 串，自描述存储格式自行编码：
 *   $argon2id$m=<KiB>,t=<passes>,p=<parallelism>$<nonce b64>$<tag b64>
 * 校验时按存储参数重算并 timingSafeEqual 比较。
 */

// OWASP argon2id 最低参数
const ALGORITHM = 'argon2id'
const MEMORY_KIB = 19456
const PASSES = 2
const PARALLELISM = 1
const TAG_LENGTH = 32
const NONCE_BYTES = 16

const argon2Async = promisify(argon2) as (
  algorithm: 'argon2id',
  parameters: {
    message: string | ArrayBuffer | ArrayBufferView
    nonce: Uint8Array
    parallelism: number
    tagLength: number
    memory: number
    passes: number
  },
) => Promise<Uint8Array>

export async function hashPassword(password: string): Promise<string> {
  const nonce = randomBytes(NONCE_BYTES)
  const tag = await argon2Async(ALGORITHM, {
    message: password,
    nonce,
    parallelism: PARALLELISM,
    tagLength: TAG_LENGTH,
    memory: MEMORY_KIB,
    passes: PASSES,
  })
  return [
    `$${ALGORITHM}`,
    `m=${MEMORY_KIB},t=${PASSES},p=${PARALLELISM}`,
    nonce.toString('base64'),
    Buffer.from(tag).toString('base64'),
  ].join('$')
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 5 || parts[1] !== ALGORITHM) return false
  const params = new Map(parts[2]!.split(',').map((pair) => pair.split('=') as [string, string]))
  const memory = Number(params.get('m'))
  const passes = Number(params.get('t'))
  const parallelism = Number(params.get('p'))
  const nonce = Buffer.from(parts[3]!, 'base64')
  const expected = Buffer.from(parts[4]!, 'base64')
  if (
    !Number.isInteger(memory) ||
    !Number.isInteger(passes) ||
    !Number.isInteger(parallelism) ||
    nonce.length < 8 || // argon2 要求 nonce ≥ 8 字节
    expected.length < 4 // tagLength 要求 ≥ 4 字节
  ) {
    return false
  }
  const tag = await argon2Async(ALGORITHM, {
    message: password,
    nonce,
    parallelism,
    tagLength: expected.length,
    memory,
    passes,
  })
  return tag.length === expected.length && timingSafeEqual(tag, expected)
}
