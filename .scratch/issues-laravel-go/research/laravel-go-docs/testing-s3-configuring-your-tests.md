# Testing — Configuring your tests

> Section 3 of 16 · [← Back to outline](/go/docs/testing.md) · [← 2. Writing tests](/go/docs/testing/sections/2-writing-tests.md) · [4. Making requests →](/go/docs/testing/sections/4-making-requests.md) · [Full unsplit document](/go/docs/testing/full.md)

<a name="configuring-your-tests"></a>
## Configuring your tests

`laraveltest.New` reads your `.env` file (with variables set in your shell taking precedence), sets `APP_ENV` to `testing`, and applies the overrides passed with `laraveltest.Env` in `tests/tests.go`. Any variable in `.env` that `tests/tests.go` doesn't override, including `DATABASE_URL` or your application's own API keys, takes effect as usual.

If a variable in `.env` is missing or empty (for example, `APP_KEY` in CI without a `.env` file), `laraveltest.New` fills in a fresh `APP_KEY` and the same fast, in-memory fallbacks that `tests/tests.go` sets so your tests still run.

To change a variable for every test, add or edit an entry in `laraveltest.Env` inside `tests/tests.go`. To let a `.env` value take effect instead of an override in `tests/tests.go` (for example, testing against a Redis cache configured in `.env`), remove that entry from `tests/tests.go`.

You may also create a `.env.testing` file in your project root. When `.env.testing` exists, `laraveltest.New` reads it instead of `.env`, and the overrides in `tests/tests.go` still apply on top of it.

To override a variable for one test, pass `laraveltest.Env` to `tests.New`. Later `laraveltest.Env` options layer on top of earlier ones, and they configure both Laravel's settings and the settings your [services](/go/docs/services) and [packages](/go/docs/packages#testing-packages) read. For example, this test checks a page with debug mode off, as production runs:

```go
func TestErrorsHideTheirDetailsInProduction(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{
		"APP_DEBUG": "false",
	}))

	client.Get("/reports/broken").AssertStatus(500).AssertDontSee("connection refused")
}
```

The same option sets variables your own services read from `env` in `services.New`:

```go
func TestPricesAreShownInEuros(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{
		"BILLING_CURRENCY": "eur",
	}))

	client.Get("/pricing").AssertSee("€")
}
```

Pass an empty string (`"STRIPE_KEY": ""`) to clear a variable inherited from `.env` for a single test.
