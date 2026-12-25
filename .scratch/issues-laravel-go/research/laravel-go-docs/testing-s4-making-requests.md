# Testing — Making requests

> Section 4 of 16 · [← Back to outline](/go/docs/testing.md) · [← 3. Configuring your tests](/go/docs/testing/sections/3-configuring-your-tests.md) · [5. Available assertions →](/go/docs/testing/sections/5-available-assertions.md) · [Full unsplit document](/go/docs/testing/full.md)

<a name="making-requests"></a>
## Making requests

The client has a method for each HTTP method. Each takes a path, which may include a query string, and returns a `*webtest.Response` for chaining [assertions](#available-assertions):

```go
func TestPostsAreListed(t *testing.T) {
	client := tests.New(t)

	client.Get("/posts?page=2").AssertOK().AssertSee("Posts")
}
```

`Post`, `Put`, and `Patch` take the form to send, and `Delete` and `Head` take only the path. The client sends `Sec-Fetch-Site: same-origin` with each request, as a browser does for your own pages, so its requests pass [CSRF protection](/go/docs/csrf) without a token.

<a name="named-routes"></a>
### Named routes

Use `client.GetRoute` to visit a named route. For a route with one parameter, pass the model or its key. If you need the URL itself, use `client.Route`, `client.SignedRoute`, or `client.TemporarySignedRoute`. Each fails the test if the route name or parameters are invalid:

```go
post := client.Create(factories.Post)

client.GetRoute("posts.show", &post).AssertOK()

link := client.TemporarySignedRoute("invitations.accept", time.Hour, &invitation)
client.Get(link).AssertOK()
```

You may also pass the parameter name explicitly, as in `client.GetRoute("posts.show", "post", &post)` or `client.Route("posts.show", "post", &post)`. The client accepts the same [route parameters](/go/docs/urls#route-parameters) as `urls.Route`, including multiple models. For example, to visit `/posts/{post}/comments/{comment}` with a `Post` and a `Comment`:

```go
client.GetRoute("comments.show", &post, &comment).AssertOK()
```

<a name="customizing-request-headers"></a>
### Customizing request headers

`WithHeader` returns a client that sends a header with every request:

```go
client.WithHeader("Accept-Language", "fr").Get("/").AssertSee("Bienvenue")
```

To authenticate an API request with a bearer token, call `WithToken`, which sets the `Authorization` header:

```go
client.WithToken("test-token").GetJSON("/api/user").AssertOK()
```

The client that `WithHeader` or `WithToken` returns shares its cookies with the client it came from, so you may add a header for a single request without losing the session.

Requests come from the address `192.0.2.1`. To send them from another IP address, such as when you test [trusted proxies](/go/docs/middleware#trusting-proxies) or [rate limits](/go/docs/rate-limiting#testing), use `WithIP`:

```go
client.WithIP("203.0.113.7").Post("/login", nil).AssertRedirect("/login")
```

<a name="sending-input"></a>
### Sending input

`Post`, `Put`, and `Patch` send a form, as a browser submits one, so a form that fails validation redirects back with its errors. The form is a `url.Values`, the standard library's type for form fields, and `nil` sends no input. To send JSON to an API instead, use `PostJSON`, `PutJSON`, or `PatchJSON`, which [Testing JSON APIs](#testing-json-apis) covers:

```go
func TestUsersCanSignUp(t *testing.T) {
	client := tests.New(t)

	client.Post("/sign-up", url.Values{
		"name":                  {"Taylor"},
		"email":                 {"taylor@laravel.com"},
		"password":              {"secret123"},
		"password_confirmation": {"secret123"},
	}).AssertRedirect("/dashboard")

	client.PostJSON("/api/users", map[string]any{"name": "Abigail", "email": "abigail@laravel.com"}).
		AssertCreated()
}
```

To send a raw body exactly as you wrote it (like a signed webhook payload), use `PostBody`, `PutBody`, or `PatchBody` with the content type and bytes:

```go
client.WithHeader("Stripe-Signature", signature).
	PostBody("/webhooks/stripe", "application/json", []byte(`{"type": "invoice.paid"}`)).
	AssertOK()
```

For any other HTTP method or custom request setup, build an `*http.Request` with `httptest.NewRequest` and send it with `Do`:

```go
request := httptest.NewRequest("POST", "/webhooks/stripe", strings.NewReader(`{"type": "invoice.paid"}`))
request.Header.Set("Content-Type", "application/json")

client.Do(request).AssertOK()
```

<a name="uploading-files"></a>
### Uploading files

To test a file upload, call `Upload`, which sends a multipart form in a `POST` request with the fields and files you give it. A `webtest.File` names the form field, the file, and the file's content, which you may read from a fixture in your `testdata` directory:

```go
png, err := os.ReadFile("testdata/avatar.png")
if err != nil {
	t.Fatal(err)
}

client.Upload("/profile/avatar", url.Values{"caption": {"Me"}}, webtest.File{
	Field:   "avatar",
	Name:    "avatar.png",
	Content: png,
}).AssertRedirect("/profile")
```

To test a size limit or an image upload without keeping a fixture file in your repository, use `webtest.FakeFile(field, name, kilobytes)`, which makes a file of that size, or `webtest.FakeImage(field, name, width, height)`, which makes a valid PNG of those dimensions:

```go
client.Upload("/profile/avatar", nil, webtest.FakeImage("avatar", "avatar.png", 640, 480)).
	AssertRedirect("/profile")

client.Upload("/documents", nil, webtest.FakeFile("document", "report.pdf", 6000)).
	AssertInvalid("document")
```

Because `FakeFile` fills the file with zeros, validation rules that check what a file contains (`rule.Image` and `rule.Mimes`) reject it.

<a name="cookies-and-sessions"></a>
### Cookies and sessions

The client keeps the cookies it receives and sends them with its later requests, as a browser does. So one test can follow a visitor across several requests, and the session carries over from each request to the next:

```go
func TestTheCartRemembersItsItems(t *testing.T) {
	client := tests.New(t)

	client.Post("/cart", url.Values{"product": {"42"}}).AssertRedirect("/cart")

	client.Get("/cart").AssertOK().AssertSee("1 item")
}
```

Every test starts with no session. To start one with data already in it (like a coupon that an earlier page stored), call `WithSession`. Then use `AssertSessionHas` and `AssertSessionMissing` to check what the handler stored or [flashed](/go/docs/session#flash-data):

```go
client.WithSession(map[string]any{"coupon": "WELCOME10"}).
	Post("/checkout", nil).
	AssertRedirect("/orders").
	AssertSessionHas("status", "Order placed!").
	AssertSessionMissing("coupon")
```

Session keys may use dot notation (`settings.theme`). Use `AssertSessionPresent` to check only that a key has a value, or `AssertSessionWhere` to check the value with a function of your own, whose argument type is the type to read the value as:

```go
client.Post("/cart", url.Values{"product": {"7"}}).
	AssertSessionPresent("cart").
	AssertSessionWhere("cart", func(cart []int) bool { return slices.Contains(cart, 7) })
```

The session assertions work only on routes that run the session middleware, like the routes in `routes/web.go`.

To send a cookie of your own, call `WithCookie` with its plain value, even when the route [encrypts its cookies](/go/docs/cookies#cookies-and-encryption). On the response, `AssertCookie` checks a cookie's value as your application set it, before encryption, and `AssertCookieExpired` checks that the response removes a cookie. `AssertCookiePresent` and `AssertCookieMissing` check whether the response sets a cookie at all:

```go
client.WithCookie("theme", "dark").Get("/").AssertSee("dark")

client.Post("/theme", url.Values{"theme": {"dark"}}).AssertCookie("theme", "dark")

client.Post("/tour/dismiss", nil).AssertCookieExpired("tour")
```

A client acts as one browser. Every client you make from it with `WithHeader`, `WithCookie`, `From`, or `ActingAs` shares its cookies, and so shares its session. To follow a second visitor, or the same user on a second device, call `NewBrowser`. It returns a client of the same application, with the same database, clock, and fakes, but with a cookie jar of its own. For example, this test checks that changing a password logs the user out on their other devices:

```go
func TestChangingThePasswordLogsOutOtherDevices(t *testing.T) {
	client := tests.New(t)
	client.Create(factories.User, func(u *models.User) { u.Email = "taylor@laravel.com" })
	login := url.Values{"email": {"taylor@laravel.com"}, "password": {"password"}}

	laptop := client
	laptop.Post("/login", login).AssertAuthenticated()
	phone := client.NewBrowser()
	phone.Post("/login", login).AssertAuthenticated()

	laptop.Put("/settings/password", url.Values{
		"current_password":      {"password"},
		"password":              {"new-password"},
		"password_confirmation": {"new-password"},
	}).AssertValid()

	laptop.Get("/dashboard").AssertOK()
	phone.Get("/dashboard").AssertRedirect("/login")
}
```

Calling `tests.New` a second time doesn't give you a second browser. It builds a separate application that has its own encryption key, database transaction, and clock.

<a name="acting-as-a-user"></a>
### Acting as a user

Most pages of an application are for logged-in users, like a dashboard. To send a request as a user, create one with a [factory](/go/docs/factories) and pass it to `ActingAs`, which returns a client whose requests are that user's:

```go
package feature_test

import (
	"testing"

	"app/database/factories"
	"app/tests"
)

func TestUsersSeeTheirDashboard(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)

	client.ActingAs(&user).Get("/dashboard").AssertOK()
}
```

To check who is logged in after a login, registration, or logout request, use `AssertAuthenticated`, `AssertAuthenticatedAs(&user)`, or `AssertGuest`. They read the session that the request left, so a request sent with `ActingAs` counts as a guest's unless your handler logs the user in. A user from your factory has the password `password`:

```go
client.Post("/login", url.Values{"email": {user.Email}, "password": {"password"}}).
	AssertRedirect("/dashboard").
	AssertAuthenticatedAs(&user)

client.NewBrowser().Post("/login", url.Values{"email": {user.Email}, "password": {"wrong"}}).
	AssertGuest()
```

To learn more, check out the authentication guide's section on [testing](/go/docs/authentication#testing).

<a name="following-redirects"></a>
### Following redirects

A form usually answers with a redirect, and the visitor sees the page the redirect leads to. The client follows each redirect as a browser does: it sends a `GET` request with the cookies it received, so one request checks both steps. `AssertRedirect` checks where the request you sent redirected, and the assertions after it check the page the visitor lands on, including its [flash message](/go/docs/session#flash-data):

```go
client.Post("/posts", url.Values{"title": {"Hello"}}).
	AssertRedirect("/posts").
	AssertOK().
	AssertSee("Post created!")
```

The validation and session assertions read the session as the request you sent left it, before the client followed its redirect, so they still see the errors and data it flashed.

The client stops at a redirect to another site, such as a payment provider's checkout, and returns that redirect for you to check with `AssertRedirect`. To check a redirect's own status or headers, send the request with `WithoutRedirects`:

```go
client.WithoutRedirects().Post("/posts", url.Values{"title": {"Hello"}}).
	AssertFound().
	AssertHeader("Location", "/posts")
```

<a name="redirecting-back"></a>
### Redirecting back

A form that fails validation sends the browser back to the page it came from and flashes the errors and the input it sent. Tell the test client which page the request came from with `From`, then check the redirect with `AssertRedirectBackWithErrors`:

```go
func TestSignUpsNeedAValidEmail(t *testing.T) {
	client := tests.New(t)

	form := url.Values{"name": {"Taylor"}, "email": {"taylor"}, "password": {"secret123"}}

	client.From("/sign-up").Post("/sign-up", form).
		AssertRedirectBackWithErrors("email").
		AssertSessionHasInput("email", "taylor").
		AssertSessionMissingInput("password")
}
```

`From` sets the request's `Referer` header. `AssertRedirectBack` checks only the redirect, and `AssertRedirectBackWithoutErrors` also checks that validation passed. `AssertSessionHasInput` checks the [old input](/go/docs/validation#errors-and-old-input) that the next page's form shows, and password fields are never flashed.
