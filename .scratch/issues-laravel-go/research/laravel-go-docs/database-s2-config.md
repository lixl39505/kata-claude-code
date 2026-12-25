# Database — Configuration

> Section 2 of 10 · [← Back to outline](/go/docs/database.md) · [← 1. Introduction](/go/docs/database/sections/1-introduction.md) · [3. Running queries →](/go/docs/database/sections/3-running-queries.md) · [Full unsplit document](/go/docs/database/full.md)

<a name="configuration"></a>
## Configuration

Laravel reads your database settings from your `.env` file. Set the database's connection string in `DATABASE_URL`. New applications point it at PostgreSQL:

```ini
DATABASE_URL=postgres://postgres@127.0.0.1/laravel
```

Laravel selects the driver from the URL scheme: `postgres://`, `mysql://`, `mariadb://`, or `sqlite:`. Although MySQL and MariaDB share a driver, their SQL differs in places, so use `mariadb://` for a MariaDB server so the query builder writes SQL that MariaDB accepts.

<a name="drivers"></a>
### Drivers

Each database driver is a package of its own, so your program compiles only the drivers it uses. List them in the `Drivers` field of your application's options in `bootstrap/app.go`. New applications list the PostgreSQL driver:

```go
// bootstrap/app.go
package bootstrap

import (
	laravel "go.laravel.com"
	"go.laravel.com/db"
	"go.laravel.com/db/postgres"
)

func Options() laravel.Options {
	return laravel.Options{
		// ...
		Drivers: []db.Driver{postgres.Driver},
	}
}
```

| Package | Driver | Databases |
| --- | --- | --- |
| `db/postgres` | `postgres.Driver` | PostgreSQL |
| `db/mysql` | `mysql.Driver` | MySQL and MariaDB |
| `db/sqlite` | `sqlite.Driver` | SQLite |

If `DATABASE_URL` uses a scheme that no driver in the list handles, your application stops when it starts, and the error names the driver to add.

<a name="sqlite"></a>
### SQLite

SQLite keeps the entire database in a single file with no separate server to run, making it convenient for local development and small applications. Its driver is written in Go, so it needs no C compiler. To use it instead of PostgreSQL, list `sqlite.Driver` in place of `postgres.Driver` in `bootstrap/app.go`, then point `DATABASE_URL` at the file:

```ini
DATABASE_URL=sqlite:storage/database.sqlite
```

The path is relative to your application's [base path](/go/docs/configuration#the-base-path), and a URL like `sqlite:///var/data/app.sqlite` holds an absolute path. Laravel creates the file on first use, provided its directory already exists, and turns on foreign key constraints so SQLite enforces them as the other databases do.

<a name="defining-more-connections"></a>
### Defining more connections

When your application talks to more than one database, such as a separate reporting database, add named connections to `cfg.Database.Connections` in your options' [`configure` function](/go/docs/configuration#changing-laravels-configuration), which Laravel runs for your application and its tests. Read each connection's URL from a variable of your choosing:

```go
// bootstrap/app.go
package bootstrap

import "go.laravel.com/config"

func configure(cfg *config.Config, env *config.Env) {
	cfg.Database.Connections = map[string]config.Connection{
		"reporting": {
			URL:            env.String("REPORTING_DATABASE_URL"),
			MaxConnections: 20,
		},
	}
}
```

A named connection uses the drivers in `Options.Drivers`, so list the driver for each URL's scheme. If a connection's URL is empty (for example, when the variable isn't set on your machine), each query on the connection fails with an error that says so.

Once your application defines named connections, `DB_CONNECTION` may make one of them the default database in place of `DATABASE_URL` to switch between a local SQLite file and PostgreSQL:

```ini
DB_CONNECTION=sqlite
```

By default, each connection keeps a pool of up to 10 open connections. Under heavy concurrency, you may raise the default connection's pool size with `DB_MAX_CONNECTIONS`, keeping the combined total across every copy of your application below your database server's connection limit:

```ini
DB_MAX_CONNECTIONS=25
```

For named connections, set the `MaxConnections` field of `config.Connection`, as `reporting` does above. Laravel opens connections lazily on the first query, so an unreachable database does not prevent your application from starting.

If every new pooled connection needs session settings (like a PostgreSQL `search_path` or a SQLite `PRAGMA`), list those statements in `Init` on `cfg.Database.Init` or a named `config.Connection`:

```go
func configure(cfg *config.Config, env *config.Env) {
	cfg.Database.Init = []string{"set search_path to app, public"}
}
```

To run a query on a named connection, see [Using more than one database](#using-more-than-one-database).

> [!NOTE]
> Tests ignore `DB_CONNECTION`, because [`RefreshDatabase`](#testing) names its test database after `DATABASE_URL`. To run your tests on another database, set `DATABASE_URL` for that run (for example, `DATABASE_URL=mysql://root@127.0.0.1/laravel go test ./...`).

<a name="time-precision"></a>
### Time precision

By default, each database connection stores times with microsecond precision (6 fractional digits of seconds), matching the maximum precision supported by PostgreSQL and MySQL. Before a query writes a `time.Time`, Laravel truncates it to the connection's precision rather than letting the database round it, and the [schema builder's](/go/docs/schema#column-types) time columns use the same precision by default. That way, a row written at `date.Now(ctx)` is never rounded forward into the future, so a query for records up to now always finds it.

To store whole seconds instead, or any precision from `0` to `6` digits, set `DB_TIME_PRECISION` in your `.env` file:

```ini
DB_TIME_PRECISION=0
```

For named connections, set the `TimePrecision` field of `config.Connection` in your `configure` function, from `time.Microsecond` to `time.Second`:

```go
cfg.Database.Connections = map[string]config.Connection{
	"legacy": {
		URL:           env.String("LEGACY_DATABASE_URL"),
		TimePrecision: time.Second,
	},
}
```

When customizing a column with `.Precision(n)` in a migration, give it at least the connection's precision. A column with less precision than its connection causes the database to round incoming values instead of truncating them, while a column with higher precision still only receives values truncated to the connection's precision.

> [!NOTE]
> If you change `DB_TIME_PRECISION` in an application that has already run migrations, write a new migration to update your existing time columns with `.Precision(n).Change()`.

<a name="driver-options"></a>
### Driver options

Your database host may require TLS, or you may want a shorter connection timeout than the default. Put settings like these in the URL's query string, using the parameter names your driver reads:

```ini
# PostgreSQL
DATABASE_URL=postgres://app:secret@db.internal/app?sslmode=require

# MySQL and MariaDB
DATABASE_URL=mysql://app:secret@db.internal/app?tls=true
```

PostgreSQL takes the same parameters as its `psql` tool, such as `sslmode` and `connect_timeout`. MySQL and MariaDB take the [options of Go's MySQL driver](https://github.com/go-sql-driver/mysql#parameters), including `tls` and `timeout`. If your password contains characters like `@`, `/`, or `:`, percent-encode it in the URL, so `p@ss` becomes `p%40ss`.

<a name="short-lived-passwords"></a>
### Short-lived passwords

Some databases log in with a password that expires, such as an [IAM authentication token](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.IAMDBAuth.html) for Amazon RDS or Aurora, which is valid for 15 minutes, or a password that a secrets manager rotates. Instead of putting the password in `DATABASE_URL`, set `Password` on `cfg.Database` or a named `config.Connection` in your `configure` function. The pool calls it each time it opens a new physical connection, with the caller's context and the host, port, and user that connection logs in to:

```go
// bootstrap/app.go
package bootstrap

import (
	"context"

	"go.laravel.com/config"
)

func configure(cfg *config.Config, env *config.Env) {
	cfg.Database.Password = func(
		ctx context.Context,
		req config.PasswordRequest,
	) (string, error) {
		// Retrieve the password from AWS RDS IAM auth, a secrets manager, etc...
		return fetchPassword(ctx, req.Host, req.Port, req.Username)
	}
}
```

The callback only runs when a connection opens, so a connection that has logged in keeps working after its password expires. It receives the caller's context, so cancellation and deadlines stop a stalled provider, and any error it returns fails the query with `db.ErrPassword` wrapping your error. Each writer and read replica host receives its own `config.PasswordRequest`, so a token signed for one host is never reused for another. Schema dumps and loads pass the callback's password to `pg_dump`, `psql`, `mysqldump`, and `mysql` as well. SQLite connections don't log in with a password and reject a `Password` callback.

For RDS and Aurora IAM authentication, sign tokens inside the callback (for example with the AWS SDK's `auth.BuildAuthToken`), leave the password out of `DATABASE_URL`, and require TLS:

```ini
DATABASE_URL=postgres://app@my-db.abc123.us-east-1.rds.amazonaws.com/app?sslmode=verify-full&sslrootcert=/etc/ssl/rds-global-bundle.pem
```

For MySQL or Aurora MySQL IAM authentication, include `allowCleartextPasswords=true` alongside mandatory TLS (such as `tls=true` or a registered TLS config carrying the RDS CA bundle):

```ini
DATABASE_URL=mysql://app@my-db.abc123.us-east-1.rds.amazonaws.com/app?tls=true&allowCleartextPasswords=true
```
