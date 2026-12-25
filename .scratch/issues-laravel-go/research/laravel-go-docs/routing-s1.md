# Routing — Basic routing

> Section 1 of 12 · [← Back to outline](/go/docs/routing.md) · [2. Route parameters →](/go/docs/routing/sections/2-route-parameters.md) · [Full unsplit document](/go/docs/routing/full.md)

<a name="basic-routing"></a>
## Basic routing

When someone visits a page in your application or submits a form, Laravel looks at the request's method and path, such as `GET /greeting`, and finds the route that matches it. The route tells Laravel which function should answer the request. The most basic route pairs a path with a function literal that returns the response:

```go
package routes

import (
	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"
)

func Web(route *routing.Router, cfg *config.Config) {
	route.Get("/greeting", func(r *web.Request) *web.Response {
		return web.Text("Hello World")
	})
}
```

Function literals are handy for a quick page, but as your application grows, a route file full of them gets hard to read, because every page's logic sits in one place. So most routes point at a [handler](/go/docs/handlers) instead: a named function in a package under `handlers/`. The route file stays a short list of paths, and each handler holds the code for one page. A handler receives the [request](/go/docs/requests), which holds the route's [parameters](#route-parameters), and returns a [response](/go/docs/responses):

```go
import (
	"go.laravel.com/config"
	"go.laravel.com/routing"

	"app/handlers/users"
)

func Web(route *routing.Router, cfg *config.Config) {
	route.Get("/users", users.Index)
	route.Get("/users/{user}", users.Show)
	route.Post("/users", users.Store)
}
```

<a name="the-default-route-files"></a>
### The default route files

Your routes live in two functions in the `routes` package, `Web` and `API`. Your application passes both functions to Laravel in `bootstrap/app.go`:

```go
package bootstrap

import (
	laravel "go.laravel.com"

	"app/routes"
)

func Options() laravel.Options {
	return laravel.Options{
		Routes: laravel.Routes{
			Web:    routes.Web,
			API:    routes.API,
			Health: "/up",
		},
	}
}
```

For most applications, you'll start by defining routes in `routes/web.go`. These are the pages that browsers visit, and they run within the `web` [middleware group](/go/docs/middleware#middleware-groups), which gives them encrypted cookies, a [session](/go/docs/session), and [CSRF protection](/go/docs/csrf).

If other applications, scripts, or services will call your application's API, define those routes in `routes/api.go`. These routes are stateless, and they run within the `api` middleware group, which is empty by default. Laravel adds `/api` to the start of every path in `routes/api.go`, so a `/users` route defined in that file answers at `/api/users`. The [errors](/go/docs/errors) of these routes are always JSON. If your application has no API, leave `API` out of the options.

You may put your API under another prefix, like one with a version number. Set `APIPrefix` beside your route functions in `bootstrap/app.go`:

```go
Routes: laravel.Routes{
	Web:       routes.Web,
	API:       routes.API,
	APIPrefix: "/api/v1",
},
```

By default, [CORS](#cors) only lets other origins call paths under `/api`. If your prefix starts somewhere else (like `/v1`), add its paths to the CORS middleware's `Paths` too.

Sometimes you need routes that belong in neither file, such as a payment provider's webhooks. Webhooks don't come from a browser, so they need no session or CSRF check, and the provider expects them at a path you choose (for example, `/webhooks/stripe`), rather than under `/api`. Register these routes in a function of their own, and pass it to Laravel as `Bare`. Its routes get no session, no CSRF check, and no prefix, so you choose their middleware yourself:

```go
// bootstrap/app.go
Routes: laravel.Routes{
	Web:    routes.Web,
	API:    routes.API,
	Bare:   routes.Webhooks,
	Health: "/up",
},
```

```go
// routes/webhooks.go
package routes

import (
	"go.laravel.com/config"
	"go.laravel.com/routing"

	"app/handlers/webhooks"
	"app/stripe"
)

func Webhooks(route *routing.Router, cfg *config.Config) {
	route.Middleware(stripe.VerifySignature{}).Post("/webhooks/stripe", webhooks.Stripe)
}
```

Each route function receives your application's [configuration](/go/docs/configuration), so you may register some routes only in some environments. For example, a page that previews your emails is useful while you work on them, but it shouldn't exist in production:

```go
// routes/web.go
func Web(route *routing.Router, cfg *config.Config) {
	route.Get("/", welcome.Show)

	if cfg.App.Env == config.Local {
		route.Get("/previews/welcome-email", previews.WelcomeEmail)
	}
}
```

<a name="available-router-methods"></a>
### Available router methods

The router has a method for each HTTP method:

```go
route.Get(uri, handler)
route.Post(uri, handler)
route.Put(uri, handler)
route.Patch(uri, handler)
route.Delete(uri, handler)
route.Options(uri, handler)
```

A `Get` route also answers `HEAD` requests. To answer several methods, use `Match`. To answer every method, use `Any`:

```go
import "net/http"

route.Match([]string{http.MethodGet, http.MethodPost}, "/search", search.Show)

route.Any("/webhooks/stripe", webhooks.Stripe)
```

Some libraries give you a standard `http.Handler` (like a metrics endpoint), rather than a Laravel handler. To learn how to mount one with `route.Handle`, check out the handlers guide's section on [standard handlers](/go/docs/handlers#standard-handlers).

<a name="redirect-routes"></a>
### Redirect routes

A route that only redirects to another URI doesn't need a handler. Use `Redirect` for a `302`, or `PermanentRedirect` for a `301`:

```go
route.Redirect("/here", "/there")

route.PermanentRedirect("/here", "/there")
```

Redirects are especially handy when you rename part of your site. Say your blog's posts moved from `/posts` to `/articles`. Visitors and search engines still have the old links, so redirect them to the new ones. The destination may use the same parameters as the old URI:

```go
route.PermanentRedirect("/posts/{post}", "/articles/{post}")

route.PermanentRedirect("/blog/{slug...}", "https://blog.example.com/{slug...}")
```

The second redirect uses a [wildcard parameter](#wildcard-parameters), `{slug...}`, which captures the rest of the path, slashes and all. So `/blog/2026/hello-world` redirects to `https://blog.example.com/2026/hello-world`, which is handy when you move a whole section of your site to another domain.

<a name="view-and-inertia-routes"></a>
### View and Inertia routes

Some pages have no logic behind them, such as an about page or a pricing page whose content lives entirely in its template. A handler that only renders the page would be a function with nothing in it, so the route may render a [view](/go/docs/views) or an [Inertia page component](/go/docs/inertia) itself. Use `View` with the view's name and its data, or `Inertia` with the name of the page component:

```go
route.View("/about", "about", nil)

route.Inertia("/pricing", "Pricing")
```

The view receives the data you pass, here `nil`, along with the data [shared with every view](/go/docs/views#sharing-data-with-all-views). The page component receives only your [shared props](/go/docs/inertia#shared-data). When a page needs data from the database or the request, write a handler.

<a name="listing-your-routes"></a>
### Listing your routes

The `route:list` [console command](/go/docs/console) gives you an overview of every route your application defines. It lists each route's method, URI, handler, and [name](#named-routes):

```shell
laravel route:list
```

You may also add a few options to the command. `--middleware` (or `-v`) shows each route's middleware, and `--json` prints the list as JSON for scripts and other tools. To see only some of your routes, filter the list by URI with `--path=admin`, by name with `--name=users`, by handler with `--handler=photos`, or by method with `--method=POST`.
