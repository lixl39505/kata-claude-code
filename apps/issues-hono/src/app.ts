import { Hono } from 'hono'
import { apiApp } from './api/index.ts'
import { uiApp } from './ui/index.ts'
import { loadStaticAssets } from './lib/static.ts'

/** 根 hono app：挂 /api/v1 子应用、ui 子应用与静态资源（docs/architecture.md §3–§4） */
export function createApp(): Hono {
  const app = new Hono()
  app.route('/api/v1', apiApp)
  app.route('/', uiApp)
  for (const [path, asset] of loadStaticAssets()) {
    app.get(path, () => new Response(asset.body, { headers: { 'Content-Type': asset.contentType } }))
  }
  return app
}
