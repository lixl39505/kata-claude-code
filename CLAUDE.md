# Claude Code

仓库为 pnpm monorepo, 由 workspace 统一管理。

## 目录结构

- `apps`: 应用目录, 每个应用自包含其专属代码与文档
    - `apps/issues-nextjs`: Issue 管理系统应用（Next.js 单体应用）
        - `app`: 用于存放路由和前端代码
        - `components`: 用于存放 React 组件
        - `lib`: 用于存放后端服务代码
        - `__tests__`: 用于存放测试代码
        - `specs`: 该应用的项目描述文档, 作为单一事实来源
        - `tasks`: 该应用的任务文档
- `packages`: 包目录（跨应用共享代码）

应用级开发规范（修改代码前的前置阅读、应用内目录约定）见 `apps/issues-nextjs/CLAUDE.md`。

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
