# Workiom Vibe Apps

*Installed as `workiom-plugin`.*

Describe the internal page you need — a form, a tracker, a small tool — and get
a working app inside your Workiom workspace, reading and writing your real
lists.

This plugin bundles two things that only work together:

- the **`workiom-vibe-apps` skill**, which discovers your live schema, asks what
  the app should do, generates it, validates it, and publishes it
- the **Workiom connector**, which is how it reads your lists and publishes

## Install

Install `workiom-plugin` from the Claude community plugin directory. For how
to add a plugin to Claude Code, follow Claude's own guide:
<https://code.claude.com/docs/en/plugins/install>.

Installing the plugin brings both parts. Sign in to the Workiom connector with
your Workiom account the first time you use it.

Vibe apps are a private beta. If the assistant tells you the feature isn't
active for your workspace, contact support to have it switched on.

## What the Workiom connector can do

The connector acts as the Workiom user who signed in to it, with exactly that
user's permissions. Besides reading apps, lists, records, members, permissions
and notifications, its tools can **change and remove data**:

- **Create, change and delete records** in your lists, one at a time or in bulk
- **Upload files** and attach them to records
- **Send comments and replies** on records; mentioning someone notifies them
- **Create, publish, update, disable, enable and delete interfaces** (vibe
  apps); publishing makes a page live for the people who can open it, and
  deleting one removes it and all its versions for good
- **Mark your own notifications** as read, and archive or unarchive them

It **cannot** take or make payments, and it **cannot** change access: it reads
roles and permissions but never grants, removes or edits them. The delete
tools tell the assistant to confirm with you first.

## Use

Just ask:

> "I need a page where support can log issues into our Bugs list."

It reads the list's real fields, checks what you want the app to do and how it
should look, builds it, and publishes it. You get a URL:

```
{tenant}.workiom.com/interface/{appId}/
```

Anyone logged into that workspace can open it. The app acts as whoever is
viewing it — it has no credentials of its own and no access beyond theirs. If
a session expires, the viewer is sent to sign in and returned to the page.

Changes work the same way: *"add a priority dropdown"* fetches the app's real
source, edits it, and publishes a new version. Ask to go back and it
republishes the previous one.

## What it will not do

- Reach any origin other than Workiom's API — no CDNs, no external fonts or
  analytics
- Read, display, or log your session token
- Change your schema, roles, or permissions — a vibe app uses a list, it never
  reshapes one
- Publish an app that fails validation

## Limits

- Deleting a vibe app is permanent; disable it instead when you may want it back
- File-upload fields aren't supported inside an app; attach files in the main
  Workiom UI
- Bundles stay within the usual caps: ≤200 files, ≤5 MiB per file, and ≤4 MiB
  for the bundle as a whole — single-page or multi-page, whichever the app
  needs

## Trying something out

Ask for it to stay a draft. An app can be created without being published, so
it doesn't appear in the workspace until you've seen it and said go — useful
when you're still deciding what you want.

## What's in the box

```
.claude-plugin/plugin.json      plugin manifest
.claude-plugin/icon.png         listing icon
.mcp.json                       the Workiom connector this plugin ships with
skills/workiom-vibe-apps/
├── SKILL.md                    the pipeline the assistant follows
└── scripts/vibe-pack.py        bundle validator + packer
```

## Support

Issues and questions: <https://workiom.com>

## License

MIT — see [LICENSE](LICENSE).
