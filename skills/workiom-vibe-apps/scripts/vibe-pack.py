#!/usr/bin/env python3
"""
vibe-pack — validate an interface bundle (vibe app or vibe view) and assemble the zip.

Usage:
    vibe-pack.py <source-dir> [-o out.zip]     validate folder, write zip
    vibe-pack.py <existing.zip> --check        validate a zip someone else made
    vibe-pack.py <source-dir> --json           validate, print the files map
    ... --type view                            validate as a vibe view (default: --type app)

Exit 0 = valid (zip written if input was a folder). Exit 1 = violations listed.

--type is the interface's type, which is fixed when it is created. A vibe view
(--type view) must carry the mount contract: index.html, theme.js, app.js,
styles.css and mount.js exporting mount() and unmount(), no second .html page, the
--vibe-build marker, and one build number across ?b=, BUILD and --vibe-build.
A vibe app (--type app) must not have a mount.js.

--json prints the bundle as {"path": "content"} on stdout, ready to hand to the
create_vibe_app / add_vibe_version MCP tools. Nothing is written to disk and no
zip is made: the tools take the files themselves, and round-tripping a binary
through a tool call would cost context for nothing. Diagnostics go to stderr so
stdout stays parseable.

This is the executable form of the Phase-1 self-check: everything vibe-admin
will reject, plus the HTML-content rules the Worker cannot see (asset paths,
innerHTML, external resources). Passing here means the upload will be accepted
AND the page won't be broken by the CSP or the trailing-slash asset rules.
"""

import base64, io, json, os, re, sys, zipfile, argparse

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
]

# Softer signals worth a warning, not a failure.
WARN_RULES = [
    (r'console\.log\([^)]*[Tt]oken', 0,
     "possible token logging — the auth token must never appear in console output"),
    (r'Abp\.AuthToken', 0,
     "token cookie referenced — fine if only inside getCookie/workiomHeaders; verify it is never displayed or logged"),
]

TEXT_EXT = {"html","css","js","json","svg","txt","map"}


def ext_of(path):
    i = path.rfind(".")
    return path[i+1:].lower() if i != -1 else ""


def validate_entries(entries):
    """entries: list of (path, bytes). Returns (errors, warnings)."""
    errors, warnings = [], []

    if not entries:
        return ["bundle is empty"], []
    if len(entries) > MAX_FILES:
        errors.append(f"too many files: {len(entries)} (max {MAX_FILES})")

    seen = set()
    total = 0
    paths = [p for p, _ in entries]

    if "index.html" not in paths:
        errors.append("index.html missing at bundle root (required)")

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
            for pattern, flags, msg in CONTENT_RULES:
                for m in re.finditer(pattern, text, flags):
                    line = text.count("\n", 0, m.start()) + 1
                    errors.append(f"{where}:{line} {msg}")
            for pattern, flags, msg in WARN_RULES:
                for m in re.finditer(pattern, text, flags):
                    line = text.count("\n", 0, m.start()) + 1
                    warnings.append(f"{where}:{line} {msg}")

    if total > MAX_TOTAL:
        errors.append(f"bundle total {total:,} bytes exceeds max {MAX_TOTAL:,}")

    return errors, warnings


# Local <script src> and stylesheet <link href> references, for the build-number checks.
SCRIPT_SRC_RE = re.compile(r'<script\b[^>]*\bsrc\s*=\s*["\']([^"\']+)["\']', re.I)
LINK_TAG_RE = re.compile(r'<link\b[^>]*>', re.I)
HREF_RE = re.compile(r'\bhref\s*=\s*["\']([^"\']+)["\']', re.I)
BUILD_QS_RE = re.compile(r'[?&]b=([0-9]+)(?:&|$)')
MOUNT_EXPORT_RE = re.compile(r'\bexport\s+(?:async\s+)?function\s+mount\s*\(')
UNMOUNT_EXPORT_RE = re.compile(r'\bexport\s+(?:async\s+)?function\s+unmount\s*\(')
MOUNT_GLOBAL_RE = re.compile(r'\bconst\s+GLOBAL\s*=\s*["\']([A-Za-z_$][A-Za-z0-9_$]*)["\']')
APP_BUILD_RE = re.compile(r'\bconst\s+BUILD\s*=\s*["\']?([0-9]+)["\']?')
CSS_BUILD_RE = re.compile(r'--vibe-build\s*:\s*["\']?([0-9]+)')
PLACEHOLDER = "{InterfaceGlobal}"


def local_asset_refs(html):
    """(ref) for every same-bundle script src and stylesheet href in an HTML document."""
    refs = list(SCRIPT_SRC_RE.findall(html))
    for tag in LINK_TAG_RE.findall(html):
        m = HREF_RE.search(tag)
        if m and ("stylesheet" in tag.lower() or m.group(1).split("?")[0].endswith(".css")):
            refs.append(m.group(1))
    return [r for r in refs if not re.match(r'^(?:[a-z]+:|//)', r, re.I)]


def validate_type(entries, kind):
    """Checks that depend on the interface's type. Returns (errors, warnings)."""
    errors, warnings = [], []
    texts = {}
    for path, data in entries:
        if ext_of(path) in TEXT_EXT:
            try:
                texts[path] = data.decode("utf-8")
            except UnicodeDecodeError:
                pass  # already reported by validate_entries
    paths = {p for p, _ in entries}

    # Build numbers: every local script and stylesheet in every page carries ?b=N, one N throughout.
    builds = set()
    missing_build = []
    for path, text in texts.items():
        if ext_of(path) != "html":
            continue
        for ref in local_asset_refs(text):
            m = BUILD_QS_RE.search(ref)
            if m:
                builds.add(m.group(1))
            else:
                missing_build.append(f"[{path}] '{ref}' has no ?b=<build number> — a cached older file can mix with the new ones")
    if len(builds) > 1:
        missing_build.append(f"different build numbers across ?b= references: {', '.join(sorted(builds, key=int))} — use one, the version being published")

    if kind == "app":
        for msg in missing_build:
            warnings.append(msg)
        if "mount.js" in paths:
            errors.append("[mount.js] a vibe app must not have mount.js — it is the mount contract of vibe views "
                          "only (remove it, or validate with --type view if this interface is a vibe view)")
        return errors, warnings

    # --- vibe view: the mount contract ---
    errors.extend(missing_build)
    for required in ("index.html", "theme.js", "app.js", "styles.css", "mount.js"):
        if required not in paths:
            errors.append(f"{required} missing — a vibe view needs index.html, theme.js, app.js, styles.css and mount.js")
    for path in sorted(paths):
        if ext_of(path) == "html" and path != "index.html":
            errors.append(f"[{path}] a vibe view is one document — no .html page other than index.html")
    for path, text in texts.items():
        if PLACEHOLDER in text:
            line = text.count("\n", 0, text.index(PLACEHOLDER)) + 1
            errors.append(f"[{path}]:{line} {PLACEHOLDER} left unfilled — use the interface id in PascalCase plus App")

    mount = texts.get("mount.js")
    app = texts.get("app.js")
    css = texts.get("styles.css")
    if mount is not None:
        if not MOUNT_EXPORT_RE.search(mount):
            errors.append("[mount.js] does not export mount() — Workiom calls mount(root, ctx); use the template")
        if not UNMOUNT_EXPORT_RE.search(mount):
            errors.append("[mount.js] does not export unmount() — Workiom calls it to take the view down; use the template")
        g = MOUNT_GLOBAL_RE.search(mount)
        if not g:
            errors.append("[mount.js] no `const GLOBAL = \"<Name>App\"` — use the template")
        elif app is not None and not re.search(r'\b(?:global|globalThis|window)\s*\.\s*' + re.escape(g.group(1)) + r'\s*=', app):
            errors.append(f"[app.js] does not set global.{g.group(1)}, the global mount.js creates the view from")
    if app is not None and "mount.js" in paths and not re.search(r'\bfunction\s+create\s*\(', app):
        errors.append("[app.js] has no create(root, env) factory — mount.js has nothing to call")

    app_build = APP_BUILD_RE.search(app) if app is not None else None
    css_build = CSS_BUILD_RE.search(css) if css is not None else None
    if app is not None and not app_build:
        errors.append("[app.js] no `const BUILD = \"N\"` — it is how the view spots a stale cached stylesheet")
    if css is not None and not css_build:
        errors.append("[styles.css] no `:root { --vibe-build: N; }` build marker at the end")
    found = {("BUILD in app.js", app_build.group(1)) if app_build else None,
             ("--vibe-build in styles.css", css_build.group(1)) if css_build else None}
    found.discard(None)
    numbers = {n for _, n in found} | builds
    if len(numbers) > 1:
        detail = ", ".join(f"{name} = {n}" for name, n in sorted(found))
        if builds:
            detail += (", " if detail else "") + "?b= = " + "/".join(sorted(builds, key=int))
        errors.append(f"build numbers disagree ({detail}) — all must be the version being published")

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
    ap.add_argument("--type", choices=("app", "view"), default="app",
                    help="the interface's type: app (vibe app, the default) or view (vibe view)")
    args = ap.parse_args()

    # stdout carries the payload under --json, so every diagnostic goes to stderr.
    out_stream = sys.stderr if args.json else sys.stdout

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

    errors, warnings = validate_entries(entries)
    if entries:
        type_errors, type_warnings = validate_type(entries, args.type)
        errors += type_errors
        warnings += type_warnings

    for w in warnings:
        print(f"  WARN  {w}", file=out_stream)
    for e in errors:
        print(f"  FAIL  {e}", file=out_stream)

    total = sum(len(d) for _, d in entries)
    print(f"\nvibe {args.type}: {len(entries)} files, {total:,} bytes decoded"
          f" (~{int(total*1.34):,} as base64 upload)", file=out_stream)

    if errors:
        print(f"\nINVALID — {len(errors)} violation(s). Nothing written.", file=out_stream)
        sys.exit(1)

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
    print(f"\nVALID — wrote {out}")
    sys.exit(0)


if __name__ == "__main__":
    main()
