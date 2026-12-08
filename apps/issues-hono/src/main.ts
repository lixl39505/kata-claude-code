import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { createDbClient } from './db/client.ts'
import { migrate } from './db/migrate.ts'
import { ensureBootstrapAdmin } from './db/seed.ts'

// 启动链路（docs/architecture.md §5 / roadmap M0）：migrate → ensureBootstrapAdmin → serve
const { db } = createDbClient()
migrate(db)
await ensureBootstrapAdmin(db)

const port = Number(process.env.PORT ?? 3000)
serve({ fetch: createApp(db).fetch, port })
console.log(`issues-hono listening on http://localhost:${port}`)
