# Later changes

Read at step 8: a new page for a form that already has one, and every other change to the form or its page.

Start every change with `get_form`, then `get_interface` with its `interfaceId`.

`get_interface` answers:

| Key | Meaning |
|---|---|
| `status` | `draft` (never published), `published`, or `disabled`. |
| `liveVersion` | The version people see. |
| `latestVersion` | The newest uploaded version. |
| `versions` | Every uploaded version, newest first. |

It also gives `formId`, and `url: null`: a form page has no address of its own to share.

## A form that already has a page

A new page for such a form is a new version of its live page.

1. **Choose where to start.**
   - Rebuild from the template (step 3). This is the default. An older page may fix field ids, which is not allowed.
   - **A rebuild replaces the live page's custom look and code.** Tell the user so, and get their yes first.
   - Start from the live files (`get_interface_files`) only when the user asks to keep their custom page.
     - Read only the page's own files (`app.js`, `style.css`, `index.html`, its images and fonts) and write them into
       the working folder.
     - **Never read `form-kit.js` or `mount.js` back through `get_interface_files`.** Copy them from this skill's
       template in the sandbox: `cp <skill dir>/assets/page-template/form-kit.js <skill dir>/assets/page-template/mount.js ./<slug>/`
       (both templates ship the same two files). A page whose kit was cleaned (test hooks removed) is cleaned again
       after the copy (`references/kit.md`, "What a published page may remove").
   - The working folder is named after the live page's slug. The test page gets its own slug.
2. **Build and pack** (steps 3 and 4), then upload the zip (SKILL.md, "Uploading the bundle").
3. **Try it on a test form first** (step 5). Never try a bundle on the live page.
4. **Ask the user**: "The page works on the test form. Publish it on the live page?" Wait for a clear yes.
5. `get_interface`: `status` must not be `disabled`. A disabled page refuses new versions (409, reason `app_disabled`).
6. `add_interface_version(interfaceId, bundleFileToken, versionName, publish: false)`. It publishes by default, so
   pass `publish: false`. Upload the zip again for this call (SKILL.md, "Uploading the bundle"), never confirmed: a
   token works once, the test page's version used the first, and after any failed call the zip is uploaded again.
7. `publish_interface_version(interfaceId, version)` with the new version. Once published, it is on the form at once.
   - Check: `get_interface` shows the new version in `liveVersion`. `get_form` still shows the same `interfaceId`.
   - To roll back: `publish_interface_version` with the older version.
8. **Ask the user**: "Delete the test form now?" Wait for a clear yes. Then `delete_form` on the test form.
   - Check: `get_form` on the test form answers 404 `FORM_NOT_FOUND`.
9. Share the link (step 7).

## Other changes

| Change | Do | Check |
|---|---|---|
| The form's fields, texts or settings | `update_form(formId, …)` with only the keys to change. A field change sends all of `sections` (`references/mcp-and-rights.md`, "Change a form"). It can drop fields and delete replaced images. On a live form, say what will change, then wait for a clear yes — above all for `disabled` and `sections`. Never send `private` once the form has a page (next row). | The answer, or `get_form`: the sections, `disabled`, the end date and the images are as intended. |
| Switch internal and external | A vibe form's kind is locked. Tell the user so, then offer the switch as a new form: `create_form` on the same list with the other `private` and the same sections, then the page's files (`get_interface_files`, the kit copied with `cp` as above) as a new page on it (steps 3 to 7). The old form keeps working until the user says to disable it. Only if the user wants the same link: `delete_interface` (the form becomes a normal form), `update_form` with `private`, then the files as a new page; each step after a clear yes, and the link shows the normal form until the new page is published. | `get_form` on the form with the page: `private` is as asked, `interfaceId` is set. |
| The form's images | Upload (`references/mcp-and-rights.md`, "Images"), then `update_form` with the new `fileToken`, after the user's clear yes. The old image is deleted. | `get_form`: the new image id. |
| Reopen an expired form | `update_form` with `disabled: false` and the new `expirationTime`, together. | `get_form`: `disabled` is false, the new end date. |
| The page's look or code | "A form that already has a page", above. | `get_interface`: the new version is live. |
| Roll back | `publish_interface_version` with an older version. | `get_interface`: that version is live. |
| Disable the page | `disable_interface`. | The link shows the normal form. |
| Enable the page | `enable_interface`. It needs the Create Interface right. | It publishes the live version again. A page never published answers 409, reason `never_published`; pass a `version`. |
| Rename the page | `update_interface(interfaceId, name)`. | `get_interface`: the new name. |
| Delete the page | `delete_interface`, after the user's yes. | `get_form`: `interfaceId` is null. The form is a normal form again. |
| Delete the form | `delete_form`, after the user's yes. Offer `update_form` with `disabled: true` first. | It deletes the form, its images and its page. There is no undo. |

- `update_form` changes only the keys sent. `sections` replaces the whole layout.
- A page that draws its fields from `GetByToken` needs no new version when the form's fields change.
- A page that fixes field ids, labels or order, or has no code for a new field type, needs a new version.
- A new version is not live until it is published. Once published, it is on the form at once.
- A disabled page refuses new versions (409, reason `app_disabled`). Enable it first.
- A page is deleted for good. Offer `disable_interface` first.
