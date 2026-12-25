# Authentication — Setting up

> Section 2 of 10 · [← Back to outline](/go/docs/authentication.md) · [← 1. Introduction](/go/docs/authentication/sections/1-introduction.md) · [3. Logging users in →](/go/docs/authentication/sections/3-logging-users-in.md) · [Full unsplit document](/go/docs/authentication/full.md)

<a name="setting-up"></a>
## Setting up

New applications include a `User` model, a migration for the `users` table, and the session middleware in `bootstrap/app.go`, while leaving the login, registration, and logout routes up to your application. The sections below walk through each piece so you can customize them (for example, logging users in by username instead of email).

<a name="your-user-type"></a>
### Your user type

Your user is a [model](/go/docs/models) that implements `auth.Authenticatable`. Its methods return the user's ID, the password's [hash](/go/docs/hashing), and the remember token. The `User` model in new applications, in `models/user.go`, looks like this:

```go
package models

import (
	"strconv"
	"time"
)

type User struct {
	ID              int64      `json:"id"`
	Name            string     `json:"name"`
	Email           string     `json:"email"`
	EmailVerifiedAt *time.Time `json:"email_verified_at"`
	Password        string     `json:"-"`
	RememberToken   *string    `json:"-"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

func (u User) AuthIdentifier() string {
	return strconv.FormatInt(u.ID, 10)
}

func (u User) AuthPassword() string {
	return u.Password
}

func (u User) AuthRememberToken() string {
	if u.RememberToken == nil {
		return ""
	}

	return *u.RememberToken
}
```

The `json:"-"` tags keep the password hash and the remember token out of every page and JSON response that holds a user, so keep them when you add fields of your own.

The `users` table needs a `password` column and a nullable `remember_token` column. The [migration](/go/docs/migrations) in new applications creates both:

```go
package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createUsersTable(ctx context.Context) error {
	return schema.Create(ctx, "users", func(table *schema.Blueprint) {
		table.ID()
		table.String("name")
		table.String("email").Unique()
		table.Timestamp("email_verified_at").Nullable()
		table.String("password")
		table.RememberToken()
		table.Timestamps()
	})
}
```

<a name="the-session-middleware"></a>
### The session middleware

The `auth.Session` middleware keeps the logged-in user's ID in the session, and loads the user on each request. It needs the session, so append it to the `web` group, after `StartSession`. New applications do this in `bootstrap/app.go`:

```go
import (
	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"

	"app/models"
)

Middleware: func(m *laravel.Middleware, cfg *config.Config) {
	m.Web.Append(auth.Session[models.User]{})
},
```

The type parameter names your user type. Without other settings, `auth.Session` finds users in that model's table, and users log in with their email address. To log them in by another column, like a username, set `Username`:

```go
m.Web.Append(auth.Session[models.User]{Username: "username"})
```

If you need to keep specific accounts (like suspended users) out of your application, you may [find users yourself](#finding-users-yourself) or check their account status during [login](#handling-a-failed-login-yourself).

An application has one `auth.Session` middleware, for one user type. For roles such as administrators, store the role on your `User` model and check it in an [ability](/go/docs/authorization).

<a name="finding-users-yourself"></a>
### Finding users yourself

Laravel finds the user who logs in, loads the logged-in user on each request, and stores new passwords with `auth.ModelUsers`, which reads and writes your user model's table. If you need to customize those queries, write a type that embeds `auth.ModelUsers` and replaces the methods you need. For example, if your `users` table has a nullable `suspended_at` column, this type in `models/users.go` excludes suspended accounts:

```go
package models

import (
	"context"

	"go.laravel.com/auth"
	"go.laravel.com/model"
)

type Users struct {
	auth.ModelUsers[User]
}

func (Users) Find(ctx context.Context, id string) (*User, error) {
	user, err := model.Query[User]().WhereNull("suspended_at").Find(ctx, id)

	return auth.Found(&user, err)
}

func (Users) FindForLogin(ctx context.Context, email string) (*User, error) {
	user, err := model.Query[User]().WhereNull("suspended_at").WhereEq("email", email).First(ctx)

	return auth.Found(&user, err)
}

func (u Users) FindByEmail(ctx context.Context, email string) (*User, error) {
	return u.FindForLogin(ctx, email)
}
```

Then register the type in `bootstrap/app.go` with your user type as the type parameter:

```go
Users: []laravel.UserProvider{laravel.Users[models.User](models.Users{})},
```

Laravel then uses your type everywhere it finds users: logins through `auth.Session`, routes authenticated by a [request guard](#stateless-authentication), [password resets](/go/docs/passwords), and [email verification](/go/docs/verification). A suspended user who was already logged in is logged out on their next request.

<a name="naming-pages"></a>
### Naming pages

Laravel needs to know which routes serve a few core authentication pages, so it can redirect guests to your login form and build password reset and email verification links. Laravel finds each of these pages by its [route name](/go/docs/routing#named-routes), so give the routes your application has these names:

| Route name | Page | Who sends users there |
| --- | --- | --- |
| `login` | The login page | [`Authenticate`](#redirecting-guests), for guests |
| `dashboard`, or else `home` | The logged-in user's home | [`RedirectIfAuthenticated`](#pages-for-guests-only), for logged-in users |
| `password.reset` | The form that sets a new password | The link in [password reset emails](/go/docs/passwords#sending-reset-links) |
| `verification.notice` | The page that asks the user to verify their email | [`RequireVerifiedEmail`](/go/docs/verification#requiring-a-verified-email) |
| `verification.verify` | The handler that verifies the email | The link in [verification emails](/go/docs/verification#sending-verification-links) |

For example, this route in `routes/web.go` names your login page:

```go
route.Get("/login", sessions.Create).Name("login")
```

You don't need to name every page, only the ones your application has. For example, leave out `verification.notice` and `verification.verify` if your users don't verify their email. The links in Laravel's emails fill some parameters of their routes, so the `password.reset` route needs a `{token}` parameter, and the `verification.verify` route needs `{id}` and `{hash}`.
