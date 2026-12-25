# Validation

- [Introduction](/go/docs/validation/sections/1-introduction.md)
- [Validation quickstart](/go/docs/validation/sections/2-validation-quickstart.md)
    - [Defining the input](/go/docs/validation/sections/2-validation-quickstart.md)
    - [Handling the request](/go/docs/validation/sections/2-validation-quickstart.md)
    - [Optional fields](/go/docs/validation/sections/2-validation-quickstart.md)
    - [Fields a request may leave out](/go/docs/validation/sections/2-validation-quickstart.md)
    - [Transforming input fields](/go/docs/validation/sections/2-validation-quickstart.md)
    - [Stopping on a field's first failure](/go/docs/validation/sections/2-validation-quickstart.md)
    - [Validation responses](/go/docs/validation/sections/2-validation-quickstart.md)
- [Displaying errors and old input](/go/docs/validation/sections/3-displaying-errors-and-old-input.md)
    - [Pages with several forms](/go/docs/validation/sections/3-displaying-errors-and-old-input.md)
- [Authorization and rules from the request](/go/docs/validation/sections/4-authorization-and-rules-from-the-request.md)
    - [Authorizing the request](/go/docs/validation/sections/4-authorization-and-rules-from-the-request.md)
    - [Adding rules from the request](/go/docs/validation/sections/4-authorization-and-rules-from-the-request.md)
- [Live validation with Precognition](/go/docs/validation/sections/5-live-validation-with-precognition.md)
- [Validating in a handler](/go/docs/validation/sections/6-validating-in-a-handler.md)
    - [Adding rules in the handler](/go/docs/validation/sections/6-validating-in-a-handler.md)
    - [Adding errors after validation](/go/docs/validation/sections/6-validating-in-a-handler.md)
- [Available rules](/go/docs/validation/sections/7-available-rules.md)
    - [Text and choices](/go/docs/validation/sections/7-available-rules.md)
    - [Sizes and numbers](/go/docs/validation/sections/7-available-rules.md)
    - [Dates and times](/go/docs/validation/sections/7-available-rules.md)
    - [Formats](/go/docs/validation/sections/7-available-rules.md)
    - [Presence and acceptance](/go/docs/validation/sections/7-available-rules.md)
    - [Database records](/go/docs/validation/sections/7-available-rules.md)
    - [Passwords](/go/docs/validation/sections/7-available-rules.md)
    - [Current password](/go/docs/validation/sections/7-available-rules.md)
    - [Files](/go/docs/validation/sections/7-available-rules.md)
- [Conditional rules](/go/docs/validation/sections/8-conditional-rules.md)
- [Nested objects](/go/docs/validation/sections/9-nested-objects.md)
- [Validating lists](/go/docs/validation/sections/10-validating-lists.md)
    - [Contains and distinct](/go/docs/validation/sections/10-validating-lists.md)
- [Custom messages and labels](/go/docs/validation/sections/11-custom-messages-and-labels.md)
- [Custom rules](/go/docs/validation/sections/12-custom-rules.md)
    - [Querying the database](/go/docs/validation/sections/12-custom-rules.md)
- [Validating data without a request](/go/docs/validation/sections/13-validating-data-without-a-request.md)
- [Testing](/go/docs/validation/sections/14-testing.md)

## Sections (80.8 KB full document)

This document is split into addressable verbatim sections (< 35 KB each). The complete unsplit document is available at [full document (80.8 KB)](/go/docs/validation/full.md).

### 1. Introduction (0.8 KB)
Validation checks input from forms and APIs against Go struct rules before processing, redirecting form submissions with errors or returning JSON 422 responses.
Mentions: `email`, `go struct`, `database records`, `rules`, `input`, `form`, `fixing`, `json response`, `dates`, `formats`, `pieces`, `validating`, `client`, `rule`, `addresses`, `numbers`
[Section 1 verbatim](/go/docs/validation/sections/1-introduction.md)

### 2. Validation quickstart (10.4 KB)
Define a struct with json tags and Rules method using validation.For and rule.Field to attach validation rules, then call r.Validate in handlers to check input.
Subheadings: Defining the input · Handling the request · Optional fields · Fields a request may leave out · Transforming input fields · Stopping on a field's first failure · Validation responses
Mentions: `validation quickstart`, `validation`, `email`, `redirect`, `optional fields`, `registeruser`, `edit profile`, `storepost`, `validation responses`, `rules`, `convertemptystrings`, `max`, `not empty`, `validation rules`, `database query`, `unique rule`
Symbols: `is_admin=1`, `TrimStrings`, `ConvertEmptyStrings`, `PATCH`
[Section 2 verbatim](/go/docs/validation/sections/2-validation-quickstart.md)

### 3. Displaying errors and old input (6.1 KB)
Display validation errors through Inertia's errors prop or template helpers like {{errors}} and {{with error}}, with support for named error bags and scoped handler errors.
Subheadings: Pages with several forms
Mentions: `old input`, `old`, `error`, `input`, `error handling`, `email`, `class name`, `login form`, `errorbag`, `htmlfor`, `with errors`, `createpost`, `dontflash`, `loginform`, `form`, `login`
Symbols: `password_confirmation`, `current_password`, `DontFlash`, `r.ValidateIn`, `errorBag`, `_form`
[Section 3 verbatim](/go/docs/validation/sections/3-displaying-errors-and-old-input.md)

### 4. Authorization and rules from the request (5.2 KB)
Use Authorize and Rules methods on forms to check permissions and define request-dependent rules, including rules built from route parameters or conditional logic.
Subheadings: Authorizing the request · Adding rules from the request
Mentions: `rules`, `authorization`, `updateteam`, `auth.allow`, `auth.deny`, `team owner`, `storeorder`, `auth.authorize`, `request hooks`, `redirect`, `storecomment`, `authorizing`, `quantity`, `form`, `updatepost`, `func`
Symbols: `IsAdmin`, `IsPremium`, `model.FromRoute`
[Section 4 verbatim](/go/docs/validation/sections/4-authorization-and-rules-from-the-request.md)

### 5. Live validation with Precognition (7.3 KB)
Enable Precognition on routes with Precognitive() to validate form fields as users fill them out without submitting, testable with WithPrecognition() and AssertSuccessfulPrecognition().
Mentions: `live validation`, `precognition`, `validation`, `storepost`, `withprecognition`, `post json`, `useform`, `withheader`, `validation rules`, `non-nil`, `database writes`, `validatefiles`, `form`, `route middleware`, `enabling precognition`, `authorization checks`
Symbols: `StorePost`, `Precognition: true`, `r.ValidateInto`, `useForm`, `Precognition-Validate-Only: title`, `POST`, `PUT`, `PATCH`, `GET`, `DELETE`
[Section 5 verbatim](/go/docs/validation/sections/5-live-validation-with-precognition.md)

### 6. Validating in a handler (6.0 KB)
Handle validation errors manually with errors.AsType, check web.InputError, and add custom errors after validation using web.InvalidErrors or by chaining WithErrors and WithInput.
Subheadings: Adding rules in the handler · Adding errors after validation
Mentions: `validating`, `storebooking`, `redirect`, `date.date`, `coupons`, `applycoupon`, `inputerror`, `unique rule`, `database records`, `web.fail`, `json response`, `form`, `with errors`, `error bags`, `bags`, `user input`
Symbols: `*web.InputError`, `errors.AsType`, `InputError`, `WithErrors`, `r.ValidateInto`, `r.ValidateInto(&form)`, `ValidateIntoBag`, `r.QueryInto`, `web.InvalidErrors`
[Section 6 verbatim](/go/docs/validation/sections/6-validating-in-a-handler.md)

### 7. Available rules (25.6 KB)
Built-in rules cover text, choices, sizes, numbers, decimals, dates, formats, regex, presence, files, passwords, and database records; most skip missing or blank fields unless rule.Required is set.
Subheadings: Text and choices · Sizes and numbers · Dates and times · Formats · Presence and acceptance · Database records · Passwords · Current password
Mentions: `rules`, `email`, `max`, `updateprofile`, `date.date`, `storeinvitation`, `notin`, `alphadash`, `multiple of`, `pricerange`, `storeproduct`, `dateformat`, `todayorafter`, `storebooking`, `storeappointment`, `updatecontact`
Symbols: `<name>_confirmation`, `password_confirmation`, `AlphaNum`, `AlphaDash`, `ASCII`, `jane_doe`, `DigitsBetween(4, 6)`, `MinDigits(4)`, `MaxDigits(6)`, `also take the constants of an enum type:`
[Section 7 verbatim](/go/docs/validation/sections/7-available-rules.md)

### 8. Conditional rules (1.5 KB)
Use rule.When with Go conditions to apply rules only when another field has a certain value, supporting nested pointers and direct boolean field checks.
Mentions: `conditional rules`, `rules`, `conditional`, `storeshipment`, `go`, `json`, `address`, `string`, `fields`, `matter`, `expression`, `calling`, `optional`, `func`, `form`, `false`
[Section 8 verbatim](/go/docs/validation/sections/8-conditional-rules.md)

### 9. Nested objects (1.8 KB)
Validate nested structs by giving each nested type its own Rules method; nested pointers are optional, errors reported with dot-notation keys like shipping.city.
Mentions: `nested objects`, `nested`, `object`, `email`, `billing address`, `checkout`, `address`, `rules`, `client sends`, `json`, `billing`, `form`, `string`, `func`, `input`, `fields`
[Section 9 verbatim](/go/docs/validation/sections/9-nested-objects.md)

### 10. Validating lists (3.5 KB)
Validate slices with rule.Each for single values and rules method for struct items; use rule.Max to limit list length, rule.AllowedKeys and rule.RequiredKeys for map fields.
Subheadings: Contains and distinct
Mentions: `validating lists`, `lists`, `validating`, `orderitem`, `allowed keys`, `required keys`, `updateroles`, `doesntcontain`, `storeorder`, `quantity`, `locale`, `item`, `rules`, `map`, `json`, `theme`
Symbols: `[]OrderItem`, `OrderItem`, `AllowedKeys`, `RequiredKeys`, `DoesntContain`
[Section 10 verbatim](/go/docs/validation/sections/10-validating-lists.md)

### 11. Custom messages and labels (3.0 KB)
Chain Label to rule.Field and Message to rules to customize field names and error text, with placeholders like :attribute, :min, :max, and :index for dynamic messages.
Mentions: `custom messages`, `email`, `storearticle`, `storetickets`, `label`, `storeuser`, `dateformat`, `allowed keys`, `max`, `rule`, `position`, `tag`, `quantity`, `date.date`, `message`, `localization`
Symbols: `StartsOn`, `EndsOn`, `After(&f.StartsOn)`, `:attribute`, `:min`, `:max`, `:size`, `:value`, `:digits`, `:decimal`
[Section 11 verbatim](/go/docs/validation/sections/11-custom-messages-and-labels.md)

### 12. Custom rules (3.6 KB)
Create custom rules by implementing Validate(ctx, field) error; use field.Fail to reject, field.String() to access value, and return nil to pass.
Subheadings: Querying the database
Mentions: `custom rules`, `rules`, `custom validation rules`, `custom rule`, `rule`, `coupons`, `ctx`, `slug`, `attribute`, `nested objects`, `error handler`, `replace`, `go`, `input`, `validation`, `error`
Symbols: `Input()`, `:attribute`, `:index`, `:position`
[Section 12 verbatim](/go/docs/validation/sections/12-custom-rules.md)

### 13. Validating data without a request (2.8 KB)
Validate non-HTTP data with validation.Validate(ctx, &struct), which runs Rules methods and queries the database, useful for CSV imports and console commands.
Mentions: `validating`, `email`, `console`, `non-nil`, `database query`, `http handler`, `row`, `ctx`, `failed`, `rules`, `exists`, `func`, `failures`, `go`, `range`, `csv`
[Section 13 verbatim](/go/docs/validation/sections/13-validating-data-without-a-request.md)

### 14. Testing (1.4 KB)
Test validation with AssertInvalid, AssertInvalidMessage, AssertValid, and AssertValidIn for named bags; use From() and AssertRedirectBackWithErrors for form submissions.
Mentions: `testing`, `go test`, `redirect`, `assertinvalidmessage`, `assertvalid`, `assertinvalidin`, `email`, `assertinvalidmessagein`, `assertvalidin`, `assert status`, `test client`, `error`, `json response`, `form`, `import`, `validation`
Symbols: `AssertInvalidMessage`, `AssertValid()`, `AssertInvalidMessageIn`, `AssertValidIn`
[Section 14 verbatim](/go/docs/validation/sections/14-testing.md)
