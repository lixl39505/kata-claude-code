# apps/issues-nextjs

本文件为 `apps/issues-nextjs` 应用级约定, 文内路径均相对于本目录。仓库级结构与通用质量控制见根目录 `AGENTS.md`。

## 目录结构

- `app`: 用于存放路由和前端代码
- `components`: 用于存放 React 组件
- `lib`: 用于存放后端服务代码
- `__tests__`: 用于存放测试代码
- `specs`: 存放项目描述文档, 作为单一事实来源
- `tasks`: 存放任务文档

## 前置要求

在修改任何代码前，必须：

1. 阅读 `specs/requirements.md` —— 了解业务需求
1. 阅读 `specs/architecture.md` —— 掌握系统技术架构
1. 阅读 `specs/roadmap.md` —— 了解项目整体开发计划
1. 阅读 `specs/progress.md` —— 获取项目进度

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
