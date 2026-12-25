# Testing — Introduction

> Section 1 of 16 · [← Back to outline](/go/docs/testing.md) · [2. Writing tests →](/go/docs/testing/sections/2-writing-tests.md) · [Full unsplit document](/go/docs/testing/full.md)

<a name="introduction"></a>
## Introduction

Laravel is built with testing in mind. You can send HTTP requests through your application's middleware, routing, and handlers without starting a server, then check the responses in a few lines of code:

```go
package feature_test

import (
	"testing"

	"app/tests"
)

func TestTheWelcomePageRenders(t *testing.T) {
	client := tests.New(t)

	client.Get("/").AssertOK()
}
```

In this test, `tests.New` builds your application and returns a client for it. `Get` sends a `GET` request through your middleware, routing, and error handling, as a request from a browser goes, and `AssertOK` checks for a `200` status code. Most of your tests should look like this one, because a test that sends a request checks your routes, middleware, and handlers together.

When a handler starts [background work](/go/docs/context#background-work), the request returns once the work has finished, so the test may check what the work did.
