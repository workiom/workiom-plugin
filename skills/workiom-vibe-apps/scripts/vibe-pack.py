#!/usr/bin/env python3
"""
vibe-pack — validate a vibe app bundle and assemble the zip.

Usage:
    vibe-pack.py <source-dir> [-o out.zip]     validate folder, write zip
    vibe-pack.py <source-dir> --form -o out.zip  the same, with the form page checks
    vibe-pack.py <existing.zip> --check        validate a zip someone else made
    vibe-pack.py <source-dir> --json           validate, print the files map
    vibe-pack.py <source-dir> --out map.json   validate, write the files map to a file

Exit 0 = valid (zip written if input was a folder). Exit 1 = violations listed.

The zip is the usual way to publish: it has index.html at its top, its exact size is
printed, and it is uploaded with the MCP's request_upload_url and passed to
create_interface / add_interface_version as bundleFileToken, so the bundle never travels
through the conversation.

--json prints the bundle as {"path": "content"} on stdout instead, for the tools' `files`
fallback when no upload is possible; diagnostics then go to stderr so stdout stays
parseable. --out writes the same map to a file and prints only the summary.

This is the executable form of the Phase-1 self-check: everything vibe-admin
will reject, plus the HTML-content rules the Worker cannot see (asset paths,
innerHTML, external resources). Passing here means the upload will be accepted
AND the page won't be broken by the CSP or the trailing-slash asset rules.

--form is for a vibe form page (the workiom-vibe-forms skill). It keeps the bundle and
path checks and adds the form page's own: nothing loaded from outside (any host, the
Workiom API included), one HTML page, no <form action>, no window.open, no alert /
confirm / prompt. It warns, without failing, on cookies, storage and geolocation (allowed
only in the internal branch) and on API paths outside the form's own calls. The form kit,
when unchanged from the one the workiom-vibe-forms skill ships, is not warned about.
It also checks the mount contract (references/mount.md): Workiom draws an internal form's page
into the app through mount.js, so every form page needs mount.js exporting mount() and
unmount(), an app.js that sets the global mount.js creates the page from, every script of
index.html imported by mount.js, and style.css page-level selectors only in the forms
mount.js rewrites (:root, html, body, body).

The checks read the source text. They do not catch an outside address built at run time
(a fetch, an img.src or a concatenated path); the server's CSP blocks those.
"""

import base64, io, json, os, re, sys, zipfile, argparse, hashlib

MAX_FILES = 200
MAX_FILE = 5 * 1024 * 1024
MAX_TOTAL = 25 * 1024 * 1024
MAX_PATH = 255
ALLOWED_EXT = {"html","css","js","json","svg","png","jpg","jpeg","webp",
               "gif","ico","woff","woff2","txt","map"}
PATH_RE = re.compile(r"^[A-Za-z0-9._/-]+$")

# HTML/JS content rules — each maps to a deployed constraint.
CONTENT_RULES = [
    # (pattern, flags, message)
    (r'(?:src|href)\s*=\s*["\']/(?!/)',
     re.I,
     "root-relative asset path (leading /) — resolves outside the app and 404s; use relative paths"),
    (r'<base\b',
     re.I,
     "<base> tag — CSP sets base-uri 'none'; it is silently ignored"),
    (r'(?:src|href)\s*=\s*["\']https?://(?!api\.workiom\.com)',
     re.I,
     "external resource — CSP is default-src 'none'; CDN/scripts/fonts will not load"),
    (r'\.innerHTML\s*=\s*(?!["\']\s*["\'])',
     0,
     "innerHTML assignment with non-empty value — XSS risk; use textContent/createElement"),
    (r'\blocalStorage\b|\bsessionStorage\b',
     0,
     "browser storage — not permitted in vibe apps; keep state in JS variables"),
    (r'\beval\s*\(|\bnew\s+Function\s*\(',
     0,
     "eval / new Function — not permitted"),
    (r'url\(\s*["\']?/(?!/)',
     re.I,
     "root-relative url() in CSS — same trailing-slash problem as src=\"/\""),
    (r'x-api-key',
     re.I,
     "X-Api-Key — a tenant-wide credential; a page uses the viewer's session, never an API key"),
]

# Softer signals worth a warning, not a failure.
WARN_RULES = [
    (r'console\.log\([^)]*[Tt]oken', 0,
     "possible token logging — the auth token must never appear in console output"),
    (r'Abp\.AuthToken', 0,
     "token cookie referenced — fine if only inside getCookie/workiomHeaders; verify it is never displayed or logged"),
]

TEXT_EXT = {"html","css","js","json","svg","txt","map"}

# --form: the rules of a vibe form page (workiom-vibe-forms, references/page-and-calls.md).
# The API base comes from window.__WORKIOM_API_BASE__, so no host may be written in the page.
FORM_CONTENT_RULES = [
    (r'(?:src|href)\s*=\s*["\']/(?!/)',
     re.I,
     "root-relative asset path (leading /) — /style.css is the workspace root; use relative paths"),
    (r'<base\b',
     re.I,
     "<base> tag — CSP sets base-uri 'none'; it is silently ignored"),
    (r'<(?!a\b)[a-z][\w-]*\b[^>]*\b(?:src|href|srcset|poster|data)\s*=\s*["\']?(?:https?:)?//',
     re.I,
     "outside resource — a form page bundles every script, style, font, icon and image"),
    (r'url\(\s*["\']?(?:https?:)?//',
     re.I,
     "outside resource in CSS url() — bundle the file and use a relative path"),
    (r'@import\s+(?:url\(\s*)?["\']?(?:https?:)?//',
     re.I,
     "outside stylesheet (@import) — bundle it"),
    (r'\bimport\s*\(\s*["\'`](?:https?:)?//|\bimportScripts\s*\(|new\s+(?:Shared)?Worker\s*\(\s*["\'`](?:https?:)?//',
     0,
     "outside script — bundle it"),
    (r'\.innerHTML\s*=\s*(?!["\']\s*["\'])',
     0,
     "innerHTML assignment with non-empty value — XSS risk; use textContent/createElement"),
    (r'\beval\s*\(|\bnew\s+Function\s*\(',
     0,
     "eval / new Function — not permitted"),
    (r'url\(\s*["\']?/(?!/)',
     re.I,
     "root-relative url() in CSS — /x is the workspace root; use a relative path"),
    (r'<form\b[^>]*\baction\s*=',
     re.I,
     "<form action> — the policy is form-action 'none'; send with fetch"),
    (r'\bwindow\.open\s*\(',
     0,
     "window.open — external pages are sandboxed: no new tabs or pop-ups"),
    (r'x-api-key',
     re.I,
     "X-Api-Key — a tenant-wide credential; a form page never carries an API key"),
]

# alert / confirm / prompt calls, checked only in script (JS files, <script> blocks, on* handlers),
# never in page text; obj.confirm( and a page's own function confirm( are not dialogs.
DIALOG_RE = re.compile(r'(?:\bwindow\.|(?<![\w$.]))(alert|confirm|prompt)\s*\(')
DIALOG_MSG = "alert / confirm / prompt — ignored on external pages; show messages in the page"
SCRIPT_RE = re.compile(r'<script\b[^>]*>(.*?)</script\s*>|\son[a-z]+\s*=\s*(?:"([^"]*)"|\'([^\']*)\')', re.I | re.S)


def script_spans(path, text):
    if ext_of(path) == "js":
        return [(0, len(text))]
    if ext_of(path) != "html":
        return []
    spans = []
    for m in SCRIPT_RE.finditer(text):
        for g in (1, 2, 3):
            if m.group(g) is not None:
                spans.append((m.start(g), m.end(g)))
    return spans


OWN_DIALOG_RE = re.compile(r'\bfunction\s+(alert|confirm|prompt)\b|\b(?:const|let|var)\s+(alert|confirm|prompt)\b')


def dialog_calls(path, text):
    own = {n for m in OWN_DIALOG_RE.finditer(text) for n in m.groups() if n}
    for a, b in script_spans(path, text):
        for m in DIALOG_RE.finditer(text, a, b):
            before = text[max(a, m.start() - 40):m.start()]
            if re.search(r'\bfunction\s*$', before):
                continue  # defining the page's own function of that name
            if not m.group(0).startswith("window.") and m.group(1) in own:
                continue  # calling the page's own function, not the browser's dialog
            if re.search(r'[{,]\s*(?:async\s+)?$', before) and re.match(r'[^()]*\)\s*\{', text[m.end():m.end() + 200]):
                continue  # a method of that name in an object literal
            yield m.start()

FORM_WARN_RULES = [
    (r'console\.log\([^)]*[Tt]oken', 0,
     "possible token logging — the auth token must never appear in console output"),
    (r'\bdocument\.cookie\b', 0,
     "document.cookie — allowed only in the internal branch (isPrivate); it throws on external pages"),
    (r'\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b', 0,
     "browser storage — allowed only in the internal branch (isPrivate); it throws on external pages"),
    (r'\bgeolocation\b', 0,
     "geolocation — allowed only in the internal branch (isPrivate); external pages cannot ask"),
]

# The form page's own calls. Any other API path is warned about: external pages cannot reach it
# (CORS), and on internal pages it would bypass the form.
FORM_CALLS = {
    "/api/services/app/Forms/GetByToken",
    "/api/services/app/Lists/GetListForPublicForm",
    "/api/services/app/Fields/GetForPublicForm",
    "/api/services/app/Data/LookupForPublicForm",
    "/api/services/app/Data/CalculatePublicFormCalculatedFieldValue",
    "/api/services/app/CommonLookup/FindUsersWithToken",
    "/api/services/app/Session/GetCurrentLoginInformations",
    "/api/services/app/Data/SubmitPublicForm",
    "/api/services/app/Data/SubmitPrivateForm",
    "/File/UploadForPublicForm",
    "/File/Upload",
    "/File/DownloadForPublicForm",
    "/File/DownloadFile",
}
API_PATH_RE = re.compile(r'/api/services/app/[A-Za-z]+/[A-Za-z]+|(?<![\w.])/File/[A-Za-z]+')

# The kit the workiom-vibe-forms skill ships. An unchanged copy is not warned about: its cookie
# read and geolocation run on internal pages only.
SHIPPED_KIT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..",
                           "workiom-vibe-forms", "assets", "page-template", "form-kit.js")


SHIPPED_MOUNT = os.path.join(os.path.dirname(SHIPPED_KIT), "mount.js")

MOUNT_EXPORT_RE = re.compile(r'\bexport\s+(?:async\s+)?function\s+mount\s*\(')
UNMOUNT_EXPORT_RE = re.compile(r'\bexport\s+(?:async\s+)?function\s+unmount\s*\(')
MOUNT_GLOBAL_RE = re.compile(r'\bconst\s+GLOBAL\s*=\s*["\']([A-Za-z_$][A-Za-z0-9_$]*)["\']')
MOUNT_IMPORT_RE = re.compile(r'\bimport\s*\(\s*["\']\./([^"\'?]+)')
PAGE_SCRIPT_RE = re.compile(r'<script\b[^>]*\bsrc\s*=\s*["\']([^"\'?#]+)', re.I)
CSS_COMMENT_RE = re.compile(r'/\*.*?\*/', re.S)
DOC_LOOKUP_RE = re.compile(r'\bdocument\.(?:getElementById|querySelector(?:All)?|activeElement)\b|'
                           r'\b(?:document|window)\.addEventListener\s*\(\s*["\']key')


def css_page_selector_problems(css):
    """Selectors on html or body that mount.js would not rewrite onto the wrapper: (line, prelude)."""
    text = CSS_COMMENT_RE.sub(lambda m: re.sub(r'[^\n]', ' ', m.group(0)), css)
    for m in re.finditer(r'([^{};]+)\{', text):
        prelude = m.group(1).strip()
        if not prelude or prelude.startswith("@") or re.match(r'^(?:from|to|\d+%)', prelude):
            continue
        norm = re.sub(r'\s+', ' ', prelude)
        if norm in ("body", "html, body"):
            # mount.js rewrites `body {` only at the start of a line
            if norm == "body" and not re.search(r'(?:^|\n)\s*$', text[:m.start(1) + len(m.group(1)) - len(m.group(1).lstrip())]):
                yield text.count("\n", 0, m.start(1)) + 1, norm
            continue
        for sel in (x.strip() for x in norm.split(",")):
            if re.match(r'^(?:html|body)\b', sel):
                yield text.count("\n", 0, m.start(1)) + 1, norm
                break


def validate_form_mount(texts, paths):
    """The mount contract of a form page. Returns (errors, warnings)."""
    errors, warnings = [], []
    for required in ("mount.js", "app.js", "style.css"):
        if required not in paths:
            errors.append(f"{required} missing — a form page needs index.html, style.css, form-kit.js, app.js and "
                          "mount.js (Workiom mounts internal forms through mount.js; copy it from the template)")
    mount = texts.get("mount.js")
    app = texts.get("app.js")
    if mount is not None:
        if not MOUNT_EXPORT_RE.search(mount):
            errors.append("[mount.js] does not export mount() — Workiom calls mount(root, ctx); copy the template's mount.js")
        if not UNMOUNT_EXPORT_RE.search(mount):
            errors.append("[mount.js] does not export unmount() — Workiom calls it to take the form down; copy the template's mount.js")
        g = MOUNT_GLOBAL_RE.search(mount)
        if not g:
            errors.append("[mount.js] no `const GLOBAL = \"WorkiomFormPage\"` — copy the template's mount.js")
        elif app is not None and not re.search(r'\b(?:global|globalThis|window)\s*\.\s*' + re.escape(g.group(1)) + r'\s*=', app):
            errors.append(f"[app.js] does not set global.{g.group(1)}, the global mount.js creates the page from")
        imported = set(MOUNT_IMPORT_RE.findall(mount))
        for src in PAGE_SCRIPT_RE.findall(texts.get("index.html", "")):
            if re.match(r'^(?:[a-z]+:|//|/)', src, re.I):
                continue
            if src not in imported:
                errors.append(f"[mount.js] does not import ./{src}, which index.html loads — import every script of "
                              "index.html, in the same order")
        try:
            with open(SHIPPED_MOUNT, "rb") as f:
                shipped = f.read().decode("utf-8")
        except OSError:
            shipped = None
        if shipped is not None and kit_digest(mount.encode("utf-8")) != kit_digest(shipped.encode("utf-8")):
            warnings.append("[mount.js] differs from the template's — copy it verbatim (only adding imports for "
                            "the page's extra scripts)")
    if app is not None and "mount.js" in paths and not re.search(r'\bfunction\s+create\s*\(', app):
        errors.append("[app.js] has no create(root, env) factory — mount.js has nothing to call")
    for path, text in texts.items():
        if ext_of(path) == "js" and path.split("/")[-1] not in ("form-kit.js", "mount.js"):
            for m in DOC_LOOKUP_RE.finditer(text):
                line = text.count("\n", 0, m.start()) + 1
                warnings.append(f"[{path}]:{line} {m.group(0)} — when Workiom mounts the page, look things up and "
                                "listen through `root`, never the document")
        if ext_of(path) == "css":
            for line, prelude in css_page_selector_problems(text):
                errors.append(f"[{path}]:{line} '{prelude}' — page-level selectors only as :root, "
                              ":root[data-theme=…], `html, body` or `body` (at the start of a line); mount.js "
                              "rewrites exactly these onto the wrapper, so this rule would be lost when mounted")
            if "@font-face" in text:
                warnings.append(f"[{path}] @font-face — dropped when Workiom mounts the page (a shadow root "
                                "ignores it): the page then shows Workiom's fonts")
    return errors, warnings


def kit_digest(data):
    """Line endings and trailing whitespace do not count: a copied kit stays the same kit."""
    text = data.replace(b"\r\n", b"\n").replace(b"\r", b"\n")
    lines = [line.rstrip() for line in text.split(b"\n")]
    return hashlib.sha256(b"\n".join(lines).rstrip()).hexdigest()


def shipped_kit_digest():
    try:
        with open(SHIPPED_KIT, "rb") as f:
            return kit_digest(f.read())
    except OSError:
        return None


def ext_of(path):
    i = path.rfind(".")
    return path[i+1:].lower() if i != -1 else ""


def validate_entries(entries, form=False):
    """entries: list of (path, bytes). Returns (errors, warnings)."""
    errors, warnings = [], []
    content_rules = FORM_CONTENT_RULES if form else CONTENT_RULES
    warn_rules = FORM_WARN_RULES if form else WARN_RULES
    shipped = shipped_kit_digest() if form else None

    if not entries:
        return ["bundle is empty"], []
    if len(entries) > MAX_FILES:
        errors.append(f"too many files: {len(entries)} (max {MAX_FILES})")

    seen = set()
    total = 0
    paths = [p for p, _ in entries]

    if "index.html" not in paths:
        errors.append("index.html missing at bundle root (required)")
    if form:
        pages = [p for p in paths if ext_of(p) == "html"]
        if len(pages) > 1:
            errors.append(f"a form page is one page: {len(pages)} .html files ({', '.join(pages)})")

    for path, data in entries:
        where = f"[{path}]"
        if len(path) > MAX_PATH:
            errors.append(f"{where} path exceeds {MAX_PATH} chars")
        if "\\" in path:
            errors.append(f"{where} backslash in path — use forward slashes")
        if path.startswith("/"):
            errors.append(f"{where} absolute path")
        if any(seg in ("", ".", "..") for seg in path.split("/")):
            errors.append(f"{where} invalid path segment ('..', '.', or empty)")
        if not PATH_RE.match(path):
            errors.append(f"{where} disallowed characters (allowed: A-Z a-z 0-9 . _ / -)")
        if path in seen:
            errors.append(f"{where} duplicate path")
        seen.add(path)

        e = ext_of(path)
        if e not in ALLOWED_EXT:
            errors.append(f"{where} extension '.{e}' not allowed "
                          f"(allowed: {' '.join(sorted(ALLOWED_EXT))})")

        if len(data) > MAX_FILE:
            errors.append(f"{where} {len(data):,} bytes exceeds per-file max {MAX_FILE:,}")
        total += len(data)

        # Content lint on text files
        if e in TEXT_EXT:
            try:
                text = data.decode("utf-8")
            except UnicodeDecodeError:
                errors.append(f"{where} not valid UTF-8")
                continue
            for pattern, flags, msg in content_rules:
                for m in re.finditer(pattern, text, flags):
                    line = text.count("\n", 0, m.start()) + 1
                    errors.append(f"{where}:{line} {msg}")
            if form:
                for pos in dialog_calls(path, text):
                    line = text.count("\n", 0, pos) + 1
                    errors.append(f"{where}:{line} {DIALOG_MSG}")
            is_kit = form and path.split("/")[-1] == "form-kit.js"
            if is_kit and (shipped is None or kit_digest(data) == shipped):
                # The unchanged kit: its internal-only reads are known and fine. Without the forms
                # skill beside this script there is nothing to compare with, so say nothing.
                continue
            if is_kit:
                warnings.append(f"{where} differs from the kit the workiom-vibe-forms skill ships — "
                                "never edit the kit (removing its test hooks for a clean page is the one exception)")
            for pattern, flags, msg in warn_rules:
                for m in re.finditer(pattern, text, flags):
                    line = text.count("\n", 0, m.start()) + 1
                    warnings.append(f"{where}:{line} {msg}")
            if form:
                for m in API_PATH_RE.finditer(text):
                    if m.group(0) not in FORM_CALLS:
                        line = text.count("\n", 0, m.start()) + 1
                        warnings.append(f"{where}:{line} {m.group(0)} is not one of the form's calls — "
                                        "external pages cannot reach it, and internal pages would bypass the form")

    if total > MAX_TOTAL:
        errors.append(f"bundle total {total:,} bytes exceeds max {MAX_TOTAL:,}")

    if form:
        texts = {}
        for path, data in entries:
            if ext_of(path) in TEXT_EXT:
                try:
                    texts[path] = data.decode("utf-8")
                except UnicodeDecodeError:
                    pass  # already reported
        e2, w2 = validate_form_mount(texts, set(paths))
        errors.extend(e2)
        warnings.extend(w2)

    return errors, warnings


def entries_from_dir(root):
    out = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if not d.startswith(".")]
        for fn in filenames:
            if fn.startswith("."):
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            with open(full, "rb") as f:
                out.append((rel, f.read()))
    return sorted(out)


def entries_from_zip(path):
    out = []
    with zipfile.ZipFile(path) as z:
        for info in z.infolist():
            if info.is_dir():
                continue
            out.append((info.filename, z.read(info)))
    return sorted(out)


def write_zip(entries, out_path):
    with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED) as z:
        for path, data in entries:
            z.writestr(path, data)


def files_map(entries):
    """Bundle as {path: content} for the MCP tools.

    Text files stay readable; binaries are base64. Extension decides which, matching
    decodeAndValidateVibeFiles in the MCP server so neither side needs an encoding flag.
    """
    out = {}
    for path, data in entries:
        if ext_of(path) in TEXT_EXT:
            out[path] = data.decode("utf-8")
        else:
            out[path] = base64.b64encode(data).decode("ascii")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("source", help="source folder, or an existing zip with --check")
    ap.add_argument("-o", "--output", help="output zip path (default: <folder-name>.zip)")
    ap.add_argument("--check", action="store_true", help="validate only, write nothing")
    ap.add_argument("--json", action="store_true",
                    help="print the files map for the MCP tools instead of writing a zip")
    ap.add_argument("--out", metavar="FILE",
                    help="write the files map (as --json would print it) to FILE; stdout gets the summary only")
    ap.add_argument("--form", action="store_true",
                    help="check a vibe form page (workiom-vibe-forms) instead of a vibe app")
    args = ap.parse_args()

    # The files map can hold non-Latin text (the form kit carries Arabic); a Windows console
    # encoding would crash the write half-way, leaving a cut map on stdout.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")

    if args.out:
        args.json = True
    # stdout carries the payload under --json, so every diagnostic goes to stderr. With --out
    # the payload is in the file, so stdout carries the summary.
    out_stream = sys.stdout if args.out else (sys.stderr if args.json else sys.stdout)

    if os.path.isdir(args.source):
        entries = entries_from_dir(args.source)
        default_out = os.path.basename(os.path.abspath(args.source)) + ".zip"
    elif zipfile.is_zipfile(args.source):
        entries = entries_from_zip(args.source)
        args.check = True  # a zip input is always check-only
        default_out = None
    else:
        print(f"error: {args.source} is neither a directory nor a zip", file=out_stream)
        sys.exit(2)

    errors, warnings = validate_entries(entries, form=args.form)

    for w in warnings:
        print(f"  WARN  {w}", file=out_stream)
    for e in errors:
        print(f"  FAIL  {e}", file=out_stream)

    total = sum(len(d) for _, d in entries)
    print(f"\n{len(entries)} files, {total:,} bytes decoded"
          f" (~{int(total*1.34):,} as base64 upload)", file=out_stream)

    if errors:
        print(f"\nINVALID — {len(errors)} violation(s). Nothing written.", file=out_stream)
        sys.exit(1)

    if args.out:
        with open(args.out, "w", encoding="utf-8") as f:
            json.dump(files_map(entries), f, ensure_ascii=False)
        print(f"\nVALID — files map written to {args.out} ({os.path.getsize(args.out):,} bytes).", file=out_stream)
        sys.exit(0)

    if args.json:
        print("\nVALID — files map on stdout.", file=out_stream)
        json.dump(files_map(entries), sys.stdout, ensure_ascii=False)
        sys.stdout.write("\n")
        sys.exit(0)

    if args.check:
        print("\nVALID.")
        sys.exit(0)

    out = args.output or default_out
    write_zip(entries, out)
    print(f"\nVALID — wrote {out} ({os.path.getsize(out)} bytes)")
    sys.exit(0)


if __name__ == "__main__":
    main()
