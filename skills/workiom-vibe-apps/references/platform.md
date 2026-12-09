# Files, multi-page apps and platform constraints

Read at Step 4 before writing any file. Every rule here applies to every file of the bundle.

Produce whatever files the structure confirmed in Step 3 actually needs.
Inline `<style>`/`<script>` in a single `index.html` is still the right call
for a simple one-shot form; split into `styles.css`, `app.js`, additional
`.html` pages, or `*.json` config whenever that's a better fit. Don't default
to one file, and don't split for its own sake — let Step 3 question 6's
answer decide. Reference any split-out file by **relative path**.

## Multi-page apps

The platform serves any file in the bundle at its own path under
`{tenant}.workiom.com/interface/{appId}/...` — the bare app URL resolves to
`index.html`, but a second file like `settings.html` is directly reachable
and loads as a real page. So a genuine multi-page app — separate `.html`
documents linked by relative `<a href="page.html">` — works today. Rules
that make it actually work under the platform's constraints:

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

## Platform constraints (violations = broken page, not rejected upload)

- **No external resources.** The serving CSP is `default-src 'none'` with
  inline script/style and same-origin connects only, plus Workiom's own API
  hosts. No CDNs, no Google Fonts, no analytics, no remote images. System font
  stacks; inline SVG or emoji for icons; hand-rolled JS.
- **Workiom's API hosts are allowed for `fetch`/XHR only, not `<img>`.**
  The CSP grants them under `connect-src`; `img-src` stays at the `default-src
  'none'` default. A direct `<img src="https://api.workiom.com/...">` is
  silently blocked before it reaches the network (confirmed via DevTools —
  zero bytes transferred, no error surfaced to JS). For file thumbnails and
  downloads, fetch the bytes with `workiomHeaders()` and use a blob URL — see
  "File attachments" in `file-attachments.md`.
- **The API host is not always `api.workiom.com`.** A workspace can be served
  by its own shard, and only that shard holds its data. The host is resolved at
  runtime — see "Calling the API" in `auth-and-api.md`. Hardcoding one is the same class of mistake
  as hardcoding a tenant id.
- **Relative asset paths only.** `src="assets/x.jpg"` — never a leading `/`
  (resolves outside the app and 404s), never `/interface/{appId}/…` (breaks on
  rename), never a `<base>` tag (CSP `base-uri 'none'` ignores it).
- **Allowed file types**: `html css js json svg png jpg jpeg webp gif ico
  woff woff2 txt map`. Limits: ≤200 files, ≤5 MiB per file, ≤25 MiB in
  total, and the packed zip ≤50 MB. The tools' inline `files` fallback caps a
  bundle at **4 MiB total**; the uploaded zip (SKILL.md, Step 7) does not.
- **No browser storage** (`localStorage`/`sessionStorage`/IndexedDB), no
  `eval`, no `new Function`. State lives in JS variables and in Workiom.
