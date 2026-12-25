# Database: Query Builder

- [Introduction](/go/docs/queries/sections/1-introduction.md)
- [Running queries](/go/docs/queries/sections/2-running-queries.md)
    - [Retrieving rows](/go/docs/queries/sections/2-running-queries.md)
    - [Aggregates](/go/docs/queries/sections/2-running-queries.md)
    - [Chunking and streaming](/go/docs/queries/sections/2-running-queries.md)
- [Select statements](/go/docs/queries/sections/3-select-statements.md)
- [Conditions](/go/docs/queries/sections/4-conditions.md)
    - [Comparing columns and values](/go/docs/queries/sections/4-conditions.md)
    - [Combining conditions](/go/docs/queries/sections/4-conditions.md)
    - [Lists and ranges](/go/docs/queries/sections/4-conditions.md)
    - [Subqueries and exists](/go/docs/queries/sections/4-conditions.md)
    - [JSON columns](/go/docs/queries/sections/4-conditions.md)
    - [Dates](/go/docs/queries/sections/4-conditions.md)
    - [Full-text search](/go/docs/queries/sections/4-conditions.md)
    - [Vector similarity](/go/docs/queries/sections/4-conditions.md)
- [Ordering, grouping, limit, and offset](/go/docs/queries/sections/5-ordering-grouping-limit-and-offset.md)
- [Conditional clauses](/go/docs/queries/sections/6-conditional-clauses.md)
- [Joins](/go/docs/queries/sections/7-joins.md)
- [Unions](/go/docs/queries/sections/8-unions.md)
- [Raw expressions](/go/docs/queries/sections/9-raw-expressions.md)
- [Inserts](/go/docs/queries/sections/10-inserts.md)
    - [Upserts](/go/docs/queries/sections/10-inserts.md)
- [Updates](/go/docs/queries/sections/11-updates.md)
- [Deletes](/go/docs/queries/sections/12-deletes.md)
- [Connections and transactions](/go/docs/queries/sections/13-connections-and-transactions.md)
    - [Pessimistic locking](/go/docs/queries/sections/13-connections-and-transactions.md)
- [Debugging](/go/docs/queries/sections/14-debugging.md)

## Sections (43.0 KB full document)

This document is split into addressable verbatim sections (< 35 KB each). The complete unsplit document is available at [full document (43.0 KB)](/go/docs/queries/full.md).

### 1. Introduction (2.4 KB)
Query builder with db.Table creates chainable Go method queries that compile to SQL and scan rows into structs on PostgreSQL, MySQL, MariaDB, or SQLite.
Mentions: `wherenotnull`, `mapping rows`, `raw queries`, `rows`, `query builder`, `query`, `structs`, `clause`, `json`, `queries`, `clauses`, `go`, `context`, `joins`, `ctx`, `database`
[Section 1 verbatim](/go/docs/queries/sections/1-introduction.md)

### 2. Running queries (4.4 KB)
Get[T](), First[T](), Find[T](), Sole[T](), Value[V](), Pluck[V](), and Exists() methods retrieve rows; Chunk(), ChunkByID(), Cursor(), and Lazy() methods page and stream large result sets.
Subheadings: Retrieving rows · Aggregates · Chunking and streaming
Mentions: `running queries`, `queries`, `email`, `max`, `sum`, `pluck`, `countdistinct`, `lazybyiddesc`, `whereeq`, `row`, `ctx`, `getinto`, `firstinto`, `findinto`, `soleinto`, `chunkbyiddesc`
Symbols: `*db.NotFoundError`, `NULL`, `GetInto`, `FirstInto`, `FindInto`, `SoleInto`, `r.PathInt`, `r.PathValue`, `CountDistinct`, `ChunkByID`
[Section 2 verbatim](/go/docs/queries/sections/2-running-queries.md)

### 3. Select statements (1.2 KB)
Select() names columns with optional aliases, SelectRaw() embeds expressions, and Distinct() returns unique rows; always validate user-supplied column names against allowlists.
Mentions: `select statements`, `selectraw`, `quotes`, `sql injection`, `column names`, `columns`, `ctx`, `sqli`, `database table`, `passing`, `input`, `table`, `expression`, `go`, `query`, `string`
Symbols: `SelectRaw`
[Section 3 verbatim](/go/docs/queries/sections/3-select-statements.md)

### 4. Conditions (14.6 KB)
WhereEq(), WhereNe(), WhereLt(), WhereLe(), WhereGt(), WhereGe(), Where() with operators, WhereColumn() for column comparisons, WhereIn(), WhereBetween(), and WhereNull() filter rows; Or* variants build OR conditions.
Subheadings: Comparing columns and values · Combining conditions · Lists and ranges · Subqueries and exists · JSON columns · Dates · Full-text search · Vector similarity
Mentions: `conditions`, `wherecolumn`, `wherege`, `wherelike`, `wherejsoncontains`, `wheredate`, `wherenotin`, `orwhere`, `wherelt`, `orwherege`, `wherecontains`, `email`, `wheredistinctfrom`, `wherenotdistinctfrom`, `where group`, `results`
Symbols: `WhereEq(column, value)`, `OrWhereEq`, `WhereNe(column, value)`, `OrWhereNe`, `WhereLt(column, value)`, `OrWhereLt`, `WhereLe(column, value)`, `OrWhereLe`, `WhereGt(column, value)`, `OrWhereGt`
[Section 4 verbatim](/go/docs/queries/sections/4-conditions.md)

### 5. Ordering, grouping, limit, and offset (3.6 KB)
OrderBy(), OrderByDesc(), Latest(), Oldest(), InOrderOf(), and InRandomOrder() sort results; GroupBy() groups rows; Limit(), Offset(), ForPage(), LimitPer(), and Paginate() restrict and page results.
Mentions: `offset`, `grouping`, `ordering`, `forpage`, `results`, `inorderof`, `inrandomorder`, `orderbydirection`, `limitper`, `orderby`, `query results`, `orderbydesc`, `groupby`, `orderings`, `havingraw`, `postids`
Symbols: `OrderBy`, `OrderByDesc`, `Latest()`, `Oldest()`, `created_at`, `NULL`, `InOrderOf`, `InRandomOrder`, `db.ParseDirection`, `OrderByDirection`
[Section 5 verbatim](/go/docs/queries/sections/5-ordering-grouping-limit-and-offset.md)

### 6. Conditional clauses (1.6 KB)
WhereContainsIf() and WhereEqIf() apply conditions only when a boolean is true; Scope() extracts shared constraint functions; When() applies multiple clauses conditionally.
Mentions: `conditional clauses`, `clauses`, `conditional`, `whereeqif`, `wherecontainsif`, `authorid`, `filters`, `scope`, `web.fail`, `whereeq`, `func`, `visitors`, `fill`, `search`, `constraints`, `go`
Symbols: `WhereContainsIf`, `WhereEqIf`
[Section 6 verbatim](/go/docs/queries/sections/6-conditional-clauses.md)

### 7. Joins (2.1 KB)
Join(), LeftJoin(), RightJoin(), JoinOn(), LeftJoinOn(), RightJoinOn(), CrossJoin() combine tables; JoinSub() and LeftJoinSub() join subqueries; db.TableSub() queries derived tables directly.
Mentions: `joins`, `leftjoin`, `leftjoinon`, `joinsub`, `refunds`, `cross join`, `selectraw`, `groupby`, `rightjoin`, `left join`, `email`, `joinon`, `rightjoinon`, `leftjoinsub`, `join`, `wherecolumn`
Symbols: `LeftJoin`, `RightJoin`, `NULL`, `JoinOn`, `LeftJoinOn`, `RightJoinOn`, `WhereColumn`, `CrossJoin`, `JoinSub`, `LeftJoinSub`
[Section 7 verbatim](/go/docs/queries/sections/7-joins.md)

### 8. Unions (0.7 KB)
Union() combines query results removing duplicates and UnionAll() keeps all rows; queries must select the same column count and first query's order/limit apply to result.
Mentions: `unions`, `email`, `union`, `wherenull`, `results`, `unionall`, `rows`, `exists`, `offset`, `queries`, `columns`, `ctx`, `keeps`, `go`, `query`, `string`
Symbols: `UnionAll`
[Section 8 verbatim](/go/docs/queries/sections/8-unions.md)

### 9. Raw expressions (1.5 KB)
SelectRaw(), WhereRaw(), HavingRaw(), OrderByRaw() embed SQL expressions; db.Raw() wraps expressions as values; db.In() binds lists with ? placeholders.
Mentions: `raw expressions`, `raw`, `database expressions`, `orderbyraw`, `whereraw`, `selectraw`, `raw methods`, `sql`, `arithmetic`, `expression`, `position`, `binding`, `query builder`, `query`, `user input`, `input`
Symbols: `SelectRaw(sql, args...)`, `WhereRaw(sql, args...)`, `OrWhereRaw(sql, args...)`, `HavingRaw(sql, args...)`, `OrderByRaw(sql, args...)`
[Section 9 verbatim](/go/docs/queries/sections/9-raw-expressions.md)

### 10. Inserts (3.9 KB)
Insert() adds rows with db.Values; Upsert() updates existing rows or inserts new ones by unique columns; UpsertSet() computes updates with db.Excluded() for incoming values.
Subheadings: Upserts
Mentions: `inserts`, `email`, `insertgetid`, `insertorignore`, `insertusing`, `upsertset`, `insert`, `upsert`, `rows`, `redirect`, `auto-increment`, `results`, `unique index`, `upserts`, `columns`, `row`
Symbols: `created_at`, `InsertGetID`, `InsertOrIgnore`, `InsertUsing`, `UpsertSet`
[Section 10 verbatim](/go/docs/queries/sections/10-inserts.md)

### 11. Updates (1.9 KB)
Update() modifies matching rows with db.Values; Increment() and Decrement() change numeric columns; UpdateOrInsert() updates existing or inserts new rows; -> syntax updates JSON fields.
Mentions: `updateorinsert`, `decrement`, `whereeq`, `email`, `ctx`, `upsert`, `upserts`, `where in`, `matching`, `go`, `atomic`, `row`, `rows`, `clauses`, `query builder`, `concurrent requests`
Symbols: `UpdateOrInsert`
[Section 11 verbatim](/go/docs/queries/sections/11-updates.md)

### 12. Deletes (0.5 KB)
Delete() removes matching rows and returns count; Truncate() empties a table and resets auto-increment counter but fails on referenced foreign keys.
Mentions: `auto-increment`, `delete`, `table`, `rows`, `ctx`, `foreign key`, `constraints`, `row`, `sessions`, `matching`, `fails`, `postgres`, `mysql`, `go`, `query`
[Section 12 verbatim](/go/docs/queries/sections/12-deletes.md)

### 13. Connections and transactions (3.3 KB)
db.Connection() selects named connections; db.Transaction() runs queries atomically; LockForUpdate() and SharedLock() prevent concurrent updates; SkipLocked() and NoWait() handle lock contention.
Subheadings: Pessimistic locking
Mentions: `transactions`, `database connections`, `lockforupdate`, `skiplocked`, `pessimistic locking`, `whereeq`, `locking`, `decrement`, `sharedlock`, `nowait`, `ctx`, `return err`, `accounts`, `locks`, `write connections`, `deadlocks`
Symbols: `LockForUpdate`, `SharedLock`, `db.TransactionWithAttempts`, `SkipLocked`, `NoWait`, `db.FailureOf`, `db.LockTimeout`
[Section 13 verbatim](/go/docs/queries/sections/13-connections-and-transactions.md)

### 14. Debugging (0.5 KB)
ToSQL() inspects query SQL and bound args without executing; LOG_LEVEL=debug logs all queries; query listeners report slow queries or custom metrics.
Mentions: `debugging`, `tosql`, `sql`, `log level`, `slow queries`, `application runs`, `query`, `listener`, `inspect`, `logging`, `ctx`, `queries`, `postgres`, `go`, `runs`, `database`
Symbols: `ToSQL`, `LOG_LEVEL`
[Section 14 verbatim](/go/docs/queries/sections/14-debugging.md)
