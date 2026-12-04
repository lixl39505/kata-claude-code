# 数据层钉 drizzle 1.0 RC 线，坚持 node:sqlite

drizzle-orm 的官方 node:sqlite 驱动（`drizzle-orm/node-sqlite`）只存在于 1.0 预发布线（稳定版 0.45.x 无此导出）。为满足「sqlite 使用 Node 内置模块」的硬要求——同时拒绝 better-sqlite3 引入的原生编译依赖（node-gyp 工具链与零构建取向相悖）——锁定 `drizzle-orm@1.0.0-rc.6` 与 `drizzle-kit@1.0.0-rc.6` **精确版本**（不用 `^`，防 RC 间漂移）。RC 成熟度风险由迁移路径的集成测试对冲；1.0 stable 发布后仅需改版本号升级。

## Considered Options

- **better-sqlite3 + drizzle 0.45.x 稳定线**：全稳定，但引入原生编译依赖、放弃 node:sqlite 内置要求，违背零构建取向。
