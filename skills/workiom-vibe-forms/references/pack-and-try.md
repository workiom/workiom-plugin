# Packing and trying the page

Read at steps 4 and 5: what the packer checks and how to read it, and how to try a page on a test form before it goes on the real form.

## Step 4: Pack

Use the packer of the `workiom-vibe-apps` skill, in its form mode. It ships in the same plugin, next to this skill:

```bash
PYTHONIOENCODING=utf-8 python3 <skill dir>/../workiom-vibe-apps/scripts/vibe-pack.py ./<slug>/ --form -o <slug>.zip
```

`<skill dir>` is the folder that holds this SKILL.md.

- **Set `PYTHONIOENCODING=utf-8`, always on Windows.** The kit holds Arabic texts.
  - The packer now writes UTF-8 itself; the variable keeps an older packer from crashing.
  - Without it an older packer crashes with a `UnicodeEncodeError` and exit 1.
  - In PowerShell: `$env:PYTHONIOENCODING = 'utf-8'` before the command. Or run `python -X utf8`.
- `-o <slug>.zip` writes the bundle as a zip with `index.html` at its top, and prints its exact size in bytes.
  Upload that zip (SKILL.md, "Uploading the bundle") and pass its `fileToken` as `bundleFileToken`. Never read the
  zip or the kit into the conversation.
- Exit 0: "VALID — wrote <slug>.zip (N bytes)".
- Exit 1 with FAIL lines: "INVALID", and no zip is written. Fix every FAIL and run it again.
- Never send a bundle the packer refused, and never zip the folder by hand to skip a FAIL.
- Do not use `--json` or `--out`: they print or write the files map, which a form page (it carries the kit) never
  uses.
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
| No `mount.js` exporting `mount()` and `unmount()`, no `app.js` setting its global and `create()`, a script of `index.html` that `mount.js` does not import | refuse (FAIL): copy the template's files (`references/mount.md`) |
| An `html …` or `body …` CSS selector `mount.js` would not rewrite | refuse (FAIL): `references/mount.md`, "style.css" |
| `mount.js` differs from the template's | WARN: copy it verbatim (only extra imports are fine) |
| `document.querySelector`, `getElementById`, `activeElement`, key listeners on `document` or `window` | WARN: use `root` (`references/mount.md`) |
| `@font-face` | WARN, review: the page shows Workiom's fonts when mounted |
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

### The preview

Show a preview first, wherever the session can show an HTML artifact (claude.ai, and any other client that shows
one). It is the real page, built from the working folder, with the form's real data:

```bash
PYTHONIOENCODING=utf-8 python3 <skill dir>/scripts/form-preview.py ./<slug>/ --form form.json --list list.json \
  --out preview.html [--private] [--lang ar|tr] [--embedded]
```

- `form.json` is `get_form`'s answer; `list.json` is `get_list_info`'s answer for the form's list. Save them as they
  came.
- The script maps `get_form`'s answer to `GetByToken`'s shape:

  | `get_form` | `GetByToken` |
  |---|---|
  | `disabled`, `linkVariables` | `isDisabled`, `areLinkVariablesEnabled` |
  | `sections[].fields[]` | `formSections[].fieldStates[]` (and the top-level `fieldStates`) |
  | a field's `visible`, `required` | `isVisible`, `isRequired` |
  | a field's `displayFieldIds`, `statusFieldId`, `listType` | `formFieldListInfo { projectedFieldIds, statusFieldId, listType }` (`data` 0, `task` 1, `process` 2) |
  | the list field from `get_list_info` | `field`: `type` as `dataType` (`fields-and-values.md`, "The types"), `isPrimaryRecordName` as `isPrimary`, `dateSettings.includeTime` as `dateType` 1, `linkConfig.targetListId` as `linkedListId` |
  | every other key | the same name |

- It sets the two globals (`isPrivate` from `--private`), and stubs every call: `GetByToken` answers the mapped
  form, pickers and people searches find nothing, formulas answer nothing, and a send answers a success **without
  sending**. The preview never calls Workiom. Form images do not load in it, so they are hidden.
- It inlines `style.css` and the page's scripts, the kit too, into one file. Do not read the kit or the output:
  show `preview.html` as an HTML artifact (in claude.ai, present the file). Only when the session can show an
  artifact solely by writing its content yourself does the file pass through the conversation, once.
- Build one preview per question the user cares about: internal and external, `--lang ar`, `--embedded`.
- With the preview, list the defaults you chose in one line, for example: "Light theme, purple accent from your
  form, Send button reads 'Send request': want anything changed?" Never mention the visitor's device: the theme is
  fixed.
- The user tweaks by reacting to the preview: change the folder, build the preview again, show it.
- The preview is not the bundle. Never pack or publish it. Nothing goes live without a clear yes.

Then try the real bundle on a test form:

1. **Make a test form** on the same list with `create_form(listId, name, …)`.
   - Do not use a copy of the real form. A copy shares the source's images, and deleting it deletes them.
   - Give it the real form's `sections` (each field without `listType`: the server sets it) and settings, and a
     name of its own.
   - **Never pass the real form's image ids.** Deleting the test form would delete the real form's images.
     - To try the cover, logo or section images, give the test form fresh uploads of its own
       (`references/mcp-and-rights.md`, "Images"): the same files again, or the new ones the user gave.
     - Otherwise leave the images out, and say the images were not tried.
   - Rights: the same rule decides. The user who manages the real form manages a new form on the same list
     in the same app.
     - If `create_form` is refused, stop and tell the user (`references/mcp-and-rights.md`, "Rights").
2. **Attach the page** to the test form: `create_interface(interfaceId: <test slug>, name, bundleFileToken, formId: <test form id>)`.
   - The test slug is the test page's own, for example `<slug>-test`. Never the live page's slug.
   - `bundleFileToken` is the uploaded zip's `fileToken` (SKILL.md, "Uploading the bundle"), never confirmed. It
     works once: the real page later needs a new upload of the same zip. With a `formId` the
     page is created as a draft; leave `publish` out or pass `publish: false`.
   - Check: the answer is a draft, version 1, with `url: null`.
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

Fix what fails, pack again (step 4), upload the new zip, add a version to the test page (`add_interface_version` with
its `bundleFileToken` and `publish: false`),
publish it, and try again.
