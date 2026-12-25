# Database: Models

- [Introduction](/go/docs/models/sections/1-introduction.md)
- [Declaring models](/go/docs/models/sections/2-declaring-models.md)
    - [Table and column names](/go/docs/models/sections/2-declaring-models.md)
    - [Primary keys](/go/docs/models/sections/2-declaring-models.md)
    - [Defining fields](/go/docs/models/sections/2-declaring-models.md)
    - [Database defaults](/go/docs/models/sections/2-declaring-models.md)
    - [Timestamps](/go/docs/models/sections/2-declaring-models.md)
    - [Enum columns](/go/docs/models/sections/2-declaring-models.md)
    - [JSON columns](/go/docs/models/sections/2-declaring-models.md)
    - [Values over several columns](/go/docs/models/sections/2-declaring-models.md)
- [Retrieving models](/go/docs/models/sections/3-retrieving-models.md)
    - [Filtering models](/go/docs/models/sections/3-retrieving-models.md)
    - [Aggregates](/go/docs/models/sections/3-retrieving-models.md)
    - [Comparing with subqueries](/go/docs/models/sections/3-retrieving-models.md)
    - [Paginating results](/go/docs/models/sections/3-retrieving-models.md)
    - [Scopes](/go/docs/models/sections/3-retrieving-models.md)
    - [Chunking and streaming](/go/docs/models/sections/3-retrieving-models.md)
    - [Ordering results](/go/docs/models/sections/3-retrieving-models.md)
    - [Comparing models](/go/docs/models/sections/3-retrieving-models.md)
- [Finding a model from a route](/go/docs/models/sections/4-finding-a-model-from-a-route.md)
    - [Customizing the key](/go/docs/models/sections/4-finding-a-model-from-a-route.md)
    - [Nested models](/go/docs/models/sections/4-finding-a-model-from-a-route.md)
- [Creating models](/go/docs/models/sections/5-creating-models.md)
    - [Taking values from a form](/go/docs/models/sections/5-creating-models.md)
    - [Creating many models](/go/docs/models/sections/5-creating-models.md)
    - [Finding or creating models](/go/docs/models/sections/5-creating-models.md)
    - [Upserts](/go/docs/models/sections/5-creating-models.md)
    - [Replicating models](/go/docs/models/sections/5-creating-models.md)
- [Updating models](/go/docs/models/sections/6-updating-models.md)
    - [Updating only the fields a request sends](/go/docs/models/sections/6-updating-models.md)
    - [Saving every column](/go/docs/models/sections/6-updating-models.md)
    - [Incrementing a column](/go/docs/models/sections/6-updating-models.md)
    - [Updating many rows](/go/docs/models/sections/6-updating-models.md)
    - [Reloading from the database](/go/docs/models/sections/6-updating-models.md)
- [Deleting models](/go/docs/models/sections/7-deleting-models.md)
- [Models in transactions](/go/docs/models/sections/8-models-in-transactions.md)
- [Serializing models](/go/docs/models/sections/9-serializing-models.md)
- [Hooks](/go/docs/models/sections/10-hooks.md)
- [Events](/go/docs/models/sections/11-events.md)
    - [Muting events](/go/docs/models/sections/11-events.md)
    - [Which writes run hooks and events](/go/docs/models/sections/11-events.md)
- [Testing](/go/docs/models/sections/12-testing.md)

## Sections (52.2 KB full document)

This document is split into addressable verbatim sections (< 35 KB each). The complete unsplit document is available at [full document (52.2 KB)](/go/docs/models/full.md).

### 1. Introduction (2.5 KB)
Laravel includes a built-in Go ORM using structs to represent database rows, allowing queries and mutations without SQL boilerplate.
Mentions: `go struct`, `belongsto`, `time.time`, `database table`, `created at`, `json`, `model`, `go`, `database`, `row`, `columns`, `table`, `models`, `db`, `a record`, `orm`
Symbols: `NULL`
[Section 1 verbatim](/go/docs/models/sections/1-introduction.md)

### 2. Declaring models (10.9 KB)
Declare model structs with an ID field, embed model.Model, use snake_case conventions, and override table/column names when needed.
Subheadings: Table and column names · Primary keys · Defining fields · Database defaults · Timestamps · Enum columns · JSON columns · Values over several columns
Mentions: `models`, `email`, `updatedat`, `created at`, `enum columns`, `preferences`, `json columns`, `date.date`, `column names`, `refund`, `time.time`, `whereeq`, `columns`, `auto-incrementing`, `db`, `primary keys`
Symbols: `BlogPost`, `blog_posts`, `TableName() string`, `UserID`, `user_id`, `PublishedAt`, `published_at`, `GitHubToken`, `git_hub_token`, `table.ID()`
[Section 2 verbatim](/go/docs/models/sections/2-declaring-models.md)

### 3. Retrieving models (13.5 KB)
Retrieve records using model.Query with Get, Find by primary key, or chain query builder clauses for filtering and ordering.
Subheadings: Filtering models · Aggregates · Comparing with subqueries · Paginating results · Scopes · Chunking and streaming · Ordering results · Comparing models
Mentions: `model`, `models`, `retrieving`, `max`, `wherege`, `results`, `wheregt`, `sum`, `findmany`, `sole`, `pluck`, `wherene`, `wherelt`, `wherele`, `or where eq`, `where group`
Symbols: `*db.NotFoundError`, `model.FromRoute`, `db.IsNotFound(err)`, `sql.ErrNoRows`, `FindMany`, `*db.MultipleRowsError`, `WithCount`, `WhereEq`, `WhereNe`, `WhereLt`
[Section 3 verbatim](/go/docs/models/sections/3-retrieving-models.md)

### 4. Finding a model from a route (3.0 KB)
Use model.FromRoute to load models from route parameters by convention or explicit name, supporting nested routes and custom keys.
Subheadings: Customizing the key · Nested models
Mentions: `model`, `route`, `finding`, `routekeyname`, `fromroute`, `blogpost`, `nested routes`, `parameter`, `slug`, `go`, `web.fail`, `members`, `snake case`, `belongs to many`, `func`, `url generation`
Symbols: `model.FromRoute`, `BlogPost`, `{blog_post}`, `FromRoute`, `post.UserID`, `RouteKeyName`, `model.FromRouteBy`, `belongs_to_many`
[Section 4 verbatim](/go/docs/models/sections/4-finding-a-model-from-a-route.md)

### 5. Creating models (5.5 KB)
Use model.Create to insert rows, populating generated IDs, timestamps, and database defaults automatically.
Subheadings: Taking values from a form · Creating many models · Finding or creating models · Upserts · Replicating models
Mentions: `creating models`, `models`, `email`, `storepost`, `insert statements`, `creating related models`, `importproducts`, `unique index`, `upserts`, `upsert`, `hooks`, `columns`, `row`, `insertmany`, `billing address`, `web.fail`
Symbols: `db.IsUniqueViolation(err)`, `is_admin`, `model.CreateMany`, `model.InsertMany`, `INSERT`, `model.FirstOrCreate`, `model.UpdateOrCreate`, `updated_at`, `NULL`
[Section 5 verbatim](/go/docs/models/sections/5-creating-models.md)

### 6. Updating models (5.2 KB)
Use model.Update to write specific columns with updated_at, skip unchanged queries, or use query updates for bulk operations.
Subheadings: Updating only the fields a request sends · Saving every column · Incrementing a column · Updating many rows · Reloading from the database
Mentions: `models`, `edit profile`, `hydrating models`, `optional fields`, `refresh`, `update statement`, `hooks`, `web.fail`, `updatepost`, `rows`, `date.now`, `reloading`, `row`, `database expressions`, `sql`, `decrement`
Symbols: `updated_at`, `*db.NotFoundError`, `PATCH`, `model.UpdateJoinRow`, `model.AttachWith`, `model.SyncWith`, `UPDATE`, `OrderBy`
[Section 6 verbatim](/go/docs/models/sections/6-updating-models.md)

### 7. Deleting models (1.0 KB)
Delete single models with model.Delete, multiple models with model.Destroy, or bulk-delete matching rows directly in SQL.
Mentions: `deleting`, `models`, `deleted`, `hooks`, `delete`, `rows`, `primary keys`, `web.fail`, `matching`, `go`, `query`, `model`, `events`, `sql`, `row`, `transaction`
Symbols: `*db.NotFoundError`
[Section 7 verbatim](/go/docs/models/sections/7-deleting-models.md)

### 8. Models in transactions (0.8 KB)
Pass db.Transaction callbacks a ctx and use it in model calls to ensure all writes commit or roll back together.
Mentions: `transactions`, `models`, `postid`, `ctx`, `roll`, `rollback`, `web.fail`, `func`, `return err`, `model`, `error`, `transaction`, `callback`, `writes`, `database connections`, `connection`
[Section 8 verbatim](/go/docs/models/sections/8-models-in-transactions.md)

### 9. Serializing models (1.4 KB)
Models serialize to JSON using standard json tags; hide sensitive fields with json:"-" and use response structs for custom shapes.
Mentions: `serializing`, `models`, `email`, `publicprofile`, `created at`, `encrypted secrets`, `from json`, `crypt.encrypted`, `json`, `remember token`, `string`, `hashes`, `time.time`, `password`, `go`, `responses`
[Section 9 verbatim](/go/docs/models/sections/9-serializing-models.md)

### 10. Hooks (2.3 KB)
Implement Creating, Updating, and Deleting pointer-receiver methods on models to validate invariants or mutate pending values before writes.
Mentions: `hooks`, `ctx`, `slug`, `created at`, `time.time`, `func`, `json`, `error`, `model`, `deleting`, `string`, `transaction`, `writes`, `roll`, `preventing`, `database queries`
Symbols: `ErrLocked`, `errors.Is(err, models.ErrLocked)`, `StatusCode() int`
[Section 10 verbatim](/go/docs/models/sections/10-hooks.md)

### 11. Events (3.0 KB)
Listen for model.Created, model.Updated, and model.Deleted events dispatched after writes, with listeners waiting until transactions commit.
Subheadings: Muting events · Which writes run hooks and events
Mentions: `events`, `email`, `sendwelcomeemail`, `hydrating models`, `updated`, `package seeders`, `ctx`, `listener`, `hooks`, `writes`, `muting events`, `transaction`, `deleted`, `register`, `listeners`, `model`
Symbols: `laravel.ListenAtDispatch`, `model.InsertMany`, `model.CreateMany`, `model.CreateRelated`, `model.CreateManyRelated`, `model.FirstOrCreate`, `model.UpdateOrCreate`
[Section 11 verbatim](/go/docs/models/sections/11-events.md)

### 12. Testing (1.1 KB)
Seed test records with factories, verify database state with assertions, and use tests.New to automatically refresh the database.
Mentions: `testing`, `go test`, `database assertions`, `auto-increment`, `factories`, `database`, `sequences`, `incrementing`, `seeding`, `events`, `str starts`, `starts with`, `numbers`, `helper`, `verify`, `func`
[Section 12 verbatim](/go/docs/models/sections/12-testing.md)
