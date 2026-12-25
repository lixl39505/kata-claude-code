# Laravel Go

Laravel Go is a full-stack Go web framework built on net/http, balancing massive throughput, fast compile times, and simple idiomatic Go with models, queues, durable workflows, and Inertia built in.

## The framework

**Batteries included. Idiomatic Go.**

Routing, models, queues, durable workflows, auth, and Inertia, all designed to work as one cohesive framework on top of Go's standard library.

### Routing and pages

- **Routing**: Handlers, groups, middleware, and resource routes.
- **Validation**: Declarative rules on structs, with structured errors automatically.
- **Inertia**: React, Vue, or Svelte pages with full server-side rendering.
- **Middleware**: Laravel's built-in middleware, or any net/http middleware.

### Data

- **Models**: Plain Go structs, relationships, and model factories.
- **Migrations**: One schema API for PostgreSQL, MySQL, and SQLite.
- **Cache**: In-memory, database, and Redis drivers behind one API.
- **File storage**: Local disks and S3-compatible storage behind one API.

### Users

- **Authentication**: Login, registration, and email verification built in.
- **Authorization**: Expressive policies for who can access what.
- **Social login**: OAuth sign-in with Google, GitHub, and Microsoft.
- **Notifications**: Deliver over email, SMS, and Slack from a single struct.

### Concurrency & jobs

- **Tasks**: Fan work out across goroutines and join results safely.
- **Queues**: Background jobs backed by your database, Redis, or Amazon SQS.
- **Workflows**: Durable multi-day workflows that survive deploys and restarts.
- **Broadcasting**: Real-time browser updates over WebSockets.

## Batteries included

**Familiar from the first file.**

Routes dispatch to standard Go functions, models are plain structs, and builds finish in milliseconds. If you know Laravel, you already know your way around.

### Expressive routing

Map URLs to clean handler functions that take a request and return a response, with route groups and middleware built in.

```go
func Web(route *routing.Router, cfg *config.Config) {
    route.Get("/posts", posts.Index)
    route.Get("/posts/{post}", posts.Show)
    route.Post("/posts", posts.Store)
}
```

[Routing docs](/go/docs/routing)

### Models as plain Go structs

Query your database with Laravel's fluent builder using Go generics, and pass results straight to an Inertia page.

```go
func Index(r *web.Request) *web.Response {
    posts, err := model.Query[models.Post]().
        Where("votes", ">", 100).
        Get(r)
    if err != nil {
        return web.Fail(err)
    }

    return inertia.Render("Posts/Index", inertia.Props{
        "posts": posts,
    })
}
```

[Models docs](/go/docs/models)

## Inertia

**Modern React and Vue frontends, without building an API.**

Laravel Go ships with [Inertia](/go/docs/inertia) built in. Render React, Vue, or Svelte pages straight from your Go handlers, keeping routing, auth, and data loading on the server while delivering a full single-page app in the browser.

### One monolith, zero API boilerplate

Return a page component and its props directly from a Go handler. No REST endpoints to maintain, no GraphQL schemas, and no client-side state sync.

```go
func Show(r *web.Request) *web.Response {
    post, err := model.FromRoute[models.Post](r, "post")
    if err != nil {
        return web.Fail(err)
    }

    return inertia.Render("Posts/Show", inertia.Props{
        "post": post,
    })
}
```

[Rendering pages](/go/docs/inertia#rendering-pages)

### Props arrive straight in React

No fetch calls, loading boilerplate, or manual JSON parsing. Your React, Vue, or Svelte page component receives typed props directly from your handler.

```typescript
type Post = { id: number; title: string; body: string };

export default function Show({ post }: { post: Post }) {
    return (
        <article>
            <h1>{post.title}</h1>
            <p>{post.body}</p>
        </article>
    );
}
```

[Explore Inertia](/inertia)

### Deferred and lazy props out of the box

Render the page immediately and load slower queries in the background with inertia.Defer, or fetch heavy sections on demand with lazy and optional props.

```go
func Show(r *web.Request) *web.Response {
    user, err := model.FromRoute[models.User](r, "user")
    if err != nil {
        return web.Fail(err)
    }

    posts := model.Query[models.Post]().
        WhereEq("user_id", user.ID)

    return inertia.Render("Users/Show", inertia.Props{
        "user":  user,
        "posts": inertia.Defer(posts.Get),
    })
}
```

[Deferred props](/go/docs/inertia#deferred-props)

## Concurrency

**A goroutine for every request.**

Every request runs in its own lightweight goroutine, so slow queries never block neighboring traffic. Fan independent work out across goroutines with task.Run and your context, user, and trace travel along automatically.

### Fan out, then join

Run independent queries concurrently with task.Both and wait for them to finish. Panics are recovered and returned as regular errors.

```go
users, orders, err := task.Both(r,
    db.Table("users").Count,
    db.Table("orders").Count,
)
```

[Tasks docs](/go/docs/tasks)

### Respond now, finish later

Push lightweight post-response work onto r.Background with a detached context and automatic panic recovery.

```go
func Ship(r *web.Request) *web.Response {
    order, err := store.ShipOrder(r, r.PathValue("order"))
    if err != nil {
        return web.Fail(err)
    }

    r.Background(func(ctx context.Context) error {
        return webhooks.OrderShipped(ctx, order.ID)
    })

    return web.Back()
}
```

[Tasks docs](/go/docs/tasks)

## Queues & workflows

**First-class queues and durable workflows.**

Offload heavy jobs to your database, Redis, or Amazon SQS, or write multi-day durable workflows as a single Go method that survives sleeps, deploys, and restarts.

### Jobs as plain Go structs

Dispatch a job and return immediately. Configure retries, backoff, and timeouts, and inspect any failed jobs out of the box.

```go
type ProcessPodcast struct {
    ID int64
}

func (j ProcessPodcast) Handle(ctx context.Context) error {
    podcast, err := model.Find[models.Podcast](ctx, j.ID)
    if err != nil {
        return err
    }

    return store.ProcessPodcast(ctx, podcast)
}
```

[Queues docs](/go/docs/queues)

### Durable workflows that survive deploys

Every step executes once and checkpoints its result. Sleep for hours or days without holding memory, and resume right where you left off.

```go
func (o OnboardUser) Handle(run *workflow.Run) error {
    err := run.Do("send welcome", o.sendWelcome)
    if err != nil {
        return err
    }

    if err := run.Sleep(72 * time.Hour); err != nil {
        return err
    }

    return run.Do("send tips", o.sendTips)
}
```

[Workflows docs](/go/docs/workflows)

## Real-time

**Real-time updates over WebSockets.**

Broadcast server events straight to the browser over Reverb, or wire them into Inertia live props so pages refresh automatically whenever underlying data changes, with zero manual WebSocket plumbing.

### Broadcast events on any channel

Implement BroadcastOn on any event struct to publish on public, private, or presence channels. Laravel handles channel authorization and Reverb delivery over your queue.

```go
type OrderUpdated struct {
    OrderID int64 `json:"order_id"`
}

func (e OrderUpdated) BroadcastOn() []broadcast.Channel {
    ch := fmt.Sprintf("orders.%d", e.OrderID)

    return []broadcast.Channel{broadcast.Private(ch)}
}
```

[Broadcasting docs](/go/docs/broadcasting)

### Live props that refresh themselves

Attach a broadcast event to an Inertia prop with inertia.Live. Whenever that event fires, connected browsers automatically refresh just that prop over WebSockets.

```go
func Show(r *web.Request) *web.Response {
    order, err := model.FromRoute[models.Order](r, "order")
    if err != nil {
        return web.Fail(err)
    }

    event := events.OrderUpdated{OrderID: order.ID}

    return inertia.Render("Orders/Show", inertia.Props{
        "order": inertia.Live(order, event),
    })
}
```

[Live props docs](/go/docs/inertia#live-props)

## Auth & testing

**Authentication, policies, and full-stack tests.**

Session auth, email verification, and social login for Google, GitHub, and Microsoft ship out of the box, paired with type-safe authorization policies and full-stack tests powered by go test.

### Type-safe authorization policies

Write plain Go policy functions verified at compile time. Call auth.Authorize in your handler and unauthorized requests return a 403 automatically.

```go
func UpdatePost(post *Post) auth.Ability[User] {
    return func(user *User) error {
        return auth.Allow(user.ID == post.UserID)
    }
}

// In your handler...
err := auth.Authorize(r, policies.UpdatePost(&post))
if err != nil {
    return web.Fail(err)
}
```

[Authorization docs](/go/docs/authorization)

### Full-stack testing with go test

Send requests through your real routes, middleware, and policies without booting a server, backed by a fresh database per test.

```go
func TestUsersSeeTheirDashboard(t *testing.T) {
    client := tests.New(t)
    user := client.Create(factories.User)

    client.ActingAs(&user).Get("/dashboard").AssertOK()
}
```

[Testing docs](/go/docs/testing)

## Agents

**Built for coding agents.**

Every new Laravel Go app ships with project instructions, focused framework skills, and version-matched Markdown docs bundled right in the module. Paired with Go's compiler and fast test suite, agents build robust, idiomatic apps from day one.

### Instructions, skills, and bundled docs

Every new app includes AGENTS.md, CLAUDE.md, and focused skills under .agents/skills/ covering models, authorization, validation, queues, Inertia, and testing.

The go.laravel.com module also bundles the exact Markdown documentation for your go.mod version, so coding agents read the real guides on disk instead of guessing.

```
AGENTS.md (conventions & commands)
CLAUDE.md (@AGENTS.md)
.agents/
└── skills/
    ├── writing-laravel-go-apps/
    │   ├── SKILL.md
    │   └── scripts/docs-path.sh (go.mod docs)
    ├── database-and-models/
    ├── auth-and-authorization/
    ├── validation-and-input/
    ├── queues-and-workflows/
    ├── testing-laravel-go-apps/
    └── inertia-frontend/
```

[Agent workflow docs](/go/docs/development#project-instructions-and-skills)

## Frequently Asked Questions

### Do I need to know Go to use Laravel Go?

Go is quick to pick up, and Laravel Go is built for both human teams and coding agents. Because it follows idiomatic Go and Laravel's conventions, whether you're coming from Laravel PHP or already write Go every day, you'll feel right at home.

### Can I pair React, Vue, or Svelte frontends with Laravel Go?

Yes. Laravel Go ships with [Inertia](/go/docs/inertia) built in, so you can build full single-page apps in React, Vue, or Svelte without maintaining a separate API. New projects come preconfigured with TypeScript, Tailwind CSS, and Vite.

### Does Laravel Go support server-side templating?

Yes. Laravel Go includes built-in [views and templates](/go/docs/views) powered by Go's `html/template`, with layouts, context-aware auto-escaping, and fragment rendering, making it easy to build traditional server-rendered apps or pair your templates with tools like HTMX.

### Can I use packages from the rest of the Go ecosystem?

Yes. Laravel Go is built on `net/http`, so your app is an `http.Handler`, and [standard handlers](/go/docs/handlers#standard-handlers) and [standard middleware](/go/docs/middleware#standard-middleware) from other libraries plug straight in.

### Which Go version does Laravel Go need?

Go 1.27 or later.

### Where can I deploy a Laravel Go app?

Anywhere a Linux server runs. [Laravel Cloud](/cloud) builds and runs Laravel Go apps out of the box with autoscaling, managed queues, and scale-to-zero.

### Is Laravel Go open source?

Yes, open source under the MIT license, just like Laravel PHP.

## Get started

Create a new project with one command and serve your first route in minutes.

```bash
laravel new example-app --go
```

[Get started](/go/docs/installation)

---
Site index: [/llms.txt](/llms.txt) · [/llms.json](/llms.json) · Keyword index: [/llms/keywords.txt](/llms/keywords.txt) · [/llms/keywords.json](/llms/keywords.json) · A–Z roots: `/llms/keywords/{a..z}.txt` / `.json` (e.g. [A](/llms/keywords/a.txt)) · Related leaves: [G-GO](/llms/keywords/g-go.txt), [FM-FZ](/llms/keywords/fm-fz.txt), [B-BI](/llms/keywords/b-bi.txt) · Report doc issues: [/feedback.md](/feedback.md)
