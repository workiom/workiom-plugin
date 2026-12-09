# The page template (the kit)

Read at step 3, before you touch the page: how to configure the kit, its headless API, and what you still do yourself.

`assets/page-template/` is a finished, working form page:

| File | What it is |
|---|---|
| `index.html` | The page's markup. It loads `style.css`, `form-kit.js` and `app.js`. |
| `app.js` | Calls the kit's `mount()` with the page's `OPTIONS`, as a `create(root, env)` factory. |
| `form-kit.js` | The kit, minified. It draws any form from `GetByToken` and sends it, by the rules in `references/`. |
| `mount.js` | How Workiom draws an internal form's page into the app (`references/mount.md`). Copy it verbatim. |
| `style.css` | A plain look. Change it freely, within `references/mount.md`, "style.css". |

Start a classic page (all fields on one page) from it. A conversational page (one question per screen) starts
from `assets/conversational-template/` (below, "The conversational template").
Build by configuring the kit, not by changing it:

- **Prefer `mount()` with its options and `style.css`.** That covers most designs.
- **For a design `mount()` cannot draw, use the kit's headless API** (below, "The headless API"): your own controls,
  the kit's data layer.
- **Never copy or re-implement the kit's value and sending rules** in page code: starting values, logic, value
  formats, checks, the key, error reading. Call the kit for them.
- **Never edit `form-kit.js`.**
- **Never read or print `form-kit.js`** (no Read, no `cat`): copy the file as it is. It is about 57 KB of minified
  code, and everything you need from it is in this file. Its readable source, `src/form-kit.js`, is in the plugin's
  repository, not in this skill.

Where the kit and a reference file differ, the reference file wins: tell the user, and do not patch the kit.

## How to use it

Set the options in `app.js`, never in `index.html` (Workiom leaves `index.html`'s scripts out when it mounts the page):

```js
var OPTIONS = {
  accent: '#8557ea',
  sendText: { en: 'Send request', ar: 'إرسال الطلب', tr: 'Talebi gönder' },
  signatureFont: 'fonts/signature.woff2'
};
```

`app.js` passes them to `mount(root, options)`, which draws the form inside `root`. Every option is optional.

| Option | What it does | Without it |
|---|---|---|
| `title` | Replaces the form's name in the heading and the tab title. | The form's name. |
| `accent` | A CSS colour for the accent. It wins over the form's `color`. It does not colour the cover. | The form's `color`. |
| `sendText` | The Send button's text: one string, or `{ en, ar, tr }` picked by the page's language (else English). | The kit's own "Send". |
| `signatureFont` | A font file bundled with the page, by relative path. It turns on Type mode for signatures. | Signatures are Draw only. |

- On its own, the kit reads `window.__WORKIOM_API_BASE__`, `window.__WORKIOM_FORM__` and the query string by itself.
  Mounted in Workiom, it reads all of it from Workiom's `ctx` instead (`app.js` hands it over: `WorkiomFormKit.host(env)`).
- All paths are relative: `style.css`, `form-kit.js`, `fonts/signature.woff2`.

## How to change the look

- **The theme** is fixed light by default: `<html data-theme="light">` in `index.html`. The page does not follow
  the visitor's device. Set `dark` only when the user asks for a dark page, and `auto` (dark when the visitor's
  device is) only when the user asks for that. Both templates' `style.css` keep every colour in variables, with a
  `[data-theme="dark"]` block; a new colour you add needs its dark value there too. Mounted in Workiom (internal
  forms), the page follows Workiom's light or dark instead, so the dark block must always be complete.
- Use the options above.
- Use `style.css`: colours, spacing, type. The accent is the variable `--brand`.
- Use the page around `<main id="app">`: your own header, footer or background.
- Never add `!important` to set the accent. The kit sets `--brand` itself; `accent` is the way to choose it.
- Never edit `form-kit.js`. The one exception: removing the test hooks when the user asks for a clean page (below).

## The signature font

- With `signatureFont`, the start mode is the form's `format`, else the list field's, else Type. The visitor may switch.
- The kit shows the font on the page through `@font-face`, from the bundled file (mounted in Workiom: as a font of
  Workiom's page, removed again with the mount).
- The kit embeds the font in the uploaded SVG as a `data:` URL. So the signature looks the same wherever it is shown.
- The font must cover the names' scripts, Arabic too.
- Put the file in the bundle as `woff2` or `woff`. The bundle allows only those font types.
- Use only a font the user may use.
- Without `signatureFont`, or when the file cannot be read, the kit offers Draw mode only. No code change is needed.

## What the kit does

**The page and its language** (`page-and-calls.md`, `form-and-design.md`)

- Language: `lang` (`en`, `ar`, `tr`; any other value is English). Without it, the member's cookie on internal
  pages and the browser's language on external pages.
- Mounted in Workiom: `ctx.params`' `lang`, else `ctx.lang`, else the member's cookie, else the browser's.
- It sets `<html lang>` and `dir` (`rtl` for Arabic; the wrapper's, when mounted). Email, website and phone inputs
  stay left to right.
- It carries every text of its own in `en`, `ar` and `tr`.
- `embedded=true`: adds the class `embedded` to `<html>`. `style.css` then drops the outer padding. No cover, no logo.
- `preview=1` (mounted: `ctx.preview: true`): the form editor's preview. See "Preview" below.
- `?e=` before the visitor's today: the closed and expired texts. The form is not loaded.
- Enter never sends. In a field it moves to the next one, and from the last field to the Send button; only the
  Send button sends, as on the web form. Text areas keep Enter for a new line.

**Calls** (`page-and-calls.md`)

- Only the form's calls. `Accept-Language` is the page's language.
- Internal pages: the bearer from `Abp.AuthToken`, read before every call; mounted, Workiom's `ctx.headers()`, and
  `ctx.onAuthExpired()` once when the sign-in ended. External pages: no sign-in.
- `GetByToken` once per page load. `isMobile=false` on every picker call.

**The form** (`form-and-design.md`)

- States: loading, closed, not available, filling, sending, sent.
- The tab title is the form's name, or `title`.
- Sections in order, fields in array order. A section with no visible field is hidden.
- Markdown (descriptions, messages) is built as page elements, never parsed as HTML.
  - It shows paragraphs, line breaks, bullet and numbered lists, bold, italics and `http`/`https` links.
  - The rest shows as typed.
- Images: cover and logo on external pages that are not embedded; section images and captions on both kinds.
  An image that fails to load is hidden.
- The accent: `accent`, else the form's `color`.
- The cover: the form's `backgroundColor` and `backgroundImage`. The accent does not change it.
  A different cover means changing the form.
- `endMessage` under the Send button. `submissionMessage` after a send, else "Submitted. Thank you!".

**Fields and values** (`fields-and-values.md`, `fields-and-values.md`)

- Draws: Text, Number, Currency, DateTime, Boolean, StaticSelect, Status, MultiStaticSelect, Website, Email,
  PhoneNumber, Location, CheckList, File, Signature, LinkList, Dependency; User and MultiUser on internal pages.
- Any other type is neither drawn nor sent.
- Read-only fields: shown by type and format, never sent. AI fields stay empty.
- Number and Currency: unit or symbol from `field.format`, `.` or `,` as the decimal mark, rounded, sent as a number.
- Dates: noon UTC for a date; an unchanged default word is sent as the word. Date and time in 15-minute steps.
- Yes/No: labelled with `description`; always sent.
- Options: with their colours. "None" only when the field is not required, never for Status.
- Phone: every country, the field's default country or the visitor's pick, a 0 after the country code dropped,
  at most 14 characters.
- Checklist: add (up to 100), rename, remove, reorder, tick. Tick only with `restrictEditingToOwner` on internal pages.
- People: found by name, inactive people hidden, emails never shown. Sent as `{ id, fullname, emailAddress }`.

**Starting values and logic** (`starting-values-logic.md`)

- The query, then the form's default, then the list's. Values that do not fit are dropped; `0` and `false` are empty.
- Date words, `-2` for the member, Location `-1` (asks the browser on internal pages only).
- Links and people given by id are looked up; unknown ids are dropped.
- Hidden fields are sent with their starting value.
- Logic: option ids, empty values, Yes/No, chains, hidden drivers, list-required fields never hidden.
- A field hidden by logic is sent with the form's default.

**Linked records** (`linked-records.md`)

- Pickers: search, the relation filter, cascades, display fields shown by type, single links, at most 1,000 links.
- Every pick is sent with its label, the record's primary text.
  - A pick that cannot be named is dropped. A record id or an empty text is never shown or sent as a label.
  - A record with no primary text is not offered.
- The status: first on Task lists; closed records greyed on Task and Process lists.
- New rows: the columns in order, each column's own defaults, read-only columns worked out by the formula call,
  pickers and cascades inside a row, at most 50 rows, one row for a single link.
- No new rows are offered when a required column cannot be filled.

**Formulas** (`fields-and-values.md`)

- On load and 300 ms after a change. The call in flight is cancelled. A failure never blocks the form.

**Files and signatures** (`fields-and-values.md`)

- Upload on pick. The checks: type (images, video, documents, custom extensions), count, 30 files, size, total size.
- Previews: the picked file first, then the uploaded file through the download call.
- On external pages a refused upload says the file may be too big.
- Signature: Draw mode always; Type mode with `signatureFont`. An SVG uploaded as `signature.svg`.

**Sending and errors** (`sending-errors.md`)

- The page's checks: required fields and cells, email, website, phone, number.
- One `Idempotency-Key` per send: a version-4 UUID, kept across retries, also after a refusal.
  A new key only after a success or a Reset.
- Errors read in order: `validationErrors`, then `error.code`, then `error.message`.
- Errors placed on fields, rows and cells from `members`; the others above the Send button. The focus moves to the first.
- 409: it waits and sends again with the same key, up to 5 tries.
- 429, 423, 601, 602, connection problems, "sign in again" (internal 401), "form changed" (external 401).
- `FormIsDisabled` during a send: the closed text above the Send button. The form stays on the screen.

## The headless API

For a page that draws its own controls. The page's `app.js` calls `create(options)` instead of `mount()`, on the
kit `app.js` picked (`WorkiomFormKit` on its own, `WorkiomFormKit.host(env)` mounted: see the conversational
template's `app.js`). Use one or the other on a page, never both. The controller draws nothing; the page draws every state of
`form-and-design.md` itself, and keeps every rule there (texts in three languages, `role="alert"`, never show emails or
ids, 320 px, 44 px).

```js
// inside app.js's create(root, env)
const Kit = env ? WorkiomFormKit.host(env) : WorkiomFormKit;
const form = Kit.create({ onChange: ids => redraw(ids) });
form.load().then(res => {
  if (!alive) return; // taken down while loading
  if (res.state !== 'READY') { /* draw the closed (res.expired) or not available screen */ return; }
  for (const section of res.sections) { /* draw section.title, then each visible field of section.fields */ }
});
// destroy(): alive = false; if (Kit.destroy) Kit.destroy();
```

**On `WorkiomFormKit`, for both ways:**

| Name | What it is |
|---|---|
| `context` | `{ apiBase, token, isPrivate, lang, embedded, inHost }`: the globals and the query string (or Workiom's `ctx`), read once. Branch on `isPrivate` here. |
| `host(env)` | `WorkiomFormKit` only: a kit of its own for one mount in Workiom, with the same names plus `destroy()`. `app.js` calls it with the `env` `mount.js` gives. |
| `types` | The `dataType` numbers by name: `TEXT`, `NUMBER`, … `SIGNATURE` (`fields-and-values.md`). |
| `call(method, path, body, headers, signal)` | One of the form's calls (`page-and-calls.md`) with `Accept-Language` and, on internal pages, the bearer read before the call. Resolves with `result`; throws an `Error` with `kind` (`network` or `server`), `status` and `error` when the answer is not `success`. |
| `upload(file)` | Uploads one file (the right call for the kind of page). Resolves with the value item `{ _id, fileName, contentType }`, or null for an empty file. |
| `fileUrl(fileToken)` | A displayable address of an uploaded file (a `blob:` URL on internal pages). |
| `formImageUrl(fileId)` | The address of a form image: cover, logo, section image. |
| `markdown(text)` | The form's Markdown built as page elements, never parsed as HTML. Append the returned element. |
| `text(key, vars)` | The kit's own texts in the page's language, for example `text('send')`, `text('closed')`, `text('required')`. |
| `countries()` | Phone countries for the page's own country picker: `[{ code, name, dial }]`, named in the page's language and sorted. A phone value is `{ cc: code, number }`. |

**`create(options)`** takes one option, `onChange(fieldIds)`: called with the ids (text) of fields whose value the
kit changed by itself, not through `set()`: formulas worked out 300 ms after a change, a cascade cleared, picks named
after load, the member's current place arriving. Redraw those fields from their `value`. After your own `set()`,
`pick()` or `unpick()`, redraw from the models yourself: re-read every field's `visible`, since logic may have
changed it.

**It returns a controller:**

| Member | What it does |
|---|---|
| `load()` | Calls `GetByToken` once (later calls return the same answer). Resolves with `{ state }`: `READY` with `form`, `sections` and `fields`; `CLOSED` with `expired`; or `UNAVAILABLE`. After `UNAVAILABLE`, calling `load()` again tries again (offer "try again"). |
| `sections` | `[{ title, description, image, imageCaption, fields }]`, in order. Hide a section with no visible field. |
| `fields`, `field(id)` | The field models, in form order. |
| `set(id, value)` | Sets a value in the field's own shape (below), then runs logic, formulas and cascades. |
| `search(id, text)` | A link field's records: `[{ _id, label, extra, status, closed, statusFirst }]`. `extra` is the display fields as text. |
| `pick(id, item)`, `unpick(id, recordId)` | Adds a record from `search()` (a single link replaces its pick) or removes one. `pick` answers false at the most links. |
| `findPeople(text)` | People for a User or MultiUser field, internal pages only, inactive people left out. Show `fullname` only. |
| `fileProblem(id, file)` | The web form's checks for one file before upload: a message, or null. |
| `addFile(id, file)` | Uploads a file for a File or Signature field and adds it to the value. |
| `formulas()` | Runs the formula call now. Formulas also run by themselves 300 ms after a change. |
| `format(id, value?)` | A value shown by its field's type and format: names, never an email or id. Use it for read-only fields. |
| `check()` | The page's checks. `{ ok, problems: [{ fieldId, label, message }] }`; each field's `error` is set. |
| `payload()` | Every value the send would carry. |
| `submit()` | Checks, then sends with the `Idempotency-Key` (kept across retries and refusals, waits and retries on 409). Resolves with `{ ok: true, submissionMessage }`, or `{ ok: false, stage, message, fieldErrors, status, error }`: `stage` is `client`, `network`, `server`, `in-progress` or `rate-limit`; `message` is ready to show above the Send button; each of `fieldErrors` is `{ fieldId, tempId, columnId, message }`. Before a `READY` load it sends nothing (`stage: 'not-loaded'`). |
| `reset()` | Clears the answers in place, without a new view. The next send gets a new key. Before `load()`, it loads. |

- **One send per filled form.** After `{ ok: true }`, show `submissionMessage` (or `text('sent')`) in place of the
  form. A second `submit()` sends nothing and answers `{ ok: false, stage: 'sent' }` until `reset()`.
- Disable the Send button while `submit()` runs.

**A field model** has `id`, `label`, `f` (the list field), `st` (the form's field state), `kind` (`'calculated'` for a
read-only field, else the `dataType`), `required`, `visible`, `value` and `error`. Draw only fields with `visible`.
Read `st.placeholder`, `st.description` and the options in `f.staticListValues`. Never change a model directly: use
`set()`.

**Values in the field's own shape** (what `set()` takes and `value` holds; the kit turns them into what the send takes):

| Type | Value |
|---|---|
| Text, Email, Website | text |
| Number, Currency | text or a number as typed (`.` or `,`); the kit rounds and sends a number |
| DateTime, date only | `"YYYY-MM-DD"` |
| DateTime, date and time | `"YYYY-MM-DDTHH:mm"`, local time |
| Boolean | `true` or `false` |
| StaticSelect, Status | the option `id`, or null |
| MultiStaticSelect | an array of option ids |
| PhoneNumber | `{ cc: "TR", number: "5551112233" }` |
| Location | `{ label, lat, lng }` |
| CheckList | `[{ label, check }]` |
| File, Signature | the array `addFile()` builds; to remove one, `set()` the array without it |
| User | a person from `findPeople()`, or null |
| MultiUser | an array of people from `findPeople()` |
| LinkList, Dependency | use `pick()` and `unpick()` |

- New rows of linked records (`allowCreateLinkedRecords`) are drawn by `mount()` only. If a form needs them, use
  `mount()`.
- A signature is an SVG file: build it as `fields-and-values.md`, "Signatures", says, and `addFile()` it as
  `signature.svg`.
- The controller hands `kit.savedId` to nobody: the page never shows the saved record or its id.

## The conversational template

`assets/conversational-template/` is a finished page that asks one question per screen. It is built on the
headless API: `app.js` draws, and the kit loads, keeps the values, runs logic and formulas, checks and sends.

| File | What it is |
|---|---|
| `index.html` | The page's markup. It loads `style.css`, `form-kit.js` and `app.js`. |
| `app.js` | The screens: welcome, one question each, review, success, as a `create(root, env)` factory. Change its texts and look freely; keep its kit calls and its mount rules (`references/mount.md`). |
| `style.css` | Its look, with the same theme mechanism, and the rules that keep its fixed parts inside Workiom when mounted. |
| `form-kit.js` | The same shipped kit. Never edit or read it. |
| `mount.js` | The same as the classic template's. Copy it verbatim. |

```js
// app.js
var OPTIONS = {
  accent: '#8557ea',
  sendText: { en: 'Send request', ar: 'إرسال الطلب', tr: 'Talebi gönder' }
};
```

- **Options**, in `app.js`'s `OPTIONS`: `accent` (wins over the form's `color`), `sendText` (a string or `{ en, ar, tr }`), `title`. All
  optional. There is no `signatureFont`.
- **What it has:** a welcome screen with the cover and logo (external pages that are not embedded) and the
  question count; a progress bar; Enter for OK (it checks the answer and moves on; on the review screen only the Send button sends), the arrow keys for back and next, letter keys for options and
  digits for records; date quick-picks; searchable record and people pickers; a review screen with Edit for each
  answer and the read-only values; one send, with the Send button disabled while it runs; a success screen with
  confetti (none when the visitor asks for reduced motion) and "Send another answer" (the kit's `reset()`: no new
  view, a new key); `en`, `ar` and `tr`, right to left in Arabic; `?embedded=true` hides the background.
- **The language** is the kit's (`?lang=`, else the member's or the browser's), picked once per load. There is no
  language switch on the page: a switch would load the form again, and each load counts as a view.
- **What it draws:** Text (one or several lines), Email, Website, Number, Currency, DateTime, Yes/No,
  StaticSelect, Status, MultiStaticSelect, PhoneNumber (`countries()`), Location (the place's name), CheckList,
  File, LinkList and Dependency (picking records), User and MultiUser (internal pages only).
- **What it does not draw:**
  - Signature fields.
  - New rows of linked records (`allowCreateLinkedRecords`). Picking existing records still works; a link field
    that only allows new rows is not drawn.
  - Such a field gets a screen saying it cannot be answered on this page, and may be skipped. If it is required,
    the kit refuses the send and the review screen shows why. So for a form with one, use the classic template,
    or tell the user.
- A Location keeps the coordinates it started with; the visitor types only the place's name.
- After a refused send it goes back to the first question the kit marked, with the kit's message; a message for
  no field shows above Send on the review screen.
- Read-only fields are never asked. Logic may hide or show questions while the visitor answers; the steps follow.

## What you must still do yourself

- **Keep Enter from sending** on a page you draw yourself (the headless API): a browser sends a `<form>` on Enter
  in any input, even half-filled. Move to the next field instead, and send only from the Send button.
- **Set the options** the user's wishes need, in `app.js`: `accent`, `sendText` in three languages, `title`; and
  the theme in `index.html`.
- **Bundle a script font** if the user wants typed signatures, and name it in `signatureFont`. Otherwise do nothing.
- **Check 320 px width and 44 px touch targets** after you change `style.css`.
- **Apply the user's design** in `style.css`. The kit's look is only a start.
- **Fix two things the template's `style.css` does not do yet:**
  - Its light tints are fixed lavender: the page background (`--bg`), the chips (`--tint`), the borders (`--line`),
    the link buttons (`--link`) and the signature pad (`--pad`). With another accent they do not match. Set those
    variables in your `style.css`, from the accent (and their dark values, for a dark page).
  - The checklist tick boxes are 20 px and have no label around them. Give them a 44 px touch target.

When you pack (SKILL.md, step 4) with `--form`, expect these:

- Use `-o <slug>.zip` and upload the zip (SKILL.md, "Uploading the bundle"): with the kit the bundle is 65 KB or
  more, too much to send as file contents in a tool call. Never read the zip or the kit.

- The packer writes its output as UTF-8. The kit holds Arabic texts; an older packer crashed on Windows without
  `PYTHONIOENCODING=utf-8`, so set it there anyway.
- The packer says nothing about the unchanged kit. Its cookie read (in `pageLanguage()` and `authHeaders()`, the
  `Abp.AuthToken` the default mode warns about) and geolocation (in `askHere()`) run on internal pages only.
- A kit that differs from the shipped one gets a WARN, and its `document.cookie` and geolocation lines are listed.
  That is expected only for a clean page (below); otherwise put the shipped kit back.
- The packer does not flag the SVG `xmlns`, the `https://` placeholder, the `http`/`https` test for Markdown links,
  or `role="alert"`.

## Preview

The form editor shows a vibe page in a frame with `?preview=1` added to its address (mounted: `ctx.preview: true`).
The page then works as usual (screens, fields, logic, formulas, pickers, scrolling) but writes nothing:

- Send runs the page's checks, then succeeds without calling the API. `submit()` and the headless `submit()`
  answer `{ ok: true, preview: true }`, and the kit's own success screen adds the note `previewNote`
  ("Preview: nothing was sent."). A page that draws its own success screen shows `Kit.text('previewNote')` when
  `res.preview` is true, as the conversational template does.
- Uploads stay in the browser: the file shows in its field, nothing reaches the server.
- Any other write through `kit.call` is refused with the same note. Reads work as usual.
- `context.preview` says whether the page is in preview.

In a frame, the kit also tells the editor through `postMessage` (any origin; only a flag and a number go out):

- `{ type: "workiom-form:preview-ready", version: 1 }` once the kit is running: this page honours preview. The
  editor lets clicks through only after this message. A page published with an older kit never sends it and stays
  read-only.
- `{ type: "workiom-form:height", height }` whenever the page's height changes, so the frame can fit it.

Never write a page that sends answers or files around the kit (its own `fetch` or `XMLHttpRequest`): preview could
not stop it.

## Test hooks

The kit carries hooks for a browser simulation:

- `window.__kit`: the kit's state, open to the console. The page on its own only: never when mounted in Workiom.
- `kit.log`, `kit.sent`, `kit.savedId`.
- `kit.skipClientChecks`: skips the page's checks.
- `kit.submit(body)`: sends a body as given.
- `kit.payload`, `kit.call`, `kit.upload`, `kit.check`, `kit.field(name)`.
- `<html data-state>` (the wrapper's `data-state` when mounted): `LOADING`, `READY`, `CLOSED`, `UNAVAILABLE` or `SUBMITTED`.
- `data-field-id`, `data-name`, `data-temp-id`, `data-column` and `data-id` on fields, rows, cells and results.

## What a published page may remove

Keep the hooks. They are harmless, and they help the checks.
Remove them only when the user asks for a clean page. This is the only change to `form-kit.js` that is allowed.

- The assignment `window.__kit = state;`. That alone closes the console's way to the hooks.
  - In the shipped, minified kit it reads `window.__kit=` and a one-letter name. Turn exactly that into `void `,
    for example with `sed 's/window\.__kit=/void /'`, without reading the file. The code stays valid wherever the
    minifier put it.
    The packer then warns that the kit differs; that is expected for a clean page.
- The rest below needs the readable source and a rebuild; leave it to the plugin's maintainers.
- The other hooks, each with the lines that write it: `kit.log.push(...)`, `kit.sent = ...`, `kit.savedId = ...`,
  the `kit.skipClientChecks` tests, the `body` argument of `submit`, and the `kit.*` exports at the end of the file.
  Never remove `window.WorkiomFormKit`: the page uses it.
- The `data-*` attributes. The kit does not read them.
- Keep the `kit` object itself: the kit's own code uses it.
- `kit.savedId` holds the saved record's id. Never show it.
- `data-state` is harmless. Keep it if your styles or tests use it.

## What the kit adds on its own

No rule asks for these.

- A "Reset" button. It clears the answers in place, without a reload, and the next send gets a new key.
- It treats the form's primary field as required, even when the list does not.
