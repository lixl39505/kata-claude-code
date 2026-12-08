import { mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

/**
 * e2e 双 runner 互不干扰（docs/architecture.md §8）：`*.spec.ts` 躲开 `node --test`。
 * webServer 零构建直起（`node src/main.ts`），环境变量指向临时库，每次运行清空重建。
 */
const e2eTmpRoot = join(tmpdir(), 'issues-hono-e2e')
rmSync(e2eTmpRoot, { recursive: true, force: true })
mkdirSync(e2eTmpRoot, { recursive: true })

const port = 3100

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: `http://127.0.0.1:${port}` },
  webServer: {
    command: 'node src/main.ts',
    url: `http://127.0.0.1:${port}/css/app.css`,
    reuseExistingServer: !process.env.CI,
    env: { ISSUES_DB_PATH: join(e2eTmpRoot, 'issues.db'), PORT: String(port) },
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
