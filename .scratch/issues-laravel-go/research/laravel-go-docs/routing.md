# Routing

- [Basic routing](/go/docs/routing/sections/1-basic-routing.md)
    - [The default route files](/go/docs/routing/sections/1-basic-routing.md)
    - [Available router methods](/go/docs/routing/sections/1-basic-routing.md)
    - [Redirect routes](/go/docs/routing/sections/1-basic-routing.md)
    - [View and Inertia routes](/go/docs/routing/sections/1-basic-routing.md)
    - [Listing your routes](/go/docs/routing/sections/1-basic-routing.md)
- [Route parameters](/go/docs/routing/sections/2-route-parameters.md)
    - [Optional parameters](/go/docs/routing/sections/2-route-parameters.md)
    - [Restricting parameter values](/go/docs/routing/sections/2-route-parameters.md)
    - [Models in route parameters](/go/docs/routing/sections/2-route-parameters.md)
- [Named routes](/go/docs/routing/sections/3-named-routes.md)
- [Route groups](/go/docs/routing/sections/4-route-groups.md)
    - [Prefixes](/go/docs/routing/sections/4-route-groups.md)
    - [Middleware](/go/docs/routing/sections/4-route-groups.md)
    - [Route name prefixes](/go/docs/routing/sections/4-route-groups.md)
    - [Domain routing](/go/docs/routing/sections/4-route-groups.md)
    - [Head metadata](/go/docs/routing/sections/4-route-groups.md)
- [Resource routes](/go/docs/routing/sections/5-resource-routes.md)
    - [Nested resources](/go/docs/routing/sections/5-resource-routes.md)
    - [Singleton resources](/go/docs/routing/sections/5-resource-routes.md)
    - [Middleware on some actions](/go/docs/routing/sections/5-resource-routes.md)
- [Fallback routes](/go/docs/routing/sections/6-fallback-routes.md)
- [Form method spoofing](/go/docs/routing/sections/7-form-method-spoofing.md)
- [Accessing the current route](/go/docs/routing/sections/8-accessing-the-current-route.md)
- [Request limits](/go/docs/routing/sections/9-request-limits.md)
- [Timeouts](/go/docs/routing/sections/10-timeouts.md)
- [CORS](/go/docs/routing/sections/11-cors.md)
- [The health route](/go/docs/routing/sections/12-the-health-route.md)

## Sections (38.6 KB full document)

This document is split into addressable verbatim sections (< 35 KB each). The complete unsplit document is available at [full document (38.6 KB)](/go/docs/routing/full.md).

### 1. Basic routing (7.6 KB)
Basic routing pairs HTTP methods and paths to handlers or function literals that return responses.
Subheadings: The default route files · Available router methods · Redirect routes · View and Inertia routes · Listing your routes
Mentions: `routing`, `redirect`, `api prefix`, `uri`, `route files`, `standard handlers`, `permanent redirect`, `wildcard parameters`, `content lives`, `shared data`, `console`, `named routes`, `routes`, `route`, `page component`, `csrf protection`
Symbols: `API`, `HEAD`, `PermanentRedirect`, `route:list`
[Section 1 verbatim](/go/docs/routing/sections/1-basic-routing.md)

### 2. Route parameters (6.3 KB)
Route parameters capture path segments using braces syntax, with r.PathValue for strings and r.PathInt for integers.
Subheadings: Optional parameters · Restricting parameter values · Models in route parameters
Mentions: `route`, `route parameters`, `fromroute`, `parameter`, `pathint`, `wildcard parameters`, `pathvalue`, `optional parameters`, `blogpost`, `routes`, `go`, `path`, `router`, `package provides`, `optional`, `slug`
Symbols: `r.PathValue`, `r.PathInt`, `PathInt`, `os.OpenInRoot`, `PathValue`, `routing.AlphaNumeric`, `model.FromRoute`, `FromRoute`, `BlogPost`, `{blog_post}`
[Section 2 verbatim](/go/docs/routing/sections/2-route-parameters.md)

### 3. Named routes (2.8 KB)
Named routes use Name() to enable URL generation and redirects with urls.Route and web.RedirectRoute without hardcoding paths.
Mentions: `named routes`, `routes`, `redirect`, `routekeyname`, `sender`, `recipient`, `route name`, `parameter`, `route`, `route key`, `generating urls`, `query strings`, `go`, `snake case`, `model`, `url generation`
Symbols: `web.RedirectRoute`, `RouteKeyName`, `model.FromRoute`
[Section 3 verbatim](/go/docs/routing/sections/3-named-routes.md)

### 4. Route groups (6.1 KB)
Route groups share prefixes, middleware, names, or domains using Prefix(), Middleware(), Name(), or Domain() methods.
Subheadings: Prefixes · Middleware · Route name prefixes · Domain routing · Head metadata
Mentions: `route groups`, `route`, `email`, `withhead`, `domain parameters`, `admin area`, `admin`, `domain routing`, `domain route`, `domains`, `group`, `signed-in`, `head metadata`, `prefix`, `router`, `auth.requireverifiedemail`
Symbols: `route.Without(middleware.ValidateCSRFToken{})`, `r.PathValue`, `APP_URL`, `WithHead`
[Section 4 verbatim](/go/docs/routing/sections/4-route-groups.md)

### 5. Resource routes (5.8 KB)
Resource routes auto-generate CRUD routes for models with Index, Create, Store, Show, Edit, Update, and Destroy actions.
Subheadings: Nested resources · Singleton resources · Middleware on some actions
Mentions: `resource`, `resource routes`, `routes`, `resource name`, `email`, `photo`, `photos`, `singleton resources`, `singleton`, `signed-in`, `actions`, `uris`, `auth.requireverifiedemail`, `avatar`, `parameter`, `edit`
Symbols: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `model.FromRoute`, `{blog_post}`
[Section 5 verbatim](/go/docs/routing/sections/5-resource-routes.md)

### 6. Fallback routes (1.4 KB)
Fallback routes handle requests that match no other route, responding with custom 404 pages instead of default Laravel errors.
Mentions: `fallback routes`, `fallback`, `routes`, `robots.txt`, `robots directives`, `web middleware group`, `public directory`, `csrf protection`, `web.abort`, `group`, `error pages`, `api`, `middleware group`, `route`, `json`, `error page`
Symbols: `web.Abort(http.StatusNotFound)`, `GET`, `HEAD`, `POST`
[Section 6 verbatim](/go/docs/routing/sections/6-fallback-routes.md)

### 7. Form method spoofing (0.7 KB)
Form method spoofing uses a hidden _method field to send PUT, PATCH, or DELETE requests from HTML forms.
Mentions: `form method spoofing`, `form`, `methodfield`, `method field`, `post requests`, `delete`, `csrf field`, `inputs`, `html`, `photo`, `hidden`, `requests`, `uploads`, `writes`, `action`, `javascript`
Symbols: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `_method`, `methodField`
[Section 7 verbatim](/go/docs/routing/sections/7-form-method-spoofing.md)

### 8. Accessing the current route (1.1 KB)
r.Route() returns the matched route's name, URI, domain, methods, and handler; r.RouteIs() checks name patterns with wildcards.
Mentions: `route`, `route middleware`, `route name`, `global middleware`, `parameter`, `go`, `domain`, `uri`, `design patterns`, `global`, `serving`, `admin`, `routing`, `text`, `fields`, `runs`
Symbols: `r.PathValue`, `r.Route()`, `r.RouteIs`
[Section 8 verbatim](/go/docs/routing/sections/8-accessing-the-current-route.md)

### 9. Request limits (1.4 KB)
Request limits enforce maximum body size (2 MiB), uploads (16 MiB), fields (1000), and files (20) per request by default.
Mentions: `request limits`, `rate limiting`, `max`, `mib`, `body`, `request body`, `uploads`, `multipart`, `route`, `fields`, `json`, `keeps`, `routes`, `form`, `ten`, `budget cents`
Symbols: `web.NoLimit`, `SERVER_MAX_INPUT_VARS`, `SERVER_MAX_FILE_UPLOADS`
[Section 9 verbatim](/go/docs/routing/sections/9-request-limits.md)

### 10. Timeouts (1.1 KB)
Routes have a 30-second timeout by default; use Timeout() to extend limits for long operations like report generation.
Mentions: `timeouts`, `service unavailable`, `unavailable`, `timeout`, `route`, `streamed responses`, `route middleware`, `request context`, `visitors`, `query`, `waits`, `answers`, `covers`, `sending`, `holds`, `group`
[Section 10 verbatim](/go/docs/routing/sections/10-timeouts.md)

### 11. CORS (2.6 KB)
HandleCORS middleware manages cross-origin requests with configurable paths, origins, methods, headers, and credentials settings.
Mentions: `cors`, `allowedorigins`, `handlecors`, `maxage`, `paths`, `expression`, `resource sharing`, `regular expressions`, `signed-in`, `cookies`, `regex`, `answer`, `response headers`, `api`, `middleware`, `single-page app`
Symbols: `HandleCORS`, `AllowedOrigins`, `AllowedOriginPatterns`, `AllowedMethods`, `AllowedHeaders`, `ExposedHeaders`, `MaxAge`, `AllowCredentials`
[Section 11 verbatim](/go/docs/routing/sections/11-cors.md)

### 12. The health route (0.5 KB)
Health route at /up answers load balancers before middleware runs; configure in bootstrap/app.go Routes option.
Mentions: `health route`, `health`, `route`, `load balancing`, `uptime`, `load balancers`, `monitors`, `platforms`, `answers`, `host`, `answer`, `routes`, `traffic`, `rather`, `go`, `runs`
Symbols: `GET`
[Section 12 verbatim](/go/docs/routing/sections/12-the-health-route.md)
