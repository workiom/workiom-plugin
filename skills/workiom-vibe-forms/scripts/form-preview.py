#!/usr/bin/env python3
"""
form-preview — build a one-file HTML preview of a vibe form page, for an HTML artifact.

Usage:
    form-preview.py <page dir> --form form.json --list list.json --out preview.html [--private] [--lang ar] [--embedded]

<page dir> is the page's working folder (a copy of a template). form.json is get_form's answer; list.json is
get_list_info's answer for the form's list (its fields, as a list or under "fields").

It maps get_form's answer to GetByToken's shape, inlines style.css and every local script of index.html, and puts
a stub before the first script: the two globals, and a fetch that answers GetByToken with the mapped form, answers
lookups with no records, and answers a send with a success without sending anything. The preview never calls
Workiom. Form images do not load in it (they are hidden, as on a page whose image fails).

The preview is not the bundle: never pack or publish it. The script reads the kit itself, so nobody needs to read
form-kit.js; do not read the output either, only show it.
"""

import argparse, json, os, re, sys

TYPES = {
    "text": 0, "number": 1, "dateTime": 2, "boolean": 3, "staticSelect": 4, "linkList": 5, "user": 6,
    "website": 7, "email": 8, "file": 9, "phoneNumber": 11, "count": 12, "currency": 13, "autoNumber": 14,
    "checkList": 15, "status": 16, "multiStaticSelect": 17, "multiUser": 18, "progressBar": 19, "location": 20,
    "dependency": 21, "signature": 22,
}
LIST_TYPES = {"data": 0, "task": 1, "process": 2}


def list_field(f):
    """get_list_info's field in the shape of GetByToken's `field`."""
    t = f.get("type")
    out = {
        "id": f.get("id"), "name": f.get("name"),
        "dataType": TYPES.get(t, t if isinstance(t, int) else -1),
        "isRequired": bool(f.get("isRequired")), "isPrimary": bool(f.get("isPrimaryRecordName")),
        "isComputed": bool(f.get("isComputed")), "isLookup": bool(f.get("isLookup")), "isRollup": bool(f.get("isRollup")),
        "isSystemField": bool(f.get("isSystemField")), "allowMultiple": f.get("allowMultiple"),
        "format": f.get("format"), "defaultCountryCode": f.get("defaultCountryCode"),
        "staticListValues": f.get("staticListValues") or [],
    }
    dv = f.get("defaultValue")
    if isinstance(dv, str) and "Dynamic Macro" in dv:  # get_list_info's hint text for "-2"
        dv = "-2"
    if dv is not None:
        out["defaultValue"] = dv
    dates = f.get("dateSettings") or {}
    if out["dataType"] == 2:
        out["dateType"] = 1 if dates.get("includeTime") else 0
    link = f.get("linkConfig") or {}
    if link.get("targetListId"):
        out["linkedListId"] = link["targetListId"]
    return out


def field_state(x, fields):
    st = {k: x.get(k) for k in ("fieldId", "name", "defaultValue", "defaultCountryCode", "placeholder", "description",
                                 "logic", "format", "linkedViewId", "allowSelectLinkedRecords", "allowCreateLinkedRecords",
                                 "createFieldIds") if x.get(k) is not None}
    st["isVisible"] = x.get("visible", True) is not False
    st["isRequired"] = bool(x.get("required"))
    if x.get("displayFieldIds") or x.get("statusFieldId") or x.get("listType"):
        st["formFieldListInfo"] = {"projectedFieldIds": x.get("displayFieldIds") or [], "statusFieldId": x.get("statusFieldId"),
                                   "listType": LIST_TYPES.get(x.get("listType"), 0)}
    f = fields.get(str(x.get("fieldId")))
    if f is None:
        return None  # not a field of the list: GetByToken would leave it out
    st["field"] = f
    return st


def by_token(form, list_info):
    raw = list_info.get("fields", list_info) if isinstance(list_info, dict) else list_info
    fields = {str(f.get("id")): list_field(f) for f in raw or []}
    sections = []
    for s in form.get("sections") or []:
        states = [st for st in (field_state(x, fields) for x in s.get("fields") or []) if st]
        sections.append({"title": s.get("title") or "", "description": s.get("description") or "", "image": s.get("image"),
                         "imageCaption": s.get("imageCaption") or "", "fieldStates": states})
    out = {k: form.get(k) for k in ("id", "listId", "name", "description", "submissionMessage", "endMessage", "color",
                                    "backgroundColor", "backgroundImage", "companyLogo", "expirationTime")}
    out.update({"isDisabled": bool(form.get("disabled")), "areLinkVariablesEnabled": bool(form.get("linkVariables")),
                "formSections": sections, "fieldStates": [st for s in sections for st in s["fieldStates"]]})
    return out


STUB = """<script>
/* Preview stub: no call leaves this page, and nothing is sent. */
(function () {
  var FORM = %(form)s;
  try { history.replaceState(null, '', location.pathname + %(query)s); } catch (e) { /* the viewer keeps its own address */ }
  window.__WORKIOM_API_BASE__ = 'https://preview.invalid';
  window.__WORKIOM_FORM__ = Object.freeze({ token: 'preview', isPrivate: %(private)s });
  function answer(result) { return Promise.resolve(new Response(JSON.stringify({ success: true, result: result }), { status: 200, headers: { 'Content-Type': 'application/json' } })); }
  window.fetch = function (url) {
    var u = String(url);
    if (u.indexOf('/Forms/GetByToken') >= 0) return answer(FORM);
    if (u.indexOf('LookupForPublicForm') >= 0 || u.indexOf('FindUsersWithToken') >= 0) return answer({ items: [], totalCount: 0 });
    if (u.indexOf('GetListForPublicForm') >= 0) return answer({ fields: [] });
    if (u.indexOf('Fields/GetForPublicForm') >= 0) return answer([]);
    if (u.indexOf('GetCurrentLoginInformations') >= 0) return answer({ user: { id: 0, name: 'Preview', surname: '' } });
    if (u.indexOf('CalculatePublicFormCalculatedFieldValue') >= 0) return answer({});
    if (u.indexOf('/Data/Submit') >= 0) return answer({});
    return Promise.reject(new TypeError('Preview: no calls'));
  };
})();
</script>
"""


def main():
    ap = argparse.ArgumentParser(description="Build a one-file HTML preview of a vibe form page.")
    ap.add_argument("page")
    ap.add_argument("--form", required=True, help="get_form's answer, as JSON")
    ap.add_argument("--list", required=True, help="get_list_info's answer for the form's list, as JSON")
    ap.add_argument("--out", required=True)
    ap.add_argument("--private", action="store_true", help="preview as an internal form")
    ap.add_argument("--lang", choices=["en", "ar", "tr"])
    ap.add_argument("--embedded", action="store_true")
    a = ap.parse_args()
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")

    def read(name):
        with open(os.path.join(a.page, name), encoding="utf-8") as fh:
            return fh.read()

    with open(a.form, encoding="utf-8") as fh:
        form = json.load(fh)
    with open(a.list, encoding="utf-8") as fh:
        list_info = json.load(fh)
    html = read("index.html")

    def style(m):
        href = m.group(1)
        if re.match(r"^[a-z]+:|^/", href):
            return m.group(0)
        return "<style>\n" + read(href) + "\n</style>"

    def script(m):
        src = m.group(1)
        if re.match(r"^[a-z]+:|^/", src):
            return m.group(0)
        body = read(src)
        if "</script" in body.lower():
            sys.exit("form-preview: %s holds '</script' and cannot be inlined" % src)
        return "<script>\n" + body + "\n</script>"

    html = re.sub(r'<link\s+rel="stylesheet"\s+href="([^"]+)"\s*/?>', style, html)
    html = re.sub(r'<script\s+src="([^"]+)"\s*>\s*</script>', script, html)
    params = [p for p in (a.lang and "lang=" + a.lang, a.embedded and "embedded=true") if p]
    stub = STUB % {
        "form": json.dumps(by_token(form, list_info), ensure_ascii=False).replace("</", "<\\/"),
        "query": json.dumps("?" + "&".join(params) if params else ""),
        "private": "true" if a.private else "false",
    }
    at = html.find("<script")
    if at < 0:
        sys.exit("form-preview: index.html has no script")
    html = html[:at] + stub + html[at:]
    with open(a.out, "w", encoding="utf-8") as fh:
        fh.write(html)
    n = len(by_token(form, list_info)["fieldStates"])
    print("Preview written to %s (%s bytes, %d fields). Show it; do not pack or publish it." % (a.out, format(len(html.encode("utf-8")), ","), n))


if __name__ == "__main__":
    main()
