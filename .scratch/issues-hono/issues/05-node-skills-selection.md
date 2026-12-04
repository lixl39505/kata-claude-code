# node-skills 挑选确认

Type: grilling
Status: resolved
Blocked by: 02

## Question

基于 [jasnell/node-skills 技能清单与 skills CLI 安装方式](02-node-skills-inventory.md) 的推荐清单，与用户确认：

- 最终安装哪些技能（核心 7 全要？可选的 node-permissions / node-vfs 要不要？）。
- 安装机制已由研究定死：`npx skills add jasnell/node-skills -a claude-code -a codex -s <技能> -y`，写 `.agents/skills/<name>/` 本体 + `.claude/skills/<name>` 符号链接 + 根目录 `skills-lock.json`。
- 注意：本仓库 `.gitignore` 忽略 `.claude/skills`（符号链接不入库），需确认 `.agents/skills/` 本体与 `skills-lock.json` 是否提交进版本库（研究建议提交，可挂 `skills check` 进 CI）。

确认后由 [安装 node-skills](10-install-node-skills.md) 执行。本票是 HITL 决策：清单由研究给出，取舍由用户拍板。

## Answer

用户拍板（2026-12-02）：

- **安装范围 = 核心 7**：node-sqlite、node-modules-loading、node-test-runner、node-crypto、node-networking、node-utilities、node-experimental-check。可选 2（node-permissions / node-vfs）不装——适用场景均不成立，缺时用 `skills update --discover` 或单条 add 补装。
- **入库策略 = 提交**：`.agents/skills/` 本体与 `skills-lock.json` 进版本库；`.claude/skills/` 符号链接维持 gitignore 不入库。
- **命令形态修正**：直接使用全局 `skills` 命令，无需 `npx skills`。
- **追加范围（用户指示）**：把现有 `.claude/skills/` 下的全部本地技能迁移到 `.agents/skills/` 作 canonical 本体，再用 skills CLI 重建 `.claude/skills/` 下的符号链接——统一布局，且保留本地改写版技能（如 implement-spec）不被上游版本覆盖。
- 执行交由 [安装 node-skills](10-install-node-skills.md)。
