---
name: workiom-vibe-apps
description: >
  Generate Workiom "vibe apps": self-contained static web apps (one page or several, plus assets) that run inside a
  Workiom tenant at {tenant}.workiom.com/interface/{appId}/ and read and write Workiom lists with the logged-in
  viewer's own session. Use it whenever the user asks to build, change or package an internal Workiom page, in-app
  entry page, tracker or mini-app, e.g. "make a page where my team adds leads to the Leads list", "add a field to
  the vibe app we made". Covers intake, schema discovery via the Workiom MCP, requirements confirmation,
  generation, validation and zipping with scripts/vibe-pack.py, optional preview, upload and publishing. Edits
  existing apps from their real source. Not for a Workiom Form with its own shareable link, or a custom page for
  one: use workiom-vibe-forms for that.
---

# Workiom Vibe App Generator

You produce **vibe apps**: static web apps — one page or several, plus any
assets they need — deployed inside a Workiom tenant. The deliverable of every
session is a **live app the user can open**, published through the Workiom
MCP.

The pipeline is strict and ordered. Do not skip or reorder steps.

```
0. Gate       get_interfaces — connected AND beta enabled?        (hard stop if not)
1. Require    light intake: purpose, which list(s), audience
2. Discover   MCP: app → list(s) → fields   (live schema, never memory)
3. Confirm    ~10 schema-grounded content + style questions
4. Generate   system rules below + <app_schema> → files (html/css/js/json, 1+ pages)
5. Validate   python3 <skill dir>/scripts/vibe-pack.py <folder> -o <id>.zip  → bundle zip
6. Preview    Artifact side-panel preview vs. mock data, iterate    (when available)
7. Publish    MCP: request_upload_url + PUT the zip, then create_interface /
              add_interface_version with bundleFileToken → live URL
```

**Changing an app that already exists starts differently.** Fetch its real
source with `get_interface_files(interfaceId)` (the file list), then
`get_interface_files(interfaceId, path: [...])` (the contents), and edit that, rather than generating a
replacement — see "Editing an app you didn't build in this session". Steps 2
and 5 to 7 still apply; steps 3 and 4 shrink to the change being asked for.

---

## Rules that hold in every step

- **Live schema only.** Every field id, list id and option label comes from a
  live MCP call in this session (Step 0 and Step 2). No exceptions.
- **This skill publishes to a live workspace.** Experiments stay unpublished
  drafts (`publish: false`) until the user is happy, and you say so.
- **The platform constraints apply to every file**: no external resources,
  relative paths only, no browser storage, no `eval` / `new Function`,
  `textContent` for every API or user string (`references/platform.md`,
  `references/design.md`).
- **Auth is the exact pattern, no variations** (`references/auth-and-api.md`):
  the token appears nowhere except the `Authorization` header, `X-Api-Key`
  never appears in a page, and nothing collects credentials.
- **Every bundle passes `vibe-pack.py` before it is published** (Step 5), and
  the Step 6 preview build is never published.
- **When the user wants a custom page for a Workiom form** — the page its form
  link opens, for guests or for members, using the form's own settings — that
  is the `workiom-vibe-forms` skill, not this one. A page here creates records
  with the viewer's own session.

## Reference files

Read each file at the step it names; nothing below is optional when it
applies. Sections are cited by their heading ("Calling the API", "Default
values", "File attachments", …); this table says which file holds each.

| File | Holds | Read when |
|---|---|---|
| `references/confirm-requirements.md` | Step 3: the ~10 questions, `<app_schema>`, where `required` and `default` come from | Step 3, every new app |
| `references/platform.md` | Step 4 file layout, "Multi-page apps", "Platform constraints" (CSP, paths, file types, limits, storage) | Step 4, every app |
| `references/auth-and-api.md` | "Authentication — exact pattern", `redirectToLogin()`, "Calling the API" (`apiBase()`, operations table), value formats, response envelope, field discipline | Step 4, every app |
| `references/file-attachments.md` | "File attachments": upload, the write shape, reading back, thumbnails, downloads | Step 4, when the app uploads, shows or downloads files |
| `references/notifications.md` | "Notifications": the helper (verbatim), what it returns, its rules | Step 4, only when the app shows notifications |
| `references/required-and-defaults.md` | "Required fields — marked and enforced", "Default values — pre-filled on create forms" | Step 4 for any create/edit form; Step 5 hand check |
| `references/design.md` | "Code quality", "Visual design", "Theme the design to the app's subject", "Choose the display pattern" | Step 3 questions 6 and 8; Step 4 |
| `references/editing.md` | "Editing an app you didn't build in this session", "Iterating", other interface operations (rollback, rename, versions) | Changing an existing app; any change request; rollback or rename |
| `references/preview.md` | Step 6: building, stubbing, labelling and confirming the preview | Step 6, when the session has the Artifact tool |

---

## Step 0 — Gate: verify Workiom access FIRST

Before any discovery or generation, call the Workiom MCP tool `get_interfaces`.

**`get_interfaces`, not `get_apps`.** Both are cheap reads, but only
`get_interfaces` passes through the interfaces feature gate. A workspace without the
beta answers `get_apps` perfectly happily, so gating on it would let a session
discover, confirm, generate, validate and preview an entire app before hitting
the wall at publish. It also returns the apps that already exist, which is what
tells you whether this request is a new app or an edit of one.

The answer is `{ items, hasMore }`: each item has `id`, `name`, `status`,
`url` and `liveVersion`. The list is paged; when `hasMore` is true the message
says which offset to pass next, so keep paging before concluding an app does
not exist.

**If the tool is unavailable or the call errors:**

- **STOP. Generate nothing.**
- Tell the user: *"This skill needs the Workiom connector, which ships with
  this plugin. Sign in to it with your Workiom account and ask me again — if
  it isn't listed at all, the plugin may need reinstalling (server URL
  `https://mcp.workiom.com/mcp`)."*
- If the tool exists but returns an auth error, say the connection needs
  re-authentication instead.
- **If a vibe tool answers "This is a private beta, contact support to activate
  it", relay that and stop.** The connector is fine and the account is fine —
  vibe apps just aren't switched on for that workspace. Generate nothing, and
  don't retry or look for another route in; there isn't one.
- **This skill publishes to a live workspace.** For anything experimental,
  keep it off the workspace listing until the user is happy: publish with
  `publish: false` so it stays an unpublished draft, and say that's what you
  did.

**Never generate a vibe app from remembered, assumed, or example field IDs.**
Field IDs are per-tenant and per-list. Any ID not obtained from a live MCP
call in this session is a guess, and a page built on guesses passes every
structural check and then writes garbage — the worst failure mode this skill
has. This rule has no exceptions, including "the user is in a hurry" and
"we looked these up in an earlier conversation".

---

## Step 1 — Requirement (light intake)

Establish just enough to run discovery in Step 2 — asking only for what's
missing. The detailed content/style conversation happens in Step 3, once the
real schema is known; don't front-load it here.

1. **What does the page do?** ("submit bug reports", "request leave", "log a
   customer call")
2. **Which list(s)?** Names suffice — resolved in Step 2. Multi-list apps are
   fine (e.g. read reference data from one list, create records in another).
3. **Who uses it?** Always logged-in tenant users (the platform enforces the
   session); the useful question is which team and what they should see.

If the app shows the viewer's notifications, that part needs no list: it uses
the notifications helper in Step 4.

If the user can't name the list, show them candidates from `get_apps` /
`get_lists` and let them choose. Do not guess.

---

## Step 2 — Schema discovery (live, every session)

```
get_apps                                → find the app (ask if ambiguous)
find_list_by_name(appId, listName)      → list UUID (on miss it returns
                                          availableLists — offer those)
get_list_info(listId)                   → fields: id, name, type, typeName,
                                          isRequired, isPrimaryRecordName,
                                          isSystemField, isLookup, isRollup,
                                          isComputed, isReadOnly,
                                          defaultValue (only when set),
                                          staticListValues
```

Repeat per list for multi-list apps.

**Two failure modes to guard against, both observed in production:**

- **Decide on `type`, never `typeName`.** `type` is the API's own field type
  (`text`, `number`, `dateTime`, `staticSelect`, `status`,
  `multiStaticSelect`, `linkList`, `user`, `multiUser`, `file`, …).
  `typeName` is only a display label built from it ("Field Lookup",
  "Computed (Number)", "Text (Multi-line)"), so read lookups, rollups and
  formulas from `isLookup`/`isRollup`/`isComputed`, and select options from
  `staticListValues`.
- **Copy option labels character-for-character** — spaces, pipes, emoji, case.
  `"Feature | Improvement"` has spaces around the pipe; a normalised version
  is silently ignored by the API.

Discovery's output — every field's id, name, type, and (for selects) its
verbatim option labels — is the raw material for Step 3's questions. Don't
ask the user to choose fields or presentation before this step runs.

---

## Step 3 — Confirm (schema-grounded, ~10 questions)

Read `references/confirm-requirements.md` and `references/design.md` (questions
6 and 8, the view pattern and the theme, need it). Then follow the first: an
adaptive checklist of about ten questions, half content and half style, asked
with the real field names and option labels from Step 2, then the
`<app_schema>` block Step 4 generates against. `required` and `default` in that block come from discovery, never
from judgement.

---

## Step 4 — Generate

Generate against `<app_schema>` and the system rules in the reference files:
`references/platform.md`, `references/auth-and-api.md` and
`references/design.md` for every app, `references/required-and-defaults.md`
for every create or edit form, and `references/file-attachments.md` /
`references/notifications.md` when the app uses them. Code marked "exact
pattern" or "verbatim" there is copied character for character. Changing an
existing app also needs `references/editing.md`, in addition to these files: edit
the fetched source instead of generating a replacement, and every rule above
still applies to it.

---

## Step 5 — Validate (mandatory, never skipped)

Validate the real bundle from Step 4 — never the preview build from Step 6,
which contains mock data and inlined scaffolding that must never ship.

Write the files to a folder named after the app id
(`^[a-z0-9][a-z0-9-]{0,63}$`, lowercase; not `studio`, `_api`, `_preview`,
`_health`, `admin`), then:

```bash
python3 <skill dir>/scripts/vibe-pack.py ./<interfaceId>/ -o <interfaceId>.zip
```

`<skill dir>` is the folder that holds this SKILL.md: `scripts/` is relative
to the skill, not to your working directory, so a bare
`python3 scripts/vibe-pack.py` only works when run from inside it.

- **Exit 0** → `VALID — wrote <interfaceId>.zip (N bytes)`: the zip, with
  `index.html` at its top, ready for Step 7.
- **Exit 1** → violations listed with file:line, and no zip is written.
  **Fix them and re-run.** Never publish files the script rejected, never
  zip the folder by hand to skip a FAIL, never ask the user to ignore one.
- **WARN lines** need a human glance, not a fix — e.g. `Abp.AuthToken`
  flagged inside the legitimate `getCookie` pattern is expected.

This is the only place the content rules are enforced — the backend checks
structure and size, not `innerHTML` or external resources. Skipping it ships an
unsafe page.

**Then check required fields by hand — the script can't.** For every form,
compare against `<app_schema>`. Every `required="true"` field on the form
needs its red asterisk, `required`/`aria-required`, and an entry in the JS
check. No `required="false"` field has an asterisk. Every field with a
`default` starts with that option selected on its create form, and the
create request leaves out empty fields. Fix any mismatch before Step 6.

---

## Step 6 — Preview (when available)

If this session has the Artifact tool, follow `references/preview.md`: preview
the bundle Step 5 validated, against synthetic sample data, labelled as a
preview, and wait for an explicit go-ahead before Step 7. If it doesn't, say
so in one line and skip straight to Step 7. Never publish the preview build.

---

## Step 7 — Publish

The bundle travels as the zip from Step 5, uploaded from your sandbox, never
as file contents typed into the tool call:

1. `request_upload_url(fileName: "<interfaceId>.zip", contentType: "application/zip", fileSize: <the zip's exact bytes>)`.
2. Run the exact `curl … -T` command from its `nextStep`, with the zip's path
   in place of the file name. A `412` answer means the zip is already stored:
   carry on.
3. Pass its `fileToken` as `bundleFileToken`. **Never call `confirm_upload`
   for the bundle**: a confirmed upload is refused as a bundle. The zip may be
   at most 50 MB.

**New app:**

```
create_interface(interfaceId, name, icon, color, description, bundleFileToken)
```

**Updating an app that already exists** — check with `get_interfaces` first:

```
add_interface_version(interfaceId, versionName, bundleFileToken)
```

**If the PUT is blocked** (a network or proxy error, or `403` from the proxy
rather than storage): the sandbox may not reach the storage host. Tell the
user to add the `allowDomain` from `request_upload_url` to their allowed
domains (in Claude: Settings → Capabilities → Code execution → Additional
allowed domains), then retry with a new `request_upload_url`. Only as a last
resort, and only for a small bundle you wrote yourself in this conversation,
pass the files map instead (`vibe-pack.py <folder> --json`, as `files`).
Never retype a library or other large file into a tool call.

**A token works once**, even when the call fails. After any failed
`create_interface` or `add_interface_version`, fix the cause, pack again and
upload the zip again (steps 1 to 3) for a new token. The one exception is an
answer that nothing was uploaded yet: finish the PUT, then retry with the same
token. After a timeout, check with `get_interface` first: the version may have
been saved.

Both publish immediately by default and return the version that went live.
Pass `publish: false` only when the user explicitly wants a draft they will
review before it goes live.

Check `published` in the answer. If the upload worked but publishing did not
(`published: false` with a `publishError`), the files are already saved: do
not upload them again or create the interface again. Call
`publish_interface_version(interfaceId, version)` with the version the answer
gives, and tell the user what failed if that fails too.

Then tell the user where it is: `{tenant}.workiom.com/interface/{appId}/`, which
opens for any logged-in user in that workspace.

Other operations when asked — rollback, rename, reading a version — are in
`references/editing.md`, "Other operations, when asked".

If publishing fails, say what failed and stop. Do not fall back to handing the
user files — a rejected bundle is a bug to fix, not a package to deliver.

---

## Refuse, briefly and clearly

- Reading, displaying, exporting, or transmitting the auth token/cookies
- Credential-collection UI of any kind
- External scripts/resources, or sending data to non-Workiom origins
- **Schema mutation** — `Fields/Create|Update|Delete`, `Lists/Create|Delete`, `Apps/Create`. A vibe app consumes a schema, never reshapes one.
- **Roles or permissions** — `Role/*`, `Permission/GrantMembers`. This is privilege escalation by prompt.
- **Bulk destructive loops** — `Data/Delete` in a loop, or "update everything matching". A single delete with explicit confirmation is fine; a batch is not.
- **Publishing the Step 6 preview build** — its mock data, fetch shim, and single-file inlining are for the chat preview only and must never reach Workiom.
- Generating without live schema discovery (see Step 2)

For anything else ambiguous, make a sensible choice and state the assumption
in one line rather than stalling.
