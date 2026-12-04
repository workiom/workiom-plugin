# Code quality, visual design and display patterns

Read at Step 3 (questions 6 and 8) and Step 4 for every app.

## Code quality

- `textContent` for every user-supplied or API-returned string. **Never
  `innerHTML` with interpolated data.** Mixed formatting → `createElement`.
- Submit buttons disabled while in flight, re-enabled in `finally`.
- Required fields follow "Required fields — marked and enforced" in `required-and-defaults.md`;
  errors in a visible page element, never `alert()`.
- Loading, empty, and error states for everything asynchronous.
- Semantic elements, labelled inputs, adequate contrast; usable at 360 px.
- Arabic/bilingual requests: `dir="rtl"` handling done properly, not bolted on.

## Visual design — the bar is "beautiful," not merely "clean"

Default to polished, professional design work, not the bare-bones
utilitarian look. Internal tools don't have to look like internal tools.
Within the platform's constraints (system font stacks only; no external
fonts/CDNs/images — everything inline or hand-rolled), still invest in:

- **A considered palette**, not one flat accent colour — a primary, a
  couple of supporting neutrals, and semantic colours for status/severity
  (success/warning/danger) that read clearly against the background, with
  contrast actually checked, not assumed.
- **Typographic hierarchy** — distinct weights/sizes for headings, labels,
  body text, and meta text; comfortable line-length and line-height.
- **Depth and rhythm** — a consistent spacing scale, subtle shadows or
  borders for elevation (cards, panels), rounded corners used deliberately.
- **Motion where it earns its keep** — CSS transitions on hover/focus/state
  changes, a loading spinner or skeleton instead of a bare "Loading…"
  string. No animation libraries; hand-rolled CSS only.
- **Every state designed, not just the happy path** — empty, loading, and
  error states get the same visual care as the populated view.

If the app shows charts, KPI tiles, or other data visualisation and the
`dataviz` skill is available in this session, load it for palette and layout
guidance before building them.

## Theme the design to the app's subject

Infer a visual theme from what the app is actually about — the app/list
name and purpose from Step 1, not a generic look bolted on afterward. A
cinema-tracking app can lean into a theatrical palette and film-reel motifs
(inline SVG, never stock imagery); a plant-care tracker can lean botanical;
an expense tracker can stay crisp and financial. Propose the theme as part
of Step 3 question 8 and go with it unless the user asks for something
plainer or names their own direction — state the assumption in one line
rather than asking permission for an obvious, low-risk aesthetic choice.

## Choose the display pattern the data actually fits — not always a table

A table is one option, not the default. For any list/browse view, pick
based on what the fields actually are:

- **Kanban board**, grouped by a `Status`/`StaticSelect` field with a
  handful of options — workflow-style tracking (tickets, orders, requests).
- **Calendar view**, keyed off a central `Date`/`DateTime` field —
  scheduling, bookings, events.
- **Card/gallery grid** — records with a strong visual identity (a title,
  an image-like field, a short description) where scanning cards beats
  scanning rows.
- **Table** — genuinely tabular data: many comparable fields per record,
  where sorting/scanning across columns matters more than any single
  record's visual identity.
- **Simple list** — few fields, lightweight browsing.

Recommend one based on the schema and confirm it as part of Step 3 question
6, rather than defaulting to a table because it's the easiest to generate.
