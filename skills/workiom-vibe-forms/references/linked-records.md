# Linked records (LinkList, Dependency)

Read when the form has a LinkList or Dependency field: pickers, display values, cascades, new rows.

## The settings

On the list field (`field`):

- `linkedListId`: the linked list.
- `allowMultiple`: one record or many.
- `linkedFieldId`: the field on the other side.
- `cascadedFromFieldId`: the source field of a cascade.
- `relationType`:

| Value | Relation |
|---|---|
| 0 | one-to-one |
| 1 | one-to-many |
| 2 | many-to-one |
| 3 | many-to-many |
| 4 | one-to-none |
| 5 | many-to-none |

On the field state:

- `linkedViewId`.
- `formFieldListInfo { projectedFieldIds, statusFieldId, listType }`.
- `allowSelectLinkedRecords`.
- `allowCreateLinkedRecords` and `createFieldIds`.

## Picking records

The call is `LookupForPublicForm` (`page-and-calls.md`). Always send `isMobile=false`.

**Search.** Send this body:

```
{ "linkedListFieldId": <field id>,
  "filter": [{ "fieldId": <primary field id>, "operator": 1, "value": "acm" }],
  "ids": [<picked ids>], "idsFilterOperator": 1,
  "maxResultCount": 100, "skipCount": 0 }
```

- The linked list's primary field: `GetListForPublicForm` (`result.fields`, `isPrimary`).
- Use operator 3 ("is") when the primary field is a number.
- `quickSearch: "acm"` works as well.
- `maxResultCount` must be 1-10,000. It is 10 when left out.

**Show picked records.** Send:

```
{ "linkedListFieldId": <field id>, "ids": [...], "idsFilterOperator": 0 }
```

- Use the same call to name ids that came without labels, from link variables or defaults.

**Relation.**

- When `field.linkedFieldId` is set and `relationType` is neither 1 nor 3, add `{ "fieldId": <linkedFieldId>, "operator": 7 }`.
- 7 means "is empty". So only records not linked yet are offered.
- The server does not check this when the form is sent.

**The view.**

- The server applies the form's view: `linkedViewId`, else the field's own.
- So do not send `viewId`.
- The view limits what is offered, not what is saved.
- When the view was deleted, every record is offered.

**The answer.**

- `result.items[]`, each with `_id` and values keyed by field id.
- The values are the primary field and the `projectedFieldIds` (the display fields).
- When new records are allowed, the `createFieldIds` come too.
- Read the display fields' names and types once, with `GetForPublicForm`.

## Showing display values

Show each value by its type, never as an object.

| Type | The value | Show |
|---|---|---|
| An option | `{ id, label, color, isClosed }` | the label |
| Several options | an array of options | the labels |
| A person | `{ id, fullname, ... }` | the name only, **never the email** |
| Files | `[{ fileName }]` | the names |
| Links | `[{ _id, label }]` | the labels |
| Yes/No | `true` or `false` | yes or no |
| Dates | ISO text | a date |

## The status field

- `statusFieldId` comes only when it is also a display field.
- `listType` 1 (Task): show the status first.
- `listType` 1 and 2 (Process): grey out records whose status option has `isClosed`.
- Greyed records can still be picked.

## Cascades

`field.cascadedFromFieldId` names the source link field. Example: City after Country.

1. Call `GetListForPublicForm` for the child's list.
   - Find its LinkList field whose `linkedListId` is the source's list.
   - If `result.fields` has no such field, use a plain picker. It happens when the source field is not on the form.
2. Filter by the source.
   - While the source holds picked records, add `{ "fieldId": <that field>, "operator": 1, "value": ["<picked source id>"] }`.
   - While the source is empty, offer every record.
   - While the source holds only new rows, offer none.
3. Clear the child when the source loses a record, or goes from empty to filled.
   - The send refuses a child that does not belong to the picked source.

## `allowSelectLinkedRecords: false`

- Only the defaults may be chosen.
- The defaults are the state's and the list's, as `["<id>"]` or `[{ "_id", "label" }]`.
- The picker offers only them.
- The picker answers "This link is not valid." when there are none.
  - These are the same words as a bad link. Here they only mean that nothing may be chosen.
- The web hides picking only when new records are allowed.

## Limits

- Only one record when `allowMultiple` is false.
- At most 1,000 links per field.

## New records (`allowCreateLinkedRecords`)

**Columns.**

- The columns are `createFieldIds`, in order.
- The server puts the primary field first and adds the linked list's required fields.
- Columns that cannot be filled:
  - Read-only fields: show them read only, with values from `fields-and-values.md`.
  - AutoNumber, Count and ProgressBar: not shown.
  - The back link.
  - People fields on external forms: not shown.
- If a required column cannot be filled, offer no new rows.

**Rows.**

- Each row starts with its fields' own defaults.
- The required cells are the primary field and the linked list's required fields.
- The cells take the same values as `fields-and-values.md`, files included.

**Sending.**

- Add the rows to the field's array, after the picked records.
- Each row is:

```
{ "_isNew": true, "_tempId": "tmp_<uuid>", "data": { "<column id>": value } }
```

- Make the uuid as in `sending-errors.md`.
- At most 50 rows per field (error `TooManyRows`).
- A single link takes one row, and only when nothing is picked.
- Picked records or new rows both fill a required link field.

**Inside a row.**

- Pickers: `linkedListFieldId` is the column's field id. Cascades work the same way.
- Formulas: `fields-and-values.md`.
