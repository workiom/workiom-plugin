# Required fields and default values

Read at Step 4 for every create or edit form, and again at Step 5 for the hand check.

## Required fields — marked and enforced, no exceptions

Every field the `<app_schema>` marks `required="true"` that appears on a
create or edit form gets **all three** of the following. A required field
missing any one of them is a bug, the same as a wrong field id.

1. **A red asterisk after the label text**, plus one "Required" legend at
   the top of the form:

   ```html
   <p class="req-note"><span class="req" aria-hidden="true">*</span> Required</p>

   <label for="f-1234">Summary<span class="req" aria-hidden="true">*</span></label>
   <input id="f-1234" name="1234" required aria-required="true">
   ```

   ```css
   .req { color: #d92d20; font-weight: 600; margin-inline-start: 2px; }
   .req-note { font-size: .875em; }
   ```

   The asterisk stays red in every theme — on dark backgrounds use a lighter
   red such as `#f97066` so it keeps contrast. `margin-inline-start` keeps it
   on the correct side in RTL. For a checkbox or radio group, the asterisk
   goes in the `<legend>` of its `<fieldset>`.

2. **`required` and `aria-required="true"` on the control itself** — the
   `<input>`, `<select>` or `<textarea>`. For custom controls (tag inputs,
   user pickers, checkbox groups) that can't take `required`, put
   `aria-required="true"` on the group and rely on step 3.

3. **A JavaScript check before the request is sent.** Browser `required`
   doesn't cover custom controls or whitespace-only text, so check the
   payload itself:

   ```js
   function isEmptyValue(v) {
     return v == null
       || (typeof v === "string" && v.trim() === "")
       || (Array.isArray(v) && v.length === 0);
   }

   // requiredFields: [{ id, name }] taken from <app_schema>, never hand-picked
   function missingRequired(requiredFields, payload) {
     return requiredFields.filter(f => isEmptyValue(payload[String(f.id)]));
   }
   ```

   If anything is missing, send nothing. List the missing field names in a
   visible error element, set `aria-invalid="true"` on each offending
   control, and focus the first one. Never use `alert()`.

**Only required fields get the asterisk.** An optional field never carries
one, and read-only or browse views show none. On an edit form a required
field keeps its asterisk. Run the check against the form's current values,
not the `UpdatePartial` payload — that payload carries only changed fields,
so untouched required fields would look missing. Don't leave the check to the server — its "is required" error comes
back only after the viewer has already pressed submit.

## Default values — pre-filled on create forms

A Static List, Status or Multi Static List field with a `default` in
`<app_schema>` starts with that value selected on every **create** form,
exactly as it does in Workiom:

```html
<select id="f-3416131" name="3416131">
  <option value="">Select…</option>
  <option value="Critical">Critical</option>
  <option value="High">High</option>
  <option value="Medium" selected>Medium</option>
  <option value="Low">Low</option>
</select>
```

- **Single select or Status:** mark the default option `selected`. In a
  segmented control or radio group, check it.
- **Multi select:** check every label in the default array.
- **Create forms only.** An edit form shows the record's stored value, even
  when it's empty. Never overwrite it with the default.
- **The viewer can still change or clear it.** A default is a starting
  value, not a lock. The "Select…" option stays available, unless the field
  is required.

**Leave empty fields out of the create request.** The server fills in a
field's default only when the field is missing from the request. If the app
sends `""`, `null` or `[]` for a field the viewer left empty, the server
skips the default and then drops the empty value, so the record is saved
with nothing. Build the create payload from filled-in fields only:

```js
const payload = {};
for (const [fieldId, value] of Object.entries(formValues)) {
  if (!isEmptyValue(value)) payload[fieldId] = value;   // isEmptyValue: see "Required fields"
}
```

This also keeps defaults working for fields that aren't on the form at all
(e.g. a Status the app leaves to the server). Updates are different:
`UpdatePartial` sends `null` on purpose to clear a field.
