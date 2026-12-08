import { fileURLToPath } from 'node:url'
import { migrate as drizzleMigrate } from 'drizzle-orm/node-sqlite/migrator'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'

// 迁移产物随仓库分发（docs/architecture.md §7）；路径锚定本文件位置，不依赖进程 CWD
const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle/', import.meta.url))

/** 启动幂等迁移：`__drizzle_migrations` 记账，重复执行为空操作 */
export function migrate(db: NodeSQLiteDatabase): void {
  drizzleMigrate(db, { migrationsFolder: MIGRATIONS_FOLDER })
}
