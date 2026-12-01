---
name: workiom-vibe-apps
description: >
  Build, change and publish Workiom interfaces: vibe apps (a page of their own
  at {tenant}.workiom.com/interface/{appId}/) and vibe views (shown inside a list
  as one of its views, drawn in through mount.js), plus custom views (a vibe
  view connected to a new list view). They read and write Workiom lists with
  the viewer's own session and use the Workiom 5.0 design system in light and
  dark. Use whenever the user asks to build, change, fix or publish a vibe
  app, vibe view, custom view or interface, or an internal Workiom page, form,
  tracker or mini-app, e.g. "make a form that writes to our Leads list",
  "build a vibe view for the Invoices list", "add a custom view on Customers
  that shows statements". Trigger even when the user only says "vibe",
  "interface" or "custom view". Covers intake, live schema discovery and
  publishing through the Workiom MCP, validation with scripts/vibe-pack.py and
  an optional preview. Edits existing interfaces from their real source rather
  than regenerating them.
---

# Workiom Vibe Apps and Vibe Views

You produce **interfaces** — "vibe apps" and "vibe views": static web apps —
one page or several, plus any assets they need — deployed inside a Workiom
tenant. The deliverable of every session is a **live interface the user can
open**, published to Workiom.

There are two kinds, and the kind is fixed when the interface is created; it
can never be changed later:

| Kind | Where it shows | Files |
|---|---|---|
| **Vibe app** — app interface (`type: "app"`) | Its own page at `{tenant}.workiom.com/interface/{appId}/`, opened from Home, All apps and the rail | `index.html` and whatever else it needs |
| **Vibe view** — view interface (`type: "view"`) | Inside a list, as one of the list's views. Workiom draws it straight into the view through its `mount.js`; it falls back to a frame on `index.html` when it can't | `index.html`, `theme.js`, `styles.css`, `app.js`, **`mount.js`** — see "View interfaces — the mount contract" |

**`mount.js` is for vibe views (view interfaces) only.** Never add one to a
vibe app, and never ship a vibe view without one.

A **custom view** is a vibe view plus the list view that shows it: build and
publish the vibe view, then create the list view and connect it (Step 8).

Everything goes through the Workiom MCP connector's tools. There is no other
route in, and none is needed.

The validator lives beside this file: `scripts/vibe-pack.py`, relative to the
folder that holds this SKILL.md (written `<skill dir>` below).

The pipeline is strict and ordered. Do not skip or reorder steps.

```
0. Gate       get_vibe_apps — connected AND beta enabled?         (hard stop if not)
1. Require    light intake: purpose, kind (vibe app / vibe view / custom view), which list(s), audience
2. Discover   MCP: app → list(s) → fields   (live schema, never memory)
3. Confirm    ~10 schema-grounded content + layout questions
4. Generate   system rules + Workiom 5.0 design + <app_schema> → files
              (a vibe view also gets app.js as a factory, and mount.js)
5. Validate   python3 <skill dir>/scripts/vibe-pack.py <folder> --type app|view --json  → files map
              (+ the hand checks for required fields, theme, and the mount contract)
6. Preview    Artifact side-panel preview vs. mock data, iterate    (when available)
7. Publish    MCP: create_vibe_app (type "app" or "view") / add_vibe_version → live
8. Link       custom view only: get_list_views → create_custom_view → get_list_views
```

**Changing an interface that already exists starts differently.** Fetch its
real source with `get_vibe_app_files(appId)` (every file, as a files map) and
edit that, rather than generating a replacement — see "Editing an interface you didn't
build in this session". Steps 2 and 5 to 7 still apply; steps 3 and 4 shrink
to the change being asked for.

---

## Step 0 — Gate: verify Workiom access FIRST

Before any discovery or generation, call the Workiom MCP tool `get_vibe_apps`.

The connector's tools call every interface a "Vibe App" — `create_vibe_app`,
`get_vibe_apps` and the rest — whether it is a vibe app or a vibe view; the
`type` tells them apart. An interface's id is its `appId`.

**`get_vibe_apps`, not `get_apps`.** Both are cheap reads, but only
`get_vibe_apps` passes through the interfaces feature gate. A workspace
without the beta answers `get_apps` perfectly happily, so gating on it would
let a session discover, confirm, generate, validate and preview an entire
interface before hitting the wall at publish. It also returns the interfaces
that already exist, which is what tells you whether this request is a new
interface or an edit of one.

The answer is a list: each item has `appId`, `name`, `type` (`"app"` for a
vibe app, `"view"` for a vibe view), `status`, `url`, `currentVersion` (the
live one) and `latestVersion`. **Without a type it lists vibe apps only**;
vibe views appear only with `type: "view"`. So for a view request, or to find
an interface to edit whose kind you don't know, call it with `type: "view"` as
well. The list is paged with `limit` and `offset`; when a page comes back full,
ask for the next one before concluding an interface does not exist.

**Check which workspace the connector is signed in to.** The `url` of the
interfaces it returns names the tenant (`https://{tenant}.workiom.com/...`).
If the user named a different workspace, stop and say so: the connector has
to be signed in to the right workspace in the connector settings. Never
publish into a workspace the user didn't mean. (When the workspace has no
interfaces yet there is no `url` to read; ask which workspace they mean if
there is any doubt.)

**If the tool is unavailable or the call errors:**

- **STOP. Generate nothing.**
- Tell the user: *"This skill needs the Workiom connector. Sign in to it with
  your Workiom account and ask me again — if it isn't listed at all, it may
  need adding (server URL `https://mcp.workiom.com/mcp`)."*
- If the tool exists but returns an auth error, say the connection needs
  re-authentication instead.
- **If an interface tool answers "This is a private beta, contact support to
  activate it", relay that and stop.** The connector is fine and the account
  is fine — interfaces just aren't switched on for that workspace. Generate
  nothing, and don't retry or look for another route in; there isn't one.
- **This skill publishes to a live workspace.** For anything experimental,
  keep it off the workspace listing until the user is happy: publish with
  `publish: false` so it stays an unpublished draft, and say that's what you
  did.

**A custom view also needs the list-view tools** `get_list_views` and
`create_custom_view` (Step 8). If the connector doesn't offer them, say so
now, before generating anything: the vibe view can still be built and
published, but connecting it to a list view will have to wait.

**Never generate an interface from remembered, assumed, or example field IDs.**
Field IDs are per-tenant and per-list. Any ID not obtained from a live MCP
call in this session is a guess, and a page built on guesses passes every
structural check and then writes garbage — the worst failure mode this skill
has. This rule has no exceptions, including "the user is in a hurry" and "we
looked these up in an earlier conversation".

---

## Step 1 — Requirement (light intake)

Establish just enough to run discovery in Step 2 — asking only for what's
missing. The detailed content conversation happens in Step 3, once the real
schema is known; don't front-load it here.

1. **What does it do?** ("submit bug reports", "request leave", "a cash
   forecast over our invoices")
2. **Which kind?**
   - **Vibe app** — a page of its own: forms, trackers, dashboards people open
     from Home or the rail.
   - **Custom view** — "a custom view", "a vibe view on the X list", "add a
     view that shows…", "show this inside the list". This is a vibe view plus
     the list view that shows it (Step 8). Also ask which list it goes on, its
     name in the views bar, and who sees it: everyone in the workspace, only
     the user, or one or more teams.
   - **Vibe view only** — a vibe view someone will connect to a list view
     later.

   When the request doesn't say, decide from the wording and state it in one
   line. "Make a vibe app/page/form" is a vibe app; "a vibe view", "a custom
   view", "a view on/in a list" is a custom view.
3. **Which list(s)?** Names suffice — resolved in Step 2. Multi-list
   interfaces are fine (e.g. read reference data from one list, create records
   in another). A custom view's own list is one of them.
4. **Who uses it?** Always logged-in tenant users (the platform enforces the
   session); the useful question is which team and what they should see.

If the interface shows the viewer's notifications, that part needs no list: it
uses the notifications helper in Step 4.

If the user can't name the list, show them candidates from `get_apps` /
`get_lists` and let them choose. Do not guess.

---

## Step 2 — Schema discovery (live, every session)

```
get_apps                                → find the app (ask if ambiguous)
find_list_by_name(appId, listName)      → list UUID (on miss it returns
                                          availableLists — offer those)
get_list_info(listId)                   → fields: id, name, type (numeric),
                                          typeName, isRequired,
                                          isPrimaryRecordName, isSystemField,
                                          isLookup, isRollup, isComputed,
                                          isReadOnly, allowMultiple,
                                          defaultValue, staticListValues
```

Repeat per list for multi-list interfaces. For a custom view, the list the
view goes on is always discovered, even when the view only reads other lists:
Step 8 needs its UUID.

**Two failure modes to guard against, both observed in production:**

- **Trust the numeric `type`, never `typeName`.** `type` is the field's
  numeric data type code; `typeName` is only a display label built from it,
  and the MCP has mislabelled `type: 16` (Status) as "Location" and "Field
  Lookup". The numeric code plus `staticListValues` are authoritative; read
  lookups, rollups and formulas from `isLookup`/`isRollup`/`isComputed`.
- **Copy option labels character-for-character** — spaces, pipes, emoji, case.
  `"Feature | Improvement"` has spaces around the pipe; a normalised version
  is silently ignored by the API.

Discovery's output — every field's id, name, type, and (for selects) its
verbatim option labels — is the raw material for Step 3's questions. Don't
ask the user to choose fields or presentation before this step runs.

---

## Step 3 — Confirm (schema-grounded, ~10 questions)

Now that the real fields are known, have the detailed requirements
conversation grounded in them — not generic questions asked blind. Ask an
adaptive checklist; skip anything the user already answered unprompted. Ask
per field or view, using each field's real name and (for selects) its real
option labels, never abstractions.

**The look is not a question.** Every interface uses the Workiom 5.0 design
system in light and dark (see "Workiom 5.0 design system" in Step 4), so it
reads as part of Workiom. Don't offer palettes, fonts or themes. The only
visual choice is the accent (question 8).

**Content — what the interface does with the real data:**

1. Walk the discovered fields with the user — which appear on the page, which
   stay out. Apply the exclusion defaults first, before asking:
   `isSystemField` (Creator, dates), `isComputed`/`isReadOnly`,
   lookups/rollups, workflow fields (Status, Assignee, Sprint, approvals —
   server-defaulted or team-managed), and Linked List fields unless the user
   explicitly needs them and understands they take arrays of record IDs.
   **Exception: a required field (see `required` under the schema block
   below) stays on every create form** unless it has a `defaultValue` the
   server fills in. If the user still wants it out, tell them every submit
   will be rejected with "<field> is required" — don't drop it silently.
2. **Operations** — create-only, or also browse/edit/search/delete-one?
3. For each `StaticSelect`/`Status`/`MultiStaticSelect` field: which of the
   discovered options are relevant, or offer all of them?
4. **Cross-list lookups**, when multiple lists were discovered — does one
   list feed reference data into another?
5. **Validation/business rules** beyond each field's own `isRequired`.

**Layout — how those specific fields/views are arranged:**

6. **Structure & view pattern** — one page, or separate views (e.g. a browse
   view + a detail/edit page + a create form)? For any list/browse view,
   which presentation actually fits the data — table, Kanban board, calendar,
   card gallery, or simple list (see "Choose the display pattern" below)?
   Propose one based on the schema rather than defaulting to a table. **A vibe
   view is one document** — see "View interfaces": its "pages" are panels it
   switches between itself, never separate `.html` files.
7. **Field presentation** for the fields just chosen — e.g. a `Status` field
   as a dropdown vs. a segmented control; a `MultiStaticSelect` as checkboxes
   vs. tag input.
8. **Accent** — the workspace accent (purple, the default) or one of Workiom's
   hues: blue, green, orange, amber, red, cyan, magenta, slate. Propose the
   default unless the subject clearly calls for another (a finance tool in
   green, say); state it in one line rather than asking.
9. **Language** — English, Arabic (RTL), or bilingual.
10. **Feedback** — confirmation behaviour, error handling, empty states.
11. **Records** — should a record shown in the interface open in Workiom? In a
    vibe view, it opens in Workiom's own record dialog (see `openRecord`).
12. **Notifications**, only when the interface shows them: inbox only, or
    inbox and archive? Which actions — mark read, mark all read, archive,
    un-archive? (There is no mark unread.) Where does the bell sit?

Once answered, build the schema block Step 4 generates against:

```xml
<app_schema>
  <tenant subdomain="..." />
  <interface id="<appId>" type="app|view" accent="purple|blue|..." />
  <view list="<uuid of the list it goes on>" name="..." accessibility="workspace|onlyMe|team" teams="<team ids, team only>" />  <!-- custom view only -->
  <app id="..." name="..." />
  <list id="<uuid>" name="...">
    <field id="<int>" name="..." type="Text|LongText|Number|Date|DateTime|StaticSelect|MultiStaticSelect|Status|Email|Phone|URL|User|People|File" required="true|false" default="verbatim label">
      <option>verbatim label</option>   <!-- StaticSelect/Status only -->
    </field>
  </list>
  <!-- more <list> elements for multi-list interfaces -->
</app_schema>
```

**`required` comes from discovery, never from judgement.** Set
`required="true"` when `get_list_info` returned `isRequired: true`, or when
`isPrimaryRecordName: true` and the field is not `isReadOnly` — the server
rejects a record with an empty primary field too. Everything else is
`required="false"`. Don't mark a field required because it "seems important",
and don't relax one the list marks required.

**`default` comes from discovery too.** For `StaticSelect`, `Status` and
`MultiStaticSelect` fields, copy `get_list_info`'s `defaultValue`
character-for-character. A single-select default is one option label (e.g.
`"Medium"`). A multi-select default is a JSON array of labels (e.g.
`'["Web","Mobile"]'`). Keep it only if every label matches one of the
field's discovered options exactly; drop a default that names an option the
list no longer has. Omit `default` when `defaultValue` is empty or missing.

---

## Step 4 — Generate

**A vibe app** gets whatever files the structure confirmed in Step 3 actually
needs. Inline `<style>`/`<script>` in a single `index.html` is still the right
call for a simple one-shot form; split into `styles.css`, `app.js`, additional
`.html` pages, or `*.json` config whenever that's a better fit. Don't default
to one file, and don't split for its own sake — let Step 3 question 6's answer
decide. Reference any split-out file by **relative path**.

**A vibe view** always has the same files, no more pages: `index.html`,
`theme.js`, `styles.css`, `app.js`, `mount.js` (plus any assets). Its
structure is fixed by "View interfaces — the mount contract" below; follow it
exactly.

Both kinds use the Workiom 5.0 design system below, in light and dark.

### Multi-page vibe apps

**Vibe apps only.** A vibe view never has a second `.html` page: Workiom draws
it into the view as one document, so a link to another page would take the
viewer out of the list.

The platform serves any file in the bundle at its own path under
`{tenant}.workiom.com/interface/{appId}/...` — the bare interface URL resolves
to `index.html`, but a second file like `settings.html` is directly reachable
and loads as a real page. So a genuine multi-page app — separate `.html`
documents linked by relative `<a href="page.html">` — works. Rules that make
it actually work under the platform's constraints:

- **`index.html` is the entry point.** Any other `.html` file is linked to
  with a relative path, exactly like an asset.
- **No server includes.** There's no templating step, so each `.html` file
  must be a complete, standalone document. Share `styles.css` and a common
  `app.js` (auth helpers, shared fetch logic) via `<link>`/`<script src=>`,
  but nav/header markup itself is duplicated per page.
- **Cross-page state travels via URL query params** — e.g.
  `detail.html?id=<recordId>`. JS variables reset on a full page navigation,
  and `localStorage`/`sessionStorage` are already banned, so query params
  are the only channel for passing a selected record, a filter, or a wizard
  step from one page to the next.
- **Auth is checked on every page independently** — each page load is a
  fresh document; run the same `getCookie`/`workiomHeaders()` check and
  render the same logged-out state on each one.
- Every platform constraint below (CSP, relative paths, allowed extensions,
  `textContent`-only) applies **per file**, not just to `index.html`.

### Build numbers on every file — no exceptions

Every `<link>` and `<script src>` in every `.html` file carries the build
number, which is the version number this bundle will publish as:

```html
<script src="theme.js?b=4"></script>
<link rel="stylesheet" href="styles.css?b=4">
<script src="app.js?b=4"></script>
```

Without it, a browser can keep an older `styles.css` from its cache while it
fetches a new `app.js`, and the new script's markup renders with the old
stylesheet: unstyled buttons and broken layout, until a hard refresh. With
it, a fresh page always gets a matching set of files, and a stale cached page
gets a matching older set. **Bump it on every new version** — the next
version number is the interface's `latestVersion` (from `get_vibe_apps`, or
the highest `version` in `get_vibe_app(appId)`'s `versions`) plus one; for a
new interface it is `1`.

### Platform constraints (violations = broken page, not rejected upload)

- **No external resources.** The serving CSP is `default-src 'none'` with
  inline script/style and same-origin connects only, plus Workiom's own API
  hosts. No CDNs, no Google Fonts, no analytics, no remote images. Inline SVG
  for icons; hand-rolled JS.
- **Workiom's API hosts are allowed for `fetch`/XHR only, not `<img>`.**
  The CSP grants them under `connect-src`; `img-src` stays at the `default-src
  'none'` default. A direct `<img src="https://api.workiom.com/...">` is
  silently blocked before it reaches the network (confirmed via DevTools —
  zero bytes transferred, no error surfaced to JS). For file thumbnails and
  downloads, fetch the bytes with `workiomHeaders()` and use a blob URL — see
  "File attachments" below.
- **The API host is not always `api.workiom.com`.** A workspace can be served
  by its own shard, and only that shard holds its data. The host is resolved at
  runtime — see "Calling the API". Hardcoding one is the same class of mistake
  as hardcoding a tenant id.
- **Relative asset paths only.** `src="assets/x.jpg"` — never a leading `/`
  (resolves outside the interface and 404s), never `/interface/{appId}/…`
  (breaks on rename), never a `<base>` tag (CSP `base-uri 'none'` ignores it).
- **Allowed file types**: `html css js json svg png jpg jpeg webp gif ico
  woff woff2 txt map`. Limits: ≤200 files, ≤5 MiB per file. The platform
  accepts ≤25 MiB in total, but publishing goes through an MCP tool call,
  which caps a bundle at **4 MiB total** — build to that, not to 25 MiB.
- **No browser storage** (`localStorage`/`sessionStorage`/IndexedDB), no
  `eval`, no `new Function`. State lives in JS variables and in Workiom.

### Authentication — exact pattern, no variations

The viewer is already logged in; the session lives in two cookies readable by
page JS. Use exactly:

```js
function getCookie(name) {
  for (const part of document.cookie.split("; ")) {
    const i = part.indexOf("=");
    if (i > -1 && part.slice(0, i) === name)
      return decodeURIComponent(part.slice(i + 1));
  }
  return null;
}

function workiomHeaders() {
  const token = getCookie("Abp.AuthToken");
  const tenantId = getCookie("Abp.TenantId");
  if (!token || !tenantId) return null;   // caller renders the logged-out state
  return {
    "Content-Type": "application/json",
    "Accept": "text/plain",
    "X-Requested-With": "XMLHttpRequest",
    "Authorization": "Bearer " + token,
    "Abp.TenantId": tenantId,
    "X-Workiom-Tenant-ID": tenantId,
    "Client-Type": "Web"
  };
}
```

**In a vibe view these are the page's own helpers, used only when it runs as
its own page or in the fallback frame.** Drawn into a list view, it takes its
headers, API host and sign-in redirect from Workiom's `ctx` instead — see
"View interfaces". The code inside `create(root, env)` never calls
`workiomHeaders()`, `apiBase()` or `redirectToLogin()` directly; it calls
`env.headers()`, `env.apiBase()` and `env.onAuthExpired()`.

Hard rules:

1. Never hardcode a token, API key, tenant id, or API host — cookies (or
   `ctx`) are the only source for the first three, and `apiBase()` (or
   `ctx.apiBase()`) for the last.
2. The token appears **nowhere** except the `Authorization` header: not in
   `console.log`, not in the DOM, not in errors, not in debug panels (show
   response bodies, never request headers).
3. `workiomHeaders()` returning null → send the viewer to sign in. Fire no
   requests first.
4. HTTP 401 or `unAuthorizedRequest: true` → the session expired while the page
   was open. Send the viewer to sign in. Never retry the request, and never
   loop.

Both cases use the same helper, and every interface includes it verbatim (in a
vibe view, as the page's `onAuthExpired`):

```js
let redirectingToLogin = false;

function redirectToLogin() {
  if (redirectingToLogin) return;        // a page firing several requests at
  redirectingToLogin = true;             // once must not redirect several times

  const returnUrl = encodeURIComponent(location.pathname + location.search);
  location.replace("/account/login?returnUrl=" + returnUrl);
}
```

Three details that matter:

- **`location.replace`, not `location.href`.** The expired page must not stay
  in history — otherwise Back returns the viewer to a dead page that
  immediately bounces them out again.
- **Build the return URL from `location.pathname`**, never from anything the
  page received from elsewhere. A return URL taken from input is an
  open-redirect.
- **Say something before you go.** A viewer who has typed into a form loses it
  on redirect. Show "Your session expired — taking you to sign in…" and
  redirect a moment later, rather than yanking the page away mid-sentence.
  If the form holds unsaved input, say that too.
5. Refuse to build anything that collects credentials — the session already
   exists; a password field on an interface is indistinguishable from phishing.

### Calling the API

**Resolve the base first — never hardcode it.** A workspace can be served by
its own API host (a shard), and that host is the only one holding its lists;
calling the wrong one fails with "not found" errors that look like a bad
`listId`. The page finds its own host from its own hostname, using an
anonymous endpoint on the central host. Every interface includes this
verbatim (a vibe view uses it only as its own page; drawn into a list view, it
uses `ctx.apiBase()`):

```js
let apiBasePromise = null;

function apiBase() {
  if (apiBasePromise) return apiBasePromise;

  // A workspace on *.workiom.com is identified by its subdomain; one on its
  // own domain, by the origin. The backend prefers tenancyName when both are
  // sent, so send exactly one.
  const host = location.hostname.toLowerCase();
  const body = host.endsWith(".workiom.com")
    ? { tenancyName: host.split(".")[0] }
    : { customDomain: location.origin };

  apiBasePromise = fetch("https://api.workiom.com/api/services/app/Account/IsTenantAvailable", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  })
    .then(r => r.json())
    .then(j => {
      // apiUrl is set only for a workspace on its own shard; serverRootAddress
      // names the host serving everyone else. Both come from Workiom, so
      // neither is a guess.
      const base = j?.result?.apiUrl || j?.result?.serverRootAddress;
      if (!base) throw new Error("Workiom did not report an API host for this workspace.");
      return base;
    })
    .catch(err => {
      apiBasePromise = null;   // a cached rejection would make any Retry fail instantly
      throw err;
    });

  return apiBasePromise;
}
```

Three rules about it:

- **Never fall back to `https://api.workiom.com` when the lookup fails.** For a
  sharded workspace that host is the wrong server; calling it anyway turns a
  clear failure into a page that appears to work and shows no data. A failed
  lookup renders the page's error state, the same as any other failed request.
- **Resolved once per document, held in a variable.** `localStorage` is banned
  (see platform constraints), and every page of a multi-page app is a fresh
  document, so each one resolves for itself — the same way each one re-checks
  auth.
- **Await it before building any URL**: `const base = await apiBase();`, then
  `fetch(base + "/api/services/app/...")`. It is the only request in the page
  that does not use `workiomHeaders()` — it is anonymous by design, and sending
  a session token to it would be pointless.

All other calls use `workiomHeaders()` (in a vibe view, `env.headers()`).
Paths below are relative to the resolved base.

**`X-Api-Key` must never appear in an interface.** Workiom's API guide documents it for server-to-server use; it is a tenant-wide credential and putting it in a page exposes it to anyone who opens devtools. The page uses the viewer's session instead.

| Operation | Call |
|---|---|
| Read records | `POST /api/services/app/Data/All` body `{listId, maxResultCount, skipCount}` → `result.items[]`, `result.totalCount` |
| Create | `POST /api/services/app/Data/Create?listId={listId}` body flat `{"<fieldId>": value}` → `result.id`. **Leave out every field the viewer left empty** — never send `""`, `null` or `[]` on create (see "Default values") |
| Update | `PUT /api/services/app/Data/UpdatePartial?listId={listId}&id={recordId}` body only changed fields; `null` clears |
| Delete one | `DELETE /api/services/app/Data/Delete?listId={listId}&id={recordId}` |
| Comment | `POST /api/services/app/AdvancedComment/Comment?commentAsPlainText=true` body `{listId, recordId, comment}` |
| Read comments | `GET /api/services/app/AdvancedComment/GetAll?listId={listId}&recordId={recordId}` |
| Users (pickers only) | `GET /api/services/app/User/GetAll?isActive=true` |
| Field schema | `GET /api/services/app/Fields/GetAll?listId={listId}&withSystemFields=true` |
| Current user | `GET /api/services/app/Session/GetCurrentLoginInformations` → `result.user.id` (needed for File uploads, see below) |
| Upload file | `POST /File/Upload` — **no** `/api/services/app` prefix, unlike every other row in this table; this is a plain controller, not the ABP dynamic proxy. Multipart body, field name `files` → `result[]`, each item `{fileName, fileType, fileToken, hasThumbnail, fileUrl, thumbnailUrl}`. This is **not** the write shape — see below. |
| Download / thumbnail | `GET /File/DownloadFile?id={_id}&preview=false` / `GET /File/DownloadThumbnail?id={_id}&preview=false` — same no-prefix rule as Upload. **Use `_id`, not `FileToken`** — see below. |

Reads reflect the viewing user's own permissions — a page cannot surface records they couldn't already see. Paginate `Data/All` by incrementing `skipCount`. Records carry `_id` (a string).

**Value formats — writing and reading are NOT symmetric. This is the top source of silent bugs.**

| Type | Send | Receive |
|---|---|---|
| Text / Email / Phone / URL | string | same |
| Number | `42` (number, not `"42"`) | same |
| Date / DateTime | ISO string | same |
| Boolean | `true`/`false` | same |
| StaticSelect / Status | **the label, verbatim** | `{id, label, order}` |
| MultiStaticSelect | array of labels | array of `{id, label}` |
| User / People | email / array of emails | user object(s) |
| Linked List | array of record `_id` strings | array of record objects |
| File | array of transformed file objects (see below) | array of file objects — **different shape, see below** |

To display a select read from a record use `value.label`; to write it back send `value.label`, never the object and never the option `id`. Omit optional fields left empty — no `null`, no `""`.

**Opening a record in Workiom.** A record's own page is
`location.origin + "/app/apps/" + appId + "/list/" + listId + "/record/" + encodeURIComponent(recordId)`.
In a vibe app, open it in a new tab. A vibe view asks Workiom to open it in its
own record dialog instead, through `env.openRecord` — see "View interfaces".

**File attachments.** Upload with a plain multipart POST to `File/Upload`. Same origin, so no CSP issue — but note this endpoint (and the download/thumbnail endpoints below) do **not** carry the `/api/services/app` prefix every other call in this doc uses; they're a separate plain controller, not the ABP dynamic proxy. Calling `/api/services/app/File/Upload` 302-redirects to a 404 instead of failing cleanly, and is the most common way this silently breaks.

```js
async function uploadFile(file) {
  const headers = workiomHeaders();
  if (!headers) { redirectToLogin(); return null; }
  delete headers["Content-Type"];          // let the browser set the multipart boundary

  const body = new FormData();
  body.append("files", file);

  const res = await fetch(`${await apiBase()}/File/Upload`, {   // NOT /api/services/app/File/Upload
    method: "POST", headers, body
  });
  const json = await res.json().catch(() => null);
  if (res.status === 401 || json?.unAuthorizedRequest) { redirectToLogin(); return null; }
  if (!json?.success) throw new Error(json?.error?.message || "Upload failed");

  return json.result[0];   // { fileName, fileType, fileToken, hasThumbnail, fileUrl, thumbnailUrl } — NOT the write shape, see below
}
```

**The upload response is not the write shape.** `Data/Create`/`Data/UpdatePartial` need an explicit transform for a File field — confirmed via DevTools against the real frontend's own write payload. Four fields (`AnonymousForm`, `ExpiryDate`, `IsPermanent`, `UserId`) exist only in the write shape and are never present in the upload response:

```js
function toFileFieldValue(uploaded, originalFile, userId) {
  return {
    _id: uploaded.fileToken,
    AnonymousForm: false,
    ContentType: uploaded.fileType,
    ExpiryDate: null,
    FileName: uploaded.fileName,
    FileToken: uploaded.fileToken,
    FileUrl: uploaded.fileUrl,
    HasThumbnail: !!uploaded.hasThumbnail,
    IsPermanent: true,
    Size: originalFile.size,   // not returned by the API — carry from the original browser File object
    ThumbnailUrl: uploaded.thumbnailUrl,
    UserId: userId              // see below — never comes from the upload response
  };
}
```

Fetch `userId` once per session (not per upload) via `GET /api/services/app/Session/GetCurrentLoginInformations` — this one *does* use the normal `/api/services/app` prefix — read `result.user.id`, and cache it. Send an array of `toFileFieldValue(...)` results as the File field's value in `Data/Create`/`Data/UpdatePartial`, the same way any other field value is sent. Do not build the presigned permit → PUT → confirm flow — it's a separate, cross-origin path meant for the main app, not interfaces.

**Reading a File field back is a different, PascalCase shape — do not reuse the write shape.** A record read from `Data/All` returns each attachment as:

```json
{
  "_id": "...",
  "FileToken": "...",
  "FileName": "...",
  "ContentType": "...",
  "Size": 12345,
  "HasThumbnail": true,
  "IsImage": false,
  "FileUrl": "...",
  "ThumbnailUrl": "..."
}
```

Always an array, even for one file. **Never point an `<img src>` or `<a href>` directly at the API host** — the CSP's `img-src` stays at the default `'none'` (only `connect-src` allows Workiom's API hosts, so a direct `<img>` is silently blocked before it hits the network, zero bytes transferred), and a plain link-click download can't be relied on to carry the session cookie across the navigation. `FileUrl`/`ThumbnailUrl` on the object above are always minted `inline` and are not download links either way.

**Use `_id`, not `FileToken`, for every download/thumbnail call — this is the single most common way file read-back breaks.** `DownloadFile`, `DownloadThumbnail`, and `GeneratePublicDownloadUrl` all resolve the file server-side via a lookup keyed on the file's Mongo document id — despite parameter names like `id`/`fileToken` suggesting otherwise. `_id` and `FileToken` are **different values** once a file has gone through a record write (only `FileToken` survives from the original `Upload` response into the write payload; `_id` is assigned server-side when the record's File field value is persisted). Passing `FileToken` gets back a clean, misleading `"File not found!"` — not a network or auth error, so it's easy to mistake for something else being wrong.

For a **thumbnail or inline preview**, fetch the bytes with the same `workiomHeaders()`-authenticated `fetch()` used for every other call and convert the response to a blob:

```js
async function fetchFileBlob(file, { thumbnail = false } = {}) {
  const headers = workiomHeaders();
  if (!headers) { redirectToLogin(); return null; }
  delete headers["Content-Type"];

  const id = file._id || file.FileToken;   // _id first — see above
  const action = thumbnail ? "DownloadThumbnail" : "DownloadFile";
  const res = await fetch(`${await apiBase()}/File/${action}?id=${encodeURIComponent(id)}&preview=false`, { headers });   // no /api/services/app prefix
  if (res.status === 401) { redirectToLogin(); return null; }
  if (!res.ok) throw new Error(`${action} failed (${res.status})`);

  return URL.createObjectURL(await res.blob());
}
```

Use the resulting blob URL as `img.src` for a thumbnail, or as the `href` of a throwaway `<a download>` `.click()`ed programmatically.

For a **real forced download** (a "Save As" prompt rather than inline display), `DownloadFile`'s disposition isn't controllable — use `GeneratePublicDownloadUrl?forceDownload=true` instead. Unlike `Upload`/`DownloadFile`, this one *does* carry the `/api/services/app` prefix, and its response is the normal `{success, result: {url, expiryDate}}` envelope, not a bare object. The URL it returns is a presigned link to a different origin (S3), so **don't `fetch()` it** — that hits the same `connect-src` wall as a direct `<img>`. Navigate to it instead — a plain `<a>` click, not `window.open()`. Because the S3 response carries `Content-Disposition: attachment`, the browser downloads the file without ever leaving the current page, so there's no tab to manage and no pop-up-blocker risk either:

```js
async function downloadFile(file, fileName) {
  const id = file._id || file.FileToken;
  const headers = workiomHeaders();
  if (!headers) { redirectToLogin(); return; }

  const res = await fetch(`${await apiBase()}/api/services/app/File/GeneratePublicDownloadUrl/${encodeURIComponent(id)}?forceDownload=true`, { headers });
  if (res.status === 401) { redirectToLogin(); return; }
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.success === false) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  const url = data?.result?.url;
  if (!url) throw new Error("Response had no result.url");

  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
```

In a vibe view, these helpers take `env.headers()`, `env.apiBase()` and
`env.onAuthExpired()` in place of the page's own, and the throwaway `<a>` is
appended to the interface's own root, not to `document.body`.

**Response envelope — HTTP 200 does not mean success:**

```js
const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
const json = await res.json().catch(() => null);

if (res.status === 401 || json?.unAuthorizedRequest) {
  redirectToLogin();                     // session expired — see the auth rules
  return;
}

if (!res.ok || !json || json.success === false) {
  throw new Error(json?.error?.message || ("Request failed (" + res.status + ")"));
}
```

The expiry check comes **before** the generic error check on purpose: an expired
session is not a failure to report to the viewer, and rendering "Request failed
(401)" next to a redirect is noise.

Surface `error.message` — it's human-readable ("Summary field is required").

**Field discipline:** only ids from the `<app_schema>` block; never invent one, never guess at fields that "probably exist". Ids are per-list — in multi-list interfaces keep each payload to its own list's ids.

### Notifications — only for interfaces that show them

A page that shows the viewer's Workiom notifications (a bell, an inbox panel,
a badge) uses this helper, verbatim. It needs `apiBase()`, `workiomHeaders()`
and `redirectToLogin()` from the sections above (in a vibe view, pass the
`env` versions in place of them). Leave it out of interfaces that don't show
notifications.

<!-- vibe-notifications-helper:start -->
```js
const workiomNotifications = (() => {
  const SERVICE = "/api/services/app/Notification";
  const MAX_LIMIT = 100;
  const MAX_IDS = 50;
  const CONCURRENCY = 5;
  const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const STATE_TO_ABP = { unread: 0, read: 1 };
  const SEVERITIES = ["info", "success", "warn", "error", "fatal"];
  const RECORD_PATH = /\/app\/apps\/([0-9a-f-]{36})\/list\/([0-9a-f-]{36})(?:\/[^/]+)?\/record\/([^/?#]+)/i;

  // The session is gone and the page is on its way to sign-in: never settle, so the
  // caller renders no error next to the redirect.
  const leaving = () => new Promise(() => {});

  async function call(method, path, query, body) {
    const headers = workiomHeaders();
    if (!headers) { redirectToLogin(); return leaving(); }
    const qs = query ? "?" + new URLSearchParams(query).toString() : "";
    const res = await fetch((await apiBase()) + SERVICE + path + qs, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body)
    });
    const json = await res.json().catch(() => null);
    if (res.status === 401 || json?.unAuthorizedRequest) { redirectToLogin(); return leaving(); }
    if (!res.ok || !json || json.success === false) {
      const err = new Error(json?.error?.message || ("Request failed (" + res.status + ")"));
      err.status = res.status;
      throw err;
    }
    return json.result;
  }

  // Notification payloads differ by type; read a property wherever the backend put it.
  function pick(data, names) {
    for (const name of names) {
      const fromProps = data?.properties?.[name];
      if (fromProps !== undefined && fromProps !== null) return fromProps;
      const top = data?.[name];
      if (top !== undefined && top !== null) return top;
    }
    return null;
  }

  function enumName(value, byNumber) {
    if (typeof value === "string") return value.toLowerCase();
    return byNumber[value] ?? null;
  }

  function toRecord(data) {
    const m = RECORD_PATH.exec(String(pick(data, ["recordUrl", "RecordUrl"]) || ""));
    if (!m) return null;
    const [, appId, listId, recordId] = m;
    return {
      appId, listId, recordId,
      title: pick(data, ["recordTitle", "RecordTitle"]),
      url: location.origin + "/app/apps/" + appId + "/list/" + listId + "/record/" + encodeURIComponent(recordId)
    };
  }

  function toItem(raw) {
    const n = raw.notification || {};
    const data = n.data || {};
    const message = pick(data, ["message", "Message"]);
    const senderId = pick(data, ["notifierUserId"]);
    const senderName = pick(data, ["notifierName", "notifierUserName"]);
    return {
      id: raw.id,
      type: n.notificationName ?? null,
      severity: enumName(n.severity, SEVERITIES),
      message: typeof message === "string" ? message : "",
      createdAt: n.creationTime ?? null,
      isRead: enumName(raw.state, { 0: "unread", 1: "read" }) === "read",
      isArchived: !!raw.isArchived,
      sender: senderId === null && senderName === null ? null : { userId: senderId, name: senderName },
      record: toRecord(data),
      data
    };
  }

  async function list(options = {}) {
    const { state = "any", archived = false, limit = 20, after = null, loaded = 0 } = options;
    if (state !== "any" && !(state in STATE_TO_ABP))
      throw new Error('state must be "any", "read" or "unread".');
    if (typeof archived !== "boolean")
      throw new Error("archived must be true (the archive) or false (the inbox).");
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT)
      throw new Error("limit must be a whole number from 1 to " + MAX_LIMIT + ".");

    const query = { IsArchived: String(archived), MaxResultCount: String(limit), SkipCount: String(loaded) };
    if (state !== "any") query.State = String(STATE_TO_ABP[state]);
    if (after) query.AfterUserNotificationId = after;

    const result = await call("GET", "/GetUserNotifications", query);
    const items = (result.items || []).map(toItem);
    const total = loaded + items.length;
    const hasMore = items.length > 0 && (!!result.isTotalCountCapped || total < (result.totalCount ?? 0));
    return {
      items,
      unreadCount: result.unreadCount ?? 0,
      hasMore,
      next: hasMore ? { state, archived, limit, after: items[items.length - 1].id, loaded: total } : null
    };
  }

  async function unreadCount() {
    const result = await call("GET", "/GetUserNotificationsSummary");
    return result?.totalUnread ?? 0;
  }

  function normalizeIds(ids) {
    const unique = [...new Set(Array.isArray(ids) ? ids : [ids])];
    if (unique.length === 0) throw new Error("Pass at least one notification id.");
    if (unique.length > MAX_IDS) throw new Error("Pass at most " + MAX_IDS + " ids per call; got " + unique.length + ".");
    const bad = unique.find(id => typeof id !== "string" || !GUID.test(id));
    if (bad !== undefined) throw new Error('"' + bad + '" is not a notification id. Nothing was changed.');
    return unique;
  }

  // The backend has no bulk read or un-archive: one call per id, a few at a time.
  async function eachId(ids, run, reasonFor) {
    const queue = normalizeIds(ids);
    const succeeded = [];
    const failed = [];
    let next = 0;
    async function worker() {
      while (next < queue.length) {
        const id = queue[next++];
        try { await run(id); succeeded.push(id); }
        catch (err) { failed.push({ id, reason: reasonFor(err) }); }
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
    return { succeeded, failed };
  }

  const plainReason = err => err.message;
  // SetArchiveStatus fails with a bare 500 for another user's id; an unknown id is a no-op.
  const archiveReason = err => err.status === 500 ? "Not found, or not one of your notifications." : err.message;

  return Object.freeze({
    list,
    unreadCount,
    markRead: async ids => eachId(ids, id => call("POST", "/SetNotificationAsRead", null, { id }), plainReason),
    markAllRead: async () => { await call("POST", "/SetAllNotificationsAsRead"); },
    archive: async ids => eachId(ids, id => call("POST", "/SetArchiveStatus", { isArchived: "true" }, { id }), archiveReason),
    unarchive: async ids => eachId(ids, id => call("POST", "/SetArchiveStatus", { isArchived: "false" }, { id }), archiveReason)
  });
})();
```
<!-- vibe-notifications-helper:end -->

What it returns:

| Call | Result |
|---|---|
| `list({ state, archived, limit })` | `{ items, unreadCount, hasMore, next }`. `state`: `"any"` (default), `"read"`, `"unread"`. `archived`: `false` (default, the inbox) or `true` (the archive); the two combine. `limit`: 1–100, default 20. Newest first. Load the next page with `list(page.next)`; `next` is `null` on the last page. Never build `next` by hand. `unreadCount` here counts unread items in the listed tab only; for the badge use `unreadCount()`. |
| `unreadCount()` | Unread notifications in the inbox: the number for the badge. Stops counting at 1000, so show `1000` as "1000+". |
| `markRead(ids)` / `archive(ids)` / `unarchive(ids)` | `{ succeeded, failed: [{ id, reason }] }`. `ids` is one id or an array of 1–50. A bad id throws before anything is sent. Acting on a page of more than 50 items: send the ids in chunks of 50. |
| `markAllRead()` | Marks every notification read. |

Each item:

```js
{ id, type, severity, message, createdAt, isRead, isArchived,
  sender: { userId, name } | null,
  record: { appId, listId, recordId, title, url } | null,
  data }
```

- Every string from an item — `message`, `record.title`, `sender.name`, anything in `data` — is text written by people: show it with `textContent`, never `innerHTML`. `message` is already in the viewer's language.
- Open a notification with `location.assign(item.record.url)` in a vibe app; in a vibe view, with `env.openRecord(item.record)` (see "View interfaces"). The helper builds that URL on the page's own origin; don't build record URLs yourself. If `record` is `null`, the notification has nothing to open.
- `data` is the raw payload, for a type the fields above don't cover.

Rules:

- **There is no "mark unread".** Workiom has no way to set a notification back to unread. Don't offer it, and don't fake it in page state.
- **The inbox and the archive are separate lists,** as in Workiom's notification centre. There is no single "everything" list.
- **`succeeded` means Workiom accepted the change, not that the id existed.** An unknown id is accepted and changes nothing. Another user's id is refused by `archive`/`unarchive` (reason "Not found, or not one of your notifications.") and silently ignored by `markRead`.
- **Failures:** `list`, `unreadCount` and `markAllRead` throw an `Error` whose `.message` is readable (and `.status` on HTTP failures); show it in the interface's error state. Per-id actions never throw for one bad id; they report it in `failed`. A malformed id or option throws before anything is sent. Duplicate ids are sent once.
- **Expired session:** the helper sends the viewer to sign in and its promise never settles. Don't wrap it in a timeout or show an error for it; the page is leaving.
- **Refresh when the panel opens and after every action.** Re-fetch both the list and `unreadCount()`. Don't poll on a timer, and don't keep a local copy that drifts from Workiom.
- Changes show in Workiom's own notification centre: read and archive changes live, mark-all-read after a reload.
- Never call any other `Notification` endpoint from a page. In particular, `SetAllAsArchived` with no ids archives **every** notification the viewer has.

### Required fields — marked and enforced, no exceptions

Every field the `<app_schema>` marks `required="true"` that appears on a
create or edit form gets **all three** of the following. A required field
missing any one of them is a bug, the same as a wrong field id.

1. **A red asterisk after the label text**, plus one "Required" legend at
   the top of the form:

   ```html
   <p class="req-note"><span class="req" aria-hidden="true">*</span> Required</p>

   <label for="f-1234">Summary<span class="req" aria-hidden="true">*</span></label>
   <input id="f-1234" name="1234" required aria-required="true">
   ```

   ```css
   .req { color: var(--red); font-weight: var(--fw-semibold); margin-inline-start: 2px; }
   .req-note { font-size: var(--fs-meta); color: var(--fg-3); }
   ```

   `var(--red)` is the Workiom red, which the dark theme lightens on its own,
   so the asterisk keeps its contrast in both. `margin-inline-start` keeps it
   on the correct side in RTL. For a checkbox or radio group, the asterisk
   goes in the `<legend>` of its `<fieldset>`.

2. **`required` and `aria-required="true"` on the control itself** — the
   `<input>`, `<select>` or `<textarea>`. For custom controls (tag inputs,
   user pickers, checkbox groups) that can't take `required`, put
   `aria-required="true"` on the group and rely on step 3.

3. **A JavaScript check before the request is sent.** Browser `required`
   doesn't cover custom controls or whitespace-only text, so check the
   payload itself:

   ```js
   function isEmptyValue(v) {
     return v == null
       || (typeof v === "string" && v.trim() === "")
       || (Array.isArray(v) && v.length === 0);
   }

   // requiredFields: [{ id, name }] taken from <app_schema>, never hand-picked
   function missingRequired(requiredFields, payload) {
     return requiredFields.filter(f => isEmptyValue(payload[String(f.id)]));
   }
   ```

   If anything is missing, send nothing. List the missing field names in a
   visible error element, set `aria-invalid="true"` on each offending
   control, and focus the first one. Never use `alert()`.

**Only required fields get the asterisk.** An optional field never carries
one, and read-only or browse views show none. On an edit form a required
field keeps its asterisk. Run the check against the form's current values,
not the `UpdatePartial` payload — that payload carries only changed fields,
so untouched required fields would look missing. Don't leave the check to the server — its "is required" error comes
back only after the viewer has already pressed submit.

### Default values — pre-filled on create forms

A Static List, Status or Multi Static List field with a `default` in
`<app_schema>` starts with that value selected on every **create** form,
exactly as it does in Workiom:

```html
<select id="f-3416131" name="3416131">
  <option value="">Select…</option>
  <option value="Critical">Critical</option>
  <option value="High">High</option>
  <option value="Medium" selected>Medium</option>
  <option value="Low">Low</option>
</select>
```

- **Single select or Status:** mark the default option `selected`. In a
  segmented control or radio group, check it.
- **Multi select:** check every label in the default array.
- **Create forms only.** An edit form shows the record's stored value, even
  when it's empty. Never overwrite it with the default.
- **The viewer can still change or clear it.** A default is a starting
  value, not a lock. The "Select…" option stays available, unless the field
  is required.

**Leave empty fields out of the create request.** The server fills in a
field's default only when the field is missing from the request. If the
interface sends `""`, `null` or `[]` for a field the viewer left empty, the
server skips the default and then drops the empty value, so the record is
saved with nothing. Build the create payload from filled-in fields only:

```js
const payload = {};
for (const [fieldId, value] of Object.entries(formValues)) {
  if (!isEmptyValue(value)) payload[fieldId] = value;   // isEmptyValue: see "Required fields"
}
```

This also keeps defaults working for fields that aren't on the form at all
(e.g. a Status the interface leaves to the server). Updates are different:
`UpdatePartial` sends `null` on purpose to clear a field.

### Code quality

- `textContent` for every user-supplied or API-returned string. **Never
  `innerHTML` with interpolated data**, and in practice never `innerHTML` at
  all: `vibe-pack.py` fails any non-empty `innerHTML` assignment. Mixed
  formatting → `createElement`. Static markup lives in the `.html` file.
- Submit buttons disabled while in flight, re-enabled in `finally`.
- Required fields follow "Required fields — marked and enforced" above;
  errors in a visible page element, never `alert()`.
- Loading, empty, and error states for everything asynchronous.
- Semantic elements, labelled inputs, contrast checked in both themes; usable
  at 360 px.
- Arabic/bilingual requests: `dir="rtl"` handling done properly, not bolted
  on — logical properties (`margin-inline-start`, `inset-inline-end`,
  `text-align: start`) throughout, never `left`/`right`.

### Workiom 5.0 design system — mandatory, in light and dark

Every interface looks like part of Workiom, because inside a list view it is
part of Workiom. Use Workiom 5.0's own tokens, components and rules below.
There are no per-interface palettes, fonts or themes.

**Light and dark are both required, always.** An interface that only has a
light theme is unfinished. Inside Workiom it follows Workiom's own switch;
opened on its own, it follows the system setting.

**1. Tokens — paste this block at the top of `styles.css`, verbatim.** These
are Workiom 5.0's real names and values. Set the interface's accent (Step 3
question 8) by pointing `--accent` and `--accent-solid` at that hue; purple is
the workspace accent and the default.

```css
/* Workiom 5.0 tokens — light. Also what print uses. */
:root {
  color-scheme: light;

  --font-ui: "IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif;

  /* Hues: ink and solid fill. */
  --blue: #016fef;    --blue-solid: #016fef;
  --red: #de302e;     --red-solid: #de302e;
  --orange: #b95b00;  --orange-solid: #b95b00;
  --amber: #9d6c00;   --amber-solid: #9d6c00;
  --green: #00883c;   --green-solid: #00883c;
  --purple: #8557ea;  --purple-solid: #8557ea;
  --cyan: #00828c;    --cyan-solid: #00828c;
  --slate: #727483;   --slate-solid: #727483;
  --magenta: #b543c3; --magenta-solid: #b543c3;

  /* Surfaces, ink and lines. */
  --surface: #ffffff;
  --surface-2: #fbfbfc;
  --surface-3: #f3f2f8;
  --surface-raised: #ffffff;
  --fg-1: #17161c;
  --fg-2: #3a3843;
  --fg-3: #5c5967;
  --fg-4: #6e6b7a;
  --fg-on-solid: #ffffff;
  --line: #f3f2f8;
  --line-2: #dddae8;
  --line-3: #e6e4ef;
  --hover-surface: #f0eef6;
  --hover-surface-2: #e6e3f0;
  --ink-mix: 78%;

  /* The accent: the workspace's purple unless the interface picked another hue. */
  --accent: var(--purple);
  --accent-solid: var(--purple-solid);
  --accent-ink: color-mix(in oklab, var(--accent) var(--ink-mix), var(--fg-1));
  --accent-bg: color-mix(in oklab, var(--accent) 6%, var(--surface));
  --accent-soft: color-mix(in oklab, var(--accent) 12%, var(--surface));
  --accent-line: color-mix(in oklab, var(--accent) 30%, var(--surface));
  --hover-lift: brightness(1.06);
  --press-lift: brightness(0.97);
  --tint: 8%;
  --tint-line: 30%;

  /* Elevation. */
  --el-card: 0 1px 2px 0 rgba(23, 22, 28, 0.05);
  --el-raised: 0 8px 18px -8px rgba(23, 22, 28, 0.1);
  --el-popup: 0 16px 32px -4px rgba(23, 22, 28, 0.14);

  /* Scales. */
  --r-1: 4px; --r-2: 6px; --r-3: 8px; --r-4: 12px; --r-5: 14px;
  --fs-page: 20px; --fs-section: 17px; --fs-ui: 14px; --fs-data: 13px; --fs-meta: 12px; --fs-label: 11px;
  --fw-regular: 400; --fw-medium: 500; --fw-semibold: 600;
  --h-field: 32px; --h-control: 28px; --h-chip: 26px; --row: 34px;
  --pad-chip: 10px; --pad-compact: 12px; --pad-field: 14px;
  --dur: 120ms;
}

/* Workiom 5.0 tokens — dark. Screen only, so print stays on white paper. */
@media screen {
  :root[data-theme="dark"] {
    color-scheme: dark;

    --blue: #75acff;
    --red: #ff8a7e;
    --orange: #fc8f41;
    --amber: #e29f00;
    --green: #4cc16d;
    --purple: #b39dff;
    --cyan: #00bdcd;
    --slate: #a7abbf;
    --magenta: #e18beb;

    --surface: #15181d;
    --surface-2: #1d2026;
    --surface-3: #262930;
    --surface-raised: #22252c;
    --fg-1: #f5f4f8;
    --fg-2: #dcdae4;
    --fg-3: #a9a6b5;
    --fg-4: #9c99a9;
    --line: #23262c;
    --line-2: #32353c;
    --line-3: #2b2e35;
    --hover-surface: #2c2f36;
    --hover-surface-2: #35383f;
    --ink-mix: 100%;

    --accent-bg: color-mix(in oklab, var(--accent-solid) 13%, var(--surface));
    --accent-soft: color-mix(in oklab, var(--accent-solid) 19%, var(--surface));
    --accent-line: color-mix(in oklab, var(--accent-solid) 40%, var(--surface));
    --hover-lift: brightness(1.14);
    --press-lift: brightness(0.94);
    --tint: 16%;
    --tint-line: 40%;

    --el-card: 0 1px 2px 0 rgba(0, 0, 0, 0.3);
    --el-raised: 0 8px 18px -8px rgba(0, 0, 0, 0.45);
    --el-popup: 0 24px 48px -8px rgba(0, 0, 0, 0.66);
  }
}
```

**Every colour in the rest of the stylesheet is one of these variables** — or
a `color-mix()` of them. No other hex values, no `rgb()` outside the block.
That is what makes dark work: a hex value written anywhere else is a colour
that stays light in dark mode.

**2. Base.**

```css
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body { margin: 0; font-family: var(--font-ui); font-size: var(--fs-data); line-height: 1.45;
  color: var(--fg-1); background: var(--surface); font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased; }
button, input, select, textarea { font: inherit; color: inherit; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
```

The font is IBM Plex Sans. Don't ship it: inside Workiom it is already loaded,
and on its own page the stack falls back to the system font.

**3. Buttons — Workiom's own anatomy.** One height for every labelled button
(28 px), 8 px radius, medium weight, 8 px between a glyph and its label.

```css
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  height: var(--h-control); padding: 0 var(--pad-compact); border: 1px solid transparent; border-radius: var(--r-3);
  background: transparent; color: var(--fg-2); font-size: var(--fs-data); font-weight: var(--fw-medium);
  white-space: nowrap; cursor: pointer; text-decoration: none;
  transition: background var(--dur), border-color var(--dur), filter var(--dur); }
.btn svg { width: 15px; height: 15px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.5;
  stroke-linecap: round; stroke-linejoin: round; }
.btn--primary { background: var(--accent-solid); color: var(--fg-on-solid); }
.btn--primary:hover { filter: var(--hover-lift); }
.btn--primary:active { filter: var(--press-lift); }
.btn--secondary { background: var(--surface); border-color: var(--line-3); color: var(--fg-2); }
.btn--secondary:hover { border-color: var(--line-2); background: var(--surface-2); }
.btn--ghost { padding-inline: 7px; }
.btn--ghost:hover { background: var(--hover-surface); color: var(--fg-1); }
.btn--danger { background: var(--red-solid); color: var(--fg-on-solid); }
.btn--danger:hover { filter: var(--hover-lift); }
.btn--icon { width: var(--h-control); padding: 0; }
.btn--chip { height: var(--h-chip); padding: 0 var(--pad-chip); font-size: var(--fs-meta); }
.btn:disabled, .btn[aria-disabled="true"] { opacity: 0.5; cursor: default; filter: none; pointer-events: none; }
```

- **Primary** for the one main action on a screen (Submit, Save, Create).
  **Secondary** for the other actions beside it. **Ghost** for toolbar and
  row actions. **Danger** only for a delete the viewer has already confirmed.
- An icon-only button (`.btn--icon`) has an `aria-label` and a `title`
  saying what it does.
- **Sentence case, no trailing period** on every button and label ("Save
  changes", not "SAVE CHANGES" or "Save Changes."). No emoji anywhere — icons
  are inline SVG strokes like the `.btn svg` rule above.

**4. Fields.** 32 px high, the same 8 px radius, the accent ring on focus:

```css
.field { display: grid; gap: 6px; }
.field label { font-size: var(--fs-meta); font-weight: var(--fw-medium); color: var(--fg-2); }
.input, select.input, textarea.input { width: 100%; height: var(--h-field); padding: 0 10px;
  border: 1px solid var(--line-2); border-radius: var(--r-3); background: var(--surface); color: var(--fg-1);
  transition: border-color var(--dur), box-shadow var(--dur); }
textarea.input { height: auto; min-height: 88px; padding: 8px 10px; resize: vertical; }
.input::placeholder { color: var(--fg-4); }
.input:hover { border-color: var(--fg-4); }
.input:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.input[aria-invalid="true"] { border-color: var(--red); }
input[type="checkbox"], input[type="radio"] { accent-color: var(--accent-solid); }
```

**5. Surfaces.**

- **Page**: `var(--surface)`; a side panel or app bar `var(--surface-2)`, separated by a `1px solid var(--line-2)` edge.
- **Card**: `background: var(--surface); border: 1px solid var(--line-2); border-radius: var(--r-4); box-shadow: var(--el-card);`
- **Menu, popover, toast**: `background: var(--surface-raised); border: 1px solid var(--line-2); border-radius: var(--r-3); box-shadow: var(--el-popup);`
- **Table**: header cells `font-size: var(--fs-meta); font-weight: var(--fw-medium); color: var(--fg-3);` above a `var(--line-2)` rule; rows `height: var(--row)` with a `var(--line)` rule between them and `var(--hover-surface)` on hover; numbers `text-align: end`.
- **Row hover / picked**: hover `var(--hover-surface)`; the picked row `var(--accent-bg)` with its title in `var(--accent-ink)`.

**6. Status colours and tags.** Green done or healthy, amber warning, red
overdue or failed, blue in progress or info, slate neutral. A tag is the hue's
own tint, never a raw colour:

```css
.tag { display: inline-flex; align-items: center; height: 20px; padding: 0 8px; border-radius: var(--r-1);
  font-size: var(--fs-meta); font-weight: var(--fw-medium);
  color: var(--tag-hue, var(--slate));
  background: color-mix(in oklab, var(--tag-hue, var(--slate)) var(--tint), var(--surface)); }
.tag--green { --tag-hue: var(--green); } .tag--amber { --tag-hue: var(--amber); }
.tag--red { --tag-hue: var(--red); } .tag--blue { --tag-hue: var(--blue); }
.tag--purple { --tag-hue: var(--purple); } .tag--slate { --tag-hue: var(--slate); }
```

A Workiom Status option read from a record carries its own colour; when it
does, set `--tag-hue` to it rather than mapping it to a hue by hand.

**7. Type.** Page title `--fs-page` semibold, section title `--fs-section`
semibold, interface text `--fs-ui`, data and table text `--fs-data`, meta and
labels `--fs-meta` in `var(--fg-3)`. Tabular numerals on every number (the
base rule sets them).

**8. Motion and states.** Transitions are `var(--dur)` on background, border
and opacity only. Loading is a skeleton (`var(--surface-3)` bars) or a 20 px
spinner, never a bare "Loading…" string. Empty and error states get a title in
`var(--fg-1)`, one line in `var(--fg-3)`, and a secondary button when there is
an action (Try again).

**9. Theme switching.** An interface's own page loads `theme.js` in `<head>`,
before `styles.css`, so the first paint is already in the right theme. Every
interface ships this file verbatim:

```js
"use strict";

/* Light or dark, like the Workiom page around it.
 * Framed inside Workiom, the page reads the theme Workiom stamps on its
 * <html data-theme> and follows every change. Opened on its own, it follows
 * the system setting. Loaded in <head> so the first paint is already right. */
(function () {
  const root = document.documentElement;
  const media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function hostRoot() {
    try {
      if (window.parent && window.parent !== window) return window.parent.document.documentElement;
    } catch (e) { /* framed by another origin: fall back to the system setting */ }
    return null;
  }

  function apply() {
    const host = hostRoot();
    let theme = host ? host.getAttribute("data-theme") : null;
    if (theme !== "light" && theme !== "dark") theme = media && media.matches ? "dark" : "light";
    root.setAttribute("data-theme", theme);
  }

  apply();

  const host = hostRoot();
  if (host && window.MutationObserver) {
    new MutationObserver(apply).observe(host, { attributes: true, attributeFilter: ["data-theme"] });
  }
  if (media) {
    if (media.addEventListener) media.addEventListener("change", apply);
    else if (media.addListener) media.addListener(apply);
  }
})();
```

```html
<html lang="en" data-theme="light">
<head>
  ...
  <script src="theme.js?b=1"></script>
  <link rel="stylesheet" href="styles.css?b=1">
</head>
```

A vibe view drawn into Workiom follows Workiom's theme through its `mount.js`
instead (see below); `theme.js` covers its own page and the fallback frame.

**10. Charts.** If the interface shows charts, KPI tiles, or other data
visualisation and the `dataviz` skill is available in this session, load it
for layout guidance — but take every colour from the hues above, in this
order for categories: blue, purple, green, orange, cyan, magenta, amber,
slate.

### Choose the display pattern the data actually fits — not always a table

A table is one option, not the default. For any list/browse view, pick
based on what the fields actually are:

- **Kanban board**, grouped by a `Status`/`StaticSelect` field with a
  handful of options — workflow-style tracking (tickets, orders, requests).
- **Calendar view**, keyed off a central `Date`/`DateTime` field —
  scheduling, bookings, events.
- **Card/gallery grid** — records with a strong visual identity (a title,
  an image-like field, a short description) where scanning cards beats
  scanning rows.
- **Table** — genuinely tabular data: many comparable fields per record,
  where sorting/scanning across columns matters more than any single
  record's visual identity.
- **Simple list** — few fields, lightweight browsing.

Recommend one based on the schema and confirm it as part of Step 3 question
6, rather than defaulting to a table because it's the easiest to generate.

A custom view usually exists because the list's built-in views (grid, board,
calendar, gallery…) can't show something: a forecast, a statement, a
roll-up across lists. Don't rebuild a view Workiom already has; say so and
suggest the built-in one instead.

### View interfaces — the mount contract

A vibe view runs two ways, from the same files:

1. **Drawn straight into Workiom.** When a list's view shows the vibe view,
   Workiom imports its `mount.js` and calls `mount(root, ctx)` with a
   **shadow root** that fills the view, and `unmount()` when the view closes
   or a new version is published. No frame: the interface is part of the page.
2. **As its own page.** `index.html`, opened directly or, when Workiom can't
   mount it, inside a frame in the view.

Everything below exists so that the same code works in both. **Every rule is
mandatory**; one missed rule breaks the view while the standalone page keeps
working, so nobody notices until a viewer does.

**The files:**

| File | What it is |
|---|---|
| `index.html` | The markup, once. Everything inside `<body>` except scripts is what the view shows. Scripts and stylesheet carry `?b=N`. |
| `theme.js` | Verbatim, from the design system above. The page only. |
| `styles.css` | Design-system tokens and base, then the interface's own rules. Page-level selectors only as `:root`, `:root[data-theme="dark"]`, `html, body` or `body` — `mount.js` rewrites exactly these. Ends with the build marker. |
| `app.js` | All the behaviour, as a factory: `create(root, env)` returns `{ destroy() }`. Starts itself only when loaded as a classic script. |
| `mount.js` | Verbatim template below: the mount contract. |

**What Workiom passes (`ctx`):**

```js
ctx = {
  headers(),          // Workiom API request headers for this session, or null when no one is signed in
  apiBase(),          // Promise<string>: the API host this workspace is served by
  onAuthExpired(),    // call once when the session is missing or expired; Workiom signs the person in again
  autofocus,          // false: don't take focus on start (a view never should)
  openRecord?(t),     // optional: open { appId, listId, recordId } in Workiom's record dialog
}
```

`openRecord` is optional: check `typeof ctx.openRecord === "function"` before
offering it, and fall back to the record's page in a new tab.

**`app.js` — the factory.** Every lookup goes through `root` (a `Document` or a
`ShadowRoot`; both have `getElementById`, `querySelector(All)` and
`activeElement`). Everything the page and the view do differently comes in
through `env`:

```js
"use strict";

/* {Interface name} — create(root, env) draws the interface into `root`: the page itself (index.html, also
 * in Workiom's fallback frame) or the shadow root Workiom hands mount.js. env:
 *   headers(), apiBase(), onAuthExpired()    the session and the API host
 *   openRecord({ appId, listId, recordId })  null when the host can't open records itself
 *   print(nodes)                             null on the page, where window.print() is right
 *   inHost                                   true when drawn into Workiom: never touch the url */
(function (global) {
  // This script's build; styles.css carries the same number in --vibe-build. Bump both, and every ?b= in
  // index.html, on every publish.
  const BUILD = "1";

  function create(root, env) {
    const $ = (id) => root.getElementById(id);
    let alive = true;                 // false once taken down: nothing still loading may draw
    const cleanups = [];              // observers, timers, listeners outside root

    // A stylesheet cached from an older build has no rules for newer markup: anything that needs the
    // new rules is left out rather than drawn unstyled.
    const host = root === document ? document.documentElement : root.querySelector(".vibe-root");
    const stylesMatch = !!host && getComputedStyle(host).getPropertyValue("--vibe-build").trim() === BUILD;

    function sessionGone() {
      showMessage("Your session expired", "Taking you to sign in…");
      env.onAuthExpired();
      return new Promise(() => {});   // never settle: the page is leaving
    }

    async function request(method, path, payload) {
      const headers = env.headers();
      if (!headers) return sessionGone();
      const base = String(await env.apiBase()).replace(/\/+$/, "");
      const res = await fetch(base + path, {
        method, headers, body: payload === undefined ? undefined : JSON.stringify(payload)
      });
      const json = await res.json().catch(() => null);
      if (res.status === 401 || json?.unAuthorizedRequest) return sessionGone();
      if (!res.ok || !json || json.success === false) {
        throw new Error(json?.error?.message || ("Request failed (" + res.status + ")"));
      }
      return json.result;
    }

    function openRecord(appId, listId, recordId) {
      if (env.openRecord) env.openRecord({ appId, listId, recordId });
      else window.open(location.origin + "/app/apps/" + appId + "/list/" + listId + "/record/" + encodeURIComponent(recordId), "_blank", "noopener");
    }

    // … the interface: load(), render(), event wiring on elements inside root …
    // After every await: if (!alive) return;

    load();

    return {
      destroy() {
        alive = false;
        cleanups.forEach((fn) => fn());
      }
    };
  }

  /* ---------- the page on its own, or in Workiom's fallback frame ---------- */

  // getCookie(), workiomHeaders(), redirectToLogin() and apiBase() go here, verbatim from
  // "Authentication" and "Calling the API".

  global.{InterfaceGlobal} = { create };

  // Loaded by index.html as a classic script: run against the page. mount.js imports this file as a
  // module instead, where there is no currentScript, and calls create() itself.
  if (document.currentScript) {
    create(document, {
      headers: workiomHeaders, apiBase, onAuthExpired: redirectToLogin,
      openRecord: null, print: null, inHost: false
    });
  }
})(globalThis);
```

`{InterfaceGlobal}` is the interface id in PascalCase plus `App`
(`cash-forecast` → `CashForecastApp`), so two interfaces on one page never
share a name. End `styles.css` with the build marker:

```css
/* This stylesheet's build: app.js checks it. Bump with BUILD in app.js on every publish. */
:root { --vibe-build: 1; }
```

If the interface needs more scripts (shared pure logic, say), each is a
classic script that attaches to `globalThis` and runs nothing on load; list
them in `index.html` before `app.js` and import them in `mount.js` before
`app.js`. Top-level code may not use `this` (it is `undefined` in a module)
— use `globalThis`.

**`mount.js` — verbatim, with `{InterfaceGlobal}` filled in.** It reads the
markup from `index.html` (parsed, never assigned as `innerHTML`), scopes
`styles.css` to the shadow root, follows Workiom's theme, and keeps the
interface's keys away from Workiom's shortcuts:

```js
/* Workiom mount contract: draws this vibe view straight into a list view, with no frame. Workiom calls
   mount(root, ctx) with a shadow root, and unmount() when it takes the view down. index.html keeps working
   on its own and in the fallback frame; it does not use this file.

   ctx: { headers(), apiBase(), onAuthExpired(), autofocus, openRecord?({ appId, listId, recordId }) } */

const HERE = new URL("./", import.meta.url);
/* "?v=N": Workiom asks for each published version by its own url, so every file below is fresh too. */
const VERSION = new URL(import.meta.url).search;
const GLOBAL = "{InterfaceGlobal}";

let current = null;

/* styles.css is written for a page of its own. A shadow root has no <html> or <body>: its page-level rules
   land on the wrapper instead, which carries the theme. @font-face does nothing in a shadow root. */
function scope(css) {
  return css
    .replace(/@font-face\s*\{[^}]*\}/g, "")
    .replace(/:root\[data-theme="dark"\]/g, '.vibe-root[data-theme="dark"]')
    .replace(/:root/g, ".vibe-root")
    .replace(/html,\s*body/g, ".vibe-root")
    .replace(/(^|\n)(\s*)body(\s*\{)/g, (_, start, indent, brace) => start + indent + ".vibe-root" + brace)
    + "\n.vibe-root { display: block; height: 100%; overflow: auto; }\n";
}

async function text(path) {
  const res = await fetch(new URL(path + VERSION, HERE), { credentials: "same-origin" });
  if (!res.ok) throw new Error("Could not load " + path + " (" + res.status + ")");
  return res.text();
}

/* A typed key belongs to the interface: Workiom's single-letter shortcuts must not see it. */
function isTyping(node) {
  return !!node && (node.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(node.nodeName));
}

/* window.print() would print all of Workiom. Printing goes through a hidden frame of its own instead,
   with this interface's stylesheet and print rules; the frame goes when the dialog closes. */
function printNodes(nodes) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;inline-size:0;block-size:0;border:0;inset-inline-start:-10000px;";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write('<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"></head><body></body></html>');
  doc.close();
  const link = doc.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL("styles.css" + VERSION, HERE).href;
  doc.head.appendChild(link);
  const area = doc.createElement("div");
  area.className = "print-area";
  nodes.forEach((node) => area.appendChild(doc.importNode(node, true)));
  doc.body.appendChild(area);
  const go = () => {
    const win = frame.contentWindow;
    win.addEventListener("afterprint", () => setTimeout(() => frame.remove(), 0), { once: true });
    win.focus();
    win.print();
  };
  link.addEventListener("load", go, { once: true });
  link.addEventListener("error", go, { once: true });
}

export async function mount(root, ctx) {
  unmount();
  const [css, html] = await Promise.all([text("styles.css"), text("index.html")]);
  // Any other classic scripts index.html loads before app.js are imported here, in the same order.
  await import("./app.js" + VERSION);

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(scope(css));
  root.adoptedStyleSheets = [sheet];

  // The markup is index.html's own, parsed: its scripts stay inert and are left out.
  const page = new DOMParser().parseFromString(html, "text/html");
  const wrapper = document.createElement("div");
  wrapper.className = "vibe-root";
  for (const node of [...page.body.childNodes]) {
    if (node.nodeName !== "SCRIPT") wrapper.appendChild(document.importNode(node, true));
  }
  root.replaceChildren(wrapper);

  // Light or dark, like the Workiom page around it.
  const hostHtml = document.documentElement;
  const syncTheme = () => wrapper.setAttribute("data-theme", hostHtml.getAttribute("data-theme") === "dark" ? "dark" : "light");
  syncTheme();
  const themeWatch = new MutationObserver(syncTheme);
  themeWatch.observe(hostHtml, { attributes: true, attributeFilter: ["data-theme"] });

  const keyGuard = (event) => { if (isTyping(event.composedPath()[0])) event.stopPropagation(); };
  wrapper.addEventListener("keydown", keyGuard);

  const app = globalThis[GLOBAL].create(root, {
    headers: () => ctx.headers(),
    apiBase: () => ctx.apiBase(),
    onAuthExpired: () => ctx.onAuthExpired(),
    openRecord: typeof ctx.openRecord === "function" ? (target) => ctx.openRecord(target) : null,
    print: printNodes,
    inHost: true,
  });

  current = { root, app, themeWatch, wrapper, keyGuard };
}

export function unmount() {
  if (!current) return;
  const { root, app, themeWatch, wrapper, keyGuard } = current;
  current = null;
  app.destroy();
  themeWatch.disconnect();
  wrapper.removeEventListener("keydown", keyGuard);
  root.replaceChildren();
  root.adoptedStyleSheets = [];
}
```

**The rules `app.js` must keep, so it works drawn into Workiom:**

1. **Look things up through `root` only.** `root.getElementById`,
   `root.querySelector(All)`, `root.activeElement` — never `document.getElementById`,
   `document.querySelector` or `document.activeElement`. `document.createElement`
   is fine.
2. **Ids are unique within the interface**, not just the page: Workiom may show
   it beside other content.
3. **Never touch the url when `env.inHost`.** No `history.pushState`,
   `replaceState`, `location.assign` or `location.hash` writes — the url is
   Workiom's. State that a page would keep in `?query` stays in a variable;
   read `location.search` for initial state only when `!env.inHost`.
4. **No second page.** Panels, tabs and detail screens are elements inside
   `root` that the interface shows and hides itself.
5. **Nothing on `window` or `document` without a cleanup.** A `resize`,
   `keydown` or `scroll` listener, a `ResizeObserver`, `MutationObserver`,
   `setInterval` or `setTimeout` each gets an entry in `cleanups`. Prefer
   listeners on elements inside `root`; they go with the markup.
6. **After every `await`, check `alive`** before drawing. A view closed while
   its data was loading must not draw into a root that's gone.
7. **Sessions and hosts come from `env`.** `env.headers()`, `env.apiBase()`,
   `env.onAuthExpired()`. Never the cookie helpers, never a hard-coded host.
8. **Records open through `openRecord(appId, listId, recordId)`** above:
   Workiom's record dialog in a view, a new tab on the page.
9. **Print through `env.print(nodes)` when it's set.** Build the pages to print
   as nodes and hand them over; `window.print()` only when `env.print` is null.
   The print stylesheet styles `.print-area`.
10. **No `document.title`, no `document.body` styles, no `<html>` attributes.**
    In the view they belong to Workiom.
11. **Fill the root, scroll inside it.** The layout's outermost element is
    `height: 100%` with its own scroll area. Never `100vh` (the viewport is
    not the view), never `position: fixed` for layout (a tooltip or toast may
    be fixed).
12. **Anything drawn by newer code that needs newer CSS checks `stylesMatch`**
    and is left out when it's false.
13. **Hover-only controls float, they don't take space.** A row action that
    appears on hover (open, edit, more) sits in a small raised bar over the end
    of the row's title — `position: absolute`, `var(--surface-raised)`,
    `1px solid var(--line-2)`, `var(--r-3)`, `var(--el-card)`, 2 px padding,
    20 px buttons with a 13 px glyph — hidden at rest, shown on row `:hover`,
    `:focus-visible` and `:focus-within`. That is how Workiom's own grid shows a
    record's tools. Never an extra column that pushes the row's content aside.

**Opening a record — the standard icon.** Workiom's open-record glyph is an
arrow up and to the end: `<path d="M5.5 4.5h6v6M11.5 4.5l-7 7"/>` in a 16-unit
viewBox, stroked as `.btn svg`. Use it for every "open in Workiom" button.

### Editing an interface you didn't build in this session

Don't regenerate an existing interface from scratch to change one thing —
that silently discards every customisation you can't see. Pull the real
source first:

```
(Step 0 already listed them)            → find it there, and note its type
get_vibe_app_files(appId)               → the live version's files, as a files map
                                          (binary files as base64)
   edit the files                       → keep everything not being changed
add_vibe_version(appId, ...)            → publish the edit
```

`add_vibe_version` must carry **every** file `get_vibe_app_files` returned,
unchanged and binary ones included — a version is a whole bundle, and a file
left out is gone from it.

Step 2's schema discovery still runs — the fetched source tells you what the
interface does, never what the list currently contains.

**Every edit bumps the build number:** the `?b=` on every `<script>` and
`<link>` in every `.html` file, and — in a vibe view — `BUILD` in `app.js` and
`--vibe-build` in `styles.css`, all to the version this edit will publish as.

**Editing a vibe view keeps the mount contract.** Re-read "View interfaces —
the mount contract" before changing one, and check the change against its
rules: a new feature that reads `document`, writes the url, adds a page or
listens on `window` without a cleanup is a broken view, even though the
standalone page works.

**A vibe view without `mount.js`** (built before the mount contract) still
shows in the fallback frame. When you edit one, convert it: move its
behaviour into `create(root, env)`, add the build marker and `mount.js`, and
check every rule above. Tell the user that's part of the change.

**A vibe view whose `mount.js` differs from the template** (an older,
hand-written one — e.g. one that builds its markup with `innerHTML`, or uses
its own wrapper class and build variable) is brought onto the template in the
same edit; `vibe-pack.py` rejects `innerHTML`, so the edit can't publish
otherwise. Say so.

**A vibe app never gains a `mount.js`**, even when one is edited alongside a
vibe view.

If `get_vibe_app_files` reports no stored bundle, the interface predates
bundle archiving and its source cannot be recovered. Say so before
rebuilding, and confirm the user accepts losing whatever the original had.

### Iterating

Change requests return the **complete updated file(s)** — never a fragment or
diff. Preserve everything the user didn't ask to change. Then re-run Steps 5
to 7 in order — validate the edited files, refresh the preview artifact if one
is live and let the user confirm again, then publish. A version is a whole
bundle, not a patch, so an edited page means a new version carrying every
file, with the build number bumped.

---

## Step 5 — Validate (mandatory, never skipped)

Validate the real bundle from Step 4 — never the preview build from Step 6,
which contains mock data and inlined scaffolding that must never ship.

Write the files to a folder named after the interface id
(`^[a-z0-9][a-z0-9-]{0,63}$`, lowercase; not `studio`, `_api`, `_preview`,
`_health`, `admin`), then:

```bash
python3 <skill dir>/scripts/vibe-pack.py ./<appId>/ --type app --json    # a vibe app
python3 <skill dir>/scripts/vibe-pack.py ./<appId>/ --type view --json   # a vibe view
```

`<skill dir>` is the folder that holds this SKILL.md: `scripts/` is relative
to the skill, not to your working directory, so a bare
`python3 scripts/vibe-pack.py` only works when run from inside it.

`--type` is the type the interface has (or will be created with) — `app` when
left out. It decides the structural checks: a vibe view must have
`index.html`, `theme.js`, `app.js`, `styles.css` and `mount.js` (exporting
`mount` and `unmount`), no other `.html` page, the `--vibe-build` marker, and matching
build numbers; a vibe app must not have a `mount.js`.

- **Exit 0** → the files map is on stdout, ready for Step 7. Diagnostics go to
  stderr, so stdout is safe to parse.
- **Exit 1** → violations listed with file:line, and stdout stays empty.
  **Fix them and re-run.** Never publish files the script rejected, never
  hand-assemble the files map to skip a FAIL, never ask the user to ignore one.
- **WARN lines** need a human glance, not a fix — e.g. `Abp.AuthToken`
  flagged inside the legitimate `getCookie` pattern is expected.

This is the only place the content rules are enforced — the backend checks
structure and size, not `innerHTML` or external resources. Skipping it ships an
unsafe page. **It runs before every upload of files**, small edits included.

**Then check by hand — the script can't:**

1. **Required fields.** For every form, compare against `<app_schema>`. Every
   `required="true"` field on the form needs its red asterisk,
   `required`/`aria-required`, and an entry in the JS check. No
   `required="false"` field has an asterisk. Every field with a `default`
   starts with that option selected on its create form, and the create
   request leaves out empty fields.
2. **Design and theme.**
   - The token block is present and unchanged.
   - No hex or `rgb()` value appears outside it.
   - `theme.js` loads in `<head>` before `styles.css`.
   - Every button uses `.btn` and a variant.
   - Labels are sentence case.
   - Nothing is light-only: read the stylesheet as if the dark block were
     applied.
3. **Build numbers.** Every `<script src>` and `<link href>` in every `.html`
   file carries `?b=N`, all with the same N, which is the version this bundle
   will publish as. In a vibe view, `BUILD` in `app.js` and `--vibe-build` in
   `styles.css` equal it too.
4. **Vibe views: the mount contract.**
   - `mount.js` is the template, with `{InterfaceGlobal}` filled in and the
     same global set by `app.js`.
   - Every classic script `index.html` loads before `app.js` is imported in
     `mount.js`, in the same order.
   - Search `app.js` for `document.getElementById`, `document.querySelector`,
     `document.activeElement`, `history.`, `location.assign`, `location.hash =`,
     `window.print`, `100vh`, `addEventListener(` on `window`/`document`, and
     `setInterval`. Each hit is either gone, guarded by `env.inHost` /
     `env.print`, or has an entry in `cleanups`.
   - `styles.css` uses page-level selectors only in the four forms `mount.js`
     rewrites.
   - No `.html` file other than `index.html`.
5. **Vibe apps: no `mount.js`.** `--type app` rejects one; remove it rather
   than switching the type, which is fixed at creation.

Fix any mismatch before Step 6.

---

## Step 6 — Preview (when available)

Show the user the interface in the chat before it goes to Workiom, if this
session has the Artifact tool. If it doesn't, say so in one line and skip
straight to Step 7.

Preview the bundle Step 5 already validated. Previewing first would spend the
user's approval on files that can still be rejected, and any fix would mean
re-previewing and asking again.

**This is a preview, not the live page.** An Artifact cannot reach the real
Workiom API — its CSP blocks requests to any external host — and cannot read
the real session: the `Abp.AuthToken`/`Abp.TenantId` cookies are scoped to
the tenant's `workiom.com` origin, not claude.ai's. So the preview runs the
same markup and logic against **synthetic sample data** instead of the real
API — never the user's real tenant data.

1. **Build a preview bundle, not the real one.** Concatenate the actual
   generated HTML/CSS/JS from Step 4 into one self-contained file — same
   markup, same logic, just packaged to satisfy the Artifact tool's
   no-external-resources/inline-everything requirement. Load the
   `artifact-design` skill first (the Artifact tool's own precondition) and
   pick a favicon. **Keep the Workiom tokens and add a light/dark toggle** to
   the preview banner that flips `data-theme` on `<html>`, so the user sees
   both themes.

   **Multi-page vibe apps need handling here.** An artifact is a single
   document, so a relative `<a href="page.html">` has nothing to navigate to —
   left alone, the preview dies on the first nav click. Either:

   - inline each page as a hidden container and intercept clicks on relative
     `.html` links to swap which one is visible, keeping the same nav markup
     the real interface uses; or
   - preview the entry page only, and say plainly which pages aren't covered.

   Take the first option when the pages share a layout; take the second when
   faking navigation would misrepresent how the real interface behaves. Never
   show a multi-page preview without saying which of the two you did.

   **A vibe view** previews its own page path (`create(document, env)` with a
   stub env). Say in one line that inside the list it is drawn in by
   `mount.js`, which the preview doesn't run; the Step 5 mount checks cover
   that path.
2. **Stub the network.** Replace calls to the endpoints in "Calling the API"
   above with a small fetch-intercepting shim. **Stub `apiBase()` too** — it
   is a real request to `api.workiom.com`, which the Artifact's CSP blocks, so
   an unstubbed one leaves every `await apiBase()` pending forever and the
   preview renders empty with no error. Have it resolve to any placeholder
   string; nothing in the preview dereferences it. Generate sample records
   shaped by `<app_schema>` — cycle through each `StaticSelect`/`Status`
   field's real discovered option labels, plausible dummy values for other
   types — enough rows to populate list/browse views. Simulate
   create/update/delete in memory so the preview is genuinely interactive
   (submitting a form appears to succeed, a new row shows up) without
   touching Workiom.
3. **Label it unmistakably.** A small fixed banner — "Preview — sample data,
   not connected to Workiom" — so it's never mistaken for the live page or
   real tenant data.
4. Publish it with the Artifact tool so it renders in the chat's side panel,
   then **explicitly ask**: "Here's a preview — anything you'd like changed
   before I publish it to Workiom?" Don't just show it and wait silently.
5. **Do not proceed to Step 7 without an explicit go-ahead.** A change
   request means: apply it to the **real Step 4 files**, re-run Step 5 on
   them, rebuild the preview, republish the same artifact path (it redeploys
   in place), and ask again. Only an explicit "looks good" / "publish it" /
   equivalent moves on to Step 7 — silence or an ambiguous reply is not
   consent.
6. **Never publish the preview build.** The mock-fetch shim, the inlined
   single-file packaging, the theme toggle and any faked navigation are
   disposable scaffolding for this step only. Step 7 publishes the original,
   unshimmed, multi-file bundle validated in Step 5.

---

## Step 7 — Publish

Pass the files map from Step 5 straight to the tool. Never build a zip; the
tools take the files themselves.

**New vibe app:**

```
create_vibe_app(appId, name, icon, color, description, files)            # type defaults to "app"
```

**New vibe view:**

```
create_vibe_app(appId, name, icon, color, description, files, type: "view")
```

**The type is permanent.** It is set when the interface is created and can
never be changed afterwards — not by `update_vibe_app`, not by a new
version. A vibe view created without `type: "view"` is a vibe app for good:
it can't be shown in a list view, and the only fix is to delete it and create
it again under another id. So before calling `create_vibe_app`, check the
type against Step 1's answer, and that it matches the `--type` the bundle was
validated with in Step 5. After creating a vibe view, confirm it with
`get_vibe_apps(type: "view")`: the new `appId` must be there with
`type: "view"`.

**Updating an interface that already exists** — check with `get_vibe_apps`
first (add `type: "view"` for a vibe view):

```
add_vibe_version(appId, versionName, files)
```

A new version keeps the interface's type; validate it with that type.

Both publish immediately by default and return the version that went live.
Pass `publish: false` only when the user explicitly wants a draft they will
review before it goes live. **The version that went live must match the
build number in the files.** If it doesn't (someone else published in
between), bump the build numbers to the new number and publish again.

Check `published` in the answer. If the upload worked but publishing did not
(`published: false` with a `publishError`), the files are already saved: do
not upload them again or create the interface again. Call
`publish_vibe_version(appId, version)` with the version the answer
gives, and tell the user what failed if that fails too.

Then tell the user where it is. A vibe app opens at the `url`
`get_vibe_apps` returns for it (`{tenant}.workiom.com/interface/{appId}/`),
for any logged-in user in that workspace who has access. A vibe view shows
inside the list views connected to it — for a custom view, go on to Step 8.

Other operations, when asked:

- `get_vibe_app(appId)` — the interface's type, `currentVersion` (the live
  one) and `versions`, each with its `version` number and `versionName`
- `get_vibe_app_files(appId, version?)` — read a version's files back as a
  files map, defaulting to the live one
- `publish_vibe_version(appId, version)` — **roll back** by
  publishing an older version number; the files are already stored, so this
  is instant and cannot leave the interface broken
- `update_vibe_app(appId, ...)` — change the interface's name, icon,
  colour or description. Partial: omitted fields keep their current value.
  This is listing metadata only; it cannot change the page's design, which
  takes a new version, and it cannot change the type.

If publishing fails, say what failed and stop. Do not fall back to handing the
user files — a rejected bundle is a bug to fix, not a package to deliver.

---

## Step 8 — Link (custom views only)

A custom view is a list view of the **Interface** type that names its vibe
view by id. The vibe view must exist, have been created with `type: "view"`,
and be one the user can open. It doesn't have to be published to be linked,
but the view shows nothing until a version is live — so the normal flow is
still Step 7 first (create_vibe_app publishes by default), then link it. If
the user asked for a draft (`publish: false`), the view can still be created;
say it will stay empty until a version is published.

**1. Read the list's views:**

```
get_list_views(listId)
```

Each view has `id`, `name`, `viewType` (`"customView"` for one that shows a
vibe view), `interfaceId`, `accessibility`, `teamIds`, `order` and
`isDefault`.

- If a view with the same name exists, ask the user for another name. If it
  is already a custom view showing this vibe view (same `interfaceId`), there
  is nothing to create: say so and go to the confirmation below.
- If another custom view already shows this vibe view under a different name,
  mention it and ask whether a second one is really wanted.
- Never change or remove an existing view. Pointing an existing view at the
  new vibe view is not something this skill does; tell the user to do it in
  Workiom if that's what they want.

**2. Create the view:**

```
create_custom_view(listId, name, interfaceId, accessibility, teamIds?)
```

- `listId` is the list the view goes on, discovered in Step 2 — never a list
  the interface merely reads.
- `interfaceId` is the vibe view's `appId`. The view type is set by the tool; it
  is always an Interface view.
- `accessibility`, from who sees it (Step 1):

  | Who sees it | `accessibility` | `teamIds` |
  |---|---|---|
  | Everyone in the workspace | `"workspace"` | — |
  | Only the user | `"onlyMe"` | — |
  | One or more teams | `"team"` | the teams' ids |

  For a team, ask which one, then find its id with `get_tenant_permissions`
  (each team in `teams` has `id` and `name`). Use only ids
  it returned; never guess one from a team's name. If the user can't see the
  workspace's teams (the tool says they don't have permission), say so and
  offer "workspace" or "onlyMe" instead, or adding the view without a team
  and setting its teams in Workiom.

**If the call fails**, stop and say why in plain words. The errors mean:

- **the interface is not a view** — it was created as a vibe app, and its
  type can't change. Say so; the fix is a new vibe view under another id
  (Step 7), which needs the user's go-ahead.
- **the interface was not found** — the id is wrong or the interface was
  deleted. Check it against `get_vibe_apps(type: "view")`.
- **the user can't open the interface** — they need its owner to grant
  access. `get_vibe_apps(type: "view")` lists only the interfaces they can
  open.
- **list not found** (`ListNotFound!`) — the list id is wrong. Re-check it
  against Step 2.
- **the feature is off** — custom views aren't switched on for this
  workspace. Relay it; there is no other route in.
- **no access to the list** (a "not authorized" message about the list) —
  the user can't open the list. Relay the message.
- **a workspace or team view in a private app** ("Only the app's owner or a
  super admin can add workspace or team views to a private app…"; the
  backend's own text is "Cannot create view with this type of
  accessibility") — only the app's owner or a super admin can create these
  there. Relay it and offer `onlyMe`, or asking an owner.
- **a team view in a public app** ("A public app can't have team views…";
  backend text "Cannot create team view in public app") — public apps take no
  team views. Offer `workspace` or `onlyMe`.

In every case the vibe view stays as it was. Tell the user what exists: the
vibe view's id and whether it's live, plus the view name, list and accessibility
that were meant for it, so the view can be added once the cause is sorted
out. Never retry with other parameters to get around a refusal, and never
create the interface again.

**3. Confirm.** Call `get_list_views(listId)` again and check the new view
is there with `viewType: "customView"`, `interfaceId` equal to the vibe
view's id, and the `accessibility` (and `teamIds`) asked for. Then tell the
user:

- the view's name and the list it's on;
- who can see it;
- that it shows the vibe view in place, in light and dark like the rest of
  Workiom;
- how to roll the vibe view back (`publish_vibe_version`).

**Changing a custom view later** is an edit of its vibe view (Step 7,
`add_vibe_version`); the list view doesn't change. Renaming the view, or
changing who sees it, is done in Workiom itself; this skill doesn't change
existing views.

---

## Refuse, briefly and clearly

- Reading, displaying, exporting, or transmitting the auth token/cookies, or any API key
- Credential-collection UI of any kind
- External scripts/resources, or sending data to non-Workiom origins
- **Schema mutation** — `Fields/Create|Update|Delete`, `Lists/Create|Delete`, `Apps/Create`. An interface consumes a schema, never reshapes one.
- **Views beyond the one asked for** — Step 8 creates the one custom view the user asked for. Never delete or change existing views, and never call `Views/*` from an interface's own code.
- **Roles or permissions** — `Role/*`, `Permission/GrantMembers`. This is privilege escalation by prompt.
- **Bulk destructive loops** — `Data/Delete` in a loop, or "update everything matching". A single delete with explicit confirmation is fine; a batch is not.
- **Publishing the Step 6 preview build** — its mock data, fetch shim, theme toggle and single-file inlining are for the chat preview only and must never reach Workiom.
- **A `mount.js` in a vibe app**, or a vibe view without one.
- Generating without live schema discovery (see Step 2)

For anything else ambiguous, make a sensible choice and state the assumption
in one line rather than stalling.
