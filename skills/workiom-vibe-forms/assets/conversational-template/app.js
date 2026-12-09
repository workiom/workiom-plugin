/* Conversational form page: one question per screen, drawn on the Workiom form kit's headless API
 * (WorkiomFormKit.create(), references/kit.md). The kit loads the form, keeps every value, runs starting values,
 * logic, formulas and cascades, checks, sends once with the Idempotency-Key and reads the errors. This file only
 * draws: never copy the kit's value, check or sending rules into it.
 *
 * Drawn here: Text, Email, Website, Number, Currency, DateTime, Boolean, StaticSelect, Status, MultiStaticSelect,
 * PhoneNumber, Location (the place's name), CheckList, File, LinkList and Dependency (picking existing records), and
 * User and MultiUser (internal pages only: the kit leaves them out of external pages).
 * Not drawn: Signature, and a link field that only allows new rows of linked records (new rows are drawn by
 * mount() only). Such a field gets a screen that says it cannot be answered here and may be skipped; if it is
 * required, the send is refused and the review screen shows why. Build a form with these on the classic
 * page-template instead.
 * Read-only fields (formulas, lookups, rollups) are never asked; the review screen shows their values.
 *
 * Set its options in OPTIONS below. All are optional:
 * - title: replaces the form's name on the welcome screen and in the tab title.
 * - accent: a CSS colour that wins over the form's own colour.
 * - sendText: the Send button's text, a string or { en, ar, tr }.
 * The language is the kit's (the link's ?lang=, else the member's or the browser's); it is picked once per load.
 *
 * Two ways to run, from the same files: index.html loads this file as a classic script and it runs against the page
 * (external forms, the embed code, Workiom's fallback frame); mount.js imports it when Workiom draws an internal form
 * into the app, and calls create(root, env) itself (references/mount.md). So: look things up through `root` only,
 * keep listeners on `root` or inside it, and nothing fixed may leave the wrapper (style.css, "Mounted in Workiom").
 */
(function (global) {
  'use strict';

  var OPTIONS = {};

  // The page's own words. The kit's words (Send, Required, errors, uploads, search) come from Kit.text().
  var TEXT = {
    en: {
      start: "Let's go", press: 'press', ok: 'OK', next: 'Next', back: 'Back', questions: 'questions', minute: 'min',
      review: 'Almost there', reviewSub: 'Check your answers, then send.', edit: 'Edit', empty: 'Not answered',
      done: 'Submitted', another: 'Send another answer', tryAgain: 'Try again', of: 'of',
      choose: 'Choose as many as you like', pickOne: 'Pick one', newLine: 'for a new line',
      today: 'Today', tomorrow: 'Tomorrow', week: 'In a week', twoWeeks: 'In two weeks', monthEnd: 'End of month',
      chooseFiles: 'Choose files', chooseFile: 'Choose a file', add: 'Add',
      notHere: 'This answer cannot be given on this page.'
    },
    ar: {
      start: 'لنبدأ', press: 'اضغط', ok: 'موافق', next: 'التالي', back: 'السابق', questions: 'أسئلة', minute: 'دقيقة',
      review: 'اقتربنا', reviewSub: 'راجع إجاباتك ثم أرسل.', edit: 'تعديل', empty: 'بلا إجابة',
      done: 'تم الإرسال', another: 'إرسال إجابة أخرى', tryAgain: 'حاول مجددًا', of: 'من',
      choose: 'اختر ما تشاء', pickOne: 'اختر واحدًا', newLine: 'لسطر جديد',
      today: 'اليوم', tomorrow: 'غدًا', week: 'بعد أسبوع', twoWeeks: 'بعد أسبوعين', monthEnd: 'نهاية الشهر',
      chooseFiles: 'اختر ملفات', chooseFile: 'اختر ملفًا', add: 'إضافة',
      notHere: 'لا يمكن الإجابة عن هذا السؤال في هذه الصفحة.'
    },
    tr: {
      start: 'Başlayalım', press: 'basın', ok: 'Tamam', next: 'İleri', back: 'Geri', questions: 'soru', minute: 'dk',
      review: 'Neredeyse bitti', reviewSub: 'Yanıtlarınızı kontrol edin, sonra gönderin.', edit: 'Düzenle', empty: 'Yanıtlanmadı',
      done: 'Gönderildi', another: 'Başka bir yanıt gönder', tryAgain: 'Tekrar deneyin', of: '/',
      choose: 'İstediğiniz kadar seçin', pickOne: 'Birini seçin', newLine: 'yeni satır için',
      today: 'Bugün', tomorrow: 'Yarın', week: 'Bir hafta sonra', twoWeeks: 'İki hafta sonra', monthEnd: 'Ay sonu',
      chooseFiles: 'Dosya seçin', chooseFile: 'Bir dosya seçin', add: 'Ekle',
      notHere: 'Bu soru bu sayfada yanıtlanamaz.'
    }
  };

  function create(root, env) {
    var Kit = env ? global.WorkiomFormKit.host(env) : global.WorkiomFormKit;
    var T = Kit.types;
    var CTX = Kit.context;
    var LANG = CTX.lang;
    var inHost = !!env;
    // The page's <html> and <body>, or the wrapper mount.js draws into: lang, dir, state, accent and the nav live there.
    var top = inHost ? env.shell : document.documentElement;
    var shell = inHost ? env.shell : document.body;
    var alive = true, focusFirst = !inHost || env.autofocus !== false;
    function later(fn, ms) { return setTimeout(function () { if (alive) fn(); }, ms); }

    function t(key) { return (TEXT[LANG] && TEXT[LANG][key]) || TEXT.en[key]; }
    var k = Kit.text;

    var LINKS = [T.LINK, T.DEPENDENCY];
    var PEOPLE = [T.USER, T.MULTIUSER];

    var ctl, form, options = OPTIONS, app, bar;
    var at = 'welcome'; // 'welcome', a field id, 'review' or 'done'
    var goingBack = false, sending = false, ready = false;

    /* ---------- tiny DOM helper (text only, never raw HTML) ---------- */
    function h(tag, attrs) {
      var node = document.createElement(tag);
      if (attrs) Object.keys(attrs).forEach(function (name) {
        var v = attrs[name];
        if (v == null || v === false) return;
        if (name === 'class') node.className = v;
        else if (name === 'text') node.textContent = v;
        else if (name.slice(0, 2) === 'on') node.addEventListener(name.slice(2), v);
        else node.setAttribute(name, v === true ? '' : v);
      });
      for (var i = 2; i < arguments.length; i++) {
        var c = arguments[i];
        if (c == null || c === false) continue;
        (Array.isArray(c) ? c : [c]).forEach(function (x) { if (x != null) node.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
      }
      return node;
    }
    function md(text, cls) { var box = h('div', { class: 'md' + (cls ? ' ' + cls : '') }); box.appendChild(Kit.markdown(text)); return box; }
    function setState(word) { if (alive) top.dataset.state = word; }

    /* ---------- look ---------- */
    function validColor(c) { return typeof c === 'string' && c.trim() !== '' && !!(window.CSS && CSS.supports && CSS.supports('color', c)); }
    function setAccent(c) {
      if (!validColor(c)) return false;
      var style = top.style;
      style.setProperty('--accent', c);
      var m = /^#([0-9a-f]{6})$/i.exec(c);
      if (m) {
        var n = parseInt(m[1], 16);
        var light = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6;
        style.setProperty('--accent-ink', light ? '#17132b' : '#fff');
      }
      return true;
    }
    function sendText() {
      var s = options.sendText;
      return (typeof s === 'string' ? s : s && (s[LANG] || s.en)) || k('send');
    }

    /* ---------- the steps ---------- */
    function drawn(fld) {
      var dt = fld.f.dataType;
      if (dt === T.SIGNATURE) return false;
      if (LINKS.indexOf(dt) >= 0 && fld.st.allowCreateLinkedRecords && fld.st.allowSelectLinkedRecords === false) return false;
      return true;
    }
    function steps() { return ctl.fields.filter(function (f) { return f.visible && f.kind !== 'calculated'; }); }
    function current() { return ctl.fields.filter(function (f) { return f.id === at; })[0] || null; }
    function filled(fld) {
      if (fld.f.dataType === T.PHONE) return !!(fld.value && fld.value.number);
      return ctl.format(fld.id) !== '';
    }
    // The next or previous step from a field, in form order, even when logic just hid that field.
    function stepFrom(id, by) {
      var all = ctl.fields, i = -1;
      for (var j = 0; j < all.length; j++) if (all[j].id === id) i = j;
      for (i += by; i >= 0 && i < all.length; i += by) if (all[i].visible && all[i].kind !== 'calculated') return all[i];
      return null;
    }
    function sectionOf(fld) {
      var shown = ctl.sections.filter(function (s) { return s.fields.some(function (f) { return f.visible; }); });
      if (shown.length < 2) return '';
      var s = shown.filter(function (x) { return x.fields.indexOf(fld) >= 0; })[0];
      return s ? s.title : '';
    }
    function problemOf(fld) {
      var p = ctl.check().problems.filter(function (x) { return x.fieldId === fld.id; })[0];
      return p ? p.message : null;
    }

    /* ---------- screens ---------- */
    function show(node, quiet) {
      app.textContent = '';
      if (quiet) node.classList.add('still');
      else if (goingBack) node.classList.add('back');
      goingBack = false;
      app.appendChild(node);
      if (quiet) return;
      // Drawn into Workiom, #app is the scroller: Workiom's own page never scrolls.
      if (inHost) app.scrollTop = 0; else window.scrollTo(0, 0);
      // In Workiom, the first screen takes focus only when ctx.autofocus allows it.
      var focus = focusFirst ? node.querySelector('[data-autofocus]') : null;
      focusFirst = true;
      if (focus) later(function () { try { focus.focus({ preventScroll: true }); } catch (e) { focus.focus(); } }, 60);
    }
    function setProgress() {
      var list = steps();
      var p = at === 'welcome' ? 0 : (at === 'review' || at === 'done' || !list.length) ? 100
        : Math.round(list.filter(filled).length / list.length * 100);
      bar.style.width = p + '%';
    }
    function nav() {
      var old = root.querySelectorAll('.nav');
      for (var i = 0; i < old.length; i++) old[i].remove();
      if (at === 'welcome' || at === 'done') return;
      var first = steps()[0];
      shell.appendChild(h('div', { class: 'nav' },
        h('button', { type: 'button', 'aria-label': t('back'), text: '↑', disabled: !first || at === first.id, onclick: prev }),
        h('button', { type: 'button', 'aria-label': t('next'), text: '↓', disabled: at === 'review', onclick: next })));
    }
    function render(quiet) {
      if (!ready) return;
      var screen;
      if (at === 'welcome') screen = welcome();
      else if (at === 'review') screen = reviewScreen();
      else { var fld = current(); if (!fld) { at = 'review'; screen = reviewScreen(); } else screen = question(fld); }
      nav();
      setProgress();
      show(h('div', { class: 'screen' }, screen), quiet);
    }

    function welcome() {
      var title = options.title || form.name || '';
      var words = title.split(' '), last = words.pop();
      var count = steps().length;
      var brandOn = !CTX.isPrivate && !CTX.embedded;
      var cover = null;
      if (brandOn && (form.backgroundImage || validColor(form.backgroundColor))) {
        cover = h('div', { class: 'cover' });
        if (validColor(form.backgroundColor)) cover.style.background = form.backgroundColor;
        if (form.backgroundImage) {
          var img = h('img', { alt: '', src: Kit.formImageUrl(form.backgroundImage) });
          img.addEventListener('error', function () { if (!validColor(form.backgroundColor)) cover.hidden = true; else img.remove(); });
          cover.appendChild(img);
        }
      }
      var logo = null;
      if (brandOn && form.companyLogo) {
        logo = h('img', { class: 'logo', alt: '', src: Kit.formImageUrl(form.companyLogo) });
        logo.addEventListener('error', function () { logo.hidden = true; });
      }
      return h('div', { class: 'card' }, cover, logo,
        h('span', { class: 'eyebrow' }, h('span', { class: 'dot' }),
          count + ' ' + t('questions') + ' · ~' + Math.max(1, Math.round(count * 12 / 60)) + ' ' + t('minute')),
        h('h1', null, words.length ? words.join(' ') + ' ' : '', h('span', { class: 'grad', text: last })),
        form.description ? md(form.description, 'lead') : null,
        h('div', { class: 'actions' },
          h('button', { class: 'btn', type: 'button', 'data-autofocus': true, text: t('start') + ' →', onclick: next }),
          h('span', { class: 'hint' }, t('press') + ' ', h('kbd', { text: 'Enter ↵' }))));
    }

    function question(fld) {
      var list = steps(), n = list.indexOf(fld) + 1 || 1;
      var err = h('div', { class: 'error', role: 'alert', text: fld.error || '' });
      var body = h('div', { class: 'q-body' });
      if (drawn(fld)) control(fld, body); else body.appendChild(h('p', { class: 'note', text: t('notHere') }));
      var section = sectionOf(fld);
      var multiLine = fld.f.dataType === T.TEXT && fld.f.allowMultiple;
      var card = h('div', { class: 'card', 'data-field-id': fld.id },
        section ? h('span', { class: 'section-tag', text: section }) : null,
        h('div', { class: 'q-head' },
          h('span', { class: 'q-num' }, String(n), h('span', { class: 'arrow', text: '→' })),
          h('h2', { class: 'q-label', id: 'q-label' }, fld.label, fld.required ? h('span', { class: 'req', text: ' *' }) : null)),
        fld.st.description ? md(fld.st.description, 'q-help') : null,
        body, err,
        h('div', { class: 'actions' },
          h('button', { class: 'btn', type: 'button', text: (n === list.length ? t('next') : t('ok')) + ' ✓', onclick: next }),
          h('span', { class: 'hint' }, t('press') + ' ', h('kbd', { text: 'Enter ↵' }),
            multiLine ? h('span', null, ' · ', h('kbd', { text: 'Shift + Enter' }), ' ' + t('newLine')) : null)));
      card._err = err;
      return card;
    }

    /* ---------- controls: each one calls the kit's set(), pick() or addFile() ---------- */
    function autoNext() { later(function () { if (!sending) next(); }, 320); }
    function redraw() { render(true); }

    function control(fld, body) {
      var id = fld.id, f = fld.f, dt = f.dataType, ph = fld.st.placeholder || '';
      var labelled = { 'aria-labelledby': 'q-label' };
      // after(): what the control redraws itself once the kit holds the new value.
      function input(type, extra, after) {
        var node = h('input', Object.assign({ class: 'big', type: type, placeholder: ph, 'data-autofocus': true,
          oninput: function (e) { ctl.set(id, e.target.value); setProgress(); if (after) after(); } }, labelled, extra));
        node.value = fld.value == null ? '' : String(fld.value);
        return node;
      }
      switch (dt) {
        case T.TEXT:
          if (f.allowMultiple) {
            var area = h('textarea', Object.assign({ class: 'big', placeholder: ph, 'data-autofocus': true,
              oninput: function (e) { ctl.set(id, e.target.value); setProgress(); } }, labelled));
            area.value = fld.value || '';
            return body.appendChild(area);
          }
          return body.appendChild(input('text'));
        case T.EMAIL: return body.appendChild(input('email', { dir: 'ltr', autocomplete: 'email' }));
        case T.WEBSITE: return body.appendChild(input('url', { dir: 'ltr', placeholder: ph || 'https://' }));
        case T.NUMBER: case T.CURRENCY: return number(fld, body, input);
        case T.DATETIME: return date(fld, body, input);
        case T.BOOLEAN: return yesNo(fld, body);
        case T.SELECT: case T.STATUS: case T.MULTISELECT: return choices(fld, body);
        case T.PHONE: return phone(fld, body, labelled);
        case T.LOCATION: {
          var place = h('input', Object.assign({ class: 'big', type: 'text', placeholder: ph || k('place'), 'data-autofocus': true,
            oninput: function (e) {
              var v = fld.value || {};
              ctl.set(id, { label: e.target.value, lat: v.lat == null ? null : v.lat, lng: v.lng == null ? null : v.lng });
              setProgress();
            } }, labelled));
          place.value = (fld.value && fld.value.label) || '';
          return body.appendChild(place);
        }
        case T.CHECKLIST: return checklist(fld, body);
        case T.FILE: return files(fld, body);
        case T.LINK: case T.DEPENDENCY: return picker(fld, body, false);
        case T.USER: case T.MULTIUSER: return picker(fld, body, true);
      }
    }

    function number(fld, body, input) {
      var f = fld.f, affix = String(f.format || '').split(';')[0];
      var words = h('div', { class: 'money-words' });
      var paintWords = function () {
        var v = fld.value, shown = v == null || v === '' ? '' : ctl.format(fld.id);
        words.textContent = shown && shown !== String(v) ? '= ' + shown : '';
      };
      var num = input('text', { inputmode: 'decimal', dir: 'ltr', placeholder: fld.st.placeholder || '0' }, paintWords);
      var sym = affix ? h('span', { class: 'sym', text: affix }) : null;
      body.appendChild(h('div', { class: 'money', dir: 'ltr' }, f.dataType === T.CURRENCY ? sym : null, num, f.dataType === T.NUMBER ? sym : null));
      body.appendChild(words);
      paintWords();
    }

    function isoDay(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function date(fld, body, input) {
      var withTime = fld.f.dateType === 1;
      // Dates are set on change only (oninput: null drops the text handler).
      var field = input(withTime ? 'datetime-local' : 'date', { dir: 'ltr', step: withTime ? '900' : null,
        oninput: null, onchange: function (e) { ctl.set(fld.id, e.target.value || null); setProgress(); paint(); } });
      var quick = [['today', 0], ['tomorrow', 1], ['week', 7], ['twoWeeks', 14], ['monthEnd', 'end']];
      var chips = h('div', { class: 'chips' });
      function paint() {
        chips.textContent = '';
        var now = new Date();
        quick.forEach(function (q) {
          var day = q[1] === 'end' ? isoDay(new Date(now.getFullYear(), now.getMonth() + 1, 0))
            : isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + q[1]));
          var time = withTime ? 'T' + ((fld.value && String(fld.value).slice(11, 16)) || '09:00') : '';
          var on = fld.value && String(fld.value).slice(0, 10) === day;
          chips.appendChild(h('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), text: t(q[0]),
            onclick: function () { ctl.set(fld.id, day + time); field.value = day + time; setProgress(); paint(); autoNext(); } }));
        });
      }
      paint();
      body.appendChild(field);
      body.appendChild(chips);
    }

    function yesNo(fld, body) {
      var box = h('div', { class: 'switch', role: 'radiogroup', 'aria-labelledby': 'q-label' });
      [[true, 'yes', 'Y'], [false, 'no', 'N']].forEach(function (o, i) {
        var on = fld.value === o[0];
        box.appendChild(h('button', { type: 'button', class: 'choice' + (on ? ' on' : ''), 'data-key': o[2], role: 'radio',
          'aria-checked': String(on), 'data-autofocus': i === 0 ? true : null,
          onclick: function () { ctl.set(fld.id, o[0]); redraw(); autoNext(); } },
          h('span', { class: 'key', text: o[2] }), k(o[1])));
      });
      body.appendChild(box);
    }

    function choices(fld, body) {
      var dt = fld.f.dataType, many = dt === T.MULTISELECT;
      var picked = many ? (fld.value || []).map(String) : fld.value == null ? [] : [String(fld.value)];
      body.appendChild(h('p', { class: 'hint', text: many ? t('choose') : t('pickOne') }));
      var box = h('div', { class: 'choices', role: many ? 'group' : 'radiogroup', 'aria-labelledby': 'q-label' });
      (fld.f.staticListValues || []).forEach(function (o, i) {
        var oid = String(o.id), on = picked.indexOf(oid) >= 0, key = i < 26 ? String.fromCharCode(65 + i) : '';
        box.appendChild(h('button', { type: 'button', class: 'choice' + (on ? ' on' : ''), 'data-key': key || null,
          role: many ? null : 'radio', 'aria-checked': many ? null : String(on), 'aria-pressed': many ? String(on) : null,
          'data-autofocus': i === 0 ? true : null,
          onclick: function () {
            if (many) { ctl.set(fld.id, on ? picked.filter(function (x) { return x !== oid; }) : picked.concat([oid])); redraw(); return; }
            // A second tap clears an optional choice; Status always keeps one.
            var clear = on && !fld.required && dt !== T.STATUS;
            ctl.set(fld.id, clear ? null : oid);
            redraw();
            if (!clear) autoNext();
          } },
          h('span', { class: 'key', text: key }),
          validColor(o.color) ? h('span', { class: 'swatch', style: 'background:' + o.color }) : null,
          o.label));
      });
      body.appendChild(box);
    }

    var countries = null;
    function phone(fld, body, labelled) {
      countries = countries || Kit.countries();
      var start = fld.st.defaultCountryCode || fld.f.defaultCountryCode || '';
      var known = function (cc) { cc = String(cc || '').toUpperCase(); return countries.some(function (c) { return c.code === cc; }) ? cc : ''; };
      var v = fld.value || { cc: known(start), number: '' };
      var select = h('select', { class: 'big', 'aria-label': k('country'),
        onchange: function (e) { v = { cc: e.target.value, number: v.number }; ctl.set(fld.id, v); setProgress(); } },
        h('option', { value: '', disabled: true, hidden: true, text: k('country') }),
        countries.map(function (c) { return h('option', { value: c.code, text: c.name + ' +' + c.dial }); }));
      select.value = v.cc || '';
      var num = h('input', Object.assign({ class: 'big', type: 'tel', dir: 'ltr', inputmode: 'tel', placeholder: fld.st.placeholder || '5551112233',
        'data-autofocus': true,
        oninput: function (e) { v = { cc: v.cc, number: e.target.value.replace(/\D/g, '') }; ctl.set(fld.id, v); setProgress(); } }, labelled));
      num.value = v.number || '';
      body.appendChild(h('div', { class: 'row', dir: 'ltr' }, select, num));
    }

    function checklist(fld, body) {
      var items = (fld.value || []).map(function (x) { return { label: x.label, check: !!x.check }; });
      // Internal forms with "only the owner edits": the visitor may only tick.
      var tickOnly = CTX.isPrivate && !!fld.f.restrictEditingToOwner;
      var save = function () { ctl.set(fld.id, items.map(function (x) { return { label: x.label, check: x.check }; })); setProgress(); };
      var list = h('div', { class: 'items', role: 'group', 'aria-labelledby': 'q-label' });
      items.forEach(function (item, i) {
        var box = h('input', { type: 'checkbox', onchange: function (e) { item.check = e.target.checked; save(); } });
        box.checked = item.check;
        list.appendChild(h('div', { class: 'item' }, h('label', null, box, item.label),
          tickOnly ? null : h('button', { type: 'button', 'aria-label': k('remove') + ' ' + item.label, text: '×',
            onclick: function () { items.splice(i, 1); save(); redraw(); } })));
      });
      body.appendChild(list);
      if (tickOnly) return;
      var add = h('input', { type: 'text', placeholder: k('item'), 'data-autofocus': true, 'aria-label': k('item') });
      var addItem = function () {
        var label = add.value.trim();
        if (!label) return;
        if (items.length >= 100) { flagError(k('atMostItems')); return; }
        items.push({ label: label, check: false }); save(); redraw();
        var again = app.querySelector('.add-item input'); if (again) again.focus();
      };
      add.addEventListener('keydown', function (e) { if (e.key === 'Enter' && add.value.trim()) { e.preventDefault(); e.stopPropagation(); addItem(); } });
      body.appendChild(h('div', { class: 'add-item' }, add, h('button', { type: 'button', text: t('add'), onclick: addItem })));
    }

    function files(fld, body) {
      var many = fld.f.allowMultiple !== false;
      var status = h('div', { class: 'hint', role: 'status' });
      var list = h('div', { class: 'items' });
      (fld.value || []).forEach(function (file) {
        list.appendChild(h('div', { class: 'item' }, h('span', { text: file.fileName || '' }),
          h('button', { type: 'button', 'aria-label': k('remove') + ' ' + (file.fileName || ''), text: '×',
            onclick: function () { ctl.set(fld.id, (fld.value || []).filter(function (x) { return x !== file; })); redraw(); } })));
      });
      var pick = h('input', { type: 'file', multiple: many, 'data-autofocus': true, 'aria-labelledby': 'q-label',
        onchange: async function (e) {
          var chosen = Array.prototype.slice.call(e.target.files || []);
          for (var i = 0; i < chosen.length; i++) {
            var file = chosen[i], problem = ctl.fileProblem(fld.id, file);
            if (problem) { status.textContent = problem; continue; }
            status.textContent = k('uploading', { name: file.name });
            try { await ctl.addFile(fld.id, file); status.textContent = ''; }
            catch (err) { status.textContent = k('uploadFailed', { message: err.message }); return; }
          }
          if (!status.textContent) redraw(); else { setProgress(); }
        } });
      body.appendChild(list);
      body.appendChild(h('label', { class: 'file-pick' }, pick, many ? t('chooseFiles') : t('chooseFile')));
      body.appendChild(status);
    }

    // Linked records (search, pick, unpick) and people (findPeople, set). Names only: never an email or an id.
    function picker(fld, body, people) {
      var many = people ? fld.f.dataType === T.MULTIUSER : fld.f.allowMultiple !== false;
      var chosen = people ? (many ? fld.value || [] : fld.value ? [fld.value] : []) : fld.value || [];
      var chips = h('div', { class: 'picked' });
      chosen.forEach(function (x) {
        var name = people ? x.fullname : x.label;
        chips.appendChild(h('span', { class: 'chip on' }, name, h('button', { type: 'button', 'aria-label': k('remove') + ' ' + name, text: '×',
          onclick: function () {
            if (!people) ctl.unpick(fld.id, x._id);
            else ctl.set(fld.id, many ? chosen.filter(function (u) { return u.id !== x.id; }) : null);
            redraw();
          } })));
      });
      var list = h('div', { class: 'choices list-scroll', role: 'group', 'aria-labelledby': 'q-label' }, h('div', { class: 'empty', text: k('loading') }));
      var search = h('input', { type: 'search', placeholder: people ? k('findPerson') : k('search'), 'data-autofocus': true, 'aria-label': k('search') });
      body.appendChild(h('p', { class: 'hint', text: many ? t('choose') : t('pickOne') }));
      if (chosen.length) body.appendChild(chips);
      body.appendChild(h('div', { class: 'search' }, search));
      body.appendChild(list);
      var seq = 0, timer = null;
      function choose(item) {
        if (people) {
          ctl.set(fld.id, many ? chosen.filter(function (u) { return u.id !== item.id; }).concat([item]) : item);
        } else if (!ctl.pick(fld.id, item)) { flagError(fld.error); return; }
        redraw();
        if (!many) autoNext();
      }
      function paint(items) {
        list.textContent = '';
        if (!items.length) { list.appendChild(h('div', { class: 'empty', text: k('nothingFound') })); return; }
        items.forEach(function (item, i) {
          var key = i < 9 ? String(i + 1) : '';
          var sub = people ? '' : [item.status && item.status.label, item.extra].filter(Boolean).join(' · ');
          list.appendChild(h('button', { type: 'button', class: 'choice' + (item.closed ? ' closed' : ''), 'data-key': key || null,
            'data-id': people ? null : item._id, onclick: function () { choose(item); } },
            h('span', { class: 'key', text: key }), people ? item.fullname : item.label, sub ? h('span', { class: 'sub', text: sub }) : null));
        });
      }
      function load() {
        var my = ++seq, text = search.value.trim();
        var found = people ? ctl.findPeople(text) : ctl.search(fld.id, text);
        Promise.resolve(found).then(function (items) {
          if (my !== seq) return;
          if (people) items = items.filter(function (u) { return !chosen.some(function (c) { return c.id === u.id; }); });
          paint(items || []);
        }, function (e) {
          if (my !== seq) return;
          list.textContent = '';
          list.appendChild(h('div', { class: 'empty', text: k('searchFailed', { message: e.message }) }));
        });
      }
      search.addEventListener('input', function () { clearTimeout(timer); timer = later(load, 220); });
      load();
    }

    /* ---------- review and send ---------- */
    function shown(fld) {
      if (fld.f.dataType === T.PHONE) {
        var v = fld.value;
        if (!v || !v.number) return '';
        countries = countries || Kit.countries();
        var c = countries.filter(function (x) { return x.code === v.cc; })[0];
        return (c ? '+' + c.dial + ' ' : '') + v.number;
      }
      return ctl.format(fld.id);
    }
    function reviewScreen() {
      var err = h('div', { class: 'error', role: 'alert' });
      var list = steps(), count = list.length;
      var rows = ctl.fields.filter(function (f) { return f.visible; }).map(function (fld) {
        var value = shown(fld);
        var asked = fld.kind !== 'calculated';
        return h('div', { class: 'review-row', 'data-field-id': fld.id },
          h('div', { class: 'k', text: fld.label }),
          h('div', { class: 'v' + (value ? '' : ' none') }, value || t('empty'), fld.error ? h('div', { class: 'error', text: fld.error }) : null),
          asked ? h('button', { type: 'button', text: t('edit'), onclick: function () { goingBack = true; at = fld.id; render(); } }) : h('span'));
      });
      var btn = h('button', { class: 'btn', type: 'button', 'data-autofocus': true, text: sendText() + ' ✈', onclick: function () { send(btn, err); } });
      return h('div', { class: 'card compact' },
        h('span', { class: 'eyebrow' }, h('span', { class: 'dot' }), count + ' ' + t('of') + ' ' + count),
        h('h1', null, h('span', { class: 'grad', text: t('review') })),
        h('p', { class: 'lead', text: t('reviewSub') }),
        h('div', { class: 'review' }, rows), err,
        h('div', { class: 'actions' }, btn),
        form.endMessage ? md(form.endMessage, 'hint') : null);
    }
    function shake(node) { if (!node) return; node.classList.remove('shake'); void node.offsetWidth; node.classList.add('shake'); }
    async function send(btn, errBox) {
      if (sending) return; // one send at a time; the kit keeps the key across retries
      sending = true;
      btn.disabled = true; btn.textContent = k('sending');
      var res;
      try { res = await ctl.submit(); } finally { sending = false; }
      if (!alive) return;
      if (res.ok || res.stage === 'sent') return doneScreen(res.submissionMessage || form.submissionMessage, res.preview);
      btn.disabled = false; btn.textContent = sendText() + ' ✈';
      // A field the visitor can fix: go back to it with the kit's message.
      var bad = steps().filter(function (f) { return f.error && drawn(f); })[0];
      if (bad) { goingBack = true; at = bad.id; render(); flagError(bad.error); return; }
      render(true);
      var box = app.querySelector('.error[role="alert"]');
      if (box) { box.textContent = res.message || ''; shake(app.querySelector('.card')); }
    }
    function doneScreen(message, preview) {
      at = 'done';
      setState('SUBMITTED');
      nav();
      bar.style.width = '100%';
      show(h('div', { class: 'screen' }, h('div', { class: 'card done' },
        h('div', { class: 'badge', text: '✓' }),
        h('h1', null, h('span', { class: 'grad', text: t('done') })),
        message ? md(message, 'lead') : h('p', { class: 'lead', text: k('sent') }),
        preview ? h('p', { class: 'preview-note', text: k('previewNote') }) : null,
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost', text: t('another'),
          onclick: function () { ctl.reset().then(function () { if (!alive) return; at = 'welcome'; setState('READY'); render(); }); } })))));
      confetti();
    }

    /* ---------- navigation and keys ---------- */
    function flagError(msg) {
      var card = app.querySelector('.card');
      if (!card || !card._err) return;
      card._err.textContent = msg || '';
      shake(card);
    }
    function next() {
      if (!ready || at === 'review' || at === 'done') return;
      if (at === 'welcome') { var first = steps()[0]; at = first ? first.id : 'review'; return render(); }
      var fld = current();
      if (fld && fld.visible && drawn(fld)) { var problem = problemOf(fld); if (problem) return flagError(problem); }
      var after = stepFrom(at, 1);
      at = after ? after.id : 'review';
      render();
    }
    function prev() {
      if (!ready || at === 'welcome' || at === 'done') return;
      var before = at === 'review' ? steps().slice(-1)[0] : stepFrom(at, -1);
      if (!before) return;
      goingBack = true; at = before.id; render();
    }
    // On root: the page itself, or the shadow root in Workiom (keys typed in the form reach it, and nothing else's).
    // A key the form uses stops there, so Workiom's shortcuts never see it.
    function onKey(e) {
      if (!ready || at === 'done') return;
      var target = e.composedPath ? e.composedPath()[0] : e.target;
      var tag = (target.tagName || '').toLowerCase();
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        // The control handles itself; the key is still the form's.
        if (tag === 'button' || tag === 'select' || (tag === 'input' && target.type === 'file')) { e.stopPropagation(); return; }
        e.preventDefault(); e.stopPropagation();
        // Only the Send button sends (it has focus on the review screen); Enter anywhere else there does nothing.
        if (at !== 'review') next();
        return;
      }
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); e.stopPropagation(); prev(); return; }
      if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); e.stopPropagation(); next(); return; }
      if (String(e.key).length !== 1) return;
      var hit = app.querySelector('[data-key="' + String(e.key).toUpperCase().replace(/["\\]/g, '') + '"]');
      if (hit) { e.preventDefault(); e.stopPropagation(); hit.click(); }
    }
    root.addEventListener('keydown', onKey);

    /* ---------- confetti (no library), off for reduced motion ---------- */
    function confetti() {
      if (!window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      var cv = root.getElementById('confetti'), ctx = cv && cv.getContext && cv.getContext('2d');
      if (!ctx) return;
      var dpr = window.devicePixelRatio || 1;
      // The canvas covers the window on the page, and the wrapper in Workiom.
      var W = cv.width = (cv.clientWidth || innerWidth) * dpr, H = cv.height = (cv.clientHeight || innerHeight) * dpr;
      var css = getComputedStyle(top);
      var colors = [css.getPropertyValue('--accent'), css.getPropertyValue('--accent-2'), css.getPropertyValue('--accent-3'), '#ffd166', '#ffffff'];
      var parts = [];
      for (var i = 0; i < 180; i++) {
        var a = Math.random() * Math.PI * 2, sp = (6 + Math.random() * 12) * dpr;
        parts.push({ x: W / 2, y: H * 0.42, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 8 * dpr,
          s: (5 + Math.random() * 7) * dpr, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: colors[i % colors.length].trim() || '#6d4aff' });
      }
      var start = performance.now();
      (function frame(now) {
        var life = (now - start) / 2600;
        ctx.clearRect(0, 0, W, H);
        parts.forEach(function (p) {
          p.vy += .38 * dpr; p.vx *= .985; p.vy *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
          ctx.save(); ctx.globalAlpha = Math.max(0, 1 - life); ctx.translate(p.x, p.y); ctx.rotate(p.r);
          ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
        });
        if (life < 1 && alive) requestAnimationFrame(frame); else ctx.clearRect(0, 0, W, H);
      })(start);
    }

    /* ---------- start ---------- */
    function message(title, sub, retry) {
      show(h('div', { class: 'screen' }, h('div', { class: 'card done' },
        h('h1', null, h('span', { class: 'grad', text: title })), sub ? h('p', { class: 'lead', text: sub }) : null,
        retry ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: t('tryAgain'), onclick: retry })) : null)));
    }
    function onChange(ids) {
      // The kit changed values by itself: formulas, a cleared cascade, picks named after load, the current place.
      if (!ready || sending || at === 'welcome' || at === 'done') return;
      if (at === 'review' || ids.indexOf(at) >= 0) redraw(); else setProgress();
    }
    function boot() {
      setState('LOADING');
      app.textContent = '';
      app.appendChild(h('div', { class: 'spinner', role: 'status', 'aria-label': k('loading') }));
      return ctl.load().then(function (res) {
        if (!alive) return;
        if (res.form && !inHost) document.title = options.title || res.form.name || document.title;
        if (res.state === 'CLOSED') { setState('CLOSED'); return message(k('closed'), res.expired ? k('expired') : null); }
        if (res.state !== 'READY') { setState('UNAVAILABLE'); return message(k('unavailable'), null, boot); }
        form = res.form;
        setAccent(options.accent) || setAccent(form.color);
        ready = true;
        setState('READY');
        render();
      }, function () { if (!alive) return; setState('UNAVAILABLE'); message(k('unavailable'), null, boot); });
    }

    app = root.getElementById('app');
    bar = root.querySelector('.progress-bar') || h('div');
    top.lang = LANG;
    top.dir = LANG === 'ar' ? 'rtl' : 'ltr';
    top.classList.toggle('embedded', !!CTX.embedded);
    ctl = Kit.create({ onChange: onChange });
    boot();

    return {
      destroy: function () {
        alive = false;
        root.removeEventListener('keydown', onKey);
        if (Kit.destroy) Kit.destroy();
      }
    };
  }

  global.WorkiomFormPage = { create: create };

  // Loaded by index.html as a classic script: run against the page. mount.js imports this file as a module
  // instead, where there is no currentScript, and calls create() itself.
  if (document.currentScript) create(document, null);
})(globalThis);
