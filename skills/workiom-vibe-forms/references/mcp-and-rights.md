# The form and its page through the MCP, and rights

Read before any form or page tool call, and when you tell the user who can open or manage the form.

## The form through the MCP

The MCP works with the user's API key (`X-Api-Key`).
It can do only what that user may do (below, "Rights").
The tools take the parameters named here. Their own descriptions are the final word if one ever differs.

### The form tools

| Tool | Parameters | What it does |
|---|---|---|
| `get_forms` | `appId`, `listId` (optional: only that list's forms) | Lists an app's forms. |
| `get_form` | `formId` | Reads one form. |
| `create_form` | `listId`, `name`, then any form keys (below, "Write a form") | Creates a form on that list. |
| `update_form` | `formId`, then only the form keys to change | Changes a form. |
| `delete_form` | `formId` | Deletes the form, its images and its page. |

- `get_forms` answers `{ items: [{ id, name, listId, private, disabled, interfaceId, url }], hasMore: false }`.
  - Only the forms the user may see are listed.
- To find a form by its name: call `get_apps`, then `get_forms` for each app.
- Reading a form does not mean the user may change it. There is no call that only checks rights.

A refusal answers `{ error: { message, code, context } }`:

| Answer | Meaning |
|---|---|
| 404 `FORM_NOT_FOUND`, `LIST_NOT_FOUND`, `APP_NOT_FOUND` | The id is unknown. |
| 403 `FORBIDDEN` | The user may not do this (below, "Rights"). |
| 403 `INTERFACE_REQUEST_REJECTED`, `context.reason: "vibe_forms_disabled"` | Vibe forms are off in this workspace, so no form can get a page. Tell the user: an admin or a plan upgrade must turn vibe forms on first. The form still works at its link as a normal form. Don't retry, and delete nothing. |
| 403 `FORBIDDEN`, `context.reason: "private_forms_disabled"` | Internal forms are off in this workspace. Tell the user: the form cannot be internal until the workspace's plan or an admin turns internal forms on. Make it external only if the user asks. |
| 400 `VALIDATION_ERROR` | `context.errors` lists every problem, each `{ message, members }`. |
| 400 `FIELD_NOT_FOUND` | A field is not on the form's list, or a linked-record setting names a field the linked list does not have. `context.fieldIds` names them. |
| 400 `BAD_REQUEST` | The form rules refused it. The message says why. |

### Where the ids come from

| What | Tool |
|---|---|
| Apps | `get_apps` |
| Lists | `get_lists` or `find_list_by_name` |
| Fields, their types, option ids | `get_list_info` |

- The connector does not list views. Leave `linkedViewId` out unless the user gives one.
- The workspace address is the one the user opens Workiom at.
  - It is `https://<workspace>.workiom.com`, or a custom domain.

### The form

`get_form`, `create_form` and `update_form` answer the form:

```
{ id, name, description, listId, appId, private, disabled, expirationTime, url, interfaceId,
  submissionMessage, endMessage, linkVariables, color, backgroundColor, backgroundImage, companyLogo,
  sections: [{ title, description, image, imageCaption, fields: [<field>] }] }

<field> = { fieldId, name, visible, required, defaultValue, defaultCountryCode, placeholder, description, logic,
  format, linkedViewId, allowSelectLinkedRecords, allowCreateLinkedRecords, createFieldIds,
  displayFieldIds, statusFieldId, listType }
```

- The fields are in `sections` only. An older form without sections reads as one section with no title.
- `url` is the form's own link (SKILL.md, step 7). Its last part is the link code (`shortToken`).
- `interfaceId` is always present: the page's slug, or `null` for a normal form.
- `logic` is an object. `defaultValue` is text: a JSON value reads back as JSON text.
- `displayFieldIds` are a linked field's display fields.
  - `listType` is the linked list's type: `data`, `task` or `process`. The server sets it from the linked list.
  - `statusFieldId` is its status field, only when that is also a display field.

### Write a form

`create_form` and `update_form` take the keys of the form above, except `id`, `listId`, `appId`, `url` and `interfaceId`.

- Those five are read only, and each is refused by name: a form cannot be moved to another list, and its page is
  never set here.
- Any other key is refused (`VALIDATION_ERROR`). So never send back a form you read: send only the keys you set.
- Text settings take text, or `null` to clear them.
- `private`, `disabled` and `linkVariables` take true or false.
- `expirationTime` takes an ISO 8601 date, or `null` for no end date.
- `interfaceId` is never sent. The page links itself (`create_interface` with `formId`), and is detached with
  `delete_interface`.

**`sections`** sets the whole layout:

- The field order is the order across all sections.
- A field needs `fieldId`, a field of the form's list (`FIELD_NOT_FOUND` otherwise).
- `displayFieldIds`, `statusFieldId`, `createFieldIds` and `linkedViewId` go only on a linked field, and must belong
  to its linked list. Anything else is refused, never dropped.
- Never send `listType`: the server sets it from the linked list and ignores what is sent.
- Left out of a field:
  - `visible` is true, `required` false.
  - `allowSelectLinkedRecords` is true, `allowCreateLinkedRecords` false.
  - `name` is empty. The page then shows `field.name`.
- `defaultValue`: as in `starting-values-logic.md`, "How starting values are written".
  - A JSON value may be sent as JSON or as text. It is kept as text.
- `logic`: an object (`starting-values-logic.md`).
  - Write `filter.id` as 1 and `filter.operator` as 3. The form reads neither.
- Put the primary field on the form.
  - `GetByToken` adds it only while the list keeps it required.

### Images

- The images are `companyLogo`, `backgroundImage` and a section's `image`. Each holds an upload's `fileToken`.
- Upload each through the connector, then pass its `fileToken`:
  1. `request_upload_url` with `fileName`, `contentType` and `fileSize` (the exact bytes).
  2. PUT the file to the `uploadUrl` it answers, as its `nextStep` says: exactly `fileSize` bytes, that
     `Content-Type`, and the header `If-None-Match: *`. When it gives a `thumbnailUrl`, PUT a preview there too.
     Run the command yourself if you can; otherwise give the user the command.
  3. `confirm_upload` with the `fileToken`. Then set that `fileToken` on the form (`create_form` or `update_form`).
- Use only an image the user gave you, or asked you to make, and may use.
- A section image must be a new upload, not a file already used elsewhere.
- Never put one form's image ids on another form. Deleting either form deletes the images.
  - So a test form never takes the real form's image ids. Give it fresh uploads of its own (SKILL.md, step 5).
- An image replaced by `update_form` is deleted.

### Create a form

Call `create_form` with `listId` and:

```
{ name, private, sections: [{ title, description, fields: [...] }] }
```

- `name` is required. Every other key is optional.
- `expirationTime` works here too.
- The answer is 201 with the form. Read `id` and `url` from it.

The create is refused when:

- The name is already used on this list.
- A field appears twice.
- Internal forms are not in the plan.
- An external form is on a list with a required people field.
  - The message: "A list with a required user field … can't have a public form".
- A section image is not a fresh upload.

### Change a form

Call `update_form` with `formId` and only the keys to change.

- A key left out stays as it is, images included.
- `update_form` can lose data: `sections` drops every field left out, and a replaced image is deleted.
- On a live form, say what will change, then wait for a clear yes before you call it. Above all for `disabled` and
  `sections`.
- **Never send `private` for a form with a page** (`interfaceId` set): a vibe form's kind is locked, as the Workiom
  form builder locks it. The server does not refuse it yet, so the rule is yours to keep. Set `private` on
  `create_form`, or on a form with no page yet. To switch a vibe form's kind: `references/editing.md`.
- `sections` replaces the whole layout. Send every section and every field, in order.
  - To change one field: read the form with `get_form`, change that field, and send all of `sections`.
  - A field left out of `sections` leaves the form.
- An empty body is refused.
- The answer is the form as saved.
- An expired form is off. To open it again, send `disabled: false` together with the new `expirationTime`.
- To turn a form off and keep it, send `disabled: true`. Offer that before `delete_form`.

**Does the page need a new version?**

- A page that draws its fields from `GetByToken` on every load: no.
- A page that fixes field ids, labels or order: yes.
- A page that has no code for a new field type: yes.
- A new version: below, "Add a version".

### Delete a form

- `delete_form` answers 204. It deletes the form, its images and its page.
- There is no undo.

### Find things

**A form's page:**

- `get_form` returns `interfaceId`. It is `null` for a normal form.
- Then read the page with `get_interface` (`interfaceId`).

**A page's form:**

- `get_interface` on a form's page returns its `formId`. Form pages are never listed.

## The page through the MCP

The page is an "interface" attached to one form.

### The page tools

| Tool | Parameters | What it does |
|---|---|---|
| `create_interface` | `interfaceId` (the slug), `name`, `bundleFileToken`, `formId`, `publish` (optional) | Creates the page on the form. |
| `add_interface_version` | `interfaceId`, `bundleFileToken`, `versionName` (optional), `publish` (optional) | Uploads a new version. |
| `publish_interface_version` | `interfaceId`, `version` | Makes that version live: publish, or roll back. |
| `get_interface` | `interfaceId` | Reads the page and its versions. |
| `get_interface_files` | `interfaceId`, `version` (optional), `path` (optional) | Lists a version's files, or reads the named ones as a files map. |
| `disable_interface` | `interfaceId` | Takes the page off the form, keeping every version. |
| `enable_interface` | `interfaceId`, `version` (optional) | Brings it back. |
| `update_interface` | `interfaceId`, `name` | Renames the page. |
| `delete_interface` | `interfaceId` | Deletes the page for good. |

- `bundleFileToken` is the `fileToken` of the page's zip, packed with `-o` (SKILL.md, step 4) and uploaded with
  `request_upload_url` and a PUT (SKILL.md, "Uploading the bundle"). The zip must hold `index.html` at its top.
  Never call `confirm_upload` for it: a confirmed upload is refused as a bundle. A token works once, even when the
  call fails, so every call takes a new upload, and after any failure the zip is uploaded again. The zip may be at
  most 50 MB. The tools also take `files` (a map of path to content), but a form page
  always carries the kit, and `form-kit.js` is never retyped into a tool call: for a form page, use the zip.
- `add_interface_version` takes the whole bundle, every file, not a patch.
- **`create_interface` with a `formId` creates a draft**: it does not publish unless you pass `publish: true`.
  Leave it a draft, try it, then publish with `publish_interface_version`.
- **`add_interface_version` publishes by default.** Pass `publish: false` when the step must not publish.
- Read each answer's `published` and `publishError`. If the upload worked but publishing did not, the files are
  saved: do not upload them again; call `publish_interface_version` with the version the answer gives.

### Create the page

`create_interface` takes:

| Parameter | Value |
|---|---|
| `interfaceId` | The page's slug. Lower case. Unique in the workspace, app pages included. |
| `name` | The page's name. |
| `formId` | The form's id. |
| `bundleFileToken` | The `fileToken` of the uploaded zip, with `index.html` at its top. |

- The slug must match `^[a-z0-9][a-z0-9-]{0,63}$`.
- The slug may not be `studio`, `_api`, `_preview`, `_health` or `admin`.
- The answer is a draft (`status: "draft"`), version 1, with `url: null`.
- A draft is never served.

### Publish

- `publish_interface_version` with `version: 1`.
- Only now is the page served.
- The page's own address: `{workspace address}/interface/_form/{shortToken}/`.
- That address is only for trying a page. Never share it.
- Always share the form's link: SKILL.md, step 7.

### Add a version

- `add_interface_version` with `bundleFileToken` (the new zip, uploaded), `versionName` and `publish: false`. Then
  publish it.
- A version is not live until it is published.
- A disabled page refuses new versions: 409, reason `app_disabled`.

### The page's life

| Step | Tool | Result |
|---|---|---|
| Roll back | `publish_interface_version` with an older version. | The older version is live. |
| Disable | `disable_interface` | The link shows the normal form. |
| Enable | `enable_interface` | Publishes the live version again. |
| Rename | `update_interface` with `name` | The page's name changes. |
| Read | `get_interface` and `get_interface_files` | The page and its files. |
| Delete the page | `delete_interface` | The page is deleted for good. |
| Delete the form | `delete_form` | The form, its images and its page are deleted. No undo. |

- Enable publishes, so it needs the Create Interface right.
- Enable on a page that was never published answers 409, reason `never_published`. Pass a `version` to bring it
  back at that version.
- After the page is deleted, the form becomes a normal form. It can get a new page.
- `get_interface_files` returns at most about 200 KB per call; files listed in `omitted` need another call.

### Read the page (`get_interface`)

| Key | Meaning |
|---|---|
| `status` | `draft` (never published), `published`, or `disabled`. |
| `liveVersion` | The version people see. |
| `latestVersion` | The newest uploaded version. |
| `versions` | Every uploaded version, newest first. |

- `formId` is the page's form. `url` is always present and always `null` for a form page: it has no address of
  its own to share.
- Read it before you publish, roll back, add a version or enable.

### Find things

- A form's page, and a page's form: above, "Find things".
- Form pages are never listed.
- A form page has no `/interface/{appId}/` address of its own. Find it and share it through the form.

### Errors on the public API

Read `error.code` together with the HTTP status.

| Status | `error.code` | Meaning |
|---|---|---|
| 403 | `INTERFACES_DISABLED` | Vibe apps are off. |
| 403 | `FORBIDDEN` | Missing rights. |
| 400 | `INVALID_BUNDLE` | No `index.html`. |
| 400 | `INVALID_BUNDLE`, message "Workspace Is In Read-Only Mode" | The workspace is read only. |
| see below | `INTERFACE_REQUEST_REJECTED` | The reason is in `error.context.reason`. |

`INTERFACE_REQUEST_REJECTED` reasons:

| Status | `error.context.reason` | Meaning |
|---|---|---|
| 409 | `app_exists` | The slug is taken. |
| 409 | `app_disabled` | A new version for a disabled page. |
| 409 | `never_published` | Enabling a page that was never published. |
| 404 | `form_not_found` | The form is unknown, or in the trash. |
| 409 | `form_has_page` | The form already has a page. |
| 403 | `vibe_forms_disabled` | Vibe forms are not in the plan: no form can get a page. |
| 403 | `private_forms_disabled` | Internal forms are not in the plan. |

### Trying a page

- A draft is never served, and publishing puts the page on the form.
- So try a page on a test form first: SKILL.md, step 5.

## Rights

The page itself only meets the outcome: 403 or 401 (`sending-errors.md`).
Use this part to explain to the user who can use a form.

### External form

- Anyone with the link may open and send it.
- The records are created by "Anonymous".
- They run the same automations and notifications as a normal form.

### Internal form

One check decides both who may open the form and who may send it.
There is no view-only level.
The records are created by the member.

**They pass** (page 200, the form loads, the send is saved):

- The workspace admin, the app owner, and content editors.
- App-level form access Submit or Manage.
- A per-form grant Submit or Manage.
- Read-only app access given through a team.
- In a public app, every member, even one whose own access to that app is Denied.

**They are refused:**

- A member with no access to the app.
- Full access to the form's list but no form access. List rights never count.
- A per-form grant Denied.
- Read-only app access given to the member directly, not through a team. The same access through a team passes.
- A member's own entry for the app, Denied included, replaces all their teams' entries for that app.

What a refused member sees:

- The page link shows a "no access" page.
- The calls answer 403 "Not authorized to view the form".

**Signed out:**

- The page link goes to the sign-in page.
- The calls answer 401.

**A member deactivated while filling:**

- Their sign-in stops at once.
- Sends answer 401 (`sending-errors.md`).
- A reload goes to the sign-in page.

**Not checked for the member:**

- List rights, record conditions and "create records". That holds on the lists of new rows too.
- Field rights. A field the member's team may not see is on the form, and its value is saved.
- Rights on linked lists. The picker offers their records anyway.

**Which calls need a sign-in:**

- The pickers, formulas and list reads work with the form link alone, signed in or not.
- People search and upload need a sign-in. Any member may use them.

**The list moved to another app:**

- The rights come from the new app at once.
- The external link keeps working.

### Managing the form and its page

Who may manage:

- The workspace admin.
- The app owner.
- Form managers: Manage, app-level or for this form.
- Any member of a public app, even one Denied on it.

Who may not: content editors, readers and submitters.

### What the MCP needs

The MCP works with the user's API key (`X-Api-Key`).
It can do only what that user may do.

| Step | Needs |
|---|---|
| Read a form (`get_form`) | An internal form: a member who may use it. An external form: any member. |
| List an app's forms (`get_forms`) | Access to the app. Only the forms the member may see are listed. |
| Create, change or delete a form | A member who manages forms in that app. |
| Read, rename, disable or delete the page | A member who manages the form. |
| Create a page, add a version, publish, enable | Managing the form, and the Create Interface right. |

- While the form's list or app is in the trash, the page is closed. Its managers get 403.
