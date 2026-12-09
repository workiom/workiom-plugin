# Where the page runs, and its calls

Read before you build or change anything on the page: the globals, the query string, internal and external, the security policy, what the page cannot do, and the only calls it may make.

## Where the page runs

The page replaces the form's screen and nothing else.
The form keeps its list, fields, settings and rights.
The page uses the same calls as the web form.

It runs in two ways, from the same files: on its own at the form's link (external forms, the embed code), and
drawn into Workiom through its `mount.js` (internal forms opened in the app, `references/mount.md`). Mounted, the
values below come from Workiom's `ctx`, not from the globals, the query string or the cookie; the kit reads both.

### What the server sets

Before the page's scripts run, the server sets two globals:

- `window.__WORKIOM_API_BASE__`: call the API there.
- `window.__WORKIOM_FORM__ = { token, isPrivate }`. It is frozen.

`token` is the form link's short code.
Use it for every `token=` and `formToken=` in `page-and-calls.md`.
Ignore `token` and `shortToken` in `GetByToken`'s answer.

### The link's query string

Read it from `location.search`.

| Key | Meaning |
|---|---|
| `lang` | `en`, `ar` or `tr`: the web form's languages. Any other value means English. |
| `embedded=true` | The page is inside the embed code's frame. |
| `e=YYYYMMDD` | An end date that some shared links carry. |
| `<field id>=<value>` | A link variable: a starting value for that field. |

- Without `lang`, an external page follows the browser's language.
- Without `lang`, an internal page follows the member's language: the `Abp.Localization.CultureName` cookie.
- Only Arabic is right to left.

### External form (`isPrivate: false`)

- Anyone with the link can open it.
- The page is served sandboxed.
- It has no origin: calls go out with `Origin: null` and no credentials.
- It sends no sign-in and reads no cookies. `document.cookie` throws there, and CORS refuses `Authorization`.
- A 401 on an external page is not "sign in" (`sending-errors.md`).

### Internal form (`isPrivate: true`)

- Only members who may open the form can open it (`mcp-and-rights.md`).
- Anyone else gets the sign-in page or a "no access" page.
- Read the `Abp.AuthToken` cookie before every call.
- Send it as `Authorization: Bearer <token>`. Send only that.
- Reading it each time picks up a new sign-in made in another tab.
- Mounted in Workiom: send `ctx.headers()` instead, and call `ctx.onAuthExpired()` once on a 401 that means "sign
  in" (not `FormIsDisabled`). The kit does both.

### The form's kind

- A vibe form's kind is locked: once it has a page, it stays internal or external (`references/editing.md` for a
  switch).
- The server still tells the page the kind on every request. Branch on `isPrivate` while the page runs: the kit's
  `context.isPrivate` (the global on its own, `ctx.form` mounted).
- Never branch when the page is built, so the same templates serve both kinds.

### When the link opens the page

The link opens the page only while all of these hold:

- The form is on and not expired.
- The link has not been reset.
- The page is published.
- The workspace has Vibe apps.

Otherwise the link shows the normal form.
The normal form says when the form is off or expired.

### Embedding

- Any site may embed an external page.
- Only the workspace may embed an internal page.
- How the embed code frames the page: `form-and-design.md`.

### What the page cannot do

On every page:

- Load anything from outside. Bundle every script, style, font, icon and image.
  - That rules out CDNs, Google Fonts, Google Maps or Places, video embeds and IP lookups.
- Submit a native `<form>`. Use `fetch`.
- Upload straight to storage, as the web form can. The upload calls in `page-and-calls.md` always work.
- Link its own files by absolute path. `/style.css` is the workspace root. Use `style.css`.

On external pages only (the sandbox):

- No cookies, `localStorage`, `sessionStorage` or IndexedDB: they throw. Keep state in memory.
- No new tabs or pop-ups.
- `alert` and `confirm` are ignored.
- No geolocation.
- No workspace settings (time zone, number format, features): only the calls in `page-and-calls.md` answer.

### The security policy the server sends

- `default-src 'none'`.
- Scripts and styles: from the page itself. Inline is allowed.
- Images: from the page, `data:`, `blob:` and the API.
- Fonts: from the page.
- Calls: to the page and the API.
- `form-action 'none'`.
- External pages are sandboxed on top of that.

## The calls and their answers

Call the API at `window.__WORKIOM_API_BASE__` (mounted: `ctx.apiBase()`).
`token` and `formToken` are `window.__WORKIOM_FORM__.token` (mounted: `ctx.form.token`).

### The calls

| Step | External page | Internal page |
|---|---|---|
| Load the form | `GET /api/services/app/Forms/GetByToken?token=` | same |
| A linked list's fields (cascades) | `GET /api/services/app/Lists/GetListForPublicForm?token=&listId=` | same |
| Chosen fields of a linked list | `GET /api/services/app/Fields/GetForPublicForm?token=&ListId=&FieldsIds=<id>&FieldsIds=<id>` | same |
| Pick records | `POST /api/services/app/Data/LookupForPublicForm?token=&isMobile=false` | same |
| Formulas | `POST /api/services/app/Data/CalculatePublicFormCalculatedFieldValue?formToken=` | same |
| Find people | not available | `POST /api/services/app/CommonLookup/FindUsersWithToken` with `{ filter, maxResultCount }` |
| The member | not available | `GET /api/services/app/Session/GetCurrentLoginInformations` |
| Upload a file or signature | `POST /File/UploadForPublicForm?token=` (multipart, any part name) | `POST /File/Upload` |
| Show an uploaded file | `GET /File/DownloadForPublicForm?token=&fileId=` | The member's own uploads: `GET /File/DownloadFile?id=` with the bearer. Form images: as external. |
| Send | `POST /api/services/app/Data/SubmitPublicForm?formToken=` | `POST /api/services/app/Data/SubmitPrivateForm?formId=<result.id from GetByToken>` |

### Rules for every call

- Every answer is `{ success, result, error }`.
- Check `success` as well as the HTTP status. An upload can fail with HTTP 200 and `success: false`.
- Send `Accept-Language` with the language the page shows.
  - That is `lang`, else the browser's language or the member's (`page-and-calls.md`).
  - The server then answers in that language (checked with Arabic, Turkish and English).
- Internal pages add `Authorization: Bearer <Abp.AuthToken cookie>`, read before every call.
- External pages send no sign-in.
- Use only these calls.
  - An external page can reach only these calls: CORS refuses the rest.
  - On an internal page, other calls would bypass the form.
  - That covers the record calls of normal vibe apps: `Data/All`, `Create`, `UpdatePartial`, `User/GetAll`.

### Rules for single calls

- Call `GetByToken` once per page load. Every call counts as a view of the form.
- Always send `isMobile=false` to the picker call.
  - Without it, picker items are only `{ name: <id>, value: <primary text> }`.
- The send takes the values of `fields-and-values.md` as its body.
  - It carries the `Idempotency-Key` header (`sending-errors.md`). The sandbox may send that header.

### What the calls answer

| Call | Answer |
|---|---|
| `GetByToken` | The form: `form-and-design.md` and `fields-and-values.md`. |
| `GetListForPublicForm` | `result.fields[]`: the linked list's fields the form may use. Each is shaped like `field` in `fields-and-values.md`. Find the primary field by `isPrimary`. |
| `GetForPublicForm` | `result[]`: the asked fields. Each is shaped like `field` in `fields-and-values.md` (required flag, defaults, options, file limits). With no `FieldsIds` it answers the primary field. |
| `LookupForPublicForm` | `result.items[]`: `linked-records.md`. |
| `CalculatePublicFormCalculatedFieldValue` | `result`, keyed by field id: `fields-and-values.md`. |
| `FindUsersWithToken` | `result.items[]`, each `{ id, name, surname, fullName, emailAddress, isActive }`. A saved person value spells it `fullname`. |
| `GetCurrentLoginInformations` | `result.user`: `{ id, name, surname, emailAddress }`. |
| Upload and download | `fields-and-values.md`. |
| Send | The saved record, and the errors: `sending-errors.md`. |

## Do not apply these `workiom-vibe-apps` rules

That skill teaches signed-in app pages. For a form page these rules do not hold:

- **Sign-in.** No `getCookie` / `workiomHeaders` pattern, no `Abp.TenantId`, no redirect to sign-in on 401.
  - External pages send no sign-in and read no cookies. Internal pages send only the bearer.
  - A 401 on an external page is not "sign in" (`references/sending-errors.md`).
- **Calls.** No `Data/All`, `Create`, `UpdatePartial`, `User/GetAll` or any other record call.
- **Values.** No "labels only" for options, no bare email text as a person's value, no bare ids for links,
  no PascalCase file object.
  - Use `references/fields-and-values.md`.
  - A person is sent as the user id, or as the web's `{ id, fullname, emailAddress }`.
  - Sending `emailAddress` inside that object is fine. Showing an email on the page is not.
- **Fields.** No schema frozen at build time, and no "the server fills in the default".
  - Fields come from `GetByToken`. Defaults and logic are the page's job.
- **Finding and addresses.** Form pages are never listed. They have no `/interface/{appId}/` address of their own.
  - Find them and share them through the form.
- **Several pages.** A form page is one page.
- **Drafts for experiments.** A draft form page is never served. Use a test form.
- **Preview stubs.** Stub the two globals and `GetByToken`, not the record calls.
- **Security policy.** Use the policy in `references/page-and-calls.md`.
- **`apiBase()` lookup.** The server sets `window.__WORKIOM_API_BASE__`; mounted, Workiom's `ctx.apiBase()`.

These rules of that skill still hold: the bundle limits, relative paths, no outside resources, no `eval`,
no credential fields, no API key in the page.
