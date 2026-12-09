/* Workiom mount contract for a vibe form page: draws an internal form's page straight into Workiom, with no frame.
   Workiom imports this file, calls mount(root, ctx) with a shadow root, and unmount() when it takes the form down or
   a new version is published. index.html keeps working on its own (external forms, the embed code, and Workiom's
   fallback frame when mounting fails); it does not use this file. Copy it verbatim: it is the same in every form page.

   ctx: { form: { token, isPrivate }, headers(), apiBase(), onAuthExpired(), autofocus, lang?, params?, openRecord? } */

const HERE = new URL("./", import.meta.url);
/* "?v=N": Workiom asks for each published version by its own url, so every file below is fresh too. */
const VERSION = new URL(import.meta.url).search;
const GLOBAL = "WorkiomFormPage";

let current = null;
let turn = 0; // a mount still loading when unmount() or a newer mount() comes draws nothing

/* style.css is written for a page of its own. A shadow root has no <html> or <body>: its page-level rules land on
   the wrapper instead, which carries the theme. @font-face does nothing in a shadow root: the page uses Workiom's
   fonts there. The wrapper's own rule comes first, so style.css can change it. */
function scope(css) {
  return ".vibe-root { display: block; position: relative; height: 100%; overflow: auto; }\n" + css
    .replace(/@font-face\s*\{[^}]*\}/g, "")
    .replace(/:root\[data-theme="dark"\]/g, '.vibe-root[data-theme="dark"]')
    .replace(/:root\[data-theme="auto"\]/g, '.vibe-root[data-theme="auto"]')
    .replace(/:root/g, ".vibe-root")
    .replace(/html,\s*body/g, ".vibe-root")
    .replace(/(^|\n)(\s*)body(\s*\{)/g, (_, start, indent, brace) => start + indent + ".vibe-root" + brace);
}

async function text(path) {
  const res = await fetch(new URL(path + VERSION, HERE), { credentials: "same-origin" });
  if (!res.ok) throw new Error("Could not load " + path + " (" + res.status + ")");
  return res.text();
}

/* A typed key belongs to the form: Workiom's single-letter shortcuts must not see it. */
function isTyping(node) {
  return !!node && (node.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(node.nodeName));
}

/* Relative files in the markup (an image, say) are the page's, not Workiom's. */
function rebase(node) {
  for (const el of [node, ...node.querySelectorAll("[src], [href], [poster]")]) {
    for (const name of ["src", "href", "poster"]) {
      const value = el.getAttribute && el.getAttribute(name);
      if (value && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(value)) el.setAttribute(name, new URL(value, HERE).href);
    }
  }
}

export async function mount(root, ctx) {
  unmount();
  const mine = ++turn;
  if (!ctx || !ctx.form || !ctx.form.token) throw new Error("mount(root, ctx): ctx.form.token is missing");
  const [css, html] = await Promise.all([text("style.css"), text("index.html")]);
  // The scripts index.html loads, in the same order.
  await import("./form-kit.js" + VERSION);
  await import("./app.js" + VERSION);
  const page = globalThis[GLOBAL];
  if (mine !== turn) return;

  const sheet = new CSSStyleSheet({ baseURL: HERE.href });
  sheet.replaceSync(scope(css));
  root.adoptedStyleSheets = [sheet];

  // The markup is index.html's own, parsed: its scripts stay inert and are left out.
  const doc = new DOMParser().parseFromString(html, "text/html");
  const wrapper = document.createElement("div");
  wrapper.className = "vibe-root";
  for (const node of [...doc.body.childNodes]) {
    if (node.nodeName === "SCRIPT") continue;
    const copy = document.importNode(node, true);
    if (copy.nodeType === 1) rebase(copy);
    wrapper.appendChild(copy);
  }
  root.replaceChildren(wrapper);

  // Light or dark, like the Workiom page around it.
  const hostHtml = document.documentElement;
  const syncTheme = () => wrapper.setAttribute("data-theme", hostHtml.getAttribute("data-theme") === "dark" ? "dark" : "light");
  syncTheme();
  const themeWatch = new MutationObserver(syncTheme);
  themeWatch.observe(hostHtml, { attributes: true, attributeFilter: ["data-theme"] });

  // On the root, so the page's own key handling (also on the root) still sees the key.
  const keyGuard = (event) => { if (isTyping(event.composedPath()[0])) event.stopPropagation(); };
  root.addEventListener("keydown", keyGuard);

  const app = page.create(root, {
    form: { token: ctx.form.token, isPrivate: ctx.form.isPrivate !== false },
    headers: () => ctx.headers(),
    apiBase: () => ctx.apiBase(),
    onAuthExpired: () => ctx.onAuthExpired(),
    autofocus: ctx.autofocus !== false,
    lang: typeof ctx.lang === "string" ? ctx.lang : null,
    params: ctx.params || null,
    preview: ctx.preview === true,
    openRecord: typeof ctx.openRecord === "function" ? (target) => ctx.openRecord(target) : null,
    shell: wrapper,
    base: HERE.href,
    inHost: true,
  });

  current = { root, app, themeWatch, keyGuard };
}

export function unmount() {
  turn++;
  if (!current) return;
  const { root, app, themeWatch, keyGuard } = current;
  current = null;
  try { app.destroy(); } finally {
    themeWatch.disconnect();
    root.removeEventListener("keydown", keyGuard);
    root.replaceChildren();
    root.adoptedStyleSheets = [];
  }
}
