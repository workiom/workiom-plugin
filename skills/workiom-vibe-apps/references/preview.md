# Step 6: preview

Read at Step 6, when the session has the Artifact tool.

Show the user the app in the chat before it goes to Workiom, if this session
has the Artifact tool. If it doesn't, say so in one line and skip straight to
Step 7.

Preview the bundle Step 5 already validated. Previewing first would spend the
user's approval on files that can still be rejected, and any fix would mean
re-previewing and asking again.

**This is a preview, not the live page.** An Artifact cannot reach the real
Workiom API — its CSP blocks requests to any external host — and cannot read
the real session: the `Abp.AuthToken`/`Abp.TenantId` cookies are scoped to
the tenant's `workiom.com` origin, not claude.ai's. So the preview runs the
same markup and logic against **synthetic sample data** instead of the real
API — never the user's real tenant data.

1. **Build a preview bundle, not the real one.** Concatenate the actual
   generated HTML/CSS/JS from Step 4 into one self-contained file — same
   markup, same logic, just packaged to satisfy the Artifact tool's
   no-external-resources/inline-everything requirement. Load the
   `artifact-design` skill first (the Artifact tool's own precondition) and
   pick a favicon.

   **Multi-page apps need handling here.** An artifact is a single document,
   so a relative `<a href="page.html">` has nothing to navigate to — left
   alone, the preview dies on the first nav click. Either:

   - inline each page as a hidden container and intercept clicks on relative
     `.html` links to swap which one is visible, keeping the same nav markup
     the real app uses; or
   - preview the entry page only, and say plainly which pages aren't covered.

   Take the first option when the pages share a layout; take the second when
   faking navigation would misrepresent how the real app behaves. Never show
   a multi-page preview without saying which of the two you did.
2. **Stub the network.** Replace calls to the endpoints in "Calling the API"
   (`auth-and-api.md`) with a small fetch-intercepting shim. **Stub `apiBase()` too** — it
   is a real request to `api.workiom.com`, which the Artifact's CSP blocks, so
   an unstubbed one leaves every `await apiBase()` pending forever and the
   preview renders empty with no error. Have it resolve to any placeholder
   string; nothing in the preview dereferences it. Generate sample records
   shaped by `<app_schema>` — cycle through each `StaticSelect`/`Status`
   field's real discovered option labels, plausible dummy values for other
   types — enough rows to populate list/browse views. Simulate
   create/update/delete in memory so the preview is genuinely interactive
   (submitting a form appears to succeed, a new row shows up) without
   touching Workiom.
3. **Label it unmistakably.** A small fixed banner — "Preview — sample data,
   not connected to Workiom" — so it's never mistaken for the live page or
   real tenant data.
4. Publish it with the Artifact tool so it renders in the chat's side panel,
   then **explicitly ask**: "Here's a preview — anything you'd like changed
   before I publish it to Workiom?" Don't just show it and wait silently.
5. **Do not proceed to Step 7 without an explicit go-ahead.** A change
   request means: apply it to the **real Step 4 files**, re-run Step 5 on
   them, rebuild the preview, republish the same artifact path (it redeploys
   in place), and ask again. Only an explicit "looks good" / "publish it" /
   equivalent moves on to Step 7 — silence or an ambiguous reply is not
   consent.
6. **Never publish the preview build.** The mock-fetch shim, the inlined
   single-file packaging, and any faked navigation are disposable scaffolding
   for this step only. Step 7 publishes the original, unshimmed, multi-file
   bundle validated in Step 5.
