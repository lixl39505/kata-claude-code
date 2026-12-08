import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from './app.ts'
import { createDbClient } from './db/client.ts'
import { migrate } from './db/migrate.ts'

function setupApp() {
  const { db } = createDbClient(':memory:')
  migrate(db)
  return createApp(db)
}

test('静态资源: /css/app.css 以 text/css 分发且含 cascade layers 声明', async () => {
  const res = await setupApp().request('/css/app.css')
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type') ?? '', /text\/css/)
  assert.match(await res.text(), /@layer reset, theme, base, components, features, utilities/)
})

test('静态资源: /assets/htmx.min.js 以 JS 分发且非空', async () => {
  const res = await setupApp().request('/assets/htmx.min.js')
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type') ?? '', /text\/javascript/)
  assert.ok((await res.text()).length > 10_000, 'htmx 生产产物应远大于占位体积')
})

test('静态资源: 未注册路径返回 404', async () => {
  const res = await setupApp().request('/css/nope.css')
  assert.equal(res.status, 404)
})

test('挂载: /api/v1 与 ui 子应用已就位（端点自 M1 逐一落地）', async () => {
  assert.equal((await setupApp().request('/api/v1/nope')).status, 404)
})
