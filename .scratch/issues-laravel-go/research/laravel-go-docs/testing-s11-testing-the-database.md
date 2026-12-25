# Testing — Testing the database

> Section 11 of 16 · [← Back to outline](/go/docs/testing.md) · [← 10. Testing errors](/go/docs/testing/sections/10-testing-errors.md) · [12. Fakes →](/go/docs/testing/sections/12-fakes.md) · [Full unsplit document](/go/docs/testing/full.md)

<a name="testing-the-database"></a>
## Testing the database

A test that signs a user up or places an order needs a database with your tables in it, and with no rows left over from the tests before it. Laravel gives each test a database that your migrations built, and rolls back what the test wrote when the test ends.

<a name="refreshing-the-database"></a>
### Refreshing the database

Your application's `tests.New` passes `laraveltest.RefreshDatabase` to `laraveltest.New`, so every test it builds has a database:

```go
package feature_test

import (
	"net/url"
	"testing"

	"go.laravel.com/db"

	"app/tests"
)

func TestPublishingAPostSavesIt(t *testing.T) {
	client := tests.New(t)

	client.Post("/posts", url.Values{"title": {"Hello"}}).AssertRedirect("/posts")

	client.AssertDatabaseHas("posts", db.Values{"title": "Hello"})
}
```

Tests don't run against the database that `DATABASE_URL` names, because they would change your development data. Instead, each test package borrows a numbered copy of a test database beside it, which no other running package uses, so `go test ./...` can run your packages at once. For example, when `DATABASE_URL` is `postgres://postgres@127.0.0.1/laravel`, tests use `laravel_test_1`, `laravel_test_2`, and so on. `RefreshDatabase` uses `DATABASE_URL` from your `.env` or `.env.testing` file, your shell's environment, or `laraveltest.Env`. It creates the copies on PostgreSQL and MySQL, so the database user needs permission to create databases. On SQLite, each client gets a new database in memory instead.

The copies stay between test runs, so your tests don't wait for the migrations every time. When your application's code or the package's tests change, including a migration, Laravel rebuilds the package's copy from all of your [migrations](/go/docs/migrations). If you've [squashed your migrations](/go/docs/migrations#squashing-migrations) into a schema file, Laravel loads that file first and then runs only the migrations you've added since, which builds a test database much faster when you have hundreds of migrations. Changing the schema file rebuilds the copy too.

If your application has no database, remove `laraveltest.RefreshDatabase` from `tests/tests.go`, and your tests won't need a database server.

Each client runs in a transaction that's never committed, so its changes disappear when the test ends. The client's requests, its factories, and the code you call with [`client.Context()`](#calling-your-code-directly) all use that transaction, and your application's own transactions run as savepoints inside it. Keep these differences in mind:

- Auto-increment IDs keep counting from one test to the next, because a rollback doesn't reset them. Assert the IDs that your application returns, not fixed ones like `1`.
- Create tables in migrations, not in tests. On MySQL, a statement like `CREATE TABLE` commits the transaction.
- Rows that a test writes aren't visible to other connections (for example, a queue worker you started yourself).

To give a test the rows it needs, create them with the client's `Create` and a [model factory](/go/docs/factories), like in [Acting as a user](#acting-as-a-user). `Create` inserts the model through the client's transaction and fails the test when the insert fails.

<a name="seeding-the-database"></a>
### Seeding the database

If a test only needs one or two records, prefer [model factories](/go/docs/factories) over a seeder, so each test shows the data it relies on:

```go
user := client.Create(factories.User)

posts := client.CreateMany(3, factories.Post.For(user))
```

When a test needs a larger set of rows, call the client's `Seed` with the name of one of your [seeders](/go/docs/seeding). It runs in the client's transaction, so its rows disappear when the test ends. With no names, it runs every seeder, as `db:seed` does:

```go
func TestTheArchiveListsEveryPost(t *testing.T) {
	client := tests.New(t)

	client.Seed("posts").Get("/archive").AssertOK().AssertSee("Archive")
}
```

When most of your tests need the same rows (like your roles), seed each copy of the test database once instead. Add `laraveltest.SeedOnce` beside `RefreshDatabase` in `tests/tests.go`:

```go
func New(t testing.TB, with ...laraveltest.Option) *laraveltest.Client {
	with = append([]laraveltest.Option{
		laraveltest.RefreshDatabase,
		laraveltest.SeedOnce("roles"),
	}, with...)

	return laraveltest.New(t, bootstrap.Options(), with...)
}
```

The seeders run right after the migrations rebuild a copy, and their rows are committed. Each test rolls back only its own changes, so every test starts with the seeded rows, including tests that count or list rows. Like the migrations, the seeders run again when your code or tests change, and they run without the test's fakes.

The tests of a package share one copy, so every test of a package needs the same `SeedOnce`, which is why `tests.New` is the place for it. A test that passes other seeders fails and says which seeders the copy has.

Both `Seed` and `SeedOnce` need `RefreshDatabase`, so a test can't write seed data to your development database.

<a name="database-assertions"></a>
### Database assertions

To check what your application wrote, use `AssertDatabaseHas` and the other database assertions on the client. Each one reads the table through the client's transaction:

```go
func TestCancellingAnImportFailsIt(t *testing.T) {
	client := tests.New(t)

	client.Post("/imports/7/cancel", nil).AssertRedirect("/imports")

	client.AssertDatabaseHas("imports", db.Values{"id": 7, "status": "failed"})
	client.AssertDatabaseMissing("imports", db.Values{"id": 7, "failed_at": nil})
	client.AssertDatabaseEmpty("import_chunks")
}
```

| Assertion | Asserts |
| --- | --- |
| `AssertDatabaseHas(table, values)` | That a row has all the given column values |
| `AssertDatabaseMissing(table, values)` | That no row has all the given column values |
| `AssertDatabaseCount(table, count)` | That the table has exactly `count` rows |
| `AssertDatabaseEmpty(table)` | That the table has no rows |
| `AssertModelExists(&model)` | That the model's row exists, found by its ID |
| `AssertModelMissing(&model)` | That the model's row doesn't exist |

A `nil` value matches NULL. When `AssertDatabaseHas` fails, it shows the table's first rows, so you can see what your application wrote instead.

The assertions read your default database. If your application writes to a [named connection](/go/docs/database#using-more-than-one-database) (for example, audit rows in a `reporting` database), call `OnConnection` with the connection's name first:

```go
client.OnConnection("reporting").AssertDatabaseCount("audits", 1)
```

To check a date or a computed value, use `client.Find` to load the model by its primary key. If you already have the model, `client.Refresh` reloads it in place after a request. Both fail the test if the lookup fails:

```go
imported := client.Find[models.Import](importID)
client.Post(client.Route("imports.cancel", &imported), nil).AssertRedirect("/imports")
client.Refresh(&imported)

if imported.FailedAt == nil {
	t.Error("the import has no failed_at time")
}
```

When a request deletes a model, check that the row is gone with `client.AssertModelMissing(&post)` instead of reloading it.
