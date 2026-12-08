// Node 26.11+ 将 node:sqlite 的 DatabaseSync / StatementSync 更名为 Database / Statement
// （旧名转为弃用别名, docs/architecture.md §7）。@types/node 26.6 尚未跟进更名,
// 此处仅补类型别名; 类型包发布 26.11+ 后删除本文件。
declare module 'node:sqlite' {
  export const Database: typeof DatabaseSync
  export type Database = DatabaseSync
  export const Statement: typeof StatementSync
  export type Statement = StatementSync
}
