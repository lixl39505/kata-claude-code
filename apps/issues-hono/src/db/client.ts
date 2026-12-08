import { Database } from 'node:sqlite'
import { drizzle } from 'drizzle-orm/node-sqlite'

/** 环境变量 ISSUES_DB_PATH 一套贯穿（docs/architecture.md §7），生产显式设置 */
export const DEFAULT_DB_PATH = './data/issues.db'

export function resolveDbPath(): string {
  return process.env.ISSUES_DB_PATH ?? DEFAULT_DB_PATH
}

export function createDbClient(dbPath: string = resolveDbPath()) {
  const sqlite = new Database(dbPath)
  // RC 线 drizzle() 只认 { client } 形态包裸实例；直接传实例会静默新建连接
  return { sqlite, db: drizzle({ client: sqlite }) }
}
