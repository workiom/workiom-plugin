# Starting values, hidden fields and logic

Read when you set starting values, hidden fields or logic yourself (the headless API), or check the kit's.

These are the page's job.
The server fills no default and does not run logic.
A required field left out is refused, even when it has a default.

## The starting value

Take the first that exists:

1. The query's `?<field id>=`. Read it as JSON if it parses, otherwise as text.
2. The field state's `defaultValue`.
3. The list's `field.defaultValue`.

- Link values are URL-encoded. Read them with `URLSearchParams`. A raw `+` reads as a space.
- The web ignores `areLinkVariablesEnabled`. So does the page.

## How starting values are written

The query and the defaults are written the same way.

| Type | Written as |
|---|---|
| An option | Its id or its label. |
| Several options | JSON: `["Red","Blue"]`. |
| Links | JSON: `[{"_id":"…","label":"…"}]`, or ids `["…"]`. |
| A person | The id, or `-2`. |
| A date | A date word or an ISO date. |
| A checklist | JSON: `[{"label":"Call","check":false}]`. |
| A number | Digits. |
| Yes/No | `true` or `false`. |

- Option defaults can be labels (the builder saves labels) or ids. Match both.

## Default words

| Type | Word | Meaning |
|---|---|---|
| Date | `-1` | today |
| Date | `-2` | yesterday |
| Date | `-3` | 7 days ago |
| Date | `-4` | 30 days ago |
| Date | `-5` | start of the month |
| Date | `-6` | end of the month |
| Date | `-7` | tomorrow |
| Location | `-1` | the visitor's current place |
| User | `-2` | the member |

- Dates: the server understands more words.
- Location `-1` on an internal page: the page may ask the browser, and send the coordinates with the label "Current location".
- Location `-1` on an external page: the page cannot ask. Leave the field empty.

## Drop a starting value that does not fit

Drop it and leave the field empty, as the web does.

- An option that is not in `staticListValues`.
  - An option deleted later can stay as the form's default. Sending it refuses the whole send.
- A link given by id only (link variables, defaults).
  - Name it with the picker call (`linked-records.md`).
  - Drop the ids the call does not return.
- A person given by id.
  - Find them with `FindUsersWithToken`. An empty filter lists people; match the id.
  - Drop the id if they are not found.
- A phone, website or email that is not valid.
- A starting value of `0` or `false` counts as empty.
  - A visitor's own `0` is sent.
  - A Yes/No is always sent: `true`, or `false` when unticked or empty.

## Hidden fields

- A field with `isVisible: false` is not drawn.
- It is sent with its starting value.

## Required on the form only

- That is the state's `isRequired`, while the list field is not required.
- The server does not check it. The page must.

## Logic

`logic` is JSON text:

```
{ active, showFields: [{ fields: [ids], filter: { id, operator, value } }] }
```

The field that holds the `logic` is the driver.
Each entry of `showFields` names the fields it shows.

**When there are rules**

- With `active: false` there are no rules.
- Only StaticSelect, Status and Boolean fields drive logic.

**When an entry matches**

An entry matches when the driver's value equals `filter.value`.

- An option matches by its id. A label never matches. A deleted option never matches.
- An empty value (`null` or `""`) matches while nothing is chosen.
- A Boolean matches `"true"` or `"false"`. Unticked is `"false"`.
- `filter.operator` and `filter.id` are not used.

**Running a driver**

- Running a driver hides all the fields its entries name.
- Then it shows the fields of its matching entries.
- A field named by two drivers follows the driver run last.
  - At load, the drivers run in form order.
  - After that, the last run is the driver the visitor changed.

**Chains**

- Hiding a driver hides the fields it shows, down the chain.
- Showing it again shows its matching fields again.

**Hidden drivers**

- A driver the form hides (`isVisible: false`) still drives logic.
- It drives with its starting value: a default or a link variable.
- Only logic hiding it turns it off.

**Limits of logic**

- Logic never shows a field whose state has `isVisible: false`.
- A list-required field (`field.isRequired`) with no default is never hidden by logic. Leave it out of every rule.
- A field required only on the form can be hidden. It is not required while it is hidden.
- A field hidden by logic is sent with the form's default: the state's, else the list's.
  - It is not sent with a link variable, and not with what was typed into it.
- Ignore ids in `fields` that are not on the form. Copies of a form can keep the source form's ids.

**The conditional-forms feature**

- The web ignores logic when the workspace's conditional-forms feature is off.
- A page cannot tell. So the page applies the logic.
- Open item: the web form and the page differ here until this is decided.
