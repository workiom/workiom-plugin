# Step 3: confirm the requirements

Read at Step 3, after discovery, before you generate anything. It holds the confirmation checklist and the `<app_schema>` block Step 4 generates against.

Now that the real fields are known, have the detailed requirements
conversation grounded in them — not generic questions asked blind. Ask an
adaptive checklist; skip anything the user already answered unprompted.
Roughly half is about content (what the app does with this data), half about
style (how it presents it) — ask them together, per field or view, using
each field's real name and (for selects) its real option labels, never
abstractions.

**Content — what the app does with the real data:**

1. Walk the discovered fields with the user — which appear on the page, which
   stay out. Apply the exclusion defaults first, before asking:
   `isSystemField` (Creator, dates), `isComputed`/`isReadOnly`,
   lookups/rollups, workflow fields (Status, Assignee, Sprint, approvals —
   server-defaulted or team-managed), and Linked List fields unless the user
   explicitly needs them and understands they take arrays of record IDs.
   **Exception: a required field (see `required` under the schema block
   below) stays on every create form** unless it has a `defaultValue` the
   server fills in. If the user still wants it out, tell them every submit
   will be rejected with "<field> is required" — don't drop it silently.
2. **Operations** — create-only, or also browse/edit/search/delete-one?
3. For each `StaticSelect`/`Status`/`MultiStaticSelect` field: which of the
   discovered options are relevant, or offer all of them?
4. **Cross-list lookups**, when multiple lists were discovered — does one
   list feed reference data into another?
5. **Validation/business rules** beyond each field's own `isRequired`.

**Style — how those specific fields/views should look:**

6. **Page/nav structure & view pattern** — one page, or separate views (e.g.
   a browse view + a detail/edit page + a create form)? For any list/browse
   view, which presentation actually fits the data — table, Kanban board,
   calendar, card gallery, or simple list (see "Choose the display pattern"
   in `design.md`)? Propose one based on the schema rather than defaulting to a table.
7. **Field presentation** for the fields just chosen — e.g. a `Status` field
   as a dropdown vs. a segmented control; a `MultiStaticSelect` as checkboxes
   vs. tag input.
8. **Branding & theme** — accent colour, density, any existing style to
   match; propose a subject-appropriate visual theme (see "Theme the design
   to the app's subject" in `design.md`) unless they already have a direction.
9. **Language** — English, Arabic (RTL), or bilingual.
10. **Feedback** — confirmation behaviour, error handling, empty states.
11. **Notifications**, only when the app shows them: inbox only, or inbox and
    archive? Which actions — mark read, mark all read, archive, un-archive?
    (There is no mark unread.) Where does the bell sit?

Once answered, build the schema block Step 4 generates against:

```xml
<app_schema>
  <tenant subdomain="..." />
  <app id="..." name="..." />
  <list id="<uuid>" name="...">
    <field id="<int>" name="..." type="Text|LongText|Number|Date|DateTime|StaticSelect|MultiStaticSelect|Status|Email|Phone|URL|User|People|File" required="true|false" default="verbatim label">
      <option>verbatim label</option>   <!-- StaticSelect/Status only -->
    </field>
  </list>
  <!-- more <list> elements for multi-list apps -->
</app_schema>
```

**`required` comes from discovery, never from judgement.** Set
`required="true"` when `get_list_info` returned `isRequired: true`, or when
`isPrimaryRecordName: true` and the field is not `isReadOnly` — the server
rejects a record with an empty primary field too. Everything else is
`required="false"`. Don't mark a field required because it "seems important",
and don't relax one the list marks required.

**`default` comes from discovery too.** For `StaticSelect`, `Status` and
`MultiStaticSelect` fields, copy `get_list_info`'s `defaultValue`
character-for-character. A single-select default is one option label (e.g.
`"Medium"`). A multi-select default is a JSON array of labels (e.g.
`'["Web","Mobile"]'`). Keep it only if every label matches one of the
field's discovered options exactly; drop a default that names an option the
list no longer has. Omit `default` when `defaultValue` is empty or missing.
