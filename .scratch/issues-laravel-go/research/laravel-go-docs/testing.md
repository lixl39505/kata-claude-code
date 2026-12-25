# Testing

- [Introduction](/go/docs/testing/sections/1-introduction.md)
- [Writing tests](/go/docs/testing/sections/2-writing-tests.md)
    - [Running tests](/go/docs/testing/sections/2-writing-tests.md)
- [Configuring your tests](/go/docs/testing/sections/3-configuring-your-tests.md)
- [Making requests](/go/docs/testing/sections/4-making-requests.md)
    - [Named routes](/go/docs/testing/sections/4-making-requests.md)
    - [Customizing request headers](/go/docs/testing/sections/4-making-requests.md)
    - [Sending input](/go/docs/testing/sections/4-making-requests.md)
    - [Uploading files](/go/docs/testing/sections/4-making-requests.md)
    - [Cookies and sessions](/go/docs/testing/sections/4-making-requests.md)
    - [Acting as a user](/go/docs/testing/sections/4-making-requests.md)
    - [Following redirects](/go/docs/testing/sections/4-making-requests.md)
    - [Redirecting back](/go/docs/testing/sections/4-making-requests.md)
- [Available assertions](/go/docs/testing/sections/5-available-assertions.md)
    - [Status assertions](/go/docs/testing/sections/5-available-assertions.md)
    - [Redirect assertions](/go/docs/testing/sections/5-available-assertions.md)
    - [Header and download assertions](/go/docs/testing/sections/5-available-assertions.md)
    - [Content assertions](/go/docs/testing/sections/5-available-assertions.md)
    - [Validation assertions](/go/docs/testing/sections/5-available-assertions.md)
    - [Inspecting responses directly](/go/docs/testing/sections/5-available-assertions.md)
- [Testing JSON APIs](/go/docs/testing/sections/6-testing-json-apis.md)
    - [Fluent JSON assertions](/go/docs/testing/sections/6-testing-json-apis.md)
- [Testing Inertia pages](/go/docs/testing/sections/7-testing-inertia-pages.md)
- [Testing views](/go/docs/testing/sections/8-testing-views.md)
- [Testing head metadata](/go/docs/testing/sections/9-testing-head-metadata.md)
- [Testing errors](/go/docs/testing/sections/10-testing-errors.md)
- [Testing the database](/go/docs/testing/sections/11-testing-the-database.md)
    - [Refreshing the database](/go/docs/testing/sections/11-testing-the-database.md)
    - [Seeding the database](/go/docs/testing/sections/11-testing-the-database.md)
    - [Database assertions](/go/docs/testing/sections/11-testing-the-database.md)
- [Fakes](/go/docs/testing/sections/12-fakes.md)
- [Replacing dependencies](/go/docs/testing/sections/13-replacing-dependencies.md)
- [Time travel](/go/docs/testing/sections/14-time-travel.md)
- [Calling your code directly](/go/docs/testing/sections/15-calling-your-code-directly.md)
- [Testing console commands](/go/docs/testing/sections/16-testing-console-commands.md)

## Sections (52.7 KB full document)

This document is split into addressable verbatim sections (< 35 KB each). The complete unsplit document is available at [full document (52.7 KB)](/go/docs/testing/full.md).

### 1. Introduction (0.9 KB)
Laravel's test client sends HTTP requests through middleware and routing without a server, returning responses for assertion chaining.
Mentions: `status code`, `background jobs`, `assertok`, `testing`, `routing`, `client`, `requests`, `error handling`, `finished`, `goes`, `func`, `starts`, `builds`, `routes`, `import`, `jobs`
Symbols: `GET`, `AssertOK`
[Section 1 verbatim](/go/docs/testing/sections/1-introduction.md)

### 2. Writing tests (3.4 KB)
Tests are ordinary Go functions in _test.go files using tests.New(t) to build the app and make chainable HTTP assertions.
Subheadings: Running tests
Mentions: `writing tests`, `testing`, `bcrypt rounds`, `feature stores`, `sms sender`, `workflow store`, `go`, `refreshdatabase`, `mail mailer`, `assert see`, `invitations`, `builds`, `session driver`, `bcrypt`, `sms`, `sender`
Symbols: `_test.go`, `feature_test`, `tests/feature/welcome_test.go`, `posts_test.go`, `RefreshDatabase`, `t.Parallel()`
[Section 2 verbatim](/go/docs/testing/sections/2-writing-tests.md)

### 3. Configuring your tests (2.1 KB)
Configure test environment via .env, .env.testing, tests/tests.go laraveltest.Env overrides, and per-test laraveltest.Env options.
Mentions: `testing`, `env.testing`, `env`, `assert status`, `overrides`, `environment file`, `in-memory`, `assert see`, `env file`, `string`, `map`, `api keys`, `func`, `precedence`, `redis`, `continuous integration`
Symbols: `APP_ENV`, `DATABASE_URL`, `APP_KEY`
[Section 3 verbatim](/go/docs/testing/sections/3-configuring-your-tests.md)

### 4. Making requests (11.9 KB)
Client methods Get, Post, Put, Patch, Delete, Head send requests; GetRoute, PostRoute, etc. use named routes; redirects follow by default.
Subheadings: Named routes · Customizing request headers · Sending input · Uploading files · Cookies and sessions · Acting as a user · Following redirects · Redirecting back
Mentions: `making requests`, `requests`, `redirect`, `email`, `assertok`, `assertredirect`, `named routes`, `assertsessionpresent`, `assertsessionwhere`, `assertredirectbackwitherrors`, `assertsessionhasinput`, `actingas`, `assertauthenticated`, `assertsessionhas`, `assertsessionmissing`, `withcookie`
Symbols: `Sec-Fetch-Site: same-origin`, `client.GetRoute`, `client.SignedRoute`, `client.TemporarySignedRoute`, `WithHeader`, `WithToken`, `WithIP`, `PostJSON`, `PutJSON`, `PatchJSON`
[Section 4 verbatim](/go/docs/testing/sections/4-making-requests.md)

### 5. Available assertions (6.9 KB)
Assertions check status (AssertOK, AssertStatus), headers, content (AssertSee), validation errors, and return response for chaining.
Subheadings: Status assertions · Redirect assertions · Header and download assertions · Content assertions · Validation assertions · Inspecting responses directly
Mentions: `available assertions`, `email`, `redirect`, `status code`, `assertnocontent`, `assert not found`, `assert header contains`, `assertheaderpresent`, `assertheadermissing`, `assert download`, `assert see html`, `assertinvalid`, `assertvalid`, `assertinvalidmessage`, `assertinvalidin`, `assert status`
Symbols: `AssertStatus`, `AssertStatus(status)`, `AssertOK()`, `AssertCreated()`, `AssertAccepted()`, `AssertNoContent()`, `AssertSuccessful()`, `AssertClientError()`, `AssertServerError()`, `AssertBadRequest()`
[Section 5 verbatim](/go/docs/testing/sections/5-available-assertions.md)

### 6. Testing JSON APIs (5.3 KB)
GetJSON, PostJSON, PutJSON, PatchJSON, DeleteJSON send JSON; AssertJSON checks response structure; AssertJSONMatches chains fluent checks with First, Each, Etc.
Subheadings: Fluent JSON assertions
Mentions: `testing json`, `json`, `testing`, `go test`, `api`, `assert json`, `email`, `assertjsonmatches`, `assertjsonpath`, `assert json count`, `assertjsonpathwhere`, `assert json fragment`, `assert json missing`, `assert json structure`, `put json`, `patchjson`
Symbols: `GetJSON`, `GET`, `PostJSON`, `PutJSON`, `PatchJSON`, `DeleteJSON`, `DELETE`, `AssertJSON`, `AssertJSONPath`, `AssertJSONCount`
[Section 6 verbatim](/go/docs/testing/sections/6-testing-json-apis.md)

### 7. Testing Inertia pages (0.8 KB)
AssertInertia checks component name; AssertProp, AssertPropMissing, AssertPropCount inspect props via dot paths.
Mentions: `testing inertia`, `inertia`, `testing`, `go test`, `assertpropcount`, `assertprop`, `testing pages`, `assertinertia`, `assert prop missing`, `assertinertiamatches`, `props`, `deferred props`, `partial reloads`, `flash data`, `page component`, `go`
Symbols: `AssertInertia`, `AssertProp`, `AssertPropMissing`, `AssertPropCount`, `AssertInertiaMatches`
[Section 7 verbatim](/go/docs/testing/sections/7-testing-inertia-pages.md)

### 8. Testing views (0.9 KB)
AssertViewIs checks view name; AssertViewHas checks data via dot paths across maps, structs, methods, and indexes.
Mentions: `views`, `testing`, `go test`, `assertviewis`, `assertviewhas`, `assertrenders`, `rendered`, `func`, `indexes`, `compare`, `paginator`, `expect`, `matching`, `map`, `html`, `keeps`
Symbols: `AssertViewIs`, `AssertViewHas`, `AssertRenders`
[Section 8 verbatim](/go/docs/testing/sections/8-testing-views.md)

### 9. Testing head metadata (0.6 KB)
AssertTitle, AssertMeta, AssertMetaMissing check page head from HTML or Inertia prop for titles, og: tags, and structured data.
Mentions: `head metadata`, `laravel head`, `metadata`, `testing`, `go test`, `assertmeta`, `assertmetamissing`, `asserttitle`, `canonical url`, `structured data`, `social`, `url`, `structured`, `html`, `inertia`, `tags`
Symbols: `AssertTitle`, `AssertMeta`, `AssertMetaMissing`
[Section 9 verbatim](/go/docs/testing/sections/9-testing-head-metadata.md)

### 10. Testing errors (1.3 KB)
AssertError checks error with errors.Is; AssertErrorWhere finds typed error; AssertReported, AssertNothingReported check reporting.
Mentions: `testing errors`, `error`, `testing`, `go test`, `asserterror`, `asserterrorwhere`, `assertreported`, `assert payment required`, `assertnothingreported`, `matching`, `rendered`, `error handling`, `holds`, `func`, `keeps`, `fails`
Symbols: `store.ErrCardDeclined`, `AssertError`, `AssertErrorWhere`, `AssertReported`, `AssertNotReported`, `AssertNothingReported`
[Section 10 verbatim](/go/docs/testing/sections/10-testing-errors.md)

### 11. Testing the database (7.1 KB)
Each test gets isolated database with migrations; AssertDatabaseHas, AssertDatabaseMissing, AssertDatabaseCount, AssertModelExists verify data.
Subheadings: Refreshing the database · Seeding the database · Database assertions
Mentions: `testing`, `database`, `go test`, `assertdatabasehas`, `seedonce`, `assertdatabasecount`, `column values`, `refreshdatabase`, `assertredirect`, `seeders`, `test database`, `database assertions`, `rows`, `env.testing`, `savepoints`, `auto-increment`
Symbols: `laraveltest.RefreshDatabase`, `DATABASE_URL`, `postgres://postgres@127.0.0.1/laravel`, `laravel_test_1`, `laravel_test_2`, `RefreshDatabase`, `client.Context()`, `db:seed`, `laraveltest.SeedOnce`, `SeedOnce`
[Section 11 verbatim](/go/docs/testing/sections/11-testing-the-database.md)

### 12. Fakes (1.8 KB)
Fakes (eventtest, mailtest, httpclienttest, queuetest, etc.) record sent data; replace external APIs, emails, and processes for testing.
Mentions: `fakes`, `storage disks`, `fake`, `external processes`, `testing`, `client`, `orders`, `sms`, `disks`, `http client`, `processes`, `flag`, `directories`, `slack`, `covers`, `calling`
Symbols: `feature.Fake(client.Context(), features.NewAPI, true)`
[Section 12 verbatim](/go/docs/testing/sections/12-fakes.md)

### 13. Replacing dependencies (2.8 KB)
Replace services via services.From(client.Context()) assignment; use httptest for custom clients or small mock types implementing interfaces.
Mentions: `replacing`, `fakegeocoder`, `billingclient`, `geocoder`, `base url`, `assertok`, `fakes`, `fake`, `address`, `func`, `standard library`, `replace`, `billing`, `provider`, `assert see`, `client`
Symbols: `BaseURL`
[Section 13 verbatim](/go/docs/testing/sections/13-replacing-dependencies.md)

### 14. Time travel (1.8 KB)
Travel, TravelTo, Freeze, FreezeSecond, TravelBack move application clock; affects sessions, cache, signatures, jobs, timestamps.
Mentions: `travel`, `travelback`, `travel to`, `freezesecond`, `signed urls`, `time.duration`, `delayed jobs`, `invitations`, `date.now`, `testing`, `time.time`, `timestamps`, `client`, `json`, `happens`, `signed url`
Symbols: `TravelBack`, `TravelTo(t)`, `client.TravelTo(client.Now().AddDate(0, 1, 0))`, `Now()`, `Freeze()`, `FreezeSecond()`, `TravelBack()`, `time.Now()`
[Section 14 verbatim](/go/docs/testing/sections/14-time-travel.md)

### 15. Calling your code directly (2.1 KB)
Call functions directly with client.Context() to test listeners, hooks, and business logic using same fakes and transaction.
Mentions: `calling`, `popularposts`, `context`, `func`, `client`, `fakes`, `ctx`, `whereeq`, `go`, `job`, `import`, `logged-in user`, `logged-in`, `testing`, `listener`, `covers`
Symbols: `client.Context()`, `client.ActingAs(&user).Context()`, `t.Context()`, `context.Background()`
[Section 15 verbatim](/go/docs/testing/sections/15-calling-your-code-directly.md)

### 16. Testing console commands (1.3 KB)
client.Command runs console commands in test app; AssertSuccessful, AssertOutputContains check output; laraveltest.Answer provides prompt responses.
Mentions: `console`, `console commands`, `testing`, `go test`, `asserterroroutputcontains`, `assertsuccessful`, `cli`, `results`, `assertoutputcontains`, `assertoutputmissing`, `asserterroroutputmissing`, `assertnooutput`, `testing commands`, `exit status`, `deleted`, `command`
Symbols: `AssertOutputContains`, `AssertErrorOutputContains`, `AssertOutputMissing`, `AssertErrorOutputMissing`, `AssertNoOutput`
[Section 16 verbatim](/go/docs/testing/sections/16-testing-console-commands.md)
