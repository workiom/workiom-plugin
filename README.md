# Workiom Vibe Apps

*Installed as `workiom-plugin`.*

Describe the internal page you need — a form, a tracker, a small tool, or a
view your lists don't have yet — and get it working inside your Workiom
workspace, reading and writing your real lists.

It builds two kinds of interface:

- a **vibe app**, a page of its own that people open from Home, All apps or
  the rail
- a **vibe view**, shown inside a list as one of its views; a **custom view**
  is a vibe view plus the list view that shows it, and the plugin creates
  both

Either one looks like the rest of Workiom (the Workiom 5.0 design system) and
follows its light and dark themes.

This plugin bundles two things that only work together:

- the **`workiom-vibe-apps` skill**, which discovers your live schema, asks what
  the interface should do, generates it, validates it, and publishes it
- the **Workiom connector**, which is how it reads your lists, publishes, and
  adds custom views to a list

Everything goes through the connector; nothing else needs installing or
signing in to.

## Install

From Workiom's marketplace:

```
/plugin marketplace add workiom/workiom-claude-plugins
/plugin install workiom-vibe-apps@workiom
```

A listing in the Claude community directory is pending review. Once it lands,
`/plugin install workiom-plugin@claude-community` works without adding a
marketplace first.

Installing the plugin brings both parts. Sign in to the Workiom connector with
your Workiom account the first time you use it.

Vibe apps are a private beta. If the assistant tells you the feature isn't
active for your workspace, contact support to have it switched on.

## Use

Just ask:

> "I need a page where support can log issues into our Bugs list."

> "Add a custom view on the Invoices list that shows a cash forecast."

It reads the list's real fields, checks what you want the interface to do and
how it should be laid out, builds it, and publishes it. A vibe app gets a URL:

```
{tenant}.workiom.com/interface/{appId}/
```

A custom view appears in the list's views bar under the name you gave it, for
everyone in the workspace, only you, or the teams you pick.

Anyone logged into that workspace can open it. The app acts as whoever is
viewing it — it has no credentials of its own and no access beyond theirs. If
a session expires, the viewer is sent to sign in and returned to the page.

Changes work the same way: *"add a priority dropdown"* fetches the
interface's real source, edits it, and publishes a new version. Ask to go back
and it republishes the previous one. Changing what a custom view shows is a
new version of its vibe view; the list view itself stays as it is.

## What it will not do

- Reach any origin other than Workiom's API — no CDNs, no external fonts or
  analytics
- Read, display, or log your session token
- Change your schema, roles, or permissions — an interface uses a list, it
  never reshapes one
- Change or remove a list's existing views — it only adds the one custom view
  you asked for
- Publish an interface that fails validation

## Limits

- Whether an interface is a vibe app or a vibe view is fixed when it is
  created and can't be changed later
- Renaming a custom view, or changing who sees it, is done in Workiom itself
- File-upload fields aren't supported inside an app; attach files in the main
  Workiom UI
- Bundles stay within the usual caps: ≤200 files, ≤5 MiB per file, and ≤4 MiB
  for the bundle as a whole — single-page or multi-page, whichever a vibe app
  needs; a vibe view is always one page

## Trying something out

Ask for it to stay a draft. An interface can be created without being
published, so it doesn't appear in the workspace until you've seen it and said
go — useful when you're still deciding what you want.

## What's in the box

```
.claude-plugin/plugin.json      plugin manifest
.mcp.json                       the Workiom connector this plugin ships with
skills/workiom-vibe-apps/
├── SKILL.md                    the pipeline the assistant follows
└── scripts/vibe-pack.py        bundle validator + packer
```

## Support

Issues and questions: <https://workiom.com>

## License

MIT — see [LICENSE](LICENSE).
