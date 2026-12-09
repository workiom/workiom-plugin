# The page inside Workiom: mount.js

Read at step 3, with `kit.md`: how one set of files runs both on its own and drawn into Workiom, and the rules that
keep it working in both.

## Where the page runs

| Form | Where | How |
|---|---|---|
| External | The form's link, the embed code | The page on its own: `index.html` at `/interface/_form/{shortToken}/`, sandboxed. |
| Internal, in Workiom | The form opened inside the app | **Mounted**: Workiom imports the page's `mount.js` and calls `mount(root, ctx)` with a shadow root. No frame. |
| Internal, fallback | When mounting fails | Workiom frames `index.html`, as on its own. |

The same files serve all three. A vibe form's kind is locked once it has a page, but the page still reads it from
`isPrivate` and never from the build. So every page ships `mount.js`, whatever its kind.

Contract line asked of the backend (not yet in contract v4): *"Internal form in the app: the frontend imports
`/interface/_form/{shortToken}/mount.js?v={version}` and calls `mount(root, ctx)` with a shadow root; it calls
`unmount()` when it takes the form down; if the import or `mount()` fails, it frames the page address. External
forms keep the page address and the embed code."* Until the frontend ships this, internal forms show the page on its
own; try the mounted page only where Workiom offers it.

## The files

| File | What it is |
|---|---|
| `index.html` | The markup, once. Everything in `<body>` except scripts is what Workiom draws. No options, no inline code. |
| `style.css` | The look, with page-level selectors only as below. |
| `form-kit.js` | The kit. |
| `app.js` | The page's code as a factory: `create(root, env)` returns `{ destroy() }`, set on `globalThis.WorkiomFormPage`. It starts itself only when `index.html` loads it (`document.currentScript`). The options live here. |
| `mount.js` | Verbatim from the template. It loads `style.css` and `index.html`, imports `form-kit.js` then `app.js`, and calls `WorkiomFormPage.create()`. A page with more scripts lists them in `index.html` before `app.js` and imports each in `mount.js`, in the same order. |

## What Workiom passes (`ctx`)

```js
ctx = {
  form: { token, isPrivate },  // the form link's code (as in window.__WORKIOM_FORM__) and whether it is internal
  headers(),          // the API headers of this session ({ Authorization, ... }), or null when no one is signed in
  apiBase(),          // Promise<string> or string: the API host of this workspace
  onAuthExpired(),    // called once when the sign-in ended; Workiom signs the member in again. The answers are kept.
  autofocus,          // false: the first screen takes no focus
  lang?,              // optional: "en", "ar" or "tr"; else the member's language cookie, else the browser's
  params?,            // optional: the link variables, as a query string, URLSearchParams or { name: value }
  preview?,          // optional: true in the form editor's preview: nothing is sent or uploaded (kit.md, "Preview")
  openRecord?(t),     // optional, unused by the templates
}
```

`mount.js` passes `app.js` the same, as `env`, plus `shell` (the wrapper that stands for `<html>` and `<body>`),
`base` (the page folder's address) and `inHost: true`. `app.js` gives `env` to the kit with `WorkiomFormKit.host(env)`.

- `isPrivate: false` still works: the kit then calls without the session, as an external page does.
- `headers()` never needs `Content-Type`: the kit drops it.
- No `token` in `ctx.form`: `mount()` throws, and Workiom falls back to the frame.

## The rules for `app.js`

1. **Look things up through `root`**: `root.getElementById`, `root.querySelector(All)`, `root.activeElement`. Never
   `document.getElementById`, `document.querySelector` or `document.activeElement`. `document.createElement` is fine.
2. **Listen on `root` or inside it**, and remove what you add on `root` in `destroy()`. Never a `keydown` on
   `document` or `window`. A key the page uses (Enter, arrows, letters) calls `stopPropagation()`, so Workiom's
   shortcuts do not see it; `mount.js` already stops keys typed into inputs.
3. **The wrapper is the page.** `lang`, `dir`, `data-state`, the `embedded` class and CSS variables (the accent) go
   on `env.shell`, not on `<html>`. Panels like a nav go into `env.shell`, not `document.body`.
4. **Never scroll Workiom's page.** No `window.scrollTo`; scroll your own scroller (the templates: `#app`).
5. **Leave the URL and the tab title alone** when `env` is set.
6. **After every `await`, check `alive`.** A form taken down while loading draws nothing. Timers check it too.
7. **The session and the host come from the kit.** Never read the cookie or `window.__WORKIOM_*` in page code: use
   `Kit.call()` and `Kit.context`.

The packer warns on `document.querySelector`, `document.getElementById`, `document.activeElement` and keyboard
listeners on `document` or `window`.

## style.css

- **Page-level selectors** only as `:root`, `:root[data-theme="…"]`, `html, body` or `body` at the start of a line.
  `mount.js` rewrites exactly these onto the wrapper `.vibe-root`; any other `html …` or `body …` selector would be
  lost. The packer fails on them. Write `.embedded main`, never `html.embedded main`.
- **Nothing fixed may leave the wrapper.** `position: fixed` is fixed to Workiom's window. For a fixed part, add a
  rule that only matches when mounted, for example `.vibe-root .progress { position: absolute; }` (the conversational
  template's "Mounted in Workiom" block). The wrapper is `position: relative` and scrolls by default.
- **The theme** follows Workiom's light or dark when mounted, whatever `index.html` says. Keep the
  `[data-theme="dark"]` block complete.
- **Fonts:** a shadow root ignores `@font-face`, so `mount.js` drops it and the page shows Workiom's fonts. The packer
  warns. The kit's `signatureFont` still works (the kit adds it to Workiom's page and removes it on unmount).
- `url(…)` in `style.css` and relative `src`/`href` in the markup resolve against the page folder.

## How to check

The packer (`--form`) fails a page without `mount.js` exporting `mount()` and `unmount()`, without `app.js` setting
the global `mount.js` names, or with a script of `index.html` that `mount.js` does not import, and warns when
`mount.js` differs from the template's. The preview (`scripts/form-preview.py`) shows the page on its own only.
