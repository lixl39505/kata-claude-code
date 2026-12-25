# Database — Testing

> Section 10 of 10 · [← Back to outline](/go/docs/database.md) · [← 9. Using database/sql directly](/go/docs/database/sections/9-using-databasesql-directly.md) · [Full unsplit document](/go/docs/database/full.md)

<a name="testing"></a>
## Testing

Tests that touch the database need tables to query and a clean slate each time. New applications pass [`laraveltest.RefreshDatabase`](/go/docs/testing#refreshing-the-database) in `tests/tests.go`, so each test gets a database beside yours (like `laravel_test_1`), built by your [migrations](/go/docs/migrations), and runs in a transaction that rolls back when the test ends. The test's requests and the code you call with `client.Context()` run in that transaction. For a complete overview of database assertions, seeding, and refreshing the database in tests, check out the testing guide's section on [testing the database](/go/docs/testing#testing-the-database).
