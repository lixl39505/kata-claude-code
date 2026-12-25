# Authentication

- [Introduction](/go/docs/authentication/sections/1-introduction.md)
- [Setting up](/go/docs/authentication/sections/2-setting-up.md)
    - [Your user type](/go/docs/authentication/sections/2-setting-up.md)
    - [The session middleware](/go/docs/authentication/sections/2-setting-up.md)
    - [Finding users yourself](/go/docs/authentication/sections/2-setting-up.md)
    - [Naming pages](/go/docs/authentication/sections/2-setting-up.md)
- [Logging users in](/go/docs/authentication/sections/3-logging-users-in.md)
    - [Attempting a login](/go/docs/authentication/sections/3-logging-users-in.md)
    - [Throttling login attempts](/go/docs/authentication/sections/3-logging-users-in.md)
    - [Remembering users](/go/docs/authentication/sections/3-logging-users-in.md)
    - [Logging in a user you already have](/go/docs/authentication/sections/3-logging-users-in.md)
    - [Handling a failed login yourself](/go/docs/authentication/sections/3-logging-users-in.md)
- [Retrieving the logged-in user](/go/docs/authentication/sections/4-retrieving-the-logged-in-user.md)
- [Protecting routes](/go/docs/authentication/sections/5-protecting-routes.md)
    - [Redirecting guests](/go/docs/authentication/sections/5-protecting-routes.md)
    - [Pages for guests only](/go/docs/authentication/sections/5-protecting-routes.md)
- [Logging out](/go/docs/authentication/sections/6-logging-out.md)
    - [Logging out the current device](/go/docs/authentication/sections/6-logging-out.md)
    - [Logging out other devices](/go/docs/authentication/sections/6-logging-out.md)
- [Changing a password](/go/docs/authentication/sections/7-changing-a-password.md)
- [Stateless authentication](/go/docs/authentication/sections/8-stateless-authentication.md)
    - [Fallback guards](/go/docs/authentication/sections/8-stateless-authentication.md)
    - [Optional authentication](/go/docs/authentication/sections/8-stateless-authentication.md)
- [Events](/go/docs/authentication/sections/9-events.md)
- [Testing](/go/docs/authentication/sections/10-testing.md)

## Sections (34.1 KB full document)

This document is split into addressable verbatim sections (< 35 KB each). The complete unsplit document is available at [full document (34.1 KB)](/go/docs/authentication/full.md).

### 1. Introduction (1.0 KB)
Laravel Go provides session-based authentication via middleware and user queries, plus middleware-based authorization separate from authentication.
Mentions: `email`, `session cookie`, `auth.session`, `from storage`, `request guard`, `social login`, `authentication`, `queries`, `users table`, `microsoft`, `social`, `verifying`, `google`, `addresses`, `perform`, `checking`
[Section 1 verbatim](/go/docs/authentication/sections/1-introduction.md)

### 2. Setting up (6.4 KB)
New apps include a User model implementing auth.Authenticatable with ID, password hash, and remember token methods customizable for email or username login.
Subheadings: Your user type · The session middleware · Finding users yourself · Naming pages
Mentions: `email`, `auth.session`, `wherenull`, `authpassword`, `package migrations`, `finding users`, `naming pages`, `redirect`, `named routes`, `session middleware`, `user model`, `users table`, `logged-in`, `login`, `ctx`, `time.time`
Symbols: `remember_token`, `StartSession`, `auth.ModelUsers`, `suspended_at`, `RedirectIfAuthenticated`, `RequireVerifiedEmail`
[Section 2 verbatim](/go/docs/authentication/sections/2-setting-up.md)

### 3. Logging users in (8.4 KB)
Use auth.Attempt to validate email and password then store the user in session, or auth.Validate and auth.Login separately to handle custom business logic before login.
Subheadings: Attempting a login · Throttling login attempts · Remembering users · Logging in a user you already have · Handling a failed login yourself
Mentions: `logging users`, `logging`, `email`, `auth.attempt`, `rememberfor`, `login form`, `failed login`, `auth.session`, `hash password rule`, `auth.login`, `signup`, `login`, `form field`, `rate.attempt`, `rate.clear`, `loginfailed`
Symbols: `auth.RedirectIntendedRoute`, `auth.RedirectIntended`, `BCRYPT_ROUNDS`, `auth.AttemptThrottled`, `remember_web`, `auth.ViaRemember`, `RememberFor`, `LoginFailed`, `suspended_at`, `SuspendedAt *time.Time`
[Section 3 verbatim](/go/docs/authentication/sections/3-logging-users-in.md)

### 4. Retrieving the logged-in user (3.3 KB)
Retrieve the logged-in user in handlers via r.User[UserType](), in listeners and code via auth.User(ctx), and in views via the user function.
Mentions: `logged-in user`, `logged-in`, `retrieving`, `shared data`, `publishpost`, `ctx`, `currentuser`, `auth.authorize`, `context`, `func`, `listener`, `session middleware`, `go`, `abilities`, `job`, `import`
Symbols: `models.CurrentUser`, `auth.WithUser`
[Section 4 verbatim](/go/docs/authentication/sections/4-retrieving-the-logged-in-user.md)

### 5. Protecting routes (1.5 KB)
Use auth.Authenticate middleware to restrict routes to logged-in users, auth.RedirectIfAuthenticated to protect guest-only pages, and auth.ErrUnauthenticated for inline redirects.
Subheadings: Redirecting guests · Pages for guests only
Mentions: `protecting routes`, `routes`, `redirect`, `login`, `redirecting guests`, `guests`, `route`, `logged-in`, `func`, `group`, `go`, `url`, `routing`, `attach`, `form`, `import`
Symbols: `GET`, `auth.RedirectIntended`, `auth.ErrUnauthenticated`, `auth.RedirectIfAuthenticated`
[Section 5 verbatim](/go/docs/authentication/sections/5-protecting-routes.md)

### 6. Logging out (3.0 KB)
auth.Logout clears session data and remember cookies on all devices, LogoutCurrentDevice clears only the current device, and history encryption prevents back-button restore.
Subheadings: Logging out the current device · Logging out other devices
Mentions: `logging`, `logoutotherdevices`, `device`, `encryption history`, `current password`, `encrypt history`, `update password`, `csrf`, `csrf token`, `password`, `web.fail`, `history encryption`, `password hash`, `cookies`, `func`, `csrf protection`
Symbols: `inertia.ClearHistory`, `auth.LogoutCurrentDevice`, `auth.UpdatePassword`, `auth.CurrentPassword`, `UpdatePassword`
[Section 6 verbatim](/go/docs/authentication/sections/6-logging-out.md)

### 7. Changing a password (1.7 KB)
auth.UpdatePassword hashes and stores a new password, keeps the current device logged in, and logs out all other devices by invalidating stored password fingerprints.
Mentions: `password`, `changing`, `update password`, `hash password rule`, `current password`, `unlocked`, `func`, `hash`, `form`, `web.fail`, `hashes`, `bcrypt`, `device`, `keeps`, `logged-in user`, `logged-in`
Symbols: `auth.UpdatePassword`
[Section 7 verbatim](/go/docs/authentication/sections/7-changing-a-password.md)

### 8. Stateless authentication (3.6 KB)
Write request guards to authenticate API clients via bearer tokens or API keys, use auth.Via() to chain guards with optional or session fallback, and hash tokens with SHA-256.
Subheadings: Fallback guards · Optional authentication
Mentions: `stateless authentication`, `authentication`, `orsession`, `request guard`, `session guard`, `fallback-guards`, `logoutcurrentdevice`, `authentication middleware`, `guests`, `auth.can`, `update password`, `validatecsrftoken`, `api tokens`, `guards`, `optional`, `routes`
Symbols: `api_token`, `Authorization: Bearer`, `LogoutCurrentDevice`, `UpdatePassword`, `.OrSession()`, `ValidateCSRFToken`, `POST`, `PUT`, `PATCH`, `DELETE`
[Section 8 verbatim](/go/docs/authentication/sections/8-stateless-authentication.md)

### 9. Events (2.4 KB)
Listen for auth events like LoggedIn, LoginFailed, PasswordReset, and EmailVerified to hook into authentication lifecycle without changing core logic.
Mentions: `events`, `attemptthrottled`, `logoutcurrentdevice`, `password change`, `email`, `passwordreset`, `login`, `update password`, `reset token`, `verifyemail`, `reset email`, `resetpassword`, `listener`, `logout`, `event`, `logs`
Symbols: `auth.LoggedIn[models.User]`, `LoginThrottled`, `AttemptThrottled`, `AttemptingLogin`, `CredentialsValidated[U]`, `LoginFailed[U]`, `LoggedIn[U]`, `UserAuthenticated[U]`, `LoggedOut[U]`, `CurrentDeviceLoggedOut[U]`
[Section 9 verbatim](/go/docs/authentication/sections/9-events.md)

### 10. Testing (1.6 KB)
Use ActingAs to send test requests as a logged-in user, post credentials to test login itself, and use AssertAuthenticated, AssertAuthenticatedAs, and AssertGuest assertions.
Mentions: `testing`, `go test`, `actingas`, `assertauthenticatedas`, `email`, `assertcookiepresent`, `assertok`, `assertguest`, `failed login`, `login`, `request guard`, `logged-in user`, `logged-in`, `user factory`, `password`, `test client`
Symbols: `ActingAs`, `AssertAuthenticated`, `AssertAuthenticatedAs(&user)`, `AssertGuest`
[Section 10 verbatim](/go/docs/authentication/sections/10-testing.md)
