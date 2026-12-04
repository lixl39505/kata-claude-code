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

## Agent 协作指南

- 复杂任务、任务委派或 Goal 执行：[任务编排](reference/orchestration.md)
- 创建子 Agent 或重大技术决策：[模型路由](reference/model-routing.md)
- 并行修改文件或创建 Worktree：[工作空间](reference/workspace.md)
- 测试、审查或 Goal 验收：[质量验证](reference/verification.md)
- 新增或修改 UI 样式时，遵循 [现代 CSS](reference/css.md)
- 未特别指定保存位置时，临时文件统一放在项目根目录 `tmp/`，按需创建。

## Agent skills

### Issue tracker

Issue 与 spec 以 markdown 文件形式存于仓库 `.scratch/<feature-slug>/` 目录，不使用远端跟踪器。See `docs/agents/issue-tracker.md`。

### Triage labels

使用默认的五个 triage 角色标签（`needs-triage` / `needs-info` / `ready-for-agent` / `ready-for-human` / `wontfix`），本地以 issue 文件内的 `Status:` 行记录。See `docs/agents/triage-labels.md`。

### Domain docs

single-context 布局：根 `GLOSSARY.md` + `docs/adr/`。See `docs/agents/domain.md`。
