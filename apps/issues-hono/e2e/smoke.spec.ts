import { test, expect } from '@playwright/test'

// M0 冒烟：服务零构建直起, 静态资源自托管分发（docs/architecture.md §6.8）
test('静态资源经服务端自托管分发', async ({ request }) => {
  const css = await request.get('/css/app.css')
  expect(css.status()).toBe(200)
  expect(css.headers()['content-type']).toContain('text/css')
  expect(await css.text()).toContain('@layer')

  const htmx = await request.get('/assets/htmx.min.js')
  expect(htmx.status()).toBe(200)
  expect((await htmx.text()).length).toBeGreaterThan(10_000)
})
