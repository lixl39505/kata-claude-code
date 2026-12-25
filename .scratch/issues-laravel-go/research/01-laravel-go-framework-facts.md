# 「Laravel Go」框架事实核查 — 研究发现（issues-laravel-go 票 01）

- 研究日期: **2026-12-25**（所有来源当日核实）
- 对象: 用户所称「Laravel Go」——纯 Go 后端框架（Laravel 风格）
- 方法: 官方文档 raw markdown 逐字研读（laravel.com/go/docs 0.x 全量 + goravel/docs master 全量）+ GitHub 仓库 / 发布页 / Go module proxy 实测 + **关键源码级核查**（go-framework `db/sqlite/sqlite.go`、goravel/framework `testing/http/test_request.go` 与 `session` 包、goravel/sqlite 全仓、goravel/gin `route.Test`）
- 下载留存: `tmp/research/laravel-go-docs/`（Laravel Go 官方文档 md）与 `tmp/research/goravel-docs-sources/`（goravel 官方文档 md + v1.19.0 骨架源码），均为主源原文，可供复核

---

## TL;DR

1. **「Laravel Go」字面对应的是 Laravel 官方 2026-11 新发布的产品**：官方名 **Laravel Go / Laravel for Go**，模块 `go.laravel.com`，仓库 `github.com/laravel/go-framework`（+ 应用骨架 `github.com/laravel/go`），当前 **beta，版本线 0.x，latest v0.5.0（2026-12-22）**。goravel（goravel.dev，v1.19，2021 年起）是另一个项目——社区语境的「Go 版 Laravel」，官方名就叫 Goravel，其安装文档现在明确把自己与官方 Laravel for Go 区分开。**两个候选都已钉死，7 问逐一双答**；栈决策票（03）落笔前需用户确认指代（默认按字面 = 官方 Laravel Go 理解）。
2. **官方 Laravel Go 对 issues-hono 行为基线的支撑面非常齐**：`routes/api.go` 状态less API 轨 + `APIPrefix: "/api/v1"`、`routes/web.go` 会话轨（httpOnly cookie + `sessions` 表 database 驱动为一等默认）、SQLite 纯 Go 一方驱动（modernc.org/sqlite，**`sqlite::memory:` 一等支持，测试每 client 一内存库**）、迁移幂等（`migrations` 表记账 + 前向 only + 测试库自动迁移重建）、html/template 自动转义 + **`.Fragment("form")` + `HX-Request` 判定的官方 htmx 片段模式**、错误经 `StatusCode()` 方法/`web.Error` 统一转 HTTP（API 轨恒 JSON）+ RFC 7807 钩子、测试 `tests.New(t)` **不起真端口全链路**。
3. **两处与基线不同的硬事实**：Laravel Go 密码 hash **只有 bcrypt**（无 argon2；基线 hono 应用用 node:crypto argon2）；goravel 密码 hash **Argon2id + Bcrypt 双驱动、默认 Argon2id**（与基线一致）。另：goravel **无内建数据库会话驱动**（只有 file + custom），会话表需自实现 driver 接口。
4. goravel 侧关键事实：v1.19.0（2026-12-22），Go 1.26，~Q2/Q4 出 major、周级 patch、每版 12 个月 bug 修复；ORM 为 GORM 封装 + 独立驱动包（`goravel/sqlite` 基于 ncruces/go-sqlite3 纯 Go）；测试 `s.Http()` 走 `httptest.NewRecorder + ServeHTTP`，同样不起真端口；文档 **0 条 htmx 提及**。

---

## 0. 身份甄别（问题 1）

「Laravel Go」这个名称在 2026-12 当下存在两个现实指涉，均已按官方源钉死：

### 候选 A：官方 Laravel Go（名称字面精确匹配）

| 事实 | 值 | 来源 |
| --- | --- | --- |
| 官方名 | **Laravel Go**（行文亦作 Laravel for Go） | [laravel.com/go](https://laravel.com/go) 官方产品页，标题 "Laravel Go: the full-stack Go framework" |
| 框架仓库 | [github.com/laravel/go-framework](https://github.com/laravel/go-framework)（MIT，2026-11-10 创建，860 stars，仓库描述 "Laravel Go is a web application framework for building ambitious applications."） | gh repo view 实测；仓库 README |
| 应用骨架仓库 | [github.com/laravel/go](https://github.com/laravel/go)（branch `0.x`，2026-11-10 创建；含 AGENTS.md / CLAUDE.md / .agents、handlers/ models/ services/ 等） | gh api 实测；[Upgrading 文档](https://laravel.com/go/docs/upgrading) 引用 `raw.githubusercontent.com/laravel/go/0.x/...` |
| Go module | `go.laravel.com`（go.mod `go 1.27`；子包 `go.laravel.com/db/sqlite`、`/db/postgres`、`/db/mysql`、`/session`、`/hash`、`/web`、`/auth`、`/validation` 等） | [go.mod @ v0.5.0](https://github.com/laravel/go-framework/blob/v0.5.0/go.mod)；pkg.go.dev/go.laravel.com |
| 当前版本线 | **0.x，beta**（官方 warning 原文: "Laravel for Go is currently in beta. Releases before 1.0 may include breaking changes to APIs and configuration."，Installation 与 Upgrading 文档同句） | [Installation](https://laravel.com/go/docs/0.x/installation.md)、[Upgrading](https://laravel.com/go/docs/0.x/upgrading.md) |
| latest | **v0.5.0，2026-12-22**（tag v0.5.0；GitHub 仓库无 Releases 页，只有 tags） | Go proxy `@latest`（回传 VCS: github.com/laravel/go-framework, Ref refs/tags/v0.5.0） |
| 发布节奏 | v0.1.0 (2026-12-02) → v0.1.1 (12-03) → v0.1.2 (12-03) → v0.2.0 (12-04) → v0.3.0 (12-08) → v0.4.0 (12-16) → v0.5.0 (12-22)——三周 7 个 tag，双周级 minor + 天级 patch，beta 期明确「pre-1.0 可能 breaking」 | Go proxy `@v/*.info` 逐 tag 实测；[CHANGELOG.md](https://github.com/laravel/go-framework/blob/v0.5.0/CHANGELOG.md) |
| 技术基底 | Go 标准库 `net/http`（"Your application is an `http.Handler`"，可用生态内任意 net/http 中间件）；依赖 pgx v5 / go-sql-driver/mysql / go-redis / godotenv / rs/cors / OTel / golang.org/x/crypto | [Installation](https://laravel.com/go/docs/0.x/installation.md)；go.mod |
| 与 goravel 关系 | 无从属关系。goravel 安装文档单方声明: "Laravel has released Laravel for Go, which brings Laravel's structure to Go. That's the goal Goravel started with. Goravel continues to be maintained." | [goravel Installation](https://goravel.dev/getting-started/installation/) §Project Status |

### 候选 B：goravel（俗称「Go 版 Laravel」的社区框架）

| 事实 | 值 | 来源 |
| --- | --- | --- |
| 官方名 | **Goravel**（不是 "Laravel Go"；自述 "A Go framework with the structure of Laravel" / "framework style is consistent with Laravel, in tribute to Laravel"） | [goravel.dev](https://goravel.dev/)；[github.com/goravel/goravel](https://github.com/goravel/goravel) README |
| 仓库 | github.com/goravel/goravel（应用骨架）+ github.com/goravel/framework（框架）+ 各驱动独立仓（sqlite/postgres/mysql/sqlserver/gin/fiber…） | GitHub 实测；[Database 文档驱动表](https://goravel.dev/database/getting-started/) |
| 当前版本线 | **v1.19**（Go 1.26，2026-12-21 发布，bug 修复至 2027-12-21）；v1.18（Go 1.25，修复至 2027-07-05）、v1.17（Go 1.24，修复至 2027-02-03）仍在维护；更早版本已出窗 | [Release Notes](https://goravel.dev/prologue/releases/) 版本支持表 |
| latest | 骨架仓 v1.19.0（2026-12-22，Latest）；framework v1.19.0（2026-12-21）；三条线同期 patch（v1.18.2、v1.17.5 均 2026-12-16/17） | `gh release list --repo goravel/goravel` / `goravel/framework` 实测 |
| 发布节奏 | 官方原话: "releases ship in ~Q2 or ~Q4 if there are major features, while patch releases may be released as often as every week. Patch releases should never contain breaking changes."；每版 bug 修复 12 个月 | [Release Notes §Versioning/Support Policy](https://goravel.dev/prologue/releases/) |
| 成熟度 | 2021 年起（Copyright © 2021-2026），4,858 stars（官网首页数字），43 contributors；已到 v1.19，API 稳定面远大于 0.x beta | [goravel.dev](https://goravel.dev/) |
| 安装 | `go install github.com/goravel/installer/goravel@latest` → `goravel new blog`；或 clone 骨架；Go >= 1.26；v1.19 起另有 Goravel Lite（`goravel/goravel-lite`，`artisan package:install Route/Orm/...` 按需装 facade） | [Installation](https://goravel.dev/getting-started/installation/) |

**甄别结论**: 用户名称「Laravel Go」与官方产品 A 精确同名；goravel 的官方名不叫 Laravel Go（它是候选 A 出现之前社区默认的「Go Laravel」）。**若指官方产品** → 版本线钉 0.x beta v0.5.0；**若用户实际指 goravel**（比如听闻它是"Laravel 风格 Go 框架"而误称）→ 版本线钉 v1.19。此分叉须在 03 号栈决策会话中由用户裁定，本票不对指代下最终断言。

---

## 1–7 逐问·官方 Laravel Go

### Q2 官方实践指南（结构 / 路由中间件 / 校验 / 错误 / 配置）

**项目结构约定**（[Directory Structure](https://laravel.com/go/docs/structure)）：骨架目录 `bootstrap/app.go`（唯一配置入口，`Options()` 声明 routes/drivers/middleware/migrations/commands/services）、`routes/`（web.go / api.go / channels.go）、`handlers/`（按资源分包，`handlers/posts`）、`models/`、`services/services.go`（`Services` struct + `New(env)` + `From(ctx)`，显式禁 `middleware` 包名以免与框架冲突）、`database/{migrations,schema,seeders,factories}`、`resources/views`、`tests/feature`。module 名恒为 `app`（"imports of your own packages start with `app/`"）。框架只认 `bootstrap.Options` 里列出的东西（"Laravel doesn't look through your directories"）。

**路由与中间件**（[Routing](https://laravel.com/go/docs/routing) / [Middleware](https://laravel.com/go/docs/middleware)）：
- 双路由文件 `Web` / `API` 经 `laravel.Routes{Web, API, Bare, Health}` 注册；`routes/api.go` 自动加 `/api` 前缀，**`APIPrefix: "/api/v1"` 一行改前缀**（与基线 /api/v1 完全对齐）；`Bare` 路由无会话/无 CSRF/无前缀（webhooks 用）；`Health: "/up"`。
- `web` 组 = 加密 cookie + 会话 + CSRF；`api` 组默认空、stateless、错误恒 JSON。中间件顺序: 全局 → web/api 组 → 路由组 → 路由；`Without(mw)` 按类型剔除。
- handler 签名 `func (r *web.Request) *web.Response`；支持 net/http 标准中间件与 `route.Handle` 挂标准 `http.Handler`；Resource 路由、命名路由（`urls.Route` 生成 URL）、`_method` 表单方法伪装、请求体限 2 MiB/上传 16 MiB、路由 30s 超时、CORS（默认放行 `/api`）。

**请求校验**（[Validation](https://laravel.com/go/docs/validation)）：声明式 struct 规则——`type SignUp struct{...}` + `func (f *SignUp) Rules() validation.Rules { return validation.For(f, rule.Field(&f.Email, rule.Required, rule.Email), ...) }`，handler 里 `form, err := r.Validate[SignUp]()`；失败自动：浏览器轨 redirect back + flash old input，API 轨 422 + `{"message", "errors": {field: [msgs]}}`。支持嵌套对象（各嵌套类型自带 Rules）、列表 `rule.Each`、条件规则 `rule.When`、自定义规则（`Validate(ctx, field) error`）、消息本地化、Precognition 实时校验。无请求上下文也能 `validation.Validate(ctx, &struct)`（job/command 复用同一套）。

**错误处理惯例**（[Error Handling](https://laravel.com/go/docs/errors)）——与 7 错误码信封高度同构：
- handler 返回 `web.Fail(err)`；业务层只返回普通 `error`，**错误自带 HTTP 语义**: 类型实现 `StatusCode() int` 方法即映射状态码；库错误包 `&web.Error{Status: 503, Err: err}`；一次性用 `web.Errorf(status, msg...)` / handler 内 `web.Abort(status)`、`web.Abortf(status, fmt...)`；整响应自定义用 `web.Responder`（`Respond(r)` 方法）。
- 语义区分「failures（5xx，记日志+report+隐藏消息）」vs「expected outcomes（4xx，不 report，消息直接给客户端）」。
- API 轨（`routes/api.go` 全部 + `r.ExpectsJSON()` 命中者）错误恒 JSON：`{"message": "Not Found"}` 形态；`web.Invalid(field, msg)` 归一为 422 `{"message", "errors"}`。
- **统一信封钩子**: `Errors.Respond` 可对每个错误响应重排 body——官方示例即 RFC 7807 Problem Details（`web.PublicMessage(r, err)` 取安全消息 + `res.WithBody(web.JSON(body))`）；7 错误码信封可直接落在此钩子。
- panic 恢复为 500（自起 goroutine 除外，需走 `r.Background`）；错误页用 `resources/views/errors/404.html`（含 `web.ErrorPage` 数据）；测试可 `AssertError(err)` / `AssertReportedWhere(...)` 直接断言渲染自哪个错误。

**配置与环境变量**（[Configuration](https://laravel.com/go/docs/configuration)）：`.env`（godotenv；进程环境优先于 .env，启动时回灌进程环境）+ 类型化读取 `env.String/Int/Bool/List/Value/Require`（坏值启动即拒并列出全部问题）+ **类型化 `config.Config` struct**（拼错字段是编译错误），代码改配置走 `Configure(cfg, env)` 函数；内置变量表 APP_NAME/APP_ENV/APP_DEBUG/APP_KEY/SERVER_HOST/SERVER_PORT/DATABASE_URL/SESSION_*/CACHE_STORE/QUEUE_CONNECTION/REDIS_URL/LOG_LEVEL 等；自有设置经 `services.New(env)` 构建、`services.From(ctx)` 取用；测试可用 `.env.testing` 与逐测试 `laraveltest.Env` 覆盖。

### Q3 数据层（ORM / SQLite / `:memory:` / 启动幂等迁移）

- **无传统 ORM facade，是一方 generics 数据层**: `db` 包 query builder（`db.Select/SelectOne/Exec`、错误分类 `*db.NotFoundError`、unique/deadlock 判定）+ `model` 包（`model.Query[T]()`、`model.Create/Update/Find[T]`、关系 `WithCount`/`WithWhere` 等，模型是普通 struct）。也可直落 `database/sql`（官方明示兼容 sqlc 类库）。事务 `db.Transaction`（自动回滚、嵌套 savepoint、死锁重试）。来源: [Database](https://laravel.com/go/docs/database)、[Models](https://laravel.com/go/docs/models)、[Query Builder](https://laravel.com/go/docs/queries)。
- **SQLite 一方驱动**: `go.laravel.com/db/sqlite`，**源码级确认**（[db/sqlite/sqlite.go @ v0.5.0](https://github.com/laravel/go-framework/blob/v0.5.0/db/sqlite/sqlite.go)）: 基于 **modernc.org/sqlite（纯 Go，无 CGO/无 C 编译器）**；URL scheme `sqlite:`；`sqlite:storage/database.sqlite` 相对 base path，绝对路径 `sqlite:///var/data/app.sqlite`；首次连接自动建文件（目录须已存在）；自动开启 `foreign_keys(1)`、`busy_timeout(5000)`、UTC 时间格式、写事务 `immediate`、文件库 WAL、`_dqs=0`（双引号恒为标识符，防误读）。
- **`:memory:` 一等支持（源码级确认，同文件注释）**: "`sqlite::memory:` opens an in-memory database that lasts for the lifetime of the pool. An in-memory pool holds one connection, so a query outside an active transaction waits until that transaction ends or its context is canceled."——单连接语义对 hono 基线的「`:memory:` 测试库」正好等价（单写者，无并发串扰）。
- **迁移**（[Migrations](https://laravel.com/go/docs/migrations)）: Go 函数式迁移（`database/migrations/*.go` + `migrations.go::All` 显式列表，`make:migration` 自动追加）；**forward-only、无 down/rollback**（改错就写新迁移）；每条迁移连同 `migrations` 表记账**单事务执行**（PG/SQLite 失败干净回滚，可重跑 → **`migrate` 天然幂等**）；`migrate:status` / `migrate:fresh --seed` / `--database` 选连接；schema dump 压缩（`schema:dump --prune`，dump 嵌入二进制，新库先灌 dump 再补迁移）；迁移编进二进制（`./app migrate --force` 部署即迁）。
- **「启动时幂等自动迁移」: 框架默认不做**。lifecycle 文档明确 "nothing runs yet"（Options 只声明）；部署模型是 deploy 步骤跑 `./app migrate --force`（[Deployment §Running migrations](https://laravel.com/go/docs/deployment)，多实例并发由数据库锁保证单次）。要基线式「main() 里 migrate → seed → 监听」，可在 `laravel.Run` 前以编程方式调用 migrate 命令（console 命令体系在 [Console](https://laravel.com/go/docs/console)）；未找到官方「boot 时自动迁移」开关 → 官方没有此模式（非不能，是非默认）。
- 官方迁移 helper 表: `session.CreateTable`（sessions 表）、`cache.CreateTables`、`queue.CreateTables`、`feature.CreateTable`、`workflow.CreateTables`。
- **Seeding**（[Seeding](https://laravel.com/go/docs/seeding)）: `database/seeders` + `db:seed` / `migrate:fresh --seed` / 测试内 `client.Seed("name")` / `laraveltest.SeedOnce("roles")`（测试库首次重建后跑一次并 commit，各测试共享）；另有 model factories（`client.Create(factories.User)`）。Bootstrap-Admin 式种子（幂等跳过）需自写（查无则插），框架无此概念。

### Q4 模板 / 视图（htmx SSR）

- 官方视图 = **Go `html/template`**（[Views](https://laravel.com/go/docs/views)、[Templates](https://laravel.com/go/docs/templates)）: `.html` 落 `resources/views`，`web.View("users.index", IndexPage{...})` 返回；**上下文感知自动转义**（"escapes every value for the place it appears—HTML text, an attribute, or a URL"），受信 HTML 显式 `template.HTML`（官方警告不得用于未转义用户输入）；布局 = layout + `{{block "content" .}}` 填充，组件目录 `resources/views/components`，嵌套点号名 `admin.profile`；`view.Render(r, name, data)` 渲染为字符串、`view.Share` 中间件级共享、`{{user}}`/`csrfField`/`old`/`error` 等内建 helper、`app.ViewFuncs` 注册自定义函数。
- **htmx 片段渲染是一等文档特性**（[Views §Rendering fragments](https://laravel.com/go/docs/views#rendering-fragments)）：同一视图内 `{{define "form"}}...{{end}}`，`web.View("posts.create", "").Fragment("form")` 只渲染该 block；**官方示例明确按 `HX-Request` 请求头判定整页 vs 片段**：
  ```go
  res := web.View("posts.create", "")
  if r.Header.Get("HX-Request") != "" { res = res.Fragment("form") }
  ```
  并给出 htmx 表单校验失败回片斯的完整模式（`errors.AsType[*web.InputError]` → `.Fragment("form").WithErrors(invalid).WithStatus(422)`，附「htmx 默认不交换 422、需按官方文档配置」的提示）。产品页 FAQ 原文: "includes built-in views and templates powered by Go's html/template, with layouts, context-aware auto-escaping, and **fragment rendering**, making it easy to build traditional server-rendered apps or **pair your templates with tools like HTMX**."
- **边界（如实）**: 官方无 `HX-Target` / `HX-Push-Url` 之类的 htmx 语义 helper——片段 vs 整页判定只有 `Fragment(name)` + 手读 `HX-Request` 头；基线八条交互模式里「`HX-Target` 判定」「`HX-Current-URL` 恢复状态」等仍需自行读头实现（方法不变，只是无官方糖）。无独立 htmx 指南页，内容都在 Views/Templates 两页内。
- 新应用默认前端是 Inertia + React/TS/Tailwind/Vite（需 Node 构建）；**但 views/templates 路径不依赖前端构建**——模板即 `html/template` 文件，可整体走纯 SSR（debug 模式磁盘热载，生产 embed 进二进制启动时全量解析、语法错误启动即崩）。零构建红线若沿用，Inertia/Vite 部分不启用即可，但骨架默认带（需裁剪）。

### Q5 会话与认证

- **会话**（[Session](https://laravel.com/go/docs/session)）: 驱动 `database` / `redis` / `file` / `cookie` / `memory`；**新应用默认 `database`（`sessions` 表）**，官方迁移 helper `session.CreateTable(ctx)` 一步建表（`user_id` nullable+index、记录 IP 与 user-agent、`SESSION_CONNECTION`/`SESSION_TABLE` 可改）；过期清理自动（2/100 请求 lottery，`cfg.Session.Lottery` 可调）。**cookie 默认**: `SESSION_COOKIE`（默认 `<app>_session`）、`SameSite` 默认 **lax**、`Secure` 默认「请求经 HTTPS 才开」；**httpOnly 官方明示默认开启**（[Cookies 文档](https://laravel.com/go/docs/cookies) 原文: "cookies inherit the `Path`, `Domain`, `Secure`, and `SameSite` defaults from your session configuration, and the `cookie` functions **enable `HttpOnly`**"）；`web` 组所有出站 cookie 经 `EncryptCookies` 用 APP_KEY 加密防篡改——**「SQLite 会话表 + httpOnly cookie」是官方默认形态，与基线完全同构**。`StartSession` 中间件挂在 `web` 组（`api` 组 stateless 不起会话，会话 API 在无会话路由上 panic，需 `r.HasSession()` 防御）；登录自动 Regenerate、登出 `auth.Logout` 自动 `Invalidate`；自定义存储实现 `session.Store`（Read/Write/Destroy + 可选 GC/UserSessions）。注意: config 表中 `SESSION_DRIVER` 未设置时的兜底默认是 `cookie`，骨架 `.env.example` 显式设 `database`。
- **密码 hash**（[Hashing](https://laravel.com/go/docs/hashing)）: **仅 bcrypt**（`go.laravel.com/hash`，x/crypto 实现），`hash.Make/Check/NeedsRehash`，`BCRYPT_ROUNDS` 默认 12（测试自动 4），72 字节上限（`hash.ErrTooLong` + `hash.Password` 校验规则）。**无 argon2**——与 hono 基线（node:crypto argon2）不同，需在栈决策时明示接受 bcrypt 或自接 argon2 库。
- **登录/认证**（[Authentication](https://laravel.com/go/docs/authentication)）: 会话认证一等（`auth.Attempt` 恒时失败防枚举、`AttemptThrottled` 按登录名+IP 限速、remember token、`auth.Authenticate` 中间件、`RedirectIfAuthenticated`、改密踢其他设备、auth 事件系）；**API Token/Bearer 是官方一等场景**（§Stateless authentication）: request guard 函数 + `r.BearerToken()` + **官方建议 token 存 SHA-256 hash**（"A SHA-256 hash is enough for a long random token... the database can look a row up by it"，官方示例即 `Authorization: Bearer` → sha256 → 按 hash 查 users 行）+ `auth.Via(guard)` 中间件，`.Or(...)` 链多 guard、`.OrSession()` 回落会话、`.Optional()` 放行游客。**注意**: `web` 组路由有 CSRF 且 state-changing 方法强制校验——「同一路由双凭证（Bearer+会话）」官方建议放 `api` 组（`.OrSession()` 只建议在跑 `auth.Session` 的 web 路由用，且要处理 CSRF）；这与基线「API 轨两类凭证等价接受」的语义一致，落点在 api 组。

### Q6 测试

- **不起真端口全链路: 官方一等模式**（[Testing](https://laravel.com/go/docs/testing) §Introduction 原文）: "You can send HTTP requests through your application's middleware, routing, and handlers **without starting a server**"。`tests.New(t)`（骨架 `tests/tests.go` 提供，`laraveltest.New(t, bootstrap.Options(), opts...)`）构建完整应用返回 `laraveltest.Client`；`client.Get("/").AssertOK().AssertSee(...).AssertHeader(...)` 链式断言；每测独立 app（独立 services/clock/sessions/config），支持 `t.Parallel()`、`-race`。
- **`:memory:` 每测试一库 + 事务回滚**（§Testing the database 原文）: "On SQLite, **each client gets a new database in memory instead**"；PG/MySQL 则借用编号副本库（`laravel_test_1`...，跨包并行不冲突）；每个 client 事务内跑请求+工厂+直调代码，测试结束回滚（应用自身事务变 savepoint）；库副本跨 run 复用、代码/迁移变更才重建（schema dump 加速）；`laraveltest.RefreshDatabase` 一行接入。**与 hono 基线「`:memory:` 程序化迁移、不起真端口、`app.request()` 内存调用」逐条同构**。
- 默认测试环境覆盖（骨架 `tests/tests.go`）: `SESSION_DRIVER=memory / CACHE_STORE=memory / QUEUE_CONNECTION=sync / BCRYPT_ROUNDS=4 / APP_DEBUG=true / MAIL_MAILER=log / OTEL_SDK_DISABLED=true`——即框架「测试期换驱动」惯例内建；`.env.testing` 支持；无 `.env` 时 CI 自动补 `APP_KEY` + 内存 fallback。
- 断言面: 状态/重定向/头/内容（`AssertSee` 匹配转义后文本）/验证错误/JSON API（`GetJSON`、`AssertJSONMatches` fluent）/视图（`AssertViewIs`、`AssertViewHas`、`AssertRenders` 整页 HTML 对比）/错误（`AssertError`）/数据库（`AssertDatabaseHas/Missing/Count/Empty`）/fakes（mail/httpclient/queue/storage）/时间旅行（`TravelTo`/`Freeze`）/console 命令（`client.Command`）/Bearer（`WithToken("...")`）/会话（`WithSession`、`AssertSessionHas`）/登录态（`ActingAs(&user)`、`AssertAuthenticatedAs`）。
- 双层组织: 纯函数单测同包直测（无 app），feature 测试 `tests/feature` 全链路——与基线「services 单测 + API 集成」分层一致。Playwright e2e 无官方集成（Go 服务起法自定：`go build` 后配 `webServer.command`，非框架话题）。

### Q7 htmx 协作面

- **官方有 htmx 集成面但无独立指南页**: 产品页 FAQ 明确 "pair your templates with tools like HTMX"；Views 文档 §Rendering fragments 即 htmx 集成指南（`HX-Request` 判定 + 片段 + 校验错误回填 + 422 交换配置提示）；Templates 文档两处回链（块可作片段被 htmx 交换、多表单错误袋）。**没有**官方 htmx 属性 helper/常量包（`HX-Target` 等需原生读写 header）。
- 对比基线: 基线八条交互模式中 1（单一交换区）、2（push-url）、5（form include）、6（MPA 锚点）、7（视图体系）与框架无关可照搬；3、4（服务端分页/片段判定）需自实现但无阻力；htmx 资源自托管（vendored）与基线红线一致——Go 侧等价物是 `route.Static`/`StaticFS` 或 `web.File` 读嵌文件。

---

## 1–7 逐问·goravel（候选 B 对照）

### Q2 官方实践指南

- **结构**（[Directory Structure](https://goravel.dev/getting-started/directory-structure/)）: `app/{console,grpc,http/{controllers,middleware},models,providers,ai}` + `bootstrap/app.go`（`foundation.Setup().WithRouting/WithMiddleware/WithConfig/WithMigrations...Create()`）+ `config/*.go`（**每个 facade 一个 Go 配置文件**，`config.Env("KEY", default)` 读环境变量）+ `database/{migrations,seeders}` + `resources/views` + `routes/web.go` + `tests/`。目录可 `WithPaths()` 改。骨架实测（v1.19.0）: module `goravel`，`go 1.26.10`，默认依赖 framework/gin/postgres/openai 各 v1.19.0。
- **路由**（[Routing](https://goravel.dev/the-basics/routing/)）: `facades.Route().Get/Post/Put/...`，默认驱动 **gin**（官方备选 fiber，`config/http.go` 一行切换）；Group/Prefix/Domain/Resource/Fallback/RateLimiter/Static/StaticFS；`route:list` 命令。**无内置「api 子应用 + JSON 错误恒 JSON」的双轨分组语义**——双轨要自己按前缀组织。
- **中间件**（[Middleware](https://goravel.dev/the-basics/middleware/)）: `app/http/middleware`，`Handle(ctx)` + `Signature()`；全局经 `WithMiddleware`（Append/Prepend/Use/Recover 自定义 panic 恢复）；路由级 `Middleware(...)`、`WithoutMiddleware(...)`。
- **校验**（[Validation](https://goravel.dev/the-basics/validation/)）: Laravel 风格规则串 `ctx.Request().Validate(map[string]any{"title": "required|max:255"})` + Form Request（`make:request`，Authorize/Rules/Messages/Filters/PrepareForValidation）+ `facades.Validation().Make` 手动 + 自定义 rule/filter 对象 + 消息本地化（`lang:publish`）。校验规则 snake_case，丰富（exists/unique 直查库）。
- **错误处理惯例**: **无独立 errors 文档页**（全 docs 树核查，无该页；亦无统一错误信封设施）。惯例是 controller 内手动 `ctx.Response().Json(http.StatusXxx, ...)` / `ctx.Request().Abort(status)`；框架有 sentinel errors（如 `auth.ErrorTokenExpired`、`errors.RouteFacadeNotSet`）供 `errors.Is`；7 错误码信封需完全自建（与 hono 基线的 `lib` 信封层等价工作量）。
- **配置**: `config/*.go` 文件树 + `facades.Config().GetString/GetInt/GetBool(...)` 字符串键取值（无类型化 struct，拼错键运行期才炸——与官方 Laravel Go 的编译期安全相反）；`.env` + `key:generate` / `jwt:secret` / `env:encrypt|decrypt`。

### Q3 数据层

- **官方 ORM = `facades.Orm()`**（[ORM Getting Started](https://goravel.dev/orm/getting-started/)）: **GORM 封装**（模型嵌 `orm.Model`/`orm.SoftDeletes`，gorm tag，JSON 字段 `datatypes.JSONMap`），query 链 `facades.Orm().Query().Where(...).Find(&users)`，事务/软删/全局作用域/工厂齐备；另有 `facades.DB()`（sqlx 裸查询）与 `facades.Schema()`（蓝图建表）。
- **驱动为独立包**（[Database Getting Started](https://goravel.dev/database/getting-started/)）: 官方四库 PostgreSQL / MySQL / SQL Server / **SQLite（github.com/goravel/sqlite）**。**goravel/sqlite 源码级确认**: `go 1.26.0`，依赖 `gorm.io/gorm v1.31.2` + **`github.com/ncruces/go-sqlite3`（WASM 纯 Go，无 CGO）** 经 `gormlite` dialector，DSN = 连接配置的 `database`/`Dsn` 字段直通（`gormlite.Open(r.database)`）。
- **`:memory:`: 未确认**。DSN 直通 ncruces 驱动，标准 SQLite 语义下 `database: ":memory:"` 预期可行（ncruces 驱动本身支持 `:memory:`），**但 goravel 官方文档与骨架均未提及/演示**，无官方背书或示例；采用时需自行验证（列入 03 号决策验证项）。
- **迁移**（[Migrations](https://goravel.dev/database/migrations/)）: `database/migrations` + `make:migration`（Go struct，`Up/Down` + `Signature`，时间戳排序）+ `bootstrap.WithMigrations` 注册 + `./artisan migrate`（`migrate:status/rollback/refresh/fresh`、`migrations` 表记账）；官方示例 `Up` 内 `HasTable` 守卫示范幂等写法。**「启动时幂等自动迁移」非框架行为**（`app.Start()` 起服务，不跑迁移）；编程式执行可用 `facades.Artisan().Call("migrate")`（[Artisan Console](https://goravel.dev/digging-deeper/artisan-console/)），可自组「main 里 migrate → seed → serve」实现基线形态。
- **Seeding**（[Seeding](https://goravel.dev/database/seeding/)）: `database/seeders` + `db:seed`（`--seeder` 指定）+ 测试内 `s.Seed()`；`CallOnce` 幂等 helper（按 db:seed 命令记账）。Bootstrap-Admin 式启动种子同样需自写。

### Q4 模板 / 视图

- 官方 = **`html/template`**（[Views](https://goravel.dev/the-basics/views/)）: `resources/views/*.tmpl`（`{{ define "welcome.tmpl" }}`），`ctx.Response().View().Make("welcome.tmpl", map[string]any{...})`；转义语义继承 `html/template`（文档直链 pkg.go.dev）；partials 用 `{{ template "partials/header.tmpl" . }}` 组合（官方「Reusing A Page Shell」一节）；`facades.View().Make(...).Render()` 请求外渲染、`Share` 全局数据、`LoadViewsFrom/LoadViewsFromFS` 包注册、`WithViewFuncs` 自定义函数、CSRF `{{ .csrf_field }}`；gin/fiber 驱动可换自定义模板引擎（`http.drivers.*.template`）。
- **htmx: 文档 0 条提及**（goravel/docs 全树 en+zh grep 实测）。无片段概念、无 `HX-Request` 判定设施——双轨 SSR 需完全自行组织（如整页视图 + 独立片段视图 + 手读头）。

### Q5 会话与认证

- **会话**（[Session](https://goravel.dev/the-basics/session/)）: `ctx.Request().Session()` + `StartSession` 中间件（**需手动注册**，非默认）；**内建驱动只有 `file`**（骨架 config/session.go 注释原话: "Available Drivers: \"file\", \"custom\""），落库需自实现 `contracts/session/driver`（Open/Close/Read/Write/Destroy/Gc）→ **「SQLite 会话表」无官方现成件**。cookie 属性由 config 驱动（骨架默认: `http_only` 默认 **true**、`same_site` 默认 **lax**、`secure` 默认 false、lifetime 120min）；`WriteCookie` helper 按配置下发（源码核 verify）；注意官方文档写明 `Regenerate/Invalidate` 后**需手动重写 cookie**。测试内置无 memory 会话驱动（file 即落盘）。
- **密码 hash**（[Hashing](https://goravel.dev/security/hashing/)）: `facades.Hash()` **Argon2id + Bcrypt 双驱动**，starter 默认 **Argon2id**；`Make/Check/NeedsRehash`；`config/hashing.go` 选驱动。**与基线 argon2 一致**（此处优于候选 A）。
- **认证**（[Authentication](https://goravel.dev/security/authentication/)）: `facades.Auth(ctx)`，**JWT + Session 双官方驱动**；`Login/LoginUsingID/Parse/User/Refresh/Logout`、guard 多租、`Parse` 自带 Bearer 前缀容忍（"The token can be parsed with or without the Bearer prefix"）；自定义 guard（`facades.Auth().Extend`）与 UserProvider（`Provider`）。**API Token 模式**: 官方语义是 JWT（无状态）而非「自管 token 表 + hash 比对」；基线「token 明文一次性 + SHA-256 hash 落库 + Bearer 查库」需自建中间件（框架不拦，亦不代劳）。

### Q6 测试

- **不起真端口: 成立（源码级确认）**。`s.Http(s.T()).Get("/users/1")`（[HTTP Tests](https://goravel.dev/testing/http-tests/)，"Instead of making real HTTP calls, these methods simulate your application's request cycle internally"）——framework `testing/http/test_request.go` 用 `httptest.NewRequest` + `route.Test(req)`，goravel/gin `route.go::Test` 用 `httptest.NewRecorder()` + `ServeHTTP(recorder, request)`：内存全链路，无监听端口。断言面: `AssertStatus/AssertJson/AssertExactJson/AssertFluentJson/AssertSee/AssertCookie...` 全套 + `Json()/Content()/Cookies()/Headers()/Session()` 直读；`WithHeader/WithCookie(s)/WithSession/WithToken`（**`WithToken` 生成 `Authorization: Bearer <token>`**）/`WithBasicAuth`。
- 组织: `tests.TestCase` + **testify suite**（`make:test` 生成），`.env.testing` 支持；数据库测试走 **Docker**（`facades.Testing().Docker().Database()` 起 postgres 容器 + `database.Migrate()` + `RefreshDatabase`/`Fresh`，Windows 除外）——**`:memory:` 路径无官方设施**（见 Q3 未确认项）；种子 `s.Seed(&seeders.UserSeeder{})`。
- 与基线差异: 无「每测试独立 `:memory:` 库」官方模式（需自组）；testify suite 而非裸 go test；`go test` 原生 runner。

### Q7 htmx 协作面

- **无**。全文档树（en + zh_CN）grep "htmx" 零命中；无集成指南、无辅助件。htmx 引入 = 纯手工（vendored 静态 + 手读请求头 + 自组织片段渲染）。

---

## 对照基线的支撑面小结（供 03 号决策直接引用）

| issues-hono 基线形态 | 官方 Laravel Go | goravel v1.19 |
| --- | --- | --- |
| 双轨 `/api/v1` JSON + htmx SSR | `routes/api.go` + `APIPrefix:"/api/v1"`（stateless、错误恒 JSON）+ `routes/web.go`（会话组）——**双轨分组是官方一等概念** | 双轨自组织（路由无分组语义；无 API 轨专属错误形态） |
| SQLite（`:memory:` 测试库） | 一方驱动 modernc 纯 Go；**`sqlite::memory:` 源码级一等**；测试每 client 内存库 | ncruces 纯 Go 驱动（GORM）；`:memory:` 预期可行但**未确认**（文档零提及） |
| 启动幂等迁移 + 种子 | `migrate` 幂等（单事务记账、失败回滚重跑）；但**默认不在 boot 跑**（deploy 步骤跑）→ 需在 main 里编程式调用 | artisan `migrate`（HasTable 守卫式幂等）；boot 不跑；`facades.Artisan().Call("migrate")` 可编程式 |
| 会话表 + httpOnly cookie（SameSite=Lax） | **官方默认形态**（database 驱动 + `session.CreateTable` + lax/Secure 默认） | 需自实现 session driver（内建仅 file）；cookie 默认 httpOnly=true/lax 一致 |
| Bearer API Token（hash 落库） | 官方 request-guard 模式（`r.BearerToken()` + SHA-256 hash 查库）一等支持 | JWT 为官方无状态方案；自管 token 表需自建 |
| 密码 hash argon2 | **仅 bcrypt**（无 argon2） | **Argon2id 默认** + Bcrypt |
| 7 错误码统一信封 | `StatusCode()` 方法 / `web.Error` / `Errors.Respond` 钩子（官方 RFC 7807 示例即同型信封） | 无信封设施，全自建 |
| 请求校验（两轨共享同一 schema） | struct `Rules()` 一处声明、两轨共用（`r.Validate[T]` / `validation.Validate(ctx,...)`） | 规则串 map + Form Request（两轨可复用但 HTTP 绑定较深） |
| 测试不起真端口全链路 | `tests.New(t)` 一等（含内存库 + 事务回滚 + fakes + 断言链） | `s.Http()` httptest 内存链路成立；测试库走 Docker（`:memory:` 无官方设施） |
| htmx 片段 vs 整页按请求头判定 | **官方 `.Fragment()` + `HX-Request` 判定模式**（无 HX-Target 糖） | 无（零 htmx 提及） |
| 零构建红线（无前端工具链） | 骨架默认带 Inertia+Vite+Tailwind（需裁剪；views 路径本身不依赖构建） | 无前端工具链默认（骨架仅模板目录），更贴近零构建 |
| Agent 协作（AGENTS.md / skills / 版本匹配文档） | **每个新应用自带 AGENTS.md + CLAUDE.md + .agents/skills + 模块内嵌版本匹配 docs/upgrade.md**（官方卖点 "Built for coding agents"） | 无此设施 |

## 稳定性 / 风险提示（决策相关）

- **官方 Laravel Go 处于 0.x beta**：官方明示 pre-1.0 可能 breaking；三周 7 tag 的高速演进 + 内建升级 skill/upgrade.md 缓解但不能消除风险；仓库 2026-11-10 才创建。goravel 已 5 年、v1.19、承诺 patch 无 breaking + 12 个月修复窗口，稳定性占优。
- 官方 Laravel Go 单仓含全部子包（module `go.laravel.com`），引其一引全部——依赖面远大于「按需 driver」（与它官方表述 "your program compiles only the drivers it uses" 并不矛盾，指编译产物不含未用驱动，但 go.mod 依赖图是整仓）。
- 两者的「启动时幂等迁移」都不是 boot 默认；基线形态（main 内 migrate → seed → serve）两边都靠编程式组装，非框架开关。

## 未确认项清单

1. **goravel `:memory:`**：DSN 经 `gormlite.Open` 直通 ncruces 驱动，标准 SQLite 语义预期可用；但官方文档/骨架零提及、无官方示例或测试背书 → **未确认**，采用前须实测。
2. **goravel Lite 细节**（`goravel/goravel-lite`、`artisan package:install` 的可用包清单与版本矩阵）：仅官网首页与安装文档提及，未逐包核查 → 不影响主结论。
3. **官方 Laravel Go 在 `web` 组路由上 Bearer+会话双凭证同路由的 CSRF 兜底细节**：官方明确建议 stateless 走 `api` 组；「web 组 + `.OrSession()` + Bearer」时 state-changing 方法的 CSRF 处理官方只给原则（需自处理或走 api 组），未给出端到端示例 → 落地细节需在实现期验证。
4. **官方 Laravel Go 编程式迁移调用入口的确切 API 形态**：boot 期自动迁移无官方开关已确认；「main 里显式调 migrate」的推荐写法（console 命令程序化调用）文档未演示完整代码 → 实现期需查 console 文档/源码。
5. **goravel 会话落 SQLite 的第三方 driver 包现状**（社区是否已有现成 `contracts/session/driver` 的 sqlite 实现）：未调研（票面只问官方设施，官方无）。

## 主要来源

- 官方 Laravel Go: [laravel.com/go](https://laravel.com/go) · [docs 索引 0.x](https://laravel.com/go/docs) · [go-framework](https://github.com/laravel/go-framework)（tag v0.5.0 源码逐文件核查）· [go 骨架](https://github.com/laravel/go) · Go module proxy（go.laravel.com @v0.1.0–@v0.5.0 元数据）
- goravel: [goravel.dev](https://goravel.dev/)（v1.19 文档全量 raw md）· [goravel/goravel](https://github.com/goravel/goravel)（releases + v1.19.0 骨架源码）· [goravel/framework](https://github.com/goravel/framework)（v1.19.0 testing/session 源码）· [goravel/sqlite](https://github.com/goravel/sqlite)（全仓源码）· [Release Notes](https://goravel.dev/prologue/releases/)
