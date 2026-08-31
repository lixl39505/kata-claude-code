# Issue Management System

单组织 Issue 管理系统 - 基于 Next.js + TypeScript + SQLite

## 项目结构

pnpm monorepo, workspace 包含 `apps/*` 与 `packages/*`：

```
apps/issues-nextjs/   # Issue 管理系统应用
  app/          # API 路由层与前端路由
  components/   # React 组件
  lib/
    db/           # 数据库访问层
    services/     # 业务逻辑层
    validators/   # Zod 输入校验
    errors/       # 统一错误模型
    auth/         # 认证逻辑
    audit/        # 审计日志
  __tests__/      # 测试文件
  specs/        # 项目描述文档（单一事实来源）
  tasks/        # 任务文档
packages/             # 跨应用共享包
```

## 技术栈

- **Next.js** - App Router
- **TypeScript** - 类型安全
- **Zod** - 输入校验
- **SQLite** - 数据库 (better-sqlite3)
- **Jest** - 测试框架

## 开发约束

⚠️ **重要**: 修改代码前必须阅读 `CLAUDE.md` 和 `apps/issues-nextjs/specs/architecture.md`

核心约束：
- UI 层不得包含业务逻辑
- API 层不得直接访问数据库
- 只有 `lib/db` 可访问 SQLite
- 所有外部输入必须经过 Zod 校验
- 业务逻辑必须在 `lib/services` 层

## 质量门禁

所有代码必须通过：

```bash
pnpm lint       # ESLint 检查
pnpm typecheck  # TypeScript 类型检查
pnpm test       # Jest 测试
```

以上命令在仓库根目录执行, 经 pnpm workspace 分发到各应用。

## 开发命令

```bash
pnpm install      # 安装依赖
pnpm dev          # 启动开发服务器
pnpm build        # 构建生产版本
pnpm start        # 启动生产服务器
```

## 项目状态

✅ Task 001: 项目脚手架已完成

详见 `apps/issues-nextjs/tasks/` 目录。
