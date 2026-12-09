# Fields, values, formulas, files and signatures

Read when you draw or send any field yourself (the headless API, or a check of the kit): which fields to draw, their settings, "required", what to send per type, read-only values, uploads and signatures.

## Fields: which to draw, and their settings

Each field state holds the form's settings for one list field.
The list field itself is under `field`.

### Which fields to draw

- The server already leaves out deleted fields, system fields, and people fields on external forms.
- Draw the types in `fields-and-values.md`.
- Never draw Count (`dataType` 12), AutoNumber (14) or ProgressBar (19).
- A type the page does not know is neither drawn nor sent.

### Read-only fields (shown, never sent)

- Fields with `field.isComputed` (formulas), `isLookup`, `isVLookup` or `isRollup`.
  - Their values come from the formula call (`fields-and-values.md`).
  - Show them by their `dataType` and `format`.
- AI fields (`field.isAIField`).
  - They stay empty: they are filled after the record is saved.

### Draw from `GetByToken` on every load

**Never draw the fields from ids fixed when the page is built.**

- A field made required on the list shows up by itself.
  - `GetByToken` puts list-required fields into the first section.
- Other fields added to the list join the form only when the form is updated (`mcp-and-rights.md`).
- A page with fixed fields has its sends refused when a new required field is missing.
  - That lasts until the MCP adds a version.
- A deleted field that an old page still sends is dropped without an error.

### The field state's settings

| Setting | Meaning |
|---|---|
| `name` | The label. When it is null, use `field.name`. |
| `description` | Plain-text help under the field. For a Yes/No field it is the box's label. |
| `placeholder` | The input's placeholder. |
| `isRequired` | Required on this form. The server sets it for list-required fields. |
| `isVisible: false` | The field is not drawn, but it is sent with its starting value (`starting-values-logic.md`). |
| `isUnique` | The server refuses a value already in the list. |
| `defaultValue` | Text, or JSON for several values. |
| `defaultCountryCode` | For phones. |
| `format` | The start mode of a Signature: `Type` or `Draw`. |
| `logic` | `starting-values-logic.md`. |
| The link settings | `linked-records.md`. |

- A list-required field stays visible unless it has a default, either the form's or the list's.
- `isUnique`: the server trims the value and ignores case. Empty values are not checked.
- `isUnique`: the web form does not check while typing.

### The list field's settings (`field`)

| Setting | Meaning |
|---|---|
| `dataType` | The type (`fields-and-values.md`). 10 is not used. |
| `dateType` | 0 date. 1 date and time. 2 date and time in UTC, shown as a date. |
| `allowMultiple` | Several values, or a multi-line text. |
| `staticListValues` | The options. |
| `defaultValue` | The list's default. |
| `isPrimary` | The primary field. |
| `isComputed`, `isLookup`, `isVLookup`, `isRollup`, `isAIField` | Read-only fields (above). |
| `isRequired` | Required on the list. |
| `format` | `"unit;decimals"` for Number. `"symbol;decimals"` for Currency. |
| `enableFormatting` | Thousands separators. |
| `isReadOnlyField` | It only locks the field's definition (Watchers, for example). Ignore it. |
| The link settings | `linked-records.md`. |
| The file settings | `fields-and-values.md`. |

A field with `field.isRequired`:

- is required on every form;
- is never hidden by logic (`starting-values-logic.md`);
- has a required cell in new rows (`linked-records.md`).

### What "required" means on the server

A value is missing when:

- the key is missing;
- the value is `null`, `[]` or `{}`;
- the text is only spaces.

A Yes/No sent as `false` counts as filled, on the web form too.
So a required box does not have to be ticked.

## Values per field type

Send `{ "<field id>": value }`.
Leave out empty values.
An empty link may also be sent as `[]`.
A Yes/No is never left out: it is always sent.

New records in a linked list take the same values, files included (`linked-records.md`).

### The types

| `dataType` | Type | Drawn? |
|---|---|---|
| 0 | Text | yes |
| 1 | Number | yes |
| 2 | DateTime | yes |
| 3 | Boolean (Yes/No) | yes |
| 4 | StaticSelect | yes |
| 5 | LinkList | yes (`linked-records.md`) |
| 6 | User | internal forms only |
| 7 | Website | yes |
| 8 | Email | yes |
| 9 | File | yes (`fields-and-values.md`) |
| 10 | not used | no |
| 11 | PhoneNumber | yes |
| 12 | Count | never |
| 13 | Currency | yes |
| 14 | AutoNumber | never |
| 15 | CheckList | yes |
| 16 | Status | yes |
| 17 | MultiStaticSelect | yes |
| 18 | MultiUser | internal forms only |
| 19 | ProgressBar | never |
| 20 | Location | yes |
| 21 | Dependency | yes (`linked-records.md`) |
| 22 | Signature | yes (`fields-and-values.md`) |

A type the page does not know is neither drawn nor sent.

### Text (0), one line

- Draw: a text input.
- Send: `"text"`.
- Server: removes line breaks and tabs, and trims.

### Text (0) with `allowMultiple`

- Draw: a multi-line box.
- Send: `"line 1\nline 2"`.
- Server: keeps the text as sent.

### Number (1), Currency (13)

- Draw: the Currency symbol before the number; the Number unit after it.
- Accept `.` or `,` as the decimal mark. The workspace's number format cannot be read.
- Round to the decimals in `field.format`. The default is 0 for Number and 2 for Currency.
- Send: the rounded value, as a JSON number. Never text.
- Server: does not refuse text. `"abc"` saves 0 and `"1,5"` saves 15.
- Server: does not round.

### DateTime (2), `dateType` 0 or 2

- Draw: a date picker. The web shows 2 as a date too.
- Send: the picked day at noon UTC: `"2026-12-24T12:00:00Z"`.
- For a default word nobody changed, send the word itself (`"-1"`). The words: `starting-values-logic.md`.
- Server: keeps the day in the workspace's time zone, or the member's zone on internal forms.
- Noon UTC is right from UTC−12 to UTC+11:59.
- Open item: zones at UTC+12 or later. There is no rule for them yet.
- Do not send a bare `"2026-12-24"`. It is read as midnight UTC, so zones behind UTC save the day before.

### DateTime (2), `dateType` 1

- Draw: date and time, in 15-minute steps.
- Send: `date.toISOString()`.

### Boolean (3)

- Draw: a checkbox labelled with `description`.
- Send: `true` or `false`. An untouched box is `false`.
- A Yes/No is always sent: `true`, or `false` when unticked or empty.
- Server: saves anything else, such as `"yes"`, as `false`.

### StaticSelect (4), Status (16)

- Draw: the options in `staticListValues` order.
- Each option is `{ id, label, order, color, isClosed }`. `color` is a hex `#rrggbb`.
  - The web draws a light tag with darker text. Status options are solid.
- Offer "None" only when the field is not required.
- Never offer "None" for Status.
- Send: the option id. A label works too.
- Server: matches an id or a label, ignoring case.
- Server: an unknown option refuses the send with HTTP 500 "The option 'X' was not found in the 'F' field options".

### MultiStaticSelect (17)

- Draw: the same, several at once.
- Send: `["<option id>", ...]`.
- Server: takes ids or labels, or `"A,B"`.

### Website (7)

- Draw: text, left to right.
- Send: the address.
- Server: does not check it. Check it on the page.
- Accept an address like `example.com` or `https://example.com/page`.
  - For example: `^(https?://)?[\w-]+(\.[\w-]+)+([/?#]\S*)?$`.

### Email (8)

- Draw: text, left to right.
- Send: the address.
- Server: refuses an invalid address (`"Mail" is invalid`).
- Server: saves `"Omar <o@x.com>"` as `o@x.com`.

### PhoneNumber (11)

- Draw: a country and a number, left to right.
- The country is `defaultCountryCode`, a two-letter code such as `TR`. Without it the visitor picks one.
- Drop a 0 after the country code.
- Like the web, allow at most 14 characters, `+` included.
- Send: `"+905551112233"`.
- Server: removes spaces, `-` and brackets, and adds a missing `+`.
- Server: refuses a number starting with `00`.
- Server: has no length limit.

### Location (20)

- Draw: a label, with optional coordinates. A page has no Google.
- Send: `{ "label": "...", "lat": 41.0, "lng": 28.9 }`.
- Server: saves `{ "label" }` alone.
- Server: refuses plain text.

### CheckList (15)

- Draw: the default's items.
- The visitor may add (up to 100), rename, remove, reorder and tick them.
- On internal forms with `field.restrictEditingToOwner`, the visitor may only tick.
- Send: `[{ "label": "Call", "check": true }]`.
- Server: saves it as JSON text.

### File (9), Signature (22)

- Draw: `fields-and-values.md`.
- Send: `[{ "_id": "<fileToken>", "fileName": "...", "contentType": "<fileType>" }]`, from the upload answer.
- Always upload first. The server saves an id nobody uploaded as a broken file.
- Server: refuses a value that is not an array.

### LinkList (5), Dependency (21)

- Draw: `linked-records.md`.
- Send: `[{ "_id": "<record id>", "label": "<its primary text>" }]`.
- Dependency also sends `"dependencyType": 1` in each item.
- Always send the record's primary text as `label`.
  - The server stores `label` exactly as sent, even empty or wrong.

### User (6), MultiUser (18)

- Internal forms only.
- Draw: people come from `FindUsersWithToken`.
- Hide those with `isActive: false`.
- Show names, not emails.
- Send: the user id, or the web's `{ id, fullname, emailAddress }`. One, or an array.
- `"-2"` means the member.
- A full name works too.
- Server: drops an unknown person without an error.
- Read back, `id` is text.

### Read-only fields

- Which they are: `fields-and-values.md`.
- Draw: read only.
- Send: nothing.
- Server: ignores them on external forms.

## Formulas (read-only values)

The call is `CalculatePublicFormCalculatedFieldValue` (`page-and-calls.md`).

### The body

```
{ "listId": "<form list id>",
  "fieldIds": [<read-only field ids>],
  "changedRecordValue": { <all other values, without new rows> } }
```

### The answer

- `result`, keyed by field id.
- An empty result is null.

### Which fields to ask for

- The read-only fields of `fields-and-values.md` that are on the form.
- Leave out AI fields.

### When to call

- Call it on load.
- Call it again 300 ms after each change.
- Cancel the call still in flight.

### For a new row

- Add `"linkedListFieldId": <link field id>`.
- Send the linked list's id as `listId`.

### Never block the form on it

- A read-only workspace refuses this call too (423).
- When the record is saved, the server works out every value again.

## Files and signatures

### Uploading

- Start as soon as the visitor picks a file.
- Send one multipart part per file.
- External page: `POST /File/UploadForPublicForm?token=` (any part name).
- Internal page: `POST /File/Upload`.
- The answer `result[]` holds `{ fileName, fileType, fileToken, ... }`.
- The field value is `{ _id: fileToken, fileName, contentType: fileType }`.
- An empty file is skipped without an error. So the answer can be shorter than what was sent.
- Send only values that came from upload answers.

### Check before uploading

Check what the web form checks. The server checks only part of it.

**The file types.** `field.allowedFileTypes` is one value:

| Value | Allowed |
|---|---|
| 1 | Images: the file's type starts with `image/`. |
| 2 | Video: the file's type starts with `video/`. |
| 3 | Documents: doc, docx, csv, css, html, js, pdf, php, ppt, pptx, txt, xml, xls, xlsx. |
| 4 | The extensions in `field.customFileExtensions`. |
| empty | Any type. |

- `customFileExtensions` is an array such as `["csv", ".txt"]`. The dot is optional. Case does not matter.
- The server checks types only when the workspace has the file-extensions feature.

**The count.**

- Only one file when `allowMultiple` is false. A new file replaces the old one.
- The server also refuses more files than the workspace allows: 30 unless changed.
- The page cannot read that setting.

**What the server checks.**

- `maxFilesCount`.
- `maxFileSize` and `maxOverAllFilesSize`, both in bytes.

### Upload refusals

| Call | Refusal |
|---|---|
| `File/Upload` (internal pages) | HTTP 200 with `success: false` and a message. |
| `File/UploadForPublicForm` (external pages) | HTTP 500 "An error occurred while validating workspace configuration", for any refusal. |

- The internal messages are "File size should not exceed N MB" or "There is no more storage space!".
  - N is the plan's limit per file, 30 MB by default.
- The external refusal covers a file over the plan's limit too.
  - Tell the visitor the file could not be uploaded and may be too big.
- At most 250 MB per request.
- A page cannot read the plan's limit. Check `field.maxFileSize` before uploading.

### Previews

| File | How to show it |
|---|---|
| A picked file | From the browser's own `File`: `URL.createObjectURL`. |
| An uploaded file, external page | `DownloadForPublicForm` with its `fileToken`. |
| An uploaded file, internal page | `fetch` `File/DownloadFile?id=<fileToken>` with the bearer. Then show `URL.createObjectURL(await response.blob())`. |

- On an internal page an `<img>` cannot send the bearer. That is why the page fetches the file.
- The form link does not serve a member's upload.
- `fileUrl` and `thumbnailUrl` point at storage. The page cannot load them.

### Signatures

- Start in the mode set by the state's `format`, else the list field's, else Type.
- The modes are `Type` and `Draw`. The visitor may switch.
- Draw mode: black lines, 2 pixels wide, on a canvas.
- Type mode: the name as SVG `<text>` in a script font.
  - Embed the font in the SVG (`@font-face` with a `data:` URL). Then it looks the same wherever the file is shown.
  - The page's own preview uses the bundled font file. The page may not load fonts from `data:`.
  - Use a font that covers the name's script (Arabic too), or offer only Draw mode.
- Make an SVG (`signature.svg`, `image/svg+xml`) and upload it like a file.
