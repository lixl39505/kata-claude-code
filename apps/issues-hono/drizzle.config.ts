import { defineConfig } from 'drizzle-kit'

// 开发期工具（devDependency）：generate 产物落 drizzle/ 随仓库分发，
// 运行时不经本配置（应用启动用 src/db/migrate.ts 幂等应用）。
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './drizzle',
})
