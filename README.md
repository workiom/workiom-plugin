# Workiom Vibe Apps

*Installed as `workiom-plugin`.*

Describe the internal page you need — a tracker, a dashboard, a small tool —
and get a working app inside your Workiom workspace, reading and writing your
real lists. Or give one of your Workiom forms a page of its own design, for the
guests or members who fill it in.

This plugin bundles three things that work together:

- the **`workiom-vibe-apps` skill**, which discovers your live schema, asks what
  the app should do, generates it, validates it, and publishes it
- the **`workiom-vibe-forms` skill**, which builds a custom page for one
  Workiom form, tries it on a test form, and puts it on the real form
- the **Workiom connector**, which is how both read your workspace and publish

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
- **Create, change and delete forms**, including their fields, settings and
  images; deleting a form removes its images and its page for good
- **Upload files** and attach them to records, or use them as form images
- **Send comments and replies** on records; mentioning someone notifies them
- **Create, publish, update, disable, enable and delete interfaces** (vibe
  apps and form pages); publishing makes a page live for the people who can
  open it, and deleting one removes it and all its versions for good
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

## Vibe form pages

Ask for a page for one of your forms:

> "Make our Contact form match our brand."

The page replaces the form's screen and nothing else: the form keeps its list,
fields, settings and rights, and the page sends answers exactly as the normal
form does. It uses only the access the form's link gives — nothing more.

- **External forms** are for guests: anyone with the link can fill them in,
  and the records are created by "Anonymous".
- **Internal forms** are for members: only signed-in members who may use the
  form can open it, and the records are created by the member who sends it.

The assistant asks at most three questions about the look: classic (all
fields on one page) or conversational (one question per screen), your brand or
a theme it picks, and a shared link or an embed. It shows you a preview of the
real page in the chat (where the chat can show one), in a fixed light theme
unless you ask for dark, and you change what you like from there.

One page serves both, so a form can switch between internal and external at
any time. An internal form opened inside Workiom shows its page as part of the
app (no frame), in Workiom's light or dark; an external form shows the page on
its own at its link or in the embed code. The page is tried on a test form first, never on your real form, and
goes on the real form only after you say yes. You always share the form's own
link. Until the web app's form-link redirect ships, that link still shows the
normal form; the assistant tells you where to try the page meanwhile.

Later, ask to change the page, roll it back, disable or delete it, or change
the form's fields, settings or images.

## What it will not do

- Reach any origin other than Workiom's API — no CDNs, no external fonts or
  analytics (form pages load nothing from outside at all)
- Read, display, or log your session token
- Change your schema, roles, or permissions — a vibe app uses a list, it never
  reshapes one
- Publish an app or form page that fails validation
- Put a form page on your real form before it has been tried on a test form

## Limits

- Deleting a vibe app, a form page or a form is permanent; disable it instead
  when you may want it back
- Bundles stay within the usual caps: ≤200 files, ≤5 MiB per file, ≤25 MiB
  for the bundle as a whole, and ≤50 MB for the packed zip — single-page or
  multi-page, whichever the app needs. A form page is always a single page.
- Claude packs each bundle as a zip in its code sandbox and uploads it to
  Workiom's file storage before publishing. In Claude, code execution must be
  on and allowed to reach that storage host; if the upload is blocked, Claude
  names the domain to add under Settings → Capabilities → Code execution →
  Additional allowed domains.

## Trying something out

Ask for it to stay a draft. An app can be created without being published, so
it doesn't appear in the workspace until you've seen it and said go — useful
when you're still deciding what you want. A form page is never served as a
draft, so it is tried on a test form of its own instead.

## What's in the box

```
.claude-plugin/plugin.json      plugin manifest
.claude-plugin/icon.png         listing icon
.mcp.json                       the Workiom connector this plugin ships with
skills/workiom-vibe-apps/
├── SKILL.md                    the pipeline the assistant follows
├── references/                 one topic per file, read at the step that needs it
└── scripts/vibe-pack.py        bundle validator + packer (--form for form pages)
skills/workiom-vibe-forms/
├── SKILL.md                    the steps for a form page
├── references/                 the form's calls, values, design, rights and tools
├── assets/page-template/       classic page: the form kit (form-kit.js, minified), app.js calling
│                               its mount(), mount.js (how Workiom draws it in) and a plain style
├── assets/conversational-template/  one question per screen on the kit's headless API
└── scripts/form-preview.py     a one-file preview of a page with the form's real data, every call stubbed
src/form-kit.js                 the form kit's readable source; rebuild the minified copy
                                with the esbuild command in its header after a change
```

## Support

Issues and questions: <https://workiom.com>

## License

MIT — see [LICENSE](LICENSE).
