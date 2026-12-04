# Authentication, calling the API and value formats

Read at Step 4 for every app: the auth helpers, `apiBase()`, the operations table, the value formats and the response envelope are copied from here.

## Authentication — exact pattern, no variations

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

Hard rules:

1. Never hardcode a token, API key, tenant id, or API host — cookies are the
   only source for the first three, and `apiBase()` for the last.
2. The token appears **nowhere** except the `Authorization` header: not in
   `console.log`, not in the DOM, not in errors, not in debug panels (show
   response bodies, never request headers).
3. `workiomHeaders()` returning null → send the viewer to sign in. Fire no
   requests first.
4. HTTP 401 or `unAuthorizedRequest: true` → the session expired while the page
   was open. Send the viewer to sign in. Never retry the request, and never
   loop.

Both cases use the same helper, and every generated app includes it verbatim:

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
   exists; a password field on a vibe page is indistinguishable from phishing.

## Calling the API

**Resolve the base first — never hardcode it.** A workspace can be served by
its own API host (a shard), and that host is the only one holding its lists;
calling the wrong one fails with "not found" errors that look like a bad
`listId`. The page finds its own host from its own hostname, using an
anonymous endpoint on the central host. Every generated app includes this
verbatim:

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

All other calls use `workiomHeaders()`. Paths below are relative to the
resolved base.

**`X-Api-Key` must never appear in a generated page.** Workiom's API guide documents it for server-to-server use; it is a tenant-wide credential and putting it in a page exposes it to anyone who opens devtools. The page uses the viewer's session instead.

| Operation | Call |
|---|---|
| Read records | `POST /api/services/app/Data/All` body `{listId, maxResultCount, skipCount}` → `result.items[]`, `result.totalCount` |
| Create | `POST /api/services/app/Data/Create?listId={listId}` body flat `{"<fieldId>": value}` → `result.id`. **Leave out every field the viewer left empty** — never send `""`, `null` or `[]` on create (see "Default values" in `required-and-defaults.md`) |
| Update | `PUT /api/services/app/Data/UpdatePartial?listId={listId}&id={recordId}` body only changed fields; `null` clears |
| Delete one | `DELETE /api/services/app/Data/Delete?listId={listId}&id={recordId}` |
| Comment | `POST /api/services/app/AdvancedComment/Comment?commentAsPlainText=true` body `{listId, recordId, comment}` |
| Read comments | `GET /api/services/app/AdvancedComment/GetAll?listId={listId}&recordId={recordId}` |
| Users (pickers only) | `GET /api/services/app/User/GetAll?isActive=true` |
| Field schema | `GET /api/services/app/Fields/GetAll?listId={listId}&withSystemFields=true` |
| Current user | `GET /api/services/app/Session/GetCurrentLoginInformations` → `result.user.id` (needed for File uploads, see `file-attachments.md`) |
| Upload file | `POST /File/Upload` — **no** `/api/services/app` prefix, unlike every other row in this table; this is a plain controller, not the ABP dynamic proxy. Multipart body, field name `files` → `result[]`, each item `{fileName, fileType, fileToken, hasThumbnail, fileUrl, thumbnailUrl}`. This is **not** the write shape — see `file-attachments.md`. |
| Download / thumbnail | `GET /File/DownloadFile?id={_id}&preview=false` / `GET /File/DownloadThumbnail?id={_id}&preview=false` — same no-prefix rule as Upload. **Use `_id`, not `FileToken`** — see `file-attachments.md`. |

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
| File | array of transformed file objects (see `file-attachments.md`) | array of file objects — **different shape, see `file-attachments.md`** |

To display a select read from a record use `value.label`; to write it back send `value.label`, never the object and never the option `id`. Omit optional fields left empty — no `null`, no `""`.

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

**Field discipline:** only ids from the `<app_schema>` block; never invent one, never guess at fields that "probably exist". Ids are per-list — in multi-list apps keep each payload to its own list's ids.
