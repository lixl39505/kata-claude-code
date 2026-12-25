# Authentication — Stateless authentication

> Section 8 of 10 · [← Back to outline](/go/docs/authentication.md) · [← 7. Changing a password](/go/docs/authentication/sections/7-changing-a-password.md) · [9. Events →](/go/docs/authentication/sections/9-events.md) · [Full unsplit document](/go/docs/authentication/full.md)

<a name="stateless-authentication"></a>
## Stateless authentication

API clients, such as mobile apps or other servers, usually authenticate each request with a bearer token, an API key header, or a signed credential instead of a session cookie. To authenticate these stateless requests, write a request guard. A request guard is a function that inspects the incoming request and returns the matching user, or `nil` when the request can't be authenticated.

Store a hash of each API token rather than the API token itself, so a leaked database doesn't leak working tokens. A SHA-256 hash is enough for a long random token, and unlike a bcrypt hash, the database can look a row up by it. For example, say your `users` table has an `api_token` column that holds the SHA-256 hash. This guard, in `handlers/apitokens/apitokens.go`, reads the API token from the `Authorization: Bearer` header:

```go
package apitokens

import (
	"crypto/sha256"
	"encoding/hex"

	"go.laravel.com/auth"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
)

func User(r *web.Request) (*models.User, error) {
	token := r.BearerToken()
	if token == "" {
		return nil, nil
	}
	sum := sha256.Sum256([]byte(token))

	user, err := model.Query[models.User]().WhereEq("api_token", hex.EncodeToString(sum[:])).First(r)

	return auth.Found(&user, err)
}
```

To protect routes with the guard, use `auth.Via`, which runs it for each request:

```go
func API(route *routing.Router, cfg *config.Config) {
	route.Middleware(auth.Via(apitokens.User)).Get("/me", users.Me)
}
```

If the guard returns nil, the request gets what `Authenticate` gives a guest: a `401` on an API route. Otherwise, `r.User`, `auth.Can`, and the other functions return the guard's user in your handlers:

```go
func Me(r *web.Request) *web.Response {
	return web.JSON(r.User[models.User]())
}
```

A request guard needs no session, so it works on routes in the `api` group. Because there's no session there, `Attempt`, `Login`, `Logout`, `LogoutCurrentDevice`, and `UpdatePassword` return an error on those routes.

<a name="fallback-guards"></a>
### Fallback guards

To accept more than one request guard on the same route, chain `.Or`. Laravel tries the guards in order and uses the first user found:

```go
route.Middleware(auth.Via(apitokens.User).Or(devicetokens.User)).
	Get("/items", items.Index)
```

To fall back to the session guard when no request guard matches, chain `.OrSession()`. Because session fallback reads the session, use it on routes that run `auth.Session`, such as routes in the `web` group. Note that on `web` routes, `ValidateCSRFToken` runs before route middleware, so state-changing (`POST`, `PUT`, `PATCH`, `DELETE`) requests from non-browser token clients need CSRF handling or a separate stateless `api` route:

```go
route.Middleware(auth.Via(apitokens.User).OrSession()).
	Get("/me", users.Me)
```

<a name="optional-authentication"></a>
### Optional authentication

To allow guests through on a public route that tailors its response when a credential is present, chain `.Optional()`. On stateless routes, `r.User` and `auth.User` then return `nil` for guests instead of panicking for lack of authentication middleware. Without `.OrSession()`, `.Optional()` ignores session cookies even on `web` routes; chain `.OrSession().Optional()` (in either order) to try the request guard, then the session guard, and still allow guests:

```go
// Bearer token or guest (stateless API route)...
route.Middleware(auth.Via(apitokens.User).Optional()).
	Get("/posts", posts.Index)

// Bearer token, browser session, or guest (web route)...
route.Middleware(auth.Via(apitokens.User).OrSession().Optional()).
	Get("/feed", feed.Index)
```
