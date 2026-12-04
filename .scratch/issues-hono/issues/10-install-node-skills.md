# 安装 node-skills

Type: task
Status: resolved

## Question

按 [node-skills 挑选确认](05-node-skills-selection.md) 确认的清单，用 `skills` CLI 把选定的 jasnell/node-skills 技能安装到仓库根目录（兼容 claude / codex），并验证安装结果（写入的目录、AGENTS.md 是否被追加、版本锁定机制）。

本票按地图 Notes 的 override 纳入执行：这是「保证使用现代 Node 特性」要求的一部分，不是决策。

## Answer

执行完毕（2026-12-02）。实际范围按 [node-skills 挑选确认](05-node-skills-selection.md) 的拍板扩展为「迁移既有技能 + 安装核心 7」两步：

1. **迁移**：`.claude/skills/` 下 27 个既有本地技能全部移入 `.agents/skills/` 作 canonical 本体，并重建 `.claude/skills/<name> → ../../.agents/skills/<name>` 相对符号链接。偏差说明：CLI v1.8.1 的 `add` 把一切源当 git 仓库 clone（本地裸目录实测报 `SKILLS_GIT_CLONE_FAILED`），无法接管非 git 本地目录，故符号链接由 `ln -s` 手动创建——产物与 CLI symlink 模式逐字节同构，本地改写版（如 implement-spec）原样保留。
2. **安装**：`skills add jasnell/node-skills -a claude-code -a codex -s node-sqlite -s node-modules-loading -s node-test-runner -s node-crypto -s node-networking -s node-utilities -s node-experimental-check -y` → 7 个技能 canonical 落 `.agents/skills/`、Claude Code 符号链接、Codex universal，全部记入根目录 `skills-lock.json`（version 2，sourceType github）。
3. **验证**：`.agents/skills/` 共 34 项；`.claude/skills/` 34 个符号链接抽样可读（grilling / wayfinder / node-* 均通过）；`skills list` 全部可见；锁文件 7 条 node-* 条目含 hash。
4. **入库待办**：按决策 A，`.agents/` 与 `skills-lock.json` 应提交进版本库（`git status` 显示均为未跟踪；提交动作留待用户执行）。`.gitignore` 现状恰好正确：忽略 `.claude/skills`（链接不入库）、不忽略 `.agents/` 与锁文件。
5. **环境注记**：本机 `skills` CLI 为 1.8.1（pnpm 全局安装），研究时 npm latest 为 1.10.0；升级可选、未执行。
