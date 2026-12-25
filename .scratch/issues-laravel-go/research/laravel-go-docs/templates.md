# Templates

- [Introduction](/go/docs/templates/sections/1-introduction.md)
- [Displaying data](/go/docs/templates/sections/2-displaying-data.md)
    - [Escaping](/go/docs/templates/sections/2-displaying-data.md)
    - [Missing data](/go/docs/templates/sections/2-displaying-data.md)
    - [Passing data to scripts](/go/docs/templates/sections/2-displaying-data.md)
    - [Literal braces](/go/docs/templates/sections/2-displaying-data.md)
    - [Comments](/go/docs/templates/sections/2-displaying-data.md)
- [Expressions](/go/docs/templates/sections/3-expressions.md)
    - [Values, fields, and items](/go/docs/templates/sections/3-expressions.md)
    - [Operators](/go/docs/templates/sections/3-expressions.md)
- [Control structures](/go/docs/templates/sections/4-control-structures.md)
    - [If statements](/go/docs/templates/sections/4-control-structures.md)
    - [Checking values](/go/docs/templates/sections/4-control-structures.md)
    - [Loops](/go/docs/templates/sections/4-control-structures.md)
    - [The loop index](/go/docs/templates/sections/4-control-structures.md)
    - [Setting variables](/go/docs/templates/sections/4-control-structures.md)
- [Layouts](/go/docs/templates/sections/5-layouts.md)
    - [Including views](/go/docs/templates/sections/5-layouts.md)
- [Components](/go/docs/templates/sections/6-components.md)
    - [Component attributes](/go/docs/templates/sections/6-components.md)
- [Laravel's helpers](/go/docs/templates/sections/7-laravels-helpers.md)
    - [Assets with Vite](/go/docs/templates/sections/7-laravels-helpers.md)
    - [URLs](/go/docs/templates/sections/7-laravels-helpers.md)
    - [Head metadata](/go/docs/templates/sections/7-laravels-helpers.md)
    - [Forms and CSRF](/go/docs/templates/sections/7-laravels-helpers.md)
    - [Validation errors and old input](/go/docs/templates/sections/7-laravels-helpers.md)
    - [Users and abilities](/go/docs/templates/sections/7-laravels-helpers.md)
    - [Feature flags](/go/docs/templates/sections/7-laravels-helpers.md)
    - [Session data](/go/docs/templates/sections/7-laravels-helpers.md)
- [Formatting values](/go/docs/templates/sections/8-formatting-values.md)
    - [Working with lists](/go/docs/templates/sections/8-formatting-values.md)
    - [Functions of your own](/go/docs/templates/sections/8-formatting-values.md)
- [Whitespace control](/go/docs/templates/sections/9-whitespace-control.md)
- [Debugging templates](/go/docs/templates/sections/10-debugging-templates.md)

## Sections (37.0 KB full document)

This document is split into addressable verbatim sections (< 35 KB each). The complete unsplit document is available at [full document (37.0 KB)](/go/docs/templates/full.md).

### 1. Introduction (0.9 KB)
Laravel Go views use html/template with conditions, loops, layouts, components, and automatic output escaping, plus helper functions for routing, forms, and assets.
Mentions: `html/template`, `orders`, `views`, `linking`, `shares`, `submission`, `logged-in user`, `layouts`, `logged-in`, `assets`, `functions`, `lists`, `html`, `shows`, `gives`, `routes`
[Section 1 verbatim](/go/docs/templates/sections/1-introduction.md)

### 2. Displaying data (4.0 KB)
Display values with {{.Field}} syntax, use the json filter for JavaScript attributes, backtick strings for literal braces, and config helper for application settings.
Subheadings: Escaping · Missing data · Passing data to scripts · Literal braces · Comments
Mentions: `x-data`, `passing markup`, `escaping`, `blade templates`, `image url`, `alpine`, `literal braces`, `outlook`, `html`, `missing data`, `html/template`, `markup`, `script`, `div`, `attribute`, `plain html`
Symbols: `javascript:`, `#ZgotmplZ`, `<!-- ... -->`
[Section 2 verbatim](/go/docs/templates/sections/2-displaying-data.md)

### 3. Expressions (2.5 KB)
Build expressions with strings, numbers, booleans, list and dict helpers, field/method access, indexing, slicing, and comparison/logic functions like eq, and, or, not.
Subheadings: Values, fields, and items · Operators
Mentions: `database expressions`, `operators`, `arithmetic`, `orders`, `templates`, `arguments`, `functions`, `comparisons`, `items`, `index`, `joins`, `item`, `double`, `quotes`, `january`, `position`
Symbols: `| Comparison:`
[Section 3 verbatim](/go/docs/templates/sections/3-expressions.md)

### 4. Control structures (3.8 KB)
Use if/else conditions with environment checks, range loops with $i and $value variables, setting variables with := and =, and with blocks for safe empty checks.
Subheadings: If statements · Checking values · Loops · The loop index · Setting variables
Mentions: `control structures`, `blade templates`, `loop index`, `orders`, `item`, `checking values`, `setting variables`, `html`, `range`, `time.time`, `map`, `status`, `total`, `break`, `compare`, `script`
Symbols: `IsZero`, `{{if not .ShippedAt.IsZero}}`, `NULL`
[Section 4 verbatim](/go/docs/templates/sections/4-control-structures.md)

### 5. Layouts (3.4 KB)
Define shared HTML structure in layouts with block elements, have pages render the layout with template and define blocks, and extend layouts through nested template inheritance.
Subheadings: Including views
Mentions: `layouts`, `block`, `laravel head`, `layout`, `title template`, `html`, `view exists`, `admin`, `markup`, `page title`, `structure`, `range`, `head metadata`, `views`, `tags`, `social`
[Section 5 verbatim](/go/docs/templates/sections/5-layouts.md)

### 6. Components (2.5 KB)
Create reusable components in resources/views/components, pass data with dict, use render blocks to nest content, and merge component attributes with class/style merging.
Subheadings: Component attributes
Mentions: `components`, `html/template`, `label`, `blade templates`, `template.js`, `invoices`, `html`, `markup`, `block`, `merging props`, `orders`, `attribute`, `class`, `component`, `submit`, `web.view`
[Section 6 verbatim](/go/docs/templates/sections/6-components.md)

### 7. Laravel's helpers (10.5 KB)
Laravel provides view helpers for Vite assets, URL/route generation, CSRF tokens, form field state, authentication, feature flags, session data, and head metadata.
Subheadings: Assets with Vite · URLs · Head metadata · Forms and CSRF · Validation errors and old input · Users and abilities · Feature flags · Session data
Mentions: `helpers`, `laravel helpers`, `methodfield`, `redirect`, `csrftoken`, `viteasset`, `vendorasset`, `vitereactrefresh`, `updatepost`, `csrf field`, `head metadata`, `named routes`, `laravel head`, `flag`, `old`, `csrf`
Symbols: `csrfField`, `csrfToken`, `APP_URL`, `viteAsset`, `vendorAsset`, `viteReactRefresh`, `cspNonce`, `pagination::links`, `_token`, `GET`
[Section 7 verbatim](/go/docs/templates/sections/7-laravels-helpers.md)

### 8. Formatting values (6.5 KB)
Format values with upper, lower, title, date, forHumans, default, pluck, join, and custom functions registered via app.ViewFuncs for strings, numbers, and dates.
Subheadings: Working with lists · Functions of your own
Mentions: `formatting`, `compactforhumans`, `daysleft`, `email`, `helpers`, `forhumans`, `viewfuncs`, `date.date`, `laravel helpers`, `created at`, `groupby`, `date.forhumans`, `time.time`, `plural`, `numbers`, `date.now`
Symbols: `forHumans`, `compactForHumans`, `{{compactForHumans .CreatedAt}}`, `groupBy`, `ViewFuncs`, `daysLeft`, `number.FileSize`, `date.ForHumans`, `app.ViewFuncs`
[Section 8 verbatim](/go/docs/templates/sections/8-formatting-values.md)

### 9. Whitespace control (0.3 KB)
Use {{- and -}} inside template tags to remove surrounding whitespace including newlines for cleaner HTML output.
Mentions: `range`, `html`, `items`
[Section 9 verbatim](/go/docs/templates/sections/9-whitespace-control.md)

### 10. Debugging templates (1.3 KB)
Parse errors stop the application, render errors show the view file and line number, and dump renders values in Go syntax inside <pre> tags only in debug mode.
Mentions: `debugging templates`, `debugging`, `templates`, `dump`, `debug mode`, `shows`, `quantity`, `application starts`, `logged-in user`, `doesn`, `logged-in`, `nullable`, `design`, `error`, `expect`, `html`
[Section 10 verbatim](/go/docs/templates/sections/10-debugging-templates.md)
