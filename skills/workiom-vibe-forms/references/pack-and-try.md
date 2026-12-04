# Packing and trying the page

Read at steps 4 and 5: what the packer checks and how to read it, and how to try a page on a test form before it goes on the real form.

## Step 4: Pack

Use the packer of the `workiom-vibe-apps` skill, in its form mode. It ships in the same plugin, next to this skill:

```bash
PYTHONIOENCODING=utf-8 python3 <skill dir>/../workiom-vibe-apps/scripts/vibe-pack.py ./<slug>/ --form --out <slug>.files.json
```

`<skill dir>` is the folder that holds this SKILL.md.

- **Set `PYTHONIOENCODING=utf-8`, always on Windows.** The kit holds Arabic texts.
  - The packer now writes UTF-8 itself; the variable keeps an older packer from crashing.
  - Without it an older packer crashes after "VALID" with a `UnicodeEncodeError`, exit 1, and a cut files map.
  - In PowerShell: `$env:PYTHONIOENCODING = 'utf-8'` before the command. Or run `python -X utf8`.
- `--out` writes the files map to that file and prints only the summary. Use it: with the kit the map is about
  65 KB. Read the file only when you build the `create_interface` or `add_interface_version` call, and pass its
  JSON object as `files` unchanged. (`--json` instead prints the map on stdout.)
- Exit 0: "VALID", and the whole files map is in the file (with `--json`: on stdout). Diagnostics are on stderr.
- Exit 1 with FAIL lines: "INVALID", and no map is written. Fix every FAIL and run it again.
- Exit 1 with a Python error after "VALID": the encoding problem above. Stdout is not a whole map. Run it again.
- Never send a bundle the packer refused, and never send a cut map.
- The packer checks the bundle's structure: `index.html` at the root, file types, sizes, paths.

`--form` applies the form checks:

| Check | Rule |
|---|---|
| Anything loaded from outside: scripts, styles, fonts, images, CSS `url(...)` | refuse (FAIL) |
| More than one `.html` file | refuse (FAIL) |
| `<form action>` | refuse (FAIL) |
| `window.open` | refuse (FAIL) |
| `alert(...)` calls (and `confirm`, `prompt`), in script | refuse (FAIL) |
| `X-Api-Key` anywhere in the page | refuse (FAIL) |
| Calls outside `references/page-and-calls.md` | WARN: remove them. External pages cannot reach them; internal pages would bypass the form. |
| `document.cookie`, storage, geolocation | WARN, review: allowed only in the internal branch |
| `form-kit.js` differs from the shipped kit | WARN: put the shipped kit back, unless the user asked for a clean page |
| Markdown shown as sanitized HTML | allow |

It does not flag these. They load nothing and open no dialog:

- The SVG `xmlns="http://www.w3.org/2000/svg"` in the signature code. It is a name, never fetched.
- The `https://` placeholder of the Website input, and the kit's `http`/`https` test for Markdown links.
- `role="alert"` on error boxes. `references/form-and-design.md` asks for it.
- The unchanged kit's cookie read and geolocation. They run on internal pages only.
- `alert`, `confirm` or `prompt` in the page's text, a method of that name, or the page's own function of that name.

The packer reads the source text only. It does not catch an outside address built while the page runs (a
`fetch`, an `img.src` or a joined path); the server's security policy blocks those, so check them by hand.

Treat every WARN as a FAIL unless it is one of the reviewed cases above.
Then check by hand what the packer cannot: the rules most often broken (step 3), for anything you added.

Never publish the preview build of step 5.

## Step 5: Try the page on a test form

Preview first, when the session can show one:

- Stub `__WORKIOM_API_BASE__`, `__WORKIOM_FORM__` and `GetByToken`.
- Preview both kinds of form: internal and external.
- The preview build is not the bundle. Never pack or publish it.

Then try the real bundle on a test form:

1. **Make a test form** on the same list with `create_form(listId, name, …)`.
   - Do not use a copy of the real form. A copy shares the source's images, and deleting it deletes them.
   - Give it the real form's `sections` and settings, and a name of its own.
   - **Never pass the real form's image ids.** Deleting the test form would delete the real form's images.
     - To try the cover, logo or section images, give the test form fresh uploads of its own
       (`references/mcp-and-rights.md`, "Images"): the same files again, or the new ones the user gave.
     - Otherwise leave the images out, and say the images were not tried.
   - Rights: the same rule decides. The user who manages the real form manages a new form on the same list
     in the same app.
     - If `create_form` is refused, stop and tell the user (`references/mcp-and-rights.md`, "Rights").
2. **Attach the page** to the test form: `create_interface(interfaceId: <test slug>, name, files, formId: <test form id>)`.
   - The test slug is the test page's own, for example `<slug>-test`. Never the live page's slug.
   - `files` is the packer's files map. With a `formId` the page is created as a draft; leave `publish` out or
     pass `publish: false`.
   - Check: the answer is a draft, version 1, with no address.
3. **Publish it**: `publish_interface_version(interfaceId: <test slug>, version: 1)`.
   - Check: `get_form` on the test form shows the slug in `interfaceId`.
4. **Open the page's address**: `{workspace address}/interface/_form/{shortToken}/`, with the test form's link code (the last part of its `url`).
   - Open it in a browser tool if the session has one. Otherwise ask the user to open it and say what they see.
   - An internal form opens only for a signed-in member who may use it.
   - Check: the page draws the form. It is not the normal form and not an error page.
   - Check the fields against the form: order, labels, required marks, starting values, logic.
   - Check `?lang=ar`: right to left, Arabic texts.
   - Check `?embedded=true`: no cover, no outer padding.
   - Check `?e=` with a past date: the closed and expired texts.
   - Check the accent, the Send button's text, and 320 px width.
5. **Do not send from the test page unless the user agrees.**
   - Every send creates a real record and runs the list's automations and notifications.
   - Delete such records afterwards, with the user's yes.
   - How to find them: they are the records of the form's list that were created during the trial.
     - From an external page they are created by "Anonymous". From an internal page, by the member who sent.
     - The page never shows the saved record or its id.
   - Ask the user to delete them. Or delete them yourself, with the user's yes, through the connector's record tools.

Fix what fails, pack again (step 4), add a version to the test page (`add_interface_version` with `publish: false`),
publish it, and try again.
