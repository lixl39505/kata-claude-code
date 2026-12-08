import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

/**
 * e2e 双 runner 互不干扰（docs/architecture.md §8）：`*.spec.ts` 躲开 `node --test`。
 * webServer 零构建直起（`node src/main.ts`），环境变量指向 mkdtemp 临时库。
 * 注意：worker 进程也会加载本文件, 顶层不得做删除类副作用（会清掉运行中 server 的库）;
 * 每进程 mkdtemp 各自独立, server 使用 runner 进程创建的目录, 无删除竞态。
 */
const e2eTmpRoot = mkdtempSync(join(tmpdir(), 'issues-hono-e2e-'))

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
