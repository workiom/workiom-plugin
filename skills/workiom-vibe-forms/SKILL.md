---
name: workiom-vibe-forms
description: >
  Build and publish a Workiom "vibe form page": a custom web page that replaces the screen of one Workiom form,
  internal (signed-in members) or external (anyone with the link), built and published through the Workiom MCP.
  The page opens at the form's own link and uses only that link's access: it sends answers as the form does, with
  the form's fields, settings and rights. Use this skill whenever the user asks to design, restyle, rebuild or
  replace the page of a Workiom form, or wants a form that guests or members fill in through its link, e.g. "make
  our Contact form match our brand", "build a custom page for the Leave request form", "give this public form its
  own design", "make a public sign-up form for our Leads list". Use it also for later changes to such a page or its
  form: change the form's fields, settings or images, add a page version, roll back, disable, enable or delete the
  page. Not for app pages at {tenant}.workiom.com/interface/{appId}/ that read or edit records with the viewer's own
  session (trackers, dashboards, mini-apps, in-app entry pages): use workiom-vibe-apps for those. "A form for my
  team to add leads" is this skill when it is a Workiom Form with its own shareable link, and workiom-vibe-apps
  when it is a page inside the workspace.
---

# Workiom Vibe Form Pages

You build a **vibe form page**: a custom web page that replaces one form's screen.
The page replaces the screen and nothing else.
The form keeps its list, fields, settings and rights.
The page uses the same calls as the web form.

Follow the steps in order. Do not skip a step.

```
1. Ask       which form, and what the user wants
2. Read      MCP: the form, its list, its page if it has one
3. Build     copy assets/page-template, set the kit's options, style it
4. Pack      vibe-pack.py --form, then the checks by hand
5. Try       on a test form, never on the real form
6. Publish   on the real form, after the user's yes
7. Share     the form's own link
8. Change    later: a new page version, update the form, disable, enable, delete
```

## Rules that hold in every step

- **One page serves both kinds of form.** The form can be switched between internal and external at any time.
- **Draw the fields from `GetByToken` on every load.** Never fix field ids, labels or order in the page.
- **Use only the form's calls** (`references/page-and-calls.md`).
- **Defaults, hidden fields and logic are the page's job.** The server fills no default and runs no logic.
- **A draft is never served. Publishing puts the page on the form.**
- **Every send creates a real record.** It runs the list's automations and notifications.
- **Never call a tool with an id you did not read in this session.**
- **Build with the kit, never around it.** Prefer `mount()` with its options and `style.css`. For a design `mount()`
  cannot draw, use the kit's headless API. Never copy or re-implement the kit's value and sending rules, and never
  edit `form-kit.js` (`references/kit.md`).
- **The tools and their parameters** are in `references/mcp-and-rights.md`. A bundle goes to the tools as the
  `files` map the packer prints, never as a zip.
- If a tool is missing or answers an error, stop and tell the user what it said (`references/mcp-and-rights.md`,
  "Errors on the public API").
- **Until the web app's form-link redirect ships, the form's link still shows the normal form.** Until then a page is
  reachable only at its own address, `{workspace address}/interface/_form/{shortToken}/`, for trying. Tell the user
  this once, at step 1. After it ships, the form's link opens the page. Share the form's link in both cases.
- Two points are still open: date-only fields at UTC+12 or later (`references/fields-and-values.md`, "DateTime"), and
  logic while the conditional-forms feature is off (`references/starting-values-logic.md`). Under discussion: accept
  the date limit or have `GetByToken` return the workspace's time zone; have `GetByToken` leave `logic` out while the
  feature is off, so the web form and the page behave alike.

## The tools, the bundle and the calls

| Tool | Parameters |
|---|---|
| `get_forms` | `appId`, `listId` (optional) |
| `get_form` | `formId` |
| `create_form` | `listId`, `name`, then any form keys (`references/mcp-and-rights.md`, "Write a form") |
| `update_form` | `formId`, then only the keys to change |
| `delete_form` | `formId` |
| `create_interface` | `interfaceId` (the slug), `name`, `files`, `formId`, `publish` (optional) |
| `add_interface_version` | `interfaceId`, `files`, `versionName` (optional), `publish` (optional) |
| `publish_interface_version` | `interfaceId`, `version` |
| `get_interface` / `get_interface_files` | `interfaceId` (and `version`, `path` for the files) |
| `disable_interface` / `enable_interface` | `interfaceId` (enable: `version`, optional) |
| `update_interface` | `interfaceId`, `name` |
| `delete_interface` | `interfaceId` |
| `request_upload_url` / `confirm_upload` | images: `references/mcp-and-rights.md`, "Images" |

- `files` is the packer's files map (step 4), never a zip. It holds `index.html` and every file of the page.
- `create_interface` with a `formId` creates a **draft**; publish it with `publish_interface_version`.
- `add_interface_version` **publishes by default**: pass `publish: false`, then publish after the try.
- A version is a whole bundle: send every file, also the unchanged ones.
- `create_form` and `update_form` never take `id`, `listId`, `appId`, `url` or `interfaceId`.

The page calls only these, at `window.__WORKIOM_API_BASE__` (answers and rules: `references/page-and-calls.md`):

- `Forms/GetByToken`, `Lists/GetListForPublicForm`, `Fields/GetForPublicForm`, `Data/LookupForPublicForm`,
  `Data/CalculatePublicFormCalculatedFieldValue` (all under `/api/services/app/`).
- Send: `Data/SubmitPublicForm` (external) or `Data/SubmitPrivateForm` (internal).
- Internal pages only: `CommonLookup/FindUsersWithToken`, `Session/GetCurrentLoginInformations`.
- Files: `/File/UploadForPublicForm` and `/File/DownloadForPublicForm` (external); `/File/Upload` and
  `/File/DownloadFile` (internal).

## Reference files

| File | Read when |
|---|---|
| `references/kit.md` | Step 3, always: the kit's options, its headless API, what you still do yourself, what a page may remove. |
| `references/page-and-calls.md` | Step 3, always: the globals, the query string, internal and external, the security policy, what the page cannot do, the only calls it may make, and which `workiom-vibe-apps` rules do not apply here. |
| `references/form-and-design.md` | Step 3, when you style the page or write its texts: the form's parts, every state's screen, language, brand, embedding. |
| `references/fields-and-values.md` | When you draw or send fields yourself (headless API), or check the kit: which fields, their settings, "required", values per type, formulas, files and signatures. |
| `references/starting-values-logic.md` | With the headless API, or to check the kit: starting values, link variables, default words, hidden fields, logic. |
| `references/linked-records.md` | The form has a LinkList or Dependency field: pickers, display values, cascades, new rows. |
| `references/sending-errors.md` | With the headless API, or to explain a refused send: the key, the errors, what changes while the page is open. |
| `references/pack-and-try.md` | Steps 4 and 5: the packer's checks and how to read them, then trying the page on a test form. |
| `references/editing.md` | Step 8: a new page for a form that has one, and every other change to the form or its page. |
| `references/mcp-and-rights.md` | Before any form, page or upload tool call, and when you tell the user who can open or manage the form. |

## Step 1: Ask

Ask only for what is missing.

1. **Which form?** A name or a form link is enough.
   - No form yet: which list, which fields, internal or external.
2. **What should the page look like and do?** Layout, texts, languages.
3. **Custom texts**, such as the Send button's: ask for them in `en`, `ar` and `tr`, or show your translation.
4. **The workspace address**: the address the user opens Workiom at.
   - It is `https://<workspace>.workiom.com`, or a custom domain. Steps 5 and 7 need it.
   - Read it from the form link when the user gave one. Otherwise ask. No tool returns it.

The accent colour and the signature font come after step 2: they depend on the form.

Tell the user three things before the work starts:

- The page must work as internal and as external. One page serves both.
- A form page is one page. Link variables would have to travel between pages.
- The form-link caveat in "Rules that hold in every step", while it still holds.

If the user cannot name the form, show candidates (step 2) and let them choose. Do not guess.

## Step 2: Read the form and its list

Call:

| Call | To get |
|---|---|
| `get_apps` | The apps. |
| `get_forms(appId, listId?)` | One app's forms: `id`, `name`, `listId`, `interfaceId`, `url`. Find the form by its name. |
| `get_form(formId)` | The form: its settings, its sections with their fields, `url`, `interfaceId`. |
| `get_lists` or `find_list_by_name` | The list, when you need it by name (a new form). |
| `get_list_info(listId)` | The list's fields, their types and option ids. |

Check:

- `get_form` answers 404 `FORM_NOT_FOUND`: the form is unknown. Stop and ask.
- `get_form` answers 403 `FORBIDDEN`: the user may not use this internal form. Stop and say so (`references/mcp-and-rights.md`, "Rights").
- Reading a form does not mean the user may change it. There is no call that only checks rights.
  - The first change tells: 403 `FORBIDDEN` means the user does not manage the form.
  - The Create Interface right shows at the first page call: 403 `FORBIDDEN` means it is missing.
- Note `id`, `listId`, `url`, `private`, `disabled` and `expirationTime`.
  - The last part of `url` is the form's link code (`shortToken`).
- The form link opens the page only while the form is on and not expired (`references/page-and-calls.md`).
- Note the field types and settings on the form. They tell you what to try in step 5.
- `interfaceId` is null: the form has no page. Follow steps 3 to 7.
- `interfaceId` is not null: the form already has a page. A second page is refused (409, reason `form_has_page`).
  - Read `references/editing.md`, "A form that already has a page", before you build.

No form yet: create it with `create_form(listId, name, …)` (`references/mcp-and-rights.md`, "Create a form"). Then read it with `get_form`.

Now ask what the form decides:

- **The accent colour.** Tell the user the form's own `color`. Keep it, or use their own colour? Their own colour wins.
  - The accent does not colour the cover. The cover uses the form's `backgroundColor` and `backgroundImage`.
  - A different cover means changing the form (step 8, `update_form`). Ask if the user means that too.
- **Images**, when the user wants a new logo, cover or section image: they upload through the connector
  (`references/mcp-and-rights.md`, "Images") and are set with `update_form`, after the user's yes.
- **A script font**, only when the form has a Signature field and the user wants typed signatures.
  - The user gives a font file they may use. Without one, signatures are drawn only.

## Step 3: Build the page

Build by configuring the kit, not by changing it. For a design the options and `style.css` cannot give, use the
kit's headless API (`references/kit.md`, "The headless API").

1. **Copy** `assets/page-template/` into a working folder named after the live page's slug.
   - A form that already has a page: the slug is its `interfaceId`.
   - A form with no page: choose the slug the real form's page will get.
   - The slug: `^[a-z0-9][a-z0-9-]{0,63}$`. Lower case. Unique in the workspace, app pages included.
   - Not `studio`, `_api`, `_preview`, `_health` or `admin`.
   - The test page of step 5 gets a slug of its own, for example `<slug>-test`. The folder keeps its name.
2. **Set the kit's options** in `index.html`, in the `mount()` call (`references/kit.md`). With the headless API,
   the page draws the form instead; the kit still loads, checks and sends it.

   | Option | Use |
   |---|---|
   | `accent` | The user's own colour. It wins over the form's `color`. Leave it out to follow the form. It does not colour the cover. |
   | `sendText` | The Send button's text: one string, or `{ en, ar, tr }`. |
   | `signatureFont` | The relative path of a bundled font file. It turns on typed signatures. Without it: Draw only. |
   | `title` | Replaces the form's name in the heading and the tab title. |

   ```html
   <script>
     WorkiomFormKit.mount(document.getElementById('app'), {
       accent: '#8557ea',
       sendText: { en: 'Send request', ar: 'إرسال الطلب', tr: 'Talebi gönder' },
       signatureFont: 'fonts/signature.woff2'
     });
   </script>
   ```
3. **Style the page** in `style.css` and in the page around `<main id="app">` (`references/form-and-design.md`).
   - Never add `!important` to set the accent. Use the `accent` option.
4. **Never edit the kit's code** (`form-kit.js`), and never read or print it: copy it. Its API is in `references/kit.md`.
   - Keep the kit's test hooks. They are harmless and they help the checks of step 5.
   - The one exception: remove the hooks when the user asks for a clean page
     (`references/kit.md`, "What a published page may remove").
   - If the user asks for something the options and `style.css` cannot do, use the headless API. Do not patch the
     kit, and do not copy its code into the page. If the headless API cannot do it either, tell the user.
5. **Check** 320 px width and 44 px touch targets after you change `style.css`.
6. **Check** everything you changed or added against the references (table above).

Build rules:

- One HTML page: `index.html`. No second page.
- Branch on `window.__WORKIOM_FORM__.isPrivate` while the page runs, never when it is built.
- Bundle every script, style, font, icon and image. Use relative paths: `style.css`, never `/style.css`.
- Use `fetch`. Never submit a native `<form>`.
- Cookies, storage and geolocation belong only in the internal branch. They throw on external pages.
- The page carries its texts in `en`, `ar` and `tr`.
- The accent is the form's `color`, unless the user asked for their own colour: then theirs wins.
- Never show the saved record, people's emails, or ids.
- Never put an API key in the page.

The rules most often broken. The kit keeps them; check each one in anything you add:

- [ ] **Dates.** A date-only value goes as the picked day at noon UTC: `"2026-12-24T12:00:00Z"`.
      A default word nobody changed goes as the word itself: `"-1"`.
- [ ] **Yes/No is always sent**: `true`, or `false` when unticked or empty.
- [ ] **A field hidden by logic** is sent with the form's default (the state's, else the list's).
      Not with a link variable, and not with what was typed.
- [ ] **`isMobile=false`** on every picker call.
- [ ] **One `Idempotency-Key` per send.** Keep the same key across retries, also after a refusal.
      A refused send frees its key. A new key only after a success or a cleared form.
- [ ] **Never show emails or ids.** People are shown by name, in search results too.
- [ ] **Every link `_id` is sent with its `label`**: the record's primary text.

## Step 4: Pack

Use the packer of the `workiom-vibe-apps` skill, in its form mode. It ships in the same plugin, next to this skill:

```bash
PYTHONIOENCODING=utf-8 python3 <skill dir>/../workiom-vibe-apps/scripts/vibe-pack.py ./<slug>/ --form --out <slug>.files.json
```

`<skill dir>` is the folder that holds this SKILL.md. `--out` keeps the files map out of the conversation: read the
file only when you build the tool call. Fix every FAIL, and treat every WARN as a FAIL unless
`references/pack-and-try.md` lists it as reviewed. Never send a bundle the packer refused, or a cut map. Then check
by hand the rules most often broken (step 3), for anything you added. Never publish the preview build of step 5.

## Step 5: Try the page on a test form

Never try a page on the real form. Follow `references/pack-and-try.md`, "Step 5: Try the page on a test form":

1. Preview first, when the session can show one: stub the two globals and `GetByToken`; never pack or publish it.
2. Make a test form on the same list with `create_form`: the real form's `sections` and settings, a name of its own,
   and never the real form's image ids (fresh uploads, or no images and say so).
3. `create_interface` with the test form's `formId` and a test slug of its own (`<slug>-test`): a draft. Then
   `publish_interface_version`, version 1.
4. Open `{workspace address}/interface/_form/{shortToken}/` with the test form's link code, and check the fields,
   `?lang=ar`, `?embedded=true`, `?e=` in the past, the accent, the Send text and 320 px.
5. Do not send from the test page unless the user agrees: every send creates a real record. Delete such records
   afterwards, with the user's yes.

Fix what fails, pack again, add a version to the test page with `publish: false`, publish it, and try again.

## Step 6: Publish on the real form

This step is for a form with no page. For a form that already has one, use step 8.

Ask the user first: "The page works on the test form. Publish it on the real form?"
Wait for a clear yes.

1. `create_interface(interfaceId: <slug>, name, files, formId: <real form id>)`: the page's own slug (the folder's
   name) and the same files map.
   - The test slug cannot be used again here: the test page still holds it.
   - With a `formId` the page is created as a draft; leave `publish` out or pass `publish: false`.
   - Check: the answer is a draft, version 1, with no address.
2. `publish_interface_version(interfaceId: <slug>, version: 1)`.
   - Check: `get_form` on the real form shows the slug in `interfaceId`.
   - Check: `get_interface` shows the live version.
3. Ask the user: "Delete the test form now?" Wait for a clear yes.
   - Then `delete_form(formId)` on the test form. Its page and its own uploads go with it.
   - Check: `get_form` on the test form answers 404 `FORM_NOT_FOUND`.

If a call is refused, say what failed and stop (`references/mcp-and-rights.md`, "Errors on the public API").
Do not hand the user files instead.

## Step 7: Share the link

Always share the form's own link: its `url`.
The page's own address (`/interface/_form/{shortToken}/`) is only for trying a page (step 5). Never share it.

| Form | Link |
|---|---|
| External | `url`, then `?lang=<language>`. It reads `{workspace address}/form/{shortToken}`. |
| External, embedded | `<iframe width="720px" height="920px" src="{that link}&embedded=true" frameborder="0"></iframe>` |
| Internal | `url`. It reads `{workspace address}/app/apps/{appId}/forms/{shortToken}`. |

- Leave `lang` out to follow the visitor's browser.
- Link variables go before `lang`, as `<field id>=<URL-encoded value>&`.
- Use `?embedded=true` when the link has no query.
- The internal link takes link variables too. It opens the form for signed-in members.
- The workspace address is the one the user opens Workiom at: `https://<workspace>.workiom.com`, or a custom domain.
  - If the user opens Workiom at a custom domain, put that domain in place of the address in `url`.
- The form-link caveat in "Rules that hold in every step", while it still holds.
- Tell the user who can open it (`references/mcp-and-rights.md`, "Rights").

## Step 8: Later changes

Start every change with `get_form`, then `get_interface` with its `interfaceId`, and follow
`references/editing.md`.

- A new look or code for a page that exists is a new version, built and tried on a test form first (steps 3 to 5).
- **Any `update_form` on a live form: say what will change, then wait for a clear yes** — the same bar as images and
  deletes. Above all `private` (switching who may open the form), `disabled`, and `sections` (a field left out leaves
  the form).
- Offer `disable_interface` before `delete_interface`, and `update_form` with `disabled: true` before `delete_form`.

For signed-in app pages there is `workiom-vibe-apps`. Many of its rules do not apply to a form page:
`references/page-and-calls.md`, "Do not apply these `workiom-vibe-apps` rules".
