# File attachments

Read at Step 4 when the app uploads, shows or downloads files. Needs `workiomHeaders()`, `redirectToLogin()` and `apiBase()` from `auth-and-api.md`.

**File attachments.** Upload with a plain multipart POST to `File/Upload`. Same origin, so no CSP issue — but note this endpoint (and the download/thumbnail endpoints below) do **not** carry the `/api/services/app` prefix every other call in this doc uses; they're a separate plain controller, not the ABP dynamic proxy. Calling `/api/services/app/File/Upload` 302-redirects to a 404 instead of failing cleanly, and is the most common way this silently breaks.

```js
async function uploadFile(file) {
  const headers = workiomHeaders();
  if (!headers) { redirectToLogin(); return null; }
  delete headers["Content-Type"];          // let the browser set the multipart boundary

  const body = new FormData();
  body.append("files", file);

  const res = await fetch(`${await apiBase()}/File/Upload`, {   // NOT /api/services/app/File/Upload
    method: "POST", headers, body
  });
  const json = await res.json().catch(() => null);
  if (res.status === 401 || json?.unAuthorizedRequest) { redirectToLogin(); return null; }
  if (!json?.success) throw new Error(json?.error?.message || "Upload failed");

  return json.result[0];   // { fileName, fileType, fileToken, hasThumbnail, fileUrl, thumbnailUrl } — NOT the write shape, see below
}
```

**The upload response is not the write shape.** `Data/Create`/`Data/UpdatePartial` need an explicit transform for a File field — confirmed via DevTools against the real frontend's own write payload. Four fields (`AnonymousForm`, `ExpiryDate`, `IsPermanent`, `UserId`) exist only in the write shape and are never present in the upload response:

```js
function toFileFieldValue(uploaded, originalFile, userId) {
  return {
    _id: uploaded.fileToken,
    AnonymousForm: false,
    ContentType: uploaded.fileType,
    ExpiryDate: null,
    FileName: uploaded.fileName,
    FileToken: uploaded.fileToken,
    FileUrl: uploaded.fileUrl,
    HasThumbnail: !!uploaded.hasThumbnail,
    IsPermanent: true,
    Size: originalFile.size,   // not returned by the API — carry from the original browser File object
    ThumbnailUrl: uploaded.thumbnailUrl,
    UserId: userId              // see below — never comes from the upload response
  };
}
```

Fetch `userId` once per session (not per upload) via `GET /api/services/app/Session/GetCurrentLoginInformations` — this one *does* use the normal `/api/services/app` prefix — read `result.user.id`, and cache it. Send an array of `toFileFieldValue(...)` results as the File field's value in `Data/Create`/`Data/UpdatePartial`, the same way any other field value is sent. Do not build the presigned permit → PUT → confirm flow — it's a separate, cross-origin path meant for the main app, not vibe pages.

**Reading a File field back is a different, PascalCase shape — do not reuse the write shape.** A record read from `Data/All` returns each attachment as:

```json
{
  "_id": "...",
  "FileToken": "...",
  "FileName": "...",
  "ContentType": "...",
  "Size": 12345,
  "HasThumbnail": true,
  "IsImage": false,
  "FileUrl": "...",
  "ThumbnailUrl": "..."
}
```

Always an array, even for one file. **Never point an `<img src>` or `<a href>` directly at the API host** — the CSP's `img-src` stays at the default `'none'` (only `connect-src` allows Workiom's API hosts, so a direct `<img>` is silently blocked before it hits the network, zero bytes transferred), and a plain link-click download can't be relied on to carry the session cookie across the navigation. `FileUrl`/`ThumbnailUrl` on the object above are always minted `inline` and are not download links either way.

**Use `_id`, not `FileToken`, for every download/thumbnail call — this is the single most common way file read-back breaks.** `DownloadFile`, `DownloadThumbnail`, and `GeneratePublicDownloadUrl` all resolve the file server-side via a lookup keyed on the file's Mongo document id — despite parameter names like `id`/`fileToken` suggesting otherwise. `_id` and `FileToken` are **different values** once a file has gone through a record write (only `FileToken` survives from the original `Upload` response into the write payload; `_id` is assigned server-side when the record's File field value is persisted). Passing `FileToken` gets back a clean, misleading `"File not found!"` — not a network or auth error, so it's easy to mistake for something else being wrong.

For a **thumbnail or inline preview**, fetch the bytes with the same `workiomHeaders()`-authenticated `fetch()` used for every other call and convert the response to a blob:

```js
async function fetchFileBlob(file, { thumbnail = false } = {}) {
  const headers = workiomHeaders();
  if (!headers) { redirectToLogin(); return null; }
  delete headers["Content-Type"];

  const id = file._id || file.FileToken;   // _id first — see above
  const action = thumbnail ? "DownloadThumbnail" : "DownloadFile";
  const res = await fetch(`${await apiBase()}/File/${action}?id=${encodeURIComponent(id)}&preview=false`, { headers });   // no /api/services/app prefix
  if (res.status === 401) { redirectToLogin(); return null; }
  if (!res.ok) throw new Error(`${action} failed (${res.status})`);

  return URL.createObjectURL(await res.blob());
}
```

Use the resulting blob URL as `img.src` for a thumbnail, or as the `href` of a throwaway `<a download>` `.click()`ed programmatically.

For a **real forced download** (a "Save As" prompt rather than inline display), `DownloadFile`'s disposition isn't controllable — use `GeneratePublicDownloadUrl?forceDownload=true` instead. Unlike `Upload`/`DownloadFile`, this one *does* carry the `/api/services/app` prefix, and its response is the normal `{success, result: {url, expiryDate}}` envelope, not a bare object. The URL it returns is a presigned link to a different origin (S3), so **don't `fetch()` it** — that hits the same `connect-src` wall as a direct `<img>`. Navigate to it instead — a plain `<a>` click, not `window.open()`. Because the S3 response carries `Content-Disposition: attachment`, the browser downloads the file without ever leaving the current page, so there's no tab to manage and no pop-up-blocker risk either:

```js
async function downloadFile(file, fileName) {
  const id = file._id || file.FileToken;
  const headers = workiomHeaders();
  if (!headers) { redirectToLogin(); return; }

  const res = await fetch(`${await apiBase()}/api/services/app/File/GeneratePublicDownloadUrl/${encodeURIComponent(id)}?forceDownload=true`, { headers });
  if (res.status === 401) { redirectToLogin(); return; }
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.success === false) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  const url = data?.result?.url;
  if (!url) throw new Error("Response had no result.url");

  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
```
