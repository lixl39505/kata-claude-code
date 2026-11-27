# Agent 指南

仓库为 pnpm monorepo, 由 workspace 统一管理。

## 目录结构

- `apps`: 应用目录, 每个应用自包含其专属代码与文档
- `packages`: 包目录（跨应用共享代码）

## 子项目约定

- 每个子项目在其目录下维护各自的 `AGENTS.md`, 说明自身目录结构与开发规范。
- 修改子项目前, 必须先读取该子项目的 `AGENTS.md`, 如 `apps/issues-nextjs/AGENTS.md`。

## 质量控制

- 不得实现未定义功能
- 不得进行与当前任务无关的重构
- 所有修改必须具备单元测试, 必须覆盖：
  - 正常路径
  - 关键失败路径
- 所有修改都必须通过以下测试命令, 禁止跳过测试直接提交（在仓库根目录执行, 经 workspace 分发）：
  - lint
  - typecheck
  - test
