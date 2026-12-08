import { Hono } from 'hono'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { createApiApp } from './api/index.ts'
import { createUiApp } from './ui/index.ts'
import { loadStaticAssets } from './lib/static.ts'

/** 根 hono app：挂 /api/v1 子应用、ui 子应用与静态资源（docs/architecture.md §3–§4） */
export function createApp(db: NodeSQLiteDatabase): Hono {
  const app = new Hono()
  app.route('/api/v1', createApiApp(db))
  app.route('/', createUiApp(db))
  for (const [path, asset] of loadStaticAssets()) {
    app.get(path, () => new Response(asset.body, { headers: { 'Content-Type': asset.contentType } }))
  }
  return app
}
