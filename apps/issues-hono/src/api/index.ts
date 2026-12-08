import { Hono } from 'hono'

/** JSON 子应用：逐一实现 docs/api-contract.md，挂载于 /api/v1（docs/architecture.md §4） */
export const apiApp = new Hono()
