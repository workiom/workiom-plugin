# The form, and the page's design and texts

Read when you style the page, write its texts, or check its states: what `GetByToken` holds, closed and expired forms, sections, messages, images, every state's screen, language, brand, embedding.

## The form (`GetByToken`)

### What `result` holds

- `id`, `listId`, `name`, `description`, `formSections[]`, `fieldStates[]`.
- `submissionMessage`, `endMessage`, `isDisabled`, `isTenantSubscribed`, `interfaceId`, `token`, `shortToken`.
- The design fields: `color`, `backgroundColor`, `backgroundImage`, `companyLogo`.
- `expirationTime`, `areLinkVariablesEnabled` and `version` come too. The web form does not use them.

### Closed, expired, not valid

| Case | What the page shows |
|---|---|
| `isDisabled: true` | Only "This form is no longer accepting submissions." The call itself succeeds. |
| `?e=` earlier than the visitor's today | The same text, plus "This form has expired." |
| A link that fails | The "Not available" screen (`form-and-design.md`). |

- An expired form is turned off on its first use after the end date. It stays off.
- A link that fails: the call answers "This link is not valid."
  - That comes when the link is wrong or reset.
  - It also comes when the link's form, list or app was deleted or put in the trash.

### Sections

- Draw `formSections` in order.
- Draw each section's `fieldStates` in array order.
- The top-level `fieldStates` holds the same fields again. Use it only to look a field up by id.
- Hide a section with no visible field.
- An older form without sections comes back as one section with an empty title.

### Texts

- A section has `title`, `description` (Markdown), `image` (a file id) and `imageCaption` (plain text).
- The form's `description` is Markdown too.
- Show Markdown as plain text or sanitized HTML.
- Never show Markdown as raw HTML: the page allows inline scripts.

### Messages

Both are Markdown, like the descriptions.

- `endMessage` shows under the Send button while the visitor fills the form.
- After a send, `submissionMessage` replaces the form.
- With no `submissionMessage`, show a short "Submitted".
- The web form has no redirect and no "send another".

### Images

- The images are `backgroundImage`, `companyLogo` and the section images.
- Load each with `DownloadForPublicForm` and its file id (`page-and-calls.md`).
- Hide an image that fails to load.
  - A copied form shares its source's images. Deleting either form deletes them.

### Design fields

- `color` is the form's accent colour.
- `backgroundImage` and `backgroundColor` make the cover.
- Where to show the cover and logo: `form-and-design.md`.

### Footer

- Do not show the web's "Create your own form" footer.

## Designing the page, and its texts

The look is free. These rules are not.

### Every state has a screen

| State | When |
|---|---|
| Loading | While `GetByToken` runs. |
| Closed | `isDisabled`, `?e=` in the past, or `FormIsDisabled`. |
| Not available | The load failed. |
| Filling | The form is open. |
| Sending | The send is in flight. The Send button is disabled. |
| Sent | After a send. Show `submissionMessage`. |
| Connection problem | No answer came. Offer "send again". |

### Errors

- Show a field's error under the field, with `role="alert"`.
- Show a form-level error above the Send button.
- Move the focus to the first error.

### Layout

- One column on phones.
- Readable from 320 px wide.
- Labels above the inputs.
- Mark required fields with `*`.
- Touch targets of at least 44 px.

### Language

- The language: `page-and-calls.md` (`lang`, else the browser's or the member's).
- Arabic sets `dir="rtl"`.
- Phone, email and website inputs stay left to right.
- Server messages arrive translated.
- The form's own texts come as typed.
- The page carries its own texts in all three languages.

### The page's texts

For example:

| Text | en | ar | tr |
|---|---|---|---|
| Send | Send | إرسال | Gönder |
| Sending | Sending… | جارٍ الإرسال… | Gönderiliyor… |
| Sent | Submitted. Thank you! | تم الإرسال. شكرًا لك! | Gönderildi. Teşekkürler! |
| Closed | This form is no longer accepting submissions. | لم يعد هذا النموذج يقبل الإجابات. | Bu form artık yanıt kabul etmiyor. |
| Expired | This form has expired. | انتهت صلاحية هذا النموذج. | Bu formun süresi doldu. |
| Not available | This form is not available right now. | هذا النموذج غير متاح حاليًا. | Bu form şu anda kullanılamıyor. |
| Required | Required. | مطلوب. | Zorunlu. |
| None | None | لا شيء | Hiçbiri |
| Connection | Connection problem. Your answers are kept: send again. | مشكلة في الاتصال. إجاباتك محفوظة: أرسل مرة أخرى. | Bağlantı sorunu. Yanıtlarınız saklandı: yeniden gönderin. |
| Sign in again | Your sign-in ended. Sign in again in another tab, then send. | انتهت جلستك. سجّل الدخول مرة أخرى في علامة تبويب أخرى، ثم أرسل. | Oturumunuz sona erdi. Başka bir sekmede yeniden giriş yapın, sonra gönderin. |
| Form changed | This form changed: reload the page. | تغيّر هذا النموذج: أعد تحميل الصفحة. | Bu form değişti: sayfayı yeniden yükleyin. |

### Defaults you choose

Ask at most three questions about the look (SKILL.md, step 2): the style, the brand, and link or embed. Decide the
rest yourself and list it in one line with the preview:

| What | Default |
|---|---|
| Style | Classic (all fields on one page), unless the user picks conversational. |
| Theme | Light, fixed: `<html data-theme="light">`. Never switch on the visitor's device. `dark` only when the user asks; `auto` (follow the device) only when the user asks. |
| Accent, cover, logo | The form's own `color`, cover and logo, unless the brand answer gives others. |
| Fields | Each drawn by its type. |
| Texts | The Send button's and the success texts, written by you in `en`, `ar` and `tr`. |
| Extras | A progress bar and a review step only in the conversational style. |
| "Pick a theme for this form" | Light, an accent that suits the form's purpose, and the form's own cover and logo. |

### Brand

- Use the form's `color` as the accent, unless the user asked for their own colour.
- Then the user's colour wins.
- A brand from a website or a logo: take the accent from it, and say which colour you took.
- Show the cover and logo only on external pages that are not embedded.
- Bundle the fonts.

### Embedded (`embedded=true`)

- No cover.
- No outer padding.
- The embed code is a fixed 720×920 frame that nothing resizes. Keep the top short.

### Accessibility

- Label every input (`<label for>`, or `aria-labelledby` on the question's heading when one question fills the screen).
- Keep the keyboard order the same as the form's order.
- Keep the focus visible.

### Never show

- The saved record.
- People's emails.
- Ids.
- The web's "Create your own form" footer.
