# Testing — Writing tests

> Section 2 of 16 · [← Back to outline](/go/docs/testing.md) · [← 1. Introduction](/go/docs/testing/sections/1-introduction.md) · [3. Configuring your tests →](/go/docs/testing/sections/3-configuring-your-tests.md) · [Full unsplit document](/go/docs/testing/full.md)

<a name="writing-tests"></a>
## Writing tests

Laravel tests are ordinary Go tests, so you run them with the tools you already use. A test is a function whose name starts with `Test`, in a file whose name ends in `_test.go`.

Your application's tests live in the `tests/feature` directory, in the `feature_test` package. New applications start with `tests/feature/welcome_test.go`, which checks the welcome page. Add a file beside it for each part of your application (like `posts_test.go` for your posts). Each test builds your application with `tests.New`, which `tests/tests.go` defines:

```go
package tests

import (
	"testing"

	"go.laravel.com/laraveltest"

	"app/bootstrap"
)

func New(t testing.TB, with ...laraveltest.Option) *laraveltest.Client {
	with = append([]laraveltest.Option{
		laraveltest.Env(map[string]string{
			"APP_ENV":              "testing",
			"APP_DEBUG":            "true",
			"BCRYPT_ROUNDS":        "4",
			"BROADCAST_CONNECTION": "discard",
			"CACHE_STORE":          "memory",
			"FEATURE_STORE":        "memory",
			"INERTIA_SSR":          "false",
			"MAIL_MAILER":          "log",
			"OTEL_SDK_DISABLED":    "true",
			"QUEUE_CONNECTION":     "sync",
			"SESSION_DRIVER":       "memory",
			"SMS_SENDER":           "log",
			"WORKFLOW_STORE":       "memory",
		}),
		laraveltest.RefreshDatabase,
	}, with...)

	return laraveltest.New(t, bootstrap.Options(), with...)
}
```

`laraveltest.New` builds the application as `main.go` does, from [`bootstrap.Options`](/go/docs/structure#configuring-your-application), including your [services](/go/docs/services). Each option in `with` changes the application for one test (for example, [`laraveltest.FakeDisk("public")`](/go/docs/filesystem#testing)). Your application's `tests.New` adds [`RefreshDatabase`](#refreshing-the-database), so every test gets a database of its own. Keep what every test needs in `tests.New`, so each test only names what it changes. Tests of your jobs, listeners, and commands use `tests.New` too, so they belong in `tests/feature` as well.

Code that only computes a value, such as a function that prices an order, doesn't need the application. Test it with a plain Go test beside the code, in the same package:

```go
package orders

import "testing"

func TestShippingIsFreeOverFiftyDollars(t *testing.T) {
	if got := Shipping(Order{Subtotal: 6000}); got != 0 {
		t.Errorf("shipping was %d, want 0", got)
	}
}
```

When an assertion fails, it reports the failure on the test, with what it expected and the response it got, and the test carries on. Each assertion returns the response, so you may chain them:

```go
client.Get("/").AssertOK().AssertSee("Laravel").AssertHeader("Content-Type", "text/html; charset=utf-8")
```

Each call to `tests.New` builds a new application that has its own services, clock, sessions, and configuration, so one test can't change what another sees, and tests may run in parallel with `t.Parallel()`.

<a name="running-tests"></a>
### Running tests

Run your tests with Go's test runner. To run only some of them, name the package and pass a pattern that matches part of their names:

```shell
go test ./...

go test ./tests/feature -run Invitations
```

The application under test logs to the test, so a failing test shows each request it sent and each error the application reported. Pass `-v` to see the log of passing tests too. On your CI server, add `-race` to run your tests with Go's race detector, which finds handlers that share data without a lock.
