# Sending, and the errors

Read when you send or show errors yourself (the headless API), and to explain a refused send.

## The send

- External page: `POST /api/services/app/Data/SubmitPublicForm?formToken=`.
- Internal page: `POST /api/services/app/Data/SubmitPrivateForm?formId=<result.id from GetByToken>`.
- The body is the values of `fields-and-values.md`.
- The answer is the saved record with every stored value. Do not show it.

## The `Idempotency-Key` header

- Make it with `crypto.randomUUID()` on the first try.
- Where that is missing, build a version-4 UUID from `crypto.getRandomValues`.
  - It is missing in a page embedded in a plain-http site, for example.
- Send the same key again on every retry of the same send.
- Keep the same key after a refusal too. A refused send frees its key.
- Make a new key only after a success, or when the visitor clears the form.
- At most 100 characters.

## Before sending

- Check every required field on the page (`fields-and-values.md`, `starting-values-logic.md`).
- The server's "X field is required." carries no field id.

## What the page must check (the server does not)

The normal form has the same gaps.

- Fields required on the form only.
- The website format.
- Picks: offer only records within the picker's view and relation (`linked-records.md`). The send takes any.
- Links given by id: name them first, and drop the ids that do not come back.
- Files: send only values from upload answers.

A page cannot close these gaps: rights, hidden values sent by hand, the guest upload message.

## Reading an error

Read in this order.

**1. `error.validationErrors[].message`, when present (HTTP 400).**

- Examples: "X field is required.", "Duplicated value in X…", `"X" is invalid`, and file and link errors.
- `members` come only with link and new-row errors.
  - They are `fieldId=`, `tempId=`, `innerFieldId=` and `code=`.
  - `tempId` names the row. `innerFieldId` names its column.
- Show errors with `members` under the field or row.
- Show the others above the Send button.

**2. Otherwise `error.code`.**

The HTTP status is 500 (sometimes 409). So branch on `error.code`.

| `error.code` | Meaning | What to do |
|---|---|---|
| 409 | The same send is still running. | Wait a moment, then send again with the same key. |
| 429 | Too many sends. | Show `error.message`: it says when to try again. |
| 423 | The workspace is read only for now. | Say so, and keep the answers. |
| 601 | The workspace is deactivated. | Show `error.message`. |
| 602 | Maintenance. | Show `error.message`. |

- The 429 limit is 3,000 records an hour per form and visitor address, on external forms only.

**3. Otherwise `error.message`.**

- Examples: "The option 'X' was not found…", "This link is not valid.", "This form has expired…".
- It is already in the visitor's language.

## `FormIsDisabled`

- It comes in `error.message` when the form was turned off.
- It is a raw key, not translated.
- On an external page it is HTTP 401. It does not mean "sign in".
- With a sign-in it is 403.
- Show "This form is no longer accepting submissions."

## Internal page: HTTP 401 without `FormIsDisabled`

- The sign-in ended.
- Keep the answers.
- Ask the member to sign in again in another tab, then send again.
- The next call reads the new cookie (`page-and-calls.md`).

## Internal page: HTTP 403 "Not authorized to view the form"

- The member may not use this form (`mcp-and-rights.md`).

## No answer at all (network)

- Keep the key.
- Sending again saves the record once.

## What can change while the page is open

**External page:**

| Change | The send answers |
|---|---|
| The form turned off | `FormIsDisabled` |
| The form expired | "This form has expired and is no longer accepting responses." The form is now off. |
| The link reset | "This link is not valid." |
| The form, its list or its app deleted or put in the trash | "This link is not valid." |
| The form became internal | 401 with an unreadable message. Show "This form changed: reload the page." A reload goes to sign-in. |

**Internal page:**

| Change | The send answers |
|---|---|
| The link reset | The send still works: it goes by form id. |
| The form turned off | `FormIsDisabled` |
| The form deleted | "FormNotFound!" (in `error.message`) |
| The form became external | The send still works. A reload serves the external page. |

**Both:**

| Change | The calls answer | A reload of the page answers |
|---|---|---|
| Read-only workspace | 423, on formulas too | |
| Maintenance | 602 | 503 |
| Deactivated or suspended workspace | 601 | 404 |
