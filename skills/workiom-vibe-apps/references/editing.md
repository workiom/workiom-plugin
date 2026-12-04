# Editing, iterating and other interface operations

Read when the request changes an app that already exists, when the user asks for a change after a preview or a publish, and for rollback, rename, or reading a version.

## Editing an app you didn't build in this session

Don't regenerate an existing app from scratch to change one thing — that
silently discards every customisation you can't see. Pull the real source
first:

```
(Step 0 already listed them)            → find it there
get_interface_files(interfaceId)        → the live version's file list (paths, sizes, which are binary)
get_interface_files(interfaceId, path: [...])
                                        → those files' contents, as a files map
   edit the files                       → keep everything not being changed
add_interface_version(interfaceId, ...) → publish the edit
```

A call returns at most ~200 KB of content; anything listed in `omitted` needs
another call. Binary files come back (as base64) only when named in `path`.
`add_interface_version` must carry **every** file in the file list, unchanged and
binary ones included, so read them all before publishing.

Step 2's schema discovery still runs — the fetched source tells you what the
app does, never what the list currently contains.

If `get_interface_files` reports no stored bundle, the app predates bundle
archiving and its source cannot be recovered. Say so before rebuilding, and
confirm the user accepts losing whatever the original had.

## Iterating

Change requests return the **complete updated file(s)** — never a fragment or
diff. Preserve everything the user didn't ask to change. Then re-run Steps 5
to 7 in order — validate the edited files, refresh the preview artifact if one
is live and let the user confirm again, then publish. A version is a whole
bundle, not a patch, so an edited page means a new version carrying every file.

## Other operations, when asked

- `get_interface(interfaceId)` — the interface's `liveVersion`, plus (for owners) `latestVersion` and
  `versions` with `createdAt`/`createdBy`
- `get_interface_files(interfaceId, version?, path?)` — list a version's files, or read the
  named files' contents as a files map (≤ ~200 KB per call, binaries only when named),
  defaulting to the live one
- `publish_interface_version(interfaceId, version)` — **roll back** by publishing an
  older version number; the files are already stored, so this is instant and
  cannot leave the app broken
- `update_interface(interfaceId, ...)` — change the app's name, icon, colour or
  description. Partial: omitted fields keep their current value. This is
  listing metadata only; it cannot change the page's design, which takes a new
  version.
