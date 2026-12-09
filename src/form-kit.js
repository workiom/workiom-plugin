/*
 * Workiom form kit: a vibe form page drawn from the form itself, following the rules of the workiom-vibe-forms skill's references/ (the recipe).
 * - Only the form's own calls (recipe 2), with Accept-Language in the page's language (en, ar or tr).
 * - The web form's value formats (5), starting values and logic (6), pickers with display fields, cascades, single
 *   links and new rows with their own pickers and formulas (7), formulas (8), files and signatures (9).
 * - The send with an Idempotency-Key kept across retries, and the server's errors on fields, rows and cells (11).
 * Works sandboxed (external: no cookies, storage, pop-ups or dialogs) and signed in (internal: the bearer from the
 * Abp.AuthToken cookie, read before every call).
 * Runs in two places, from the same files: the page on its own (index.html; pageEnv) and drawn into Workiom by the
 * page's mount.js (internal forms; hostEnv: the host's ctx gives the token, the API host and the session headers,
 * and is told when the sign-in ended). WorkiomFormKit.host(ctx) makes a kit for one mount; its destroy() ends it.
 *
 * Test hooks for a browser simulation (a published page does not need them): window.__kit (the page only), kit.sent,
 * kit.savedId (never show it), kit.skipClientChecks, kit.submit(body), and the page state on <html data-state> (the
 * wrapper's data-state when mounted): LOADING, READY, CLOSED, UNAVAILABLE or SUBMITTED.
 *
 * Two ways to use it (one per page, never both):
 * - WorkiomFormKit.mount(root, options): the kit draws the whole form.
 * - WorkiomFormKit.create(): the headless controller. The page draws its own controls; the kit keeps the form's
 *   calls, starting values, logic, value formats, checks, the send and its errors. See references/kit.md.
 *
 * This is the readable source. The skill ships it minified, as skills/workiom-vibe-forms/assets/page-template/
 * form-kit.js, so a page's bundle stays small. After a change here, rebuild it with esbuild (any recent version):
 *   esbuild src/form-kit.js --minify --charset=utf8 \
 *     "--banner:js=/* Workiom form kit, minified from src/form-kit.js of the workiom-plugin repo. Do not edit or read it: its API is in references/kit.md. *\/" \
 *     --outfile=skills/workiom-vibe-forms/assets/page-template/form-kit.js
 * then copy that file to skills/workiom-vibe-forms/assets/conversational-template/form-kit.js: both ship the same kit.
 */
(function () {
  'use strict';

  const DT = {
    TEXT: 0, NUMBER: 1, DATETIME: 2, BOOLEAN: 3, SELECT: 4, LINK: 5, USER: 6, WEBSITE: 7, EMAIL: 8, FILE: 9,
    PHONE: 11, COUNT: 12, CURRENCY: 13, AUTONUMBER: 14, CHECKLIST: 15, STATUS: 16, MULTISELECT: 17, MULTIUSER: 18,
    PROGRESS: 19, LOCATION: 20, DEPENDENCY: 21, SIGNATURE: 22
  };
  // The types the page draws. Count, AutoNumber and ProgressBar are never drawn; any other type is neither drawn nor sent.
  const KNOWN = new Set([DT.TEXT, DT.NUMBER, DT.DATETIME, DT.BOOLEAN, DT.SELECT, DT.LINK, DT.USER, DT.WEBSITE, DT.EMAIL,
    DT.FILE, DT.PHONE, DT.CURRENCY, DT.CHECKLIST, DT.STATUS, DT.MULTISELECT, DT.MULTIUSER, DT.LOCATION, DT.DEPENDENCY,
    DT.SIGNATURE]);
  const LINKS = [DT.LINK, DT.DEPENDENCY];
  const PEOPLE = [DT.USER, DT.MULTIUSER];
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const WEBSITE_RE = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+([/?#]\S*)?$/i;
  const MAX_NEW_ROWS = 50;
  const MAX_LINKS = 1000;
  const MAX_ITEMS = 100;
  const MAX_FILES = 30; // the workspace's default file limit; a page cannot read a changed one
  const DOCUMENTS = ['doc', 'docx', 'csv', 'css', 'html', 'js', 'pdf', 'php', 'ppt', 'pptx', 'txt', 'xml', 'xls', 'xlsx'];
  const CURRENT_LOCATION = 'Current location'; // the saved label of Location "-1" (recipe 6)
  const HERE = Object.freeze({ here: true }); // marks a Location starting at the visitor's current place

  const DIAL = Object.fromEntries(('AD376 AE971 AF93 AG1 AI1 AL355 AM374 AO244 AR54 AS1 AT43 AU61 AW297 AX358 AZ994 ' +
    'BA387 BB1 BD880 BE32 BF226 BG359 BH973 BI257 BJ229 BL590 BM1 BN673 BO591 BQ599 BR55 BS1 BT975 BW267 BY375 BZ501 ' +
    'CA1 CC61 CD243 CF236 CG242 CH41 CI225 CK682 CL56 CM237 CN86 CO57 CR506 CU53 CV238 CW599 CX61 CY357 CZ420 ' +
    'DE49 DJ253 DK45 DM1 DO1 DZ213 EC593 EE372 EG20 EH212 ER291 ES34 ET251 FI358 FJ679 FK500 FM691 FO298 FR33 ' +
    'GA241 GB44 GD1 GE995 GF594 GG44 GH233 GI350 GL299 GM220 GN224 GP590 GQ240 GR30 GT502 GU1 GW245 GY592 ' +
    'HK852 HN504 HR385 HT509 HU36 ID62 IE353 IL972 IM44 IN91 IO246 IQ964 IR98 IS354 IT39 JE44 JM1 JO962 JP81 ' +
    'KE254 KG996 KH855 KI686 KM269 KN1 KP850 KR82 KW965 KY1 KZ7 LA856 LB961 LC1 LI423 LK94 LR231 LS266 LT370 LU352 ' +
    'LV371 LY218 MA212 MC377 MD373 ME382 MF590 MG261 MH692 MK389 ML223 MM95 MN976 MO853 MP1 MQ596 MR222 MS1 MT356 ' +
    'MU230 MV960 MW265 MX52 MY60 MZ258 NA264 NC687 NE227 NF672 NG234 NI505 NL31 NO47 NP977 NR674 NU683 NZ64 OM968 ' +
    'PA507 PE51 PF689 PG675 PH63 PK92 PL48 PM508 PR1 PS970 PT351 PW680 PY595 QA974 RE262 RO40 RS381 RU7 RW250 ' +
    'SA966 SB677 SC248 SD249 SE46 SG65 SH290 SI386 SJ47 SK421 SL232 SM378 SN221 SO252 SR597 SS211 ST239 SV503 SX1 ' +
    'SY963 SZ268 TC1 TD235 TG228 TH66 TJ992 TK690 TL670 TM993 TN216 TO676 TR90 TT1 TV688 TW886 TZ255 UA380 UG256 ' +
    'US1 UY598 UZ998 VA39 VC1 VE58 VG1 VI1 VN84 VU678 WF681 WS685 XK383 YE967 YT262 ZA27 ZM260 ZW263')
    .split(' ').map(x => [x.slice(0, 2), x.slice(2)]));
  // When a dial code is shared, a number starting with it is read as this country (unless the field's default shares it).
  const MAIN_DIAL = ['US', 'RU', 'GB', 'AU', 'IT', 'NO', 'MA', 'RE', 'FI', 'GP', 'CW'];

  const TEXTS = {
    en: {
      loading: 'Loading…', send: 'Send', sending: 'Sending…', sent: 'Submitted. Thank you!', previewNote: 'Preview: nothing was sent.',
      closed: 'This form is no longer accepting submissions.', expired: 'This form has expired.',
      unavailable: 'This form is not available right now.', required: 'Required.', none: 'None',
      connection: 'Connection problem. Your answers are kept: send again.',
      signIn: 'Your sign-in ended. Sign in again in another tab, then send.',
      changed: 'This form changed: reload the page.',
      readOnly: 'This workspace is read only for now. Your answers are kept: send again later.',
      tooManySends: 'Too many sends. Try again later.',
      stillSending: 'Your last try is still being sent. Wait a moment, then send again.',
      fixFields: 'Please fix the marked fields.', reset: 'Reset',
      badEmail: 'Not a valid email.', badWebsite: 'Not a valid website.', badPhone: 'Not a valid phone number.',
      badNumber: 'Not a valid number.', pickCountry: 'Pick a country.', country: 'Country',
      place: 'Address or place', lat: 'Latitude', lng: 'Longitude', yes: 'Yes', no: 'No',
      addItem: '+ Add item', item: 'Item', done: 'Done', remove: 'Remove', moveUp: 'Move up', moveDown: 'Move down',
      atMostItems: 'At most 100 items.',
      uploading: 'Uploading {name}…', uploadFailed: 'Upload failed: {message}',
      uploadRefused: '{name} could not be uploaded. It may be too big.',
      atMostFiles: 'At most {n} files.', tooBig: '{name} is too big.', tooBigTogether: 'These files are too big together.',
      notImage: '{name} is not an image.', notVideo: '{name} is not a video.', notDocument: '{name} is not a document.',
      notAllowed: '{name} is not an allowed type.',
      signType: 'Type', signDraw: 'Draw', signName: 'Type your name', signHere: 'Sign here',
      saveSignature: 'Save signature', saving: 'Saving…', signed: 'Signed', clear: 'Clear', signFirst: 'Sign first.',
      search: 'Search…', nothingFound: 'Nothing found.', searchFailed: 'Search failed: {message}',
      pickFirst: 'Pick {name} first.', findPerson: 'Find a person…',
      newRecord: '+ New {name}', removeRow: 'Remove row', atMostRows: 'At most 50 new records.',
      onlyOne: 'Only one record here.', tooManyLinks: 'At most 1,000 records here.',
      rowAttention: 'A new record needs attention.'
    },
    ar: {
      loading: 'جارٍ التحميل…', send: 'إرسال', sending: 'جارٍ الإرسال…', sent: 'تم الإرسال. شكرًا لك!', previewNote: 'معاينة: لم يُرسَل شيء.',
      closed: 'لم يعد هذا النموذج يقبل الإجابات.', expired: 'انتهت صلاحية هذا النموذج.',
      unavailable: 'هذا النموذج غير متاح حاليًا.', required: 'مطلوب.', none: 'لا شيء',
      connection: 'مشكلة في الاتصال. إجاباتك محفوظة: أرسل مرة أخرى.',
      signIn: 'انتهت جلستك. سجّل الدخول مرة أخرى في علامة تبويب أخرى، ثم أرسل.',
      changed: 'تغيّر هذا النموذج: أعد تحميل الصفحة.',
      readOnly: 'مساحة العمل للقراءة فقط حاليًا. إجاباتك محفوظة: أرسل لاحقًا.',
      tooManySends: 'عدد كبير جدًا من الإرسالات. حاول لاحقًا.',
      stillSending: 'محاولتك السابقة ما زالت قيد الإرسال. انتظر قليلًا ثم أرسل مرة أخرى.',
      fixFields: 'يرجى تصحيح الحقول المحددة.', reset: 'إعادة تعيين',
      badEmail: 'بريد إلكتروني غير صالح.', badWebsite: 'عنوان موقع غير صالح.', badPhone: 'رقم هاتف غير صالح.',
      badNumber: 'رقم غير صالح.', pickCountry: 'اختر الدولة.', country: 'الدولة',
      place: 'العنوان أو المكان', lat: 'خط العرض', lng: 'خط الطول', yes: 'نعم', no: 'لا',
      addItem: '+ إضافة عنصر', item: 'عنصر', done: 'تم', remove: 'إزالة', moveUp: 'نقل للأعلى', moveDown: 'نقل للأسفل',
      atMostItems: 'الحد الأقصى 100 عنصر.',
      uploading: 'جارٍ رفع {name}…', uploadFailed: 'فشل الرفع: {message}',
      uploadRefused: 'تعذّر رفع {name}. ربما حجمه كبير جدًا.',
      atMostFiles: 'الحد الأقصى {n} من الملفات.', tooBig: 'حجم {name} كبير جدًا.', tooBigTogether: 'حجم هذه الملفات معًا كبير جدًا.',
      notImage: '{name} ليس صورة.', notVideo: '{name} ليس فيديو.', notDocument: '{name} ليس مستندًا.',
      notAllowed: 'نوع {name} غير مسموح به.',
      signType: 'كتابة', signDraw: 'رسم', signName: 'اكتب اسمك', signHere: 'وقّع هنا',
      saveSignature: 'حفظ التوقيع', saving: 'جارٍ الحفظ…', signed: 'تم التوقيع', clear: 'مسح', signFirst: 'وقّع أولًا.',
      search: 'بحث…', nothingFound: 'لا توجد نتائج.', searchFailed: 'فشل البحث: {message}',
      pickFirst: 'اختر {name} أولًا.', findPerson: 'ابحث عن شخص…',
      newRecord: '+ سجل جديد في {name}', removeRow: 'إزالة الصف', atMostRows: 'الحد الأقصى 50 سجلًا جديدًا.',
      onlyOne: 'سجل واحد فقط هنا.', tooManyLinks: 'الحد الأقصى 1000 سجل هنا.',
      rowAttention: 'سجل جديد يحتاج إلى تصحيح.'
    },
    tr: {
      loading: 'Yükleniyor…', send: 'Gönder', sending: 'Gönderiliyor…', sent: 'Gönderildi. Teşekkürler!', previewNote: 'Önizleme: hiçbir şey gönderilmedi.',
      closed: 'Bu form artık yanıt kabul etmiyor.', expired: 'Bu formun süresi doldu.',
      unavailable: 'Bu form şu anda kullanılamıyor.', required: 'Zorunlu.', none: 'Hiçbiri',
      connection: 'Bağlantı sorunu. Yanıtlarınız saklandı: yeniden gönderin.',
      signIn: 'Oturumunuz sona erdi. Başka bir sekmede yeniden giriş yapın, sonra gönderin.',
      changed: 'Bu form değişti: sayfayı yeniden yükleyin.',
      readOnly: 'Çalışma alanı şu anda salt okunur. Yanıtlarınız saklandı: daha sonra yeniden gönderin.',
      tooManySends: 'Çok fazla gönderim. Daha sonra yeniden deneyin.',
      stillSending: 'Son denemeniz hâlâ gönderiliyor. Biraz bekleyin, sonra yeniden gönderin.',
      fixFields: 'Lütfen işaretli alanları düzeltin.', reset: 'Sıfırla',
      badEmail: 'Geçerli bir e-posta değil.', badWebsite: 'Geçerli bir web sitesi değil.', badPhone: 'Geçerli bir telefon numarası değil.',
      badNumber: 'Geçerli bir sayı değil.', pickCountry: 'Bir ülke seçin.', country: 'Ülke',
      place: 'Adres veya yer', lat: 'Enlem', lng: 'Boylam', yes: 'Evet', no: 'Hayır',
      addItem: '+ Öğe ekle', item: 'Öğe', done: 'Tamamlandı', remove: 'Kaldır', moveUp: 'Yukarı taşı', moveDown: 'Aşağı taşı',
      atMostItems: 'En fazla 100 öğe.',
      uploading: '{name} yükleniyor…', uploadFailed: 'Yükleme başarısız: {message}',
      uploadRefused: '{name} yüklenemedi. Dosya çok büyük olabilir.',
      atMostFiles: 'En fazla {n} dosya.', tooBig: '{name} çok büyük.', tooBigTogether: 'Bu dosyalar birlikte çok büyük.',
      notImage: '{name} bir resim değil.', notVideo: '{name} bir video değil.', notDocument: '{name} bir belge değil.',
      notAllowed: '{name} izin verilen bir türde değil.',
      signType: 'Yaz', signDraw: 'Çiz', signName: 'Adınızı yazın', signHere: 'Buraya imzalayın',
      saveSignature: 'İmzayı kaydet', saving: 'Kaydediliyor…', signed: 'İmzalandı', clear: 'Temizle', signFirst: 'Önce imzalayın.',
      search: 'Ara…', nothingFound: 'Sonuç bulunamadı.', searchFailed: 'Arama başarısız: {message}',
      pickFirst: 'Önce {name} seçin.', findPerson: 'Kişi ara…',
      newRecord: '+ Yeni {name}', removeRow: 'Satırı kaldır', atMostRows: 'En fazla 50 yeni kayıt.',
      onlyOne: 'Burada yalnızca bir kayıt olabilir.', tooManyLinks: 'Burada en fazla 1.000 kayıt olabilir.',
      rowAttention: 'Yeni bir kaydın düzeltilmesi gerekiyor.'
    }
  };

  /** The member's language from the Abp.Localization.CultureName cookie ("c=ar|uic=ar" form), or ''. */
  function cultureCookie() {
    try {
      const m = document.cookie.match(/(?:^|; )Abp\.Localization\.CultureName=([^;]+)/);
      let culture = m ? decodeURIComponent(m[1]) : '';
      const parts = /(?:^|\|)uic=([^|]+)/.exec(culture) || /(?:^|\|)c=([^|]+)/.exec(culture);
      if (parts) culture = parts[1];
      return culture;
    } catch (_) { return ''; /* no cookies here (sandboxed external page) */ }
  }

  /** Link variables as URLSearchParams: a query string, URLSearchParams, or a plain { name: value } object. */
  function paramsOf(given) {
    if (!given) return new URLSearchParams('');
    if (typeof given === 'string' || given instanceof URLSearchParams) return new URLSearchParams(given);
    const out = new URLSearchParams('');
    for (const [k, v] of Object.entries(given)) if (v !== undefined && v !== null) out.set(k, String(v));
    return out;
  }

  /**
   * Where the kit runs. Everything the kit reads from the page or the host comes through one of these:
   * - pageEnv(): the page on its own (index.html, also the embed code's frame): window.__WORKIOM_FORM__,
   *   window.__WORKIOM_API_BASE__, the Abp.AuthToken cookie, the query string, <html>.
   * - hostEnv(ctx): drawn into Workiom by mount.js (internal forms): the host's ctx, the shadow root's wrapper.
   */
  function pageEnv() {
    const form = window.__WORKIOM_FORM__ || {};
    return {
      page: true, token: form.token, isPrivate: !!form.isPrivate, params: new URLSearchParams(location.search), lang: null,
      apiBase: () => String(window.__WORKIOM_API_BASE__ || ''),
      headers() {
        const m = document.cookie.match(/(?:^|; )Abp\.AuthToken=([^;]+)/);
        return m ? { Authorization: 'Bearer ' + decodeURIComponent(m[1]) } : {};
      },
      preview: new URLSearchParams(location.search).get('preview') === '1',
      onAuthExpired() { /* the page says so in the banner; the member signs in in another tab */ },
      top: document.documentElement, asset: path => path, setTitle: text => { document.title = text; }
    };
  }

  function hostEnv(ctx) {
    ctx = ctx || {};
    const form = ctx.form || {};
    return {
      page: false, token: form.token, isPrivate: form.isPrivate !== false, params: paramsOf(ctx.params),
      lang: typeof ctx.lang === 'string' ? ctx.lang : null, preview: ctx.preview === true,
      apiBase: () => (typeof ctx.apiBase === 'function' ? ctx.apiBase() : ''),
      headers: () => (typeof ctx.headers === 'function' ? ctx.headers() : null),
      onAuthExpired: () => { if (typeof ctx.onAuthExpired === 'function') ctx.onAuthExpired(); },
      top: ctx.shell || document.createElement('div'),
      asset: path => (ctx.base ? new URL(path, ctx.base).href : path), setTitle: () => { /* the title is Workiom's */ }
    };
  }

  /** One kit, bound to where it runs. The page has one; each mount in Workiom makes its own and destroys it. */
  function makeKit(env) {
  const query = env.params;
  const EMBEDDED = query.get('embedded') === 'true';
  const TOKEN = env.token;
  const PRIVATE = !!env.isPrivate;
  const top = env.top;
  /**
   * Preview (?preview=1 on the page, ctx.preview in Workiom): the form editor shows the page as it is, but nothing is
   * written. A send resolves as a success that saved nothing, an upload stays in the browser, and any other write
   * through call() is refused. Reads (the form, lookups, formulas, people) work as usual.
   */
  const PREVIEW = !!env.preview;
  const PREVIEW_READS = /^\/api\/services\/app\/(Data\/CalculatePublicFormCalculatedFieldValue|Data\/LookupForPublicForm|CommonLookup\/FindUsersWithToken)\b/;
  const previewFiles = new Map(); // preview file id -> the File, shown from the browser

  /**
   * The page's language: the link's ?lang= (en, ar or tr; any other value means English). Without it, a page drawn
   * into Workiom follows ctx.lang, then the member's language cookie; an internal page follows the member's language
   * (the Abp.Localization.CultureName cookie), and an external page the browser's.
   */
  function pageLanguage() {
    const known = ['en', 'ar', 'tr'];
    const asked = query.get('lang');
    if (asked !== null) return known.includes(asked.toLowerCase()) ? asked.toLowerCase() : 'en';
    const culture = env.lang || (PRIVATE || !env.page ? cultureCookie() : '');
    const primary = (culture || navigator.language || '').toLowerCase().split(/[-_]/)[0];
    return known.includes(primary) ? primary : 'en';
  }
  const LANG = pageLanguage();
  const t = (key, vars) => String(TEXTS[LANG][key] ?? TEXTS.en[key] ?? key)
    .replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] !== undefined ? vars[k] : ''));

  const kit = { form: null, fields: [], byId: new Map(), key: null, me: null, people: new Map(), lists: new Map(), sent: null, log: [], lang: LANG };
  const setState = word => { if (!kit.dead) top.dataset.state = word; };

  // ---------- calls ----------

  // The API host: a string on the page, a promise in Workiom (ctx.apiBase()). Read once; a failed read is tried again.
  let API = '';
  let apiReady = null;
  function apiBase() {
    if (!apiReady) {
      apiReady = Promise.resolve().then(() => env.apiBase()).then(base => (API = String(base || '').replace(/\/+$/, '')));
      apiReady.catch(() => { apiReady = null; });
    }
    return apiReady;
  }
  if (env.page) { API = String(env.apiBase() || '').replace(/\/+$/, ''); apiReady = Promise.resolve(API); }

  /** Internal forms: the session's headers (never Content-Type). null: no one is signed in (Workiom only). */
  function authHeaders() {
    if (!PRIVATE) return {};
    const given = env.headers();
    if (!given) return null;
    const out = {};
    for (const [k, v] of Object.entries(given)) if (k.toLowerCase() !== 'content-type' && v !== null && v !== undefined) out[k] = String(v);
    return out;
  }

  /** The sign-in ended: Workiom is told once (ctx.onAuthExpired) and signs the member in again; the answers are kept. */
  function signedOut() {
    if (kit.signedOut) return;
    kit.signedOut = true;
    try { env.onAuthExpired(); } catch (_) { /* the host's own error */ }
  }

  function refused(status, json) {
    const err = new Error((json && json.error && json.error.message) || ('HTTP ' + status));
    err.kind = 'server'; err.status = status; err.error = (json && json.error) || {};
    return err;
  }

  async function call(method, path, body, extraHeaders, signal) {
    if (PREVIEW && method !== 'GET' && !PREVIEW_READS.test(path)) {
      const err = new Error(t('previewNote')); err.kind = 'preview'; err.error = { message: t('previewNote') }; throw err;
    }
    const auth = authHeaders();
    if (auth === null) { signedOut(); throw refused(401, null); }
    const headers = Object.assign({ 'Accept-Language': LANG }, auth, extraHeaders || {});
    let payload;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    let res;
    try {
      await apiBase();
      res = await fetch(API + path, { method, headers, body: payload, credentials: 'omit', signal });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      const err = new Error('connection'); err.kind = 'network'; throw err;
    }
    let json = null;
    try { json = await res.json(); } catch (_) { /* not JSON */ }
    kit.log.push({ path: path.split('?')[0], status: res.status });
    if (!res.ok || (json && json.success === false)) {
      const err = refused(res.status, json);
      // FormIsDisabled comes with 401 on external pages and does not mean "sign in".
      if (PRIVATE && (res.status === 401 || (json && json.unAuthorizedRequest)) && !/FormIsDisabled/.test(err.message)) signedOut();
      throw err;
    }
    kit.signedOut = false;
    return json ? json.result : null;
  }

  const enc = encodeURIComponent;
  const linkQuery = () => 'token=' + enc(TOKEN);
  const CALC = () => '/api/services/app/Data/CalculatePublicFormCalculatedFieldValue?formToken=' + enc(TOKEN);

  async function listOf(listId) {
    if (!kit.lists.has(listId)) {
      kit.lists.set(listId, call('GET', '/api/services/app/Lists/GetListForPublicForm?' + linkQuery() + '&listId=' + enc(listId)));
    }
    return kit.lists.get(listId);
  }

  async function fieldsOf(listId, ids) {
    if (!ids.length) return [];
    return call('GET', '/api/services/app/Fields/GetForPublicForm?' + linkQuery() + '&ListId=' + enc(listId) +
      ids.map(id => '&FieldsIds=' + enc(id)).join(''));
  }

  async function upload(file) {
    if (PREVIEW) {
      const id = 'preview-' + uuid();
      previewFiles.set(id, file);
      return { _id: id, fileName: file.name, contentType: file.type || 'application/octet-stream' };
    }
    const fd = new FormData();
    fd.append('file', file, file.name);
    const path = PRIVATE ? '/File/Upload' : '/File/UploadForPublicForm?' + linkQuery();
    const result = await call('POST', path, fd);
    const r = Array.isArray(result) ? result[0] : result;
    // The server skips an empty file without an error: no answer item, so no value.
    return r ? { _id: r.fileToken, fileName: r.fileName, contentType: r.fileType } : null;
  }

  /** An uploaded file's address: external pages by the form link; internal pages fetch with the bearer (an <img> cannot send it). */
  async function uploadedUrl(fileToken) {
    if (previewFiles.has(fileToken)) return URL.createObjectURL(previewFiles.get(fileToken));
    await apiBase();
    if (!PRIVATE) return API + '/File/DownloadForPublicForm?' + linkQuery() + '&fileId=' + enc(fileToken);
    const auth = authHeaders();
    if (auth === null) { signedOut(); throw new Error('HTTP 401'); }
    const res = await fetch(API + '/File/DownloadFile?id=' + enc(fileToken), { headers: auth, credentials: 'omit' });
    if (res.status === 401) signedOut();
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return URL.createObjectURL(await res.blob());
  }

  /** The form's own images (cover, logo, section images) load by the form link on both kinds of page; one that fails is hidden. */
  const formImageUrl = fileId => API + '/File/DownloadForPublicForm?' + linkQuery() + '&fileId=' + enc(fileId);
  function formImage(fileId, cls, onFail) {
    return el('img', {
      src: formImageUrl(fileId), alt: '', class: cls,
      onerror: e => { e.target.hidden = true; if (onFail) onFail(); }
    });
  }

  /** People are found with FindUsersWithToken (internal pages): an empty filter lists them. Inactive people are left out. */
  async function users(filter, max) {
    const page = await call('POST', '/api/services/app/CommonLookup/FindUsersWithToken', { filter, maxResultCount: max || 20, skipCount: 0 });
    return (page.items || []).filter(u => u.isActive !== false).map(u => ({ id: u.id, fullname: u.fullName, emailAddress: u.emailAddress }));
  }

  async function loadPeople(ids) {
    const missing = ids.map(String).filter(id => id !== '-2' && !kit.people.has(id));
    if (!PRIVATE || !missing.length || kit.peopleLoaded) return;
    kit.peopleLoaded = true;
    try { for (const u of await users('', 1000)) kit.people.set(String(u.id), u); } catch (_) { /* unknown people are dropped */ }
  }

  // ---------- small helpers ----------

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat(Infinity)) if (c !== null && c !== undefined) node.append(c.nodeType ? c : String(c));
    return node;
  }

  // Markdown is built as DOM nodes, never parsed as HTML: the page allows inline scripts.
  const INLINE = /\*\*(.+?)\*\*|(?<!\w)__(.+?)__(?!\w)|\*(.+?)\*|(?<!\w)_(.+?)_(?!\w)|\[([^\]]+)\]\(([^)\s]+)\)/;
  const BULLET = /^\s*[-*+]\s+(.*)$/;
  const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;

  /** Bold, italics and links (http and https only; any other link stays as its text). */
  function inline(text) {
    const out = [];
    let rest = text;
    let m;
    while ((m = INLINE.exec(rest))) {
      if (m.index) out.push(rest.slice(0, m.index));
      if (m[1] !== undefined || m[2] !== undefined) out.push(el('strong', {}, inline(m[1] ?? m[2])));
      else if (m[3] !== undefined || m[4] !== undefined) out.push(el('em', {}, inline(m[3] ?? m[4])));
      else if (/^https?:\/\//i.test(m[6])) {
        // External pages cannot open new tabs (the sandbox), so their links open in the page itself.
        out.push(el('a', { href: m[6], rel: 'noopener noreferrer', target: PRIVATE ? '_blank' : undefined }, inline(m[5])));
      } else out.push(m[5]);
      rest = rest.slice(m.index + m[0].length);
    }
    if (rest) out.push(rest);
    return out;
  }

  /** Paragraphs (split by a blank line), line breaks, bullet and numbered lists, and the inline marks above. */
  function markdown(text) {
    const box = el('div', { class: 'md' });
    for (const block of String(text || '').replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
      let para = null;
      let list = null;
      for (const line of block.split('\n')) {
        const item = BULLET.exec(line) || NUMBERED.exec(line);
        if (item) {
          const tag = BULLET.test(line) ? 'UL' : 'OL';
          if (!list || list.tagName !== tag) { list = el(tag.toLowerCase(), {}); box.append(list); }
          list.append(el('li', {}, inline(item[1])));
          para = null;
        } else if (line.trim()) {
          if (para) para.append(el('br', {}));
          else { para = el('p', {}); box.append(para); }
          para.append(...inline(line));
          list = null;
        }
      }
    }
    return box;
  }

  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const localDateTime = d => ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  const isEmpty = v => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
  const copy = v => (v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const xml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  const pickIdsOf = v => (Array.isArray(v) ? v : []).map(r => r && r._id);

  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    // No randomUUID (a page embedded in a plain-http site): a version-4 UUID from getRandomValues.
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  function dateWord(word) {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    switch (String(word)) {
      case '-1': return d;
      case '-2': d.setDate(d.getDate() - 1); return d;
      case '-3': d.setDate(d.getDate() - 7); return d;
      case '-4': d.setDate(d.getDate() - 30); return d;
      case '-5': d.setDate(1); return d;
      case '-6': return new Date(d.getFullYear(), d.getMonth() + 1, 0);
      case '-7': d.setDate(d.getDate() + 1); return d;
      default: return null;
    }
  }

  // ---------- colours ----------

  const HEX = /^#[0-9a-f]{6}$/i;
  const validColor = c => typeof c === 'string' && c.trim() !== '' && !!(window.CSS && CSS.supports('color', c));

  function mix(hex, other, share) {
    const a = parseInt(hex.slice(1), 16);
    const b = parseInt(other.slice(1), 16);
    const channel = s => Math.round(((a >> s) & 255) * (1 - share) + ((b >> s) & 255) * share);
    return '#' + [16, 8, 0].map(s => channel(s).toString(16).padStart(2, '0')).join('');
  }

  function inkOn(hex) {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6 ? '#1d1b26' : '#ffffff';
  }

  /** Option colours as the web draws them: a light tag with darker text; Status options solid. */
  function paint(node, color, solid) {
    const ok = HEX.test(color || '');
    node.style.background = !ok ? '' : solid ? color : mix(color, '#ffffff', 0.82);
    node.style.color = !ok ? '' : solid ? inkOn(color) : mix(color, '#000000', 0.45);
  }

  function brand(color) {
    if (!validColor(color)) return;
    top.style.setProperty('--brand', color);
    if (HEX.test(color)) top.style.setProperty('--brand-ink', inkOn(color));
  }

  // ---------- numbers, phones, display ----------

  /** A typed number with `.` or `,` as the decimal mark (the workspace's number format cannot be read); NaN otherwise. */
  function toNumber(v) {
    if (typeof v === 'number') return v;
    const s = String(v ?? '').replace(/\s+/g, '');
    return /^[-+]?(\d+([.,]\d*)?|[.,]\d+)$/.test(s) ? Number(s.replace(',', '.')) : NaN;
  }
  // `format` is "unit;decimals" for Number and "symbol;decimals" for Currency.
  const affixOf = f => String(f.format || '').split(';')[0] || '';
  function decimalsOf(f) { const p = Number(String(f.format || '').split(';')[1]); return Number.isInteger(p) ? p : null; }

  function formatNumber(f, v) {
    const n = toNumber(v);
    if (!Number.isFinite(n)) return String(v);
    const places = decimalsOf(f);
    let text = places !== null ? n.toFixed(places) : String(n);
    if (f.enableFormatting) text = text.replace(/^-?\d+/, whole => whole.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
    const affix = affixOf(f);
    if (!affix) return text;
    return f.dataType === DT.CURRENCY ? affix + ' ' + text : text + ' ' + affix;
  }

  const normalCc = cc => { const c = String(cc || '').toUpperCase(); return DIAL[c] ? c : null; };

  function countryOfDial(digits, preferred) {
    const fits = Object.keys(DIAL).filter(c => digits.startsWith(DIAL[c]));
    if (!fits.length) return null;
    const longest = Math.max(...fits.map(c => DIAL[c].length));
    const best = fits.filter(c => DIAL[c].length === longest);
    return best.find(c => c === preferred) || best.find(c => MAIN_DIAL.includes(c)) || best[0];
  }

  /** The web allows at most 14 characters, `+` included, and drops a 0 after the country code. */
  function phoneProblem(v) {
    if (!normalCc(v.cc)) return t('pickCountry');
    const national = String(v.number).replace(/^0/, '');
    return /^\d+$/.test(national) && ('+' + DIAL[v.cc] + national).length <= 14 ? null : t('badPhone');
  }

  /** A starting phone in parts, or null when it is not a valid number (the server refuses a leading 00). */
  function phoneFrom(text, defaultCc) {
    const s = String(text).replace(/[\s\-().]/g, '');
    if (!/^\+?\d+$/.test(s) || s.startsWith('00')) return null;
    const preferred = normalCc(defaultCc);
    let cc = preferred;
    let number = s.replace(/^\+/, '');
    if (s.startsWith('+')) {
      cc = countryOfDial(number, preferred);
      if (!cc) return null;
      number = number.slice(DIAL[cc].length);
    }
    const v = { cc, number: number.replace(/^0/, '') };
    // Without a country the visitor picks one; with one, the number must fit.
    return cc && phoneProblem(v) ? null : v;
  }

  let countries = null;
  function countryList() {
    if (!countries) {
      let names = null;
      try { names = new Intl.DisplayNames([LANG], { type: 'region' }); } catch (_) { /* codes only */ }
      countries = Object.keys(DIAL).map(code => {
        let name = code;
        try { name = (names && names.of(code)) || code; } catch (_) { /* unknown region */ }
        return { code, name };
      }).sort((a, b) => a.name.localeCompare(b.name, LANG));
    }
    return countries;
  }

  function optionLabel(f, x) {
    if (x && typeof x === 'object') return x.label || '';
    const o = ((f && f.staticListValues) || []).find(opt => String(opt.id) === String(x));
    return o ? o.label : String(x);
  }

  /** A status value as { label, color, isClosed }, from the value itself or the field's options. */
  function optionInfo(f, v) {
    if (isEmpty(v)) return null;
    const x = Array.isArray(v) ? v[0] : v;
    const listed = ((f && f.staticListValues) || []).find(o => String(o.id) === String(x && typeof x === 'object' ? x.id : x));
    const own = x && typeof x === 'object' ? x : {};
    const label = own.label || (listed && listed.label);
    return label ? { label, color: own.color || (listed && listed.color), isClosed: !!(own.isClosed || (listed && listed.isClosed)) } : null;
  }

  /** A value shown by its field's type and format (read-only fields, picker display fields): names, never an email or id. */
  function formatValue(f, v) {
    if (isEmpty(v)) return '';
    const many = x => (Array.isArray(x) ? x : [x]);
    switch (f ? f.dataType : null) {
      case DT.NUMBER: case DT.CURRENCY: return formatNumber(f, v);
      case DT.SELECT: case DT.STATUS: return optionLabel(f, Array.isArray(v) ? v[0] : v);
      case DT.MULTISELECT: return many(v).map(x => optionLabel(f, x)).join(', ');
      case DT.BOOLEAN: return v === true || v === 'true' ? t('yes') : t('no');
      case DT.DATETIME: {
        const d = new Date(v);
        if (Number.isNaN(d.getTime())) return String(v);
        return f.dateType !== 1 ? String(v).slice(0, 10) : d.toLocaleString(LANG);
      }
      case DT.USER: case DT.MULTIUSER: return many(v).map(u => (u && (u.fullname || u.fullName || u.name)) || '').filter(Boolean).join(', ');
      case DT.FILE: case DT.SIGNATURE: return many(v).map(x => x && (x.fileName || x.FileName)).filter(Boolean).join(', ');
      case DT.LINK: case DT.DEPENDENCY: return many(v).map(x => x && (x.label || x.title)).filter(Boolean).join(', ');
      case DT.CHECKLIST: {
        let items = v;
        try { items = typeof v === 'string' ? JSON.parse(v) : v; } catch (_) { return ''; }
        return Array.isArray(items) ? items.filter(i => i.check).length + '/' + items.length : '';
      }
      case DT.LOCATION: return (v && v.label) || '';
      default: return typeof v === 'object' ? '' : String(v);
    }
  }

  // ---------- fields ----------

  // Formulas, lookups, rollups and AI fields are shown read only and never sent. AI fields stay empty.
  const isReadOnly = f => !!(f.isComputed || f.isLookup || f.isVLookup || f.isRollup || f.isAIField);
  const kindOf = f => (isReadOnly(f) ? 'calculated' : f.dataType);

  function optionOf(f, value) {
    if (isEmpty(value)) return null;
    const v = typeof value === 'object' ? (value.id || value.label) : String(value);
    const opt = (f.staticListValues || []).find(o => String(o.id) === v || o.label === v);
    return opt ? String(opt.id) : null;
  }

  /** An untouched default date word ("-1" today, ...) is sent as the word: the server works the day out in its time zone. */
  function dateWordOf(st) {
    if (st.field.dataType !== DT.DATETIME || query.get(String(st.fieldId)) !== null) return null;
    const raw = String(!isEmpty(st.defaultValue) ? st.defaultValue : (st.field.defaultValue ?? '')).trim();
    return /^-[0-9]+$/.test(raw) ? raw : null;
  }

  function parseLoose(text) {
    if (typeof text === 'string' && /^\s*[[{]/.test(text)) { try { return JSON.parse(text); } catch (_) { /* plain text */ } }
    return text;
  }

  /** The raw starting value: the link's ?<fieldId>= (JSON if it parses), then the form's default, then the list's. */
  function rawStart(st, withQuery) {
    const fromLink = withQuery ? query.get(String(st.fieldId)) : null;
    if (fromLink !== null) { try { return JSON.parse(fromLink); } catch (_) { return fromLink; } }
    const f = st.field;
    return !isEmpty(st.defaultValue) ? parseLoose(st.defaultValue) : (!isEmpty(f.defaultValue) ? parseLoose(f.defaultValue) : null);
  }

  const startOf = (st, withQuery) => valueFrom(st.field, rawStart(st, withQuery), st.defaultCountryCode || st.field.defaultCountryCode);
  const personIds = raw => (Array.isArray(raw) ? raw : [raw]).filter(v => !isEmpty(v)).map(v => String(typeof v === 'object' ? v.id : v));

  function personOf(v) {
    if (isEmpty(v)) return null;
    if (String(v) === '-2') return kit.me;
    return kit.people.get(String(typeof v === 'object' ? v.id : v)) || null;
  }

  /** A starting value in the field's own shape. One that does not fit the type is dropped, as the web does; 0 and false count as empty. */
  function valueFrom(f, raw, defaultCc) {
    const zeroish = raw === 0 || raw === false || (typeof raw === 'string' && /^(0|false)$/i.test(raw.trim()));
    if (isEmpty(raw) || zeroish) return f.dataType === DT.BOOLEAN ? false : null;

    switch (f.dataType) {
      case DT.BOOLEAN: return raw === true || String(raw).toLowerCase() === 'true';
      case DT.NUMBER: case DT.CURRENCY: return Number.isFinite(toNumber(raw)) ? String(raw) : null;
      case DT.DATETIME: {
        const word = dateWord(raw);
        const d = word || new Date(raw);
        if (Number.isNaN(d.getTime())) return null;
        return f.dateType !== 1 ? ymd(d) : localDateTime(d);
      }
      case DT.SELECT: case DT.STATUS: return optionOf(f, raw);
      case DT.MULTISELECT: return (Array.isArray(raw) ? raw : [raw]).map(v => optionOf(f, v)).filter(Boolean);
      case DT.LINK: case DT.DEPENDENCY:
        // Picks given by id only get their label from the picker call (namePicks) before they can be sent.
        return (Array.isArray(raw) ? raw : [raw])
          .map(v => (v && typeof v === 'object' ? { _id: v._id, label: v.label || '' } : { _id: String(v), label: '' }))
          .filter(r => !isEmpty(r._id));
      case DT.CHECKLIST:
        return Array.isArray(raw) ? raw.filter(i => i && typeof i === 'object').map(i => ({ label: String(i.label ?? ''), check: !!i.check })) : [];
      // "-1" is the visitor's current place: internal pages ask the browser; external pages cannot, so it stays empty.
      case DT.LOCATION: return String(raw).trim() === '-1' ? (PRIVATE ? HERE : null) : (typeof raw === 'object' && !Array.isArray(raw) ? raw : null);
      case DT.PHONE: return phoneFrom(String(raw), defaultCc);
      case DT.EMAIL: return EMAIL_RE.test(String(raw)) ? String(raw) : null;
      case DT.WEBSITE: return WEBSITE_RE.test(String(raw)) ? String(raw) : null;
      case DT.USER: return personOf(Array.isArray(raw) ? raw[0] : raw);
      case DT.MULTIUSER: return (Array.isArray(raw) ? raw : [raw]).map(personOf).filter(Boolean);
      case DT.FILE: case DT.SIGNATURE: return [];
      default: return typeof raw === 'object' ? JSON.stringify(raw) : String(raw);
    }
  }

  /** The value as the submit takes it (recipe 5); undefined leaves the key out. */
  function wire(fld, v, forFormula) {
    const f = fld.f;
    switch (f.dataType) {
      case DT.TEXT: case DT.EMAIL: case DT.WEBSITE: return isEmpty(v) ? undefined : String(v);
      case DT.NUMBER: case DT.CURRENCY: {
        const n = isEmpty(v) ? NaN : toNumber(v);
        if (!Number.isFinite(n)) return undefined;
        const places = decimalsOf(f);
        return Number(n.toFixed(places !== null ? places : (f.dataType === DT.CURRENCY ? 2 : 0)));
      }
      case DT.DATETIME: {
        if (isEmpty(v)) return undefined;
        // A date-only value goes as noon UTC of the picked day: the server turns it into the workspace's time zone
        // and keeps the day, so the day stays the same wherever the visitor and the workspace are (within 11 hours of UTC).
        if (!forFormula && fld.word && v === fld.start) return fld.word;
        if (f.dateType !== 1) return v + 'T12:00:00Z';
        return new Date(v).toISOString();
      }
      case DT.BOOLEAN: return !!v;
      case DT.SELECT: case DT.STATUS: return isEmpty(v) ? undefined : v;
      case DT.MULTISELECT: return isEmpty(v) ? undefined : v;
      case DT.PHONE: return v && v.number && normalCc(v.cc) ? '+' + DIAL[v.cc] + String(v.number).replace(/^0/, '') : undefined;
      case DT.LOCATION: return v && (v.label || v.lat !== null) ? { label: v.label || '', lat: v.lat ?? null, lng: v.lng ?? null } : undefined;
      case DT.CHECKLIST: return isEmpty(v) ? undefined : v.filter(i => i.label).map(i => ({ label: i.label, check: !!i.check }));
      case DT.FILE: case DT.SIGNATURE: return isEmpty(v) ? undefined : v;
      case DT.USER: return v ? { id: v.id, fullname: v.fullname, emailAddress: v.emailAddress } : undefined;
      case DT.MULTIUSER: return isEmpty(v) ? undefined : v.map(u => ({ id: u.id, fullname: u.fullname, emailAddress: u.emailAddress }));
      case DT.LINK: case DT.DEPENDENCY: {
        const picked = (v || []).map(r => f.dataType === DT.DEPENDENCY ? { _id: r._id, label: r.label, dependencyType: 1 } : { _id: r._id, label: r.label });
        const rows = forFormula ? [] : (fld.rows || []).map(r => ({ _tempId: r._tempId, _isNew: true, data: rowWire(fld, r, false) }));
        const all = picked.concat(rows);
        return all.length ? all : undefined;
      }
      default: return isEmpty(v) ? undefined : v;
    }
  }

  /** A new row's values: every column that can be filled (read-only columns are worked out by the server). */
  function rowWire(fld, row, forFormula) {
    const data = {};
    for (const col of fld.columns || []) {
      const cell = row.cells[String(col.id)];
      if (!cell || col.readOnly) continue;
      const w = wire(cell, cell.value, forFormula);
      if (w !== undefined) data[col.id] = w;
    }
    return data;
  }

  /** Every value the submit sends: shown fields as typed, hidden ones with their start (logic-hidden: the default). */
  function payload(forFormula) {
    const out = {};
    for (const fld of kit.fields) {
      if (fld.kind === 'calculated') continue;
      const v = fld.visible ? fld.value : (fld.formHidden ? fld.start : fld.defaultStart);
      const w = wire(fld, v, forFormula);
      if (w !== undefined) out[fld.id] = w;
    }
    return out;
  }

  // ---------- logic ----------

  function parseLogic(st) {
    if (!st.logic) return null;
    try { const l = typeof st.logic === 'string' ? JSON.parse(st.logic) : st.logic; return l && l.active ? l : null; } catch (_) { return null; }
  }

  /** A rule matches on the option id (a label never matches); an empty rule value matches an empty driver; Yes/No as "true"/"false". */
  function driverMatches(fld, filter) {
    if (!filter) return false;
    if (fld.f.dataType === DT.BOOLEAN) return String(!!fld.value) === String(filter.value ?? false);
    if (filter.value === null || filter.value === undefined || filter.value === '') return isEmpty(fld.value);
    return !isEmpty(fld.value) && String(fld.value) === String(filter.value);
  }

  /** Not hidden by logic. A field the form hides (isVisible false) still drives logic with its starting value. */
  function logicOn(fld) { return kit.logicShown.get(fld.id) !== false; }

  /**
   * Logic as the web form runs it: running a driver hides all of its targets, then shows the targets of its matching
   * entries. A field targeted by two drivers follows the driver run last (at load: form order). List-required fields
   * without a default are never targets.
   */
  function evaluateDriver(fld) {
    const targets = new Set();
    const shown = new Set();
    for (const rule of fld.logic.showFields || []) {
      for (const t of rule.fields || []) {
        const target = kit.byId.get(String(t));
        if (!target || target.neverHidden) continue;
        targets.add(String(t));
        if (logicOn(fld) && driverMatches(fld, rule.filter)) shown.add(String(t));
      }
    }
    for (const t of targets) kit.logicShown.set(t, shown.has(t));
  }

  function updateVisibility(changedDriver) {
    const drivers = kit.fields.filter(f => f.logic);
    if (!kit.logicShown || !changedDriver) kit.logicShown = new Map();
    let before = new Map(drivers.map(d => [d.id, logicOn(d)]));
    if (!changedDriver) for (const d of drivers) evaluateDriver(d);
    else if (changedDriver.logic) evaluateDriver(changedDriver);
    // Down the chain: a driver that logic hid or showed runs again.
    for (let pass = 0; pass < 10; pass++) {
      const flipped = drivers.filter(d => logicOn(d) !== before.get(d.id));
      if (!flipped.length) break;
      before = new Map(drivers.map(d => [d.id, logicOn(d)]));
      for (const d of flipped) evaluateDriver(d);
    }
    for (const fld of kit.fields) fld.visible = !fld.formHidden && (fld.neverHidden || logicOn(fld));
    for (const fld of kit.fields) if (fld.box) fld.box.hidden = !fld.visible;
    for (const sec of kit.sections || []) sec.box.hidden = !sec.fields.some(f => f.visible);
  }

  // ---------- formulas ----------

  let calcTimer = null; let calcAbort = null;
  // The headless controller's onChange: told about values the kit changes by itself. Never set under mount().
  let notify = null;
  function scheduleFormulas() {
    if (!kit.calculated.length) return;
    clearTimeout(calcTimer);
    calcTimer = setTimeout(() => runFormulas(1), 300);
  }

  async function runFormulas(again) {
    if (calcAbort) calcAbort.abort();
    calcAbort = new AbortController();
    try {
      const result = await call('POST', CALC(), {
        listId: kit.form.listId, fieldIds: kit.calculated.map(f => Number(f.id)), changedRecordValue: payload(true)
      }, null, calcAbort.signal);
      if (kit.dead) return;
      let changed = false;
      for (const fld of kit.calculated) {
        const raw = result ? result[fld.id] : null;
        const key = JSON.stringify(raw ?? null);
        if (fld.rawKey !== key) { fld.rawKey = key; fld.value = raw; changed = true; }
        if (fld.out) fld.out.textContent = formatValue(fld.f, raw) || '—';
      }
      if (changed && notify) notify(kit.calculated.map(f => f.id));
      if (changed && again > 0) runFormulas(again - 1);
    } catch (e) {
      if (e.name !== 'AbortError') for (const fld of kit.calculated) if (fld.out) fld.out.textContent = '—';
    }
  }

  function scheduleRowFormulas(fld, row) {
    if (!fld.rowCalculated.length) return;
    clearTimeout(row.calcTimer);
    row.calcTimer = setTimeout(() => runRowFormulas(fld, row), 300);
  }

  /** A new row's formulas: the linked list's id as listId, with the link field as linkedListFieldId. */
  async function runRowFormulas(fld, row) {
    if (!fld.rowCalculated.length) return;
    if (row.calcAbort) row.calcAbort.abort();
    row.calcAbort = new AbortController();
    const show = (col, v) => {
      const cell = row.cells[String(col.id)];
      cell.value = v;
      if (cell.out) cell.out.textContent = formatValue(col, v) || '—';
    };
    try {
      const result = await call('POST', CALC(), {
        listId: fld.f.linkedListId, linkedListFieldId: Number(fld.id), fieldIds: fld.rowCalculated.map(c => Number(c.id)),
        changedRecordValue: rowWire(fld, row, true)
      }, null, row.calcAbort.signal);
      for (const col of fld.rowCalculated) show(col, result ? result[col.id] : null);
    } catch (e) {
      if (e.name !== 'AbortError') for (const col of fld.rowCalculated) show(col, null);
    }
  }

  // ---------- drawing each field ----------

  /** A value changed. Form fields re-run logic and formulas; cells of new rows have their own onChange. */
  function changed(fld, value) {
    if (fld.onChange) { fld.onChange(value); return; }
    fld.value = value;
    fld.setError(null);
    updateVisibility(fld);
    scheduleFormulas();
    clearCascades(fld, kit.fields.filter(other => other.cascadeFrom === fld.id));
  }

  /** A cascade child is cleared when its source loses a record, or goes from empty to filled. */
  function clearCascades(source, children) {
    if (!LINKS.includes(source.f.dataType)) return;
    const before = source.pickIds || [];
    const now = pickIdsOf(source.value);
    source.pickIds = now;
    const shift = before.some(id => !now.includes(id)) || (!before.length && now.length > 0);
    if (shift) for (const child of children) if (!isEmpty(child.value) && child.clearPicks) child.clearPicks();
  }

  /**
   * The control for one value. `fld` is a form field or a cell of a new row: both carry f (the list field), st (the
   * form's settings; empty in a row), domId, value and required; a cell also carries ariaLabel and onChange.
   */
  function inputFor(fld) {
    const f = fld.f;
    const id = fld.domId;
    const aria = fld.ariaLabel;
    const ph = fld.st.placeholder || '';
    const text = (type, extra) => el('input', Object.assign({
      id, type, placeholder: ph, 'aria-label': aria, value: fld.value ?? '', oninput: e => changed(fld, e.target.value)
    }, extra));
    switch (f.dataType) {
      case DT.TEXT:
        if (f.allowMultiple) return el('textarea', { id, rows: 3, placeholder: ph, 'aria-label': aria, oninput: e => changed(fld, e.target.value) }, fld.value || '');
        return text('text');
      // Email, website and phone stay left to right, also on Arabic pages.
      case DT.EMAIL: return text('email', { dir: 'ltr', autocomplete: 'email' });
      case DT.WEBSITE: return text('url', { dir: 'ltr', placeholder: ph || 'https://' });
      case DT.NUMBER: case DT.CURRENCY: {
        const input = text('text', { inputmode: 'decimal' });
        const affix = affixOf(f);
        if (!affix) return input;
        const tag = el('span', { class: 'affix' }, affix);
        return el('span', { class: 'row' }, f.dataType === DT.CURRENCY ? [tag, input] : [input, tag]);
      }
      case DT.DATETIME:
        return f.dateType !== 1 ? text('date') : text('datetime-local', { step: 900 }); // 15-minute steps
      case DT.BOOLEAN:
        // The box is labelled with the field's description; the field's name is the label above it.
        return el('label', { class: 'check' }, el('input', {
          id, type: 'checkbox', 'aria-label': aria, checked: !!fld.value, onchange: e => changed(fld, e.target.checked)
        }), ' ', fld.st.description || '');
      case DT.SELECT: case DT.STATUS: {
        const status = f.dataType === DT.STATUS;
        const options = f.staticListValues || [];
        const select = el('select', { id, 'aria-label': aria },
          // "None" only when the field is not required, and never for Status; else an empty start that cannot be chosen again.
          !fld.required && !status ? el('option', { value: '' }, t('none')) : el('option', { value: '', disabled: true, hidden: true }, '—'),
          options.map(o => { const node = el('option', { value: o.id }, o.label); paint(node, o.color, status); return node; }));
        select.value = isEmpty(fld.value) ? '' : String(fld.value);
        const paintChosen = () => paint(select, (options.find(o => String(o.id) === select.value) || {}).color, status);
        paintChosen();
        select.addEventListener('change', () => { paintChosen(); changed(fld, select.value || null); });
        return select;
      }
      case DT.MULTISELECT: {
        const group = el('div', { id, class: 'choices', role: 'group', 'aria-label': aria || fld.label });
        group.append(...(f.staticListValues || []).map(o => {
          const name = el('span', { class: 'tag-text' }, o.label);
          paint(name, o.color, false);
          return el('label', { class: 'check' }, el('input', {
            type: 'checkbox', value: o.id, checked: (fld.value || []).includes(String(o.id)),
            onchange: () => changed(fld, [...group.querySelectorAll('input:checked')].map(i => i.value))
          }), ' ', name);
        }));
        return group;
      }
      case DT.PHONE: {
        // The field's country, else the visitor picks one.
        const v = fld.value || { cc: normalCc(fld.st.defaultCountryCode || f.defaultCountryCode), number: '' };
        fld.value = v;
        const select = el('select', { 'aria-label': t('country'), onchange: e => changed(fld, { cc: e.target.value, number: fld.value.number }) },
          el('option', { value: '', disabled: true, hidden: true, selected: !v.cc }, t('country')),
          countryList().map(c => el('option', { value: c.code, selected: c.code === v.cc }, c.name + ' +' + DIAL[c.code])));
        const num = el('input', {
          id, type: 'tel', dir: 'ltr', inputmode: 'tel', 'aria-label': aria, placeholder: ph || '5551112233', value: v.number,
          oninput: e => changed(fld, { cc: fld.value.cc, number: e.target.value.replace(/\D/g, '') })
        });
        return el('span', { class: 'row', dir: 'ltr' }, select, num);
      }
      case DT.LOCATION: {
        const v = fld.value || { label: '', lat: null, lng: null };
        fld.value = v;
        const set = (k, val) => changed(fld, Object.assign({}, fld.value, { [k]: val }));
        const coord = (k, label) => el('input', {
          type: 'number', step: 'any', placeholder: label, 'aria-label': label, value: v[k] ?? '',
          oninput: e => set(k, e.target.value === '' ? null : Number(e.target.value))
        });
        return el('span', { class: 'row' },
          el('input', { id, type: 'text', placeholder: t('place'), 'aria-label': aria, value: v.label || '', oninput: e => set('label', e.target.value) }),
          coord('lat', t('lat')), coord('lng', t('lng')));
      }
      case DT.CHECKLIST: return checklist(fld, id);
      case DT.FILE: return fileInput(fld, id);
      case DT.SIGNATURE: return signature(fld, id);
      case DT.LINK: case DT.DEPENDENCY: return picker(fld, id);
      case DT.USER: case DT.MULTIUSER: return userPicker(fld, id);
      default: return el('span', {});
    }
  }

  function checklist(fld, id) {
    fld.value = fld.value || [];
    // Internal forms with restrictEditingToOwner: the visitor may only tick.
    const tickOnly = PRIVATE && !!fld.f.restrictEditingToOwner;
    const list = el('div', { id, class: 'checklist', role: 'group', 'aria-label': fld.ariaLabel || fld.label });
    const update = () => changed(fld, fld.value);
    const move = (i, by) => {
      const [item] = fld.value.splice(i, 1);
      fld.value.splice(i + by, 0, item);
      update(); draw();
    };
    const draw = () => {
      const last = fld.value.length - 1;
      list.replaceChildren(...fld.value.map((item, i) => el('div', { class: 'row' },
        el('input', { type: 'checkbox', checked: !!item.check, 'aria-label': t('done'), onchange: e => { item.check = e.target.checked; update(); } }),
        el('input', { type: 'text', value: item.label, placeholder: t('item'), 'aria-label': t('item'), readonly: tickOnly, oninput: e => { item.label = e.target.value; update(); } }),
        tickOnly ? null : [
          el('button', { type: 'button', class: 'link', 'aria-label': t('moveUp'), disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
          el('button', { type: 'button', class: 'link', 'aria-label': t('moveDown'), disabled: i === last, onclick: () => move(i, 1) }, '↓'),
          el('button', { type: 'button', class: 'link', 'aria-label': t('remove'), onclick: () => { fld.value.splice(i, 1); update(); draw(); } }, '×')
        ])),
        tickOnly ? null : el('button', {
          type: 'button', class: 'link', onclick: () => {
            if (fld.value.length >= MAX_ITEMS) { fld.setError(t('atMostItems')); return; }
            fld.value.push({ label: '', check: false }); draw();
          }
        }, t('addItem')));
    };
    draw();
    return list;
  }

  // ---------- files and signatures ----------

  const fileSizes = new WeakMap(); // uploaded value -> bytes, for maxOverAllFilesSize
  const previews = new WeakMap(); // uploaded value -> { local, remote }

  /** An image preview: the picked File while uploading, then the uploaded file through the download call. */
  function previewOf(file) {
    if (!/^image\//.test(file.contentType || '')) return null;
    const known = previews.get(file) || {};
    if (!known.remote) { known.remote = uploadedUrl(file._id); previews.set(file, known); }
    const img = el('img', { alt: '' });
    if (known.local) img.src = known.local;
    known.remote.then(url => { img.src = url; }, () => { if (!known.local) img.hidden = true; });
    img.addEventListener('error', () => { if (known.local && img.src !== known.local) img.src = known.local; else img.hidden = true; });
    return img;
  }

  function uploadError(err, name) {
    if (err.kind === 'network') return t('connection');
    // UploadForPublicForm answers any refusal, a file over the plan's limit included, with a general HTTP 500.
    if (!PRIVATE) return t('uploadRefused', { name });
    return t('uploadFailed', { message: err.message });
  }

  function acceptOf(f) {
    if (f.allowedFileTypes === 1) return 'image/*';
    if (f.allowedFileTypes === 2) return 'video/*';
    if (f.allowedFileTypes === 3) return DOCUMENTS.map(x => '.' + x).join(',');
    if (f.allowedFileTypes === 4 && (f.customFileExtensions || []).length) return f.customFileExtensions.map(x => '.' + String(x).replace(/^\./, '')).join(',');
    return undefined;
  }

  function fileInput(fld, id) {
    const f = fld.f;
    fld.value = fld.value || [];
    const listBox = el('div', { class: 'files' });
    const status = el('div', { class: 'hint', role: 'status' });
    const draw = () => listBox.replaceChildren(...fld.value.map((file, i) => el('div', { class: 'file' },
      previewOf(file), file.fileName,
      el('button', { type: 'button', class: 'link', 'aria-label': t('remove') + ' ' + file.fileName, onclick: () => { fld.value.splice(i, 1); changed(fld, fld.value); draw(); } }, '×'))));
    const input = el('input', {
      id, type: 'file', multiple: f.allowMultiple !== false, accept: acceptOf(f), 'aria-label': fld.ariaLabel,
      onchange: async e => {
        const chosen = [...e.target.files];
        e.target.value = '';
        for (const file of chosen) {
          const problem = fileProblem(f, fld.value, file);
          if (problem && !kit.skipClientChecks) { fld.setError(problem); continue; }
          const local = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
          const thumb = local ? el('img', { src: local, alt: '' }) : null;
          if (thumb) { thumb.style.maxWidth = '48px'; thumb.style.maxHeight = '48px'; }
          status.replaceChildren(...[thumb, ' ' + t('uploading', { name: file.name })].filter(Boolean));
          try {
            const value = await upload(file);
            if (value) {
              fileSizes.set(value, file.size);
              previews.set(value, { local });
              if (f.allowMultiple === false) fld.value.length = 0;
              fld.value.push(value);
              changed(fld, fld.value);
            }
          } catch (err) { fld.setError(uploadError(err, file.name)); }
          status.replaceChildren();
          draw();
        }
      }
    });
    draw();
    return el('div', {}, input, status, listBox);
  }

  /** What the web form checks before an upload; the server checks only part of it. */
  function fileProblem(f, current, file) {
    const kept = f.allowMultiple === false ? [] : current; // one file: a new file replaces the old one
    const count = kept.length + 1;
    if (f.maxFilesCount && count > f.maxFilesCount) return t('atMostFiles', { n: f.maxFilesCount });
    if (count > MAX_FILES) return t('atMostFiles', { n: MAX_FILES });
    if (f.maxFileSize && file.size > f.maxFileSize) return t('tooBig', { name: file.name });
    if (f.maxOverAllFilesSize && kept.reduce((sum, v) => sum + (fileSizes.get(v) || 0), 0) + file.size > f.maxOverAllFilesSize) return t('tooBigTogether');
    const dot = file.name.lastIndexOf('.');
    const ext = dot >= 0 ? file.name.slice(dot + 1).toLowerCase() : '';
    const type = file.type || '';
    if (f.allowedFileTypes === 1 && !type.startsWith('image/')) return t('notImage', { name: file.name });
    if (f.allowedFileTypes === 2 && !type.startsWith('video/')) return t('notVideo', { name: file.name });
    if (f.allowedFileTypes === 3 && !DOCUMENTS.includes(ext)) return t('notDocument', { name: file.name });
    if (f.allowedFileTypes === 4 && (f.customFileExtensions || []).length &&
        !f.customFileExtensions.some(x => ext === String(x).replace(/^\./, '').toLowerCase())) {
      return t('notAllowed', { name: file.name });
    }
    return null;
  }

  const FONT_FAMILY = 'WorkiomSignature';

  async function fontDataUrl(path) {
    const res = await fetch(path, { credentials: 'omit' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const ext = path.split('.').pop().toLowerCase();
    const type = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf' }[ext];
    const blob = new Blob([await res.arrayBuffer()], { type });
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  /**
   * The signature font named by options.signatureFont: a font file bundled with the page, by relative path (an
   * absolute path points at the workspace root). The page shows it through @font-face, and the uploaded SVG embeds it
   * as a data: URL so the signature looks the same wherever it is shown (recipe 9). It must cover the names' scripts,
   * Arabic too. Without it the kit offers Draw mode only.
   */
  function signatureFont() {
    if (kit.signatureFont !== undefined) return kit.signatureFont;
    const path = kit.options.signatureFont;
    if (typeof path !== 'string' || !/^[\w\-.][\w\-./]*\.(woff2|woff|ttf|otf)$/i.test(path)) return (kit.signatureFont = null);
    const url = env.asset(path);
    if (env.page) document.head.append(el('style', {}, "@font-face { font-family: '" + FONT_FAMILY + "'; src: url('" + path + "'); font-display: block; }"));
    else if (window.FontFace && document.fonts) {
      // A shadow root ignores @font-face: the font goes on the document, and goes again with the mount.
      kit.face = new FontFace(FONT_FAMILY, "url('" + url + "')", { display: 'block' });
      document.fonts.add(kit.face);
      kit.face.load().catch(() => { /* Type mode then shows the fallback font */ });
    }
    const data = fontDataUrl(url);
    data.catch(() => { /* handled where the font is used */ });
    return (kit.signatureFont = { data });
  }

  function typedSvg(name, fontData) {
    const size = Math.max(14, Math.min(44, Math.floor(640 / Math.max(1, [...name].length))));
    return '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="120" viewBox="0 0 360 120">' +
      '<defs><style>@font-face { font-family: \'' + FONT_FAMILY + '\'; src: url("' + fontData + '"); }</style></defs>' +
      '<text x="180" y="60" dominant-baseline="middle" text-anchor="middle" font-family="' + FONT_FAMILY + '" font-size="' + size +
      '" fill="black">' + xml(name) + '</text></svg>';
  }

  function drawnSvg(strokes) {
    const paths = strokes.map(s => '<path d="M' + s.map(p => p.join(' ')).join(' L') + '" fill="none" stroke="black" stroke-width="2"/>').join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="120" viewBox="0 0 360 120">' + paths + '</svg>';
  }

  function signature(fld, id) {
    fld.value = fld.value || [];
    const font = signatureFont();
    // Type mode needs the bundled font. With it, the start mode is the form's `format`, else the list field's, else
    // Type, and the visitor may switch; without it, Draw only.
    let mode = font && !/^draw$/i.test(String(fld.st.format || fld.f.format || '')) ? 'Type' : 'Draw';
    const preview = el('div', { class: 'sig-preview', dir: 'auto', 'aria-hidden': 'true' });
    preview.style.fontFamily = "'" + FONT_FAMILY + "', cursive";
    const name = el('input', {
      id, type: 'text', autocomplete: 'name', placeholder: t('signName'), 'aria-label': fld.ariaLabel,
      oninput: () => { preview.textContent = name.value; }
    });
    const typePane = el('div', {}, name, preview);
    const canvas = el('canvas', { id: id + '-pad', width: 360, height: 120, class: 'pad', role: 'img', 'aria-label': t('signHere') });
    const drawPane = el('div', {}, canvas);
    const ctx = canvas.getContext('2d');
    ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.strokeStyle = 'black';
    let strokes = []; let current = null;
    // The canvas may be drawn smaller than 360 px (phones): map the pointer back to canvas pixels.
    const point = e => {
      const r = canvas.getBoundingClientRect();
      return [Math.round((e.clientX - r.left) * canvas.width / r.width), Math.round((e.clientY - r.top) * canvas.height / r.height)];
    };
    canvas.addEventListener('pointerdown', e => {
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* the stroke still ends on pointerup */ }
      current = [point(e)]; strokes.push(current); ctx.beginPath(); ctx.moveTo(...current[0]);
    });
    canvas.addEventListener('pointermove', e => { if (!current) return; const p = point(e); current.push(p); ctx.lineTo(...p); ctx.stroke(); });
    canvas.addEventListener('pointerup', () => { current = null; });
    canvas.addEventListener('pointercancel', () => { current = null; });

    const typeButton = el('button', { type: 'button', onclick: () => setMode('Type') }, t('signType'));
    const drawButton = el('button', { type: 'button', onclick: () => setMode('Draw') }, t('signDraw'));
    const modes = font ? el('div', { class: 'modes', role: 'group' }, typeButton, drawButton) : null;
    const setMode = m => {
      mode = m;
      typePane.hidden = m !== 'Type';
      drawPane.hidden = m !== 'Draw';
      typeButton.setAttribute('aria-pressed', String(m === 'Type'));
      drawButton.setAttribute('aria-pressed', String(m === 'Draw'));
    };
    setMode(mode);
    // The font file cannot be read: Draw only.
    const drawOnly = () => { if (modes) modes.hidden = true; setMode('Draw'); };
    if (font) font.data.catch(drawOnly);

    const status = el('span', { class: 'hint', role: 'status' });
    const save = el('button', {
      type: 'button', onclick: async () => {
        const typed = name.value.trim();
        if (mode === 'Type' ? !typed : !strokes.length) { fld.setError(t('signFirst')); return; }
        let svg;
        if (mode === 'Type') {
          try { svg = typedSvg(typed, await font.data); } catch (_) { drawOnly(); fld.setError(t('signFirst')); return; }
        } else svg = drawnSvg(strokes);
        status.textContent = t('saving');
        try {
          const value = await upload(new File([svg], 'signature.svg', { type: 'image/svg+xml' }));
          fld.value = value ? [value] : [];
          status.textContent = t('signed');
          changed(fld, fld.value);
        } catch (err) { fld.setError(uploadError(err, 'signature.svg')); status.textContent = ''; }
      }
    }, t('saveSignature'));
    const clear = el('button', {
      type: 'button', class: 'link', onclick: () => {
        strokes = []; ctx.clearRect(0, 0, canvas.width, canvas.height);
        name.value = ''; preview.textContent = ''; status.textContent = '';
        changed(fld, []);
      }
    }, t('clear'));
    return el('div', {}, modes, font ? typePane : null, drawPane, el('div', { class: 'row' }, save, clear, status));
  }

  // ---------- pickers ----------

  const fieldCache = new Map();
  async function displayFields(listId, ids) {
    const key = listId + ':' + ids.join(',');
    if (!fieldCache.has(key)) fieldCache.set(key, fieldsOf(listId, ids).then(list => new Map(list.map(c => [String(c.id), c]))));
    return fieldCache.get(key);
  }

  /** Records given by id only (link variables, defaults) are named with the picker call; ids it does not return are dropped. */
  async function namePicks(lookupId, listId, picks) {
    const unnamed = picks.filter(r => !r.label || r.label === r._id);
    if (!unnamed.length) return picks;
    const names = new Map();
    try {
      const list = await listOf(listId);
      const primary = list.fields.find(x => x.isPrimary);
      const page = await call('POST', '/api/services/app/Data/LookupForPublicForm?' + linkQuery() + '&isMobile=false', {
        linkedListFieldId: Number(lookupId), ids: unnamed.map(r => r._id), idsFilterOperator: 0, maxResultCount: 100, skipCount: 0
      });
      for (const item of page.items || []) { const label = primaryText(primary, item); if (label) names.set(item._id, label); }
    } catch (_) { /* nothing could be named: those picks are dropped below */ }
    // A pick that cannot be named is dropped: a record id or an empty text is never sent as a label.
    return picks.filter(r => !unnamed.includes(r) || names.has(r._id)).map(r => (unnamed.includes(r) ? { _id: r._id, label: names.get(r._id) } : r));
  }

  /** A record's primary text, or '' when it has none that can be shown. */
  function primaryText(primary, item) {
    const v = primary ? item[primary.id] : null;
    return v === null || v === undefined || typeof v === 'object' || !String(v).trim() ? '' : String(v);
  }

  /** Names a form field's picks, and its starting values too (a hidden field is sent with them). */
  async function nameRecords(fld) {
    const all = [...(fld.value || []), ...(fld.start || []), ...(fld.defaultStart || [])];
    const named = await namePicks(fld.id, fld.f.linkedListId, all);
    if (named === all) return;
    const byId = new Map(named.map(r => [r._id, r]));
    const fix = list => (list || []).filter(r => byId.has(r._id)).map(r => byId.get(r._id));
    fld.value = fix(fld.value);
    fld.start = fix(fld.start);
    fld.defaultStart = fix(fld.defaultStart);
    fld.pickIds = pickIdsOf(fld.value);
    if (fld.drawChips) fld.drawChips();
    if (notify) notify([fld.id]);
  }

  /**
   * The picker's filter: only records not linked yet, unless one record may have many links (relation 1 or 3), then
   * the cascade's source. null: the source holds only new rows, so nothing may be offered yet.
   */
  function pickerFilter(fld, list) {
    const f = fld.f;
    const filter = [];
    if (![1, 3].includes(f.relationType) && f.linkedFieldId) filter.push({ fieldId: f.linkedFieldId, operator: 7 });
    const source = fld.cascadeSource();
    // The cascade goes through this list's link to the source's list; without one, the picker is a plain one.
    const back = source && list.fields.find(x => LINKS.includes(x.dataType) && x.linkedListId === source.f.linkedListId);
    if (back) {
      const sourceIds = pickIdsOf(source.value);
      if (sourceIds.length) filter.push({ fieldId: back.id, operator: 1, value: sourceIds });
      else if ((source.rows || []).length) return null;
    }
    return filter;
  }

  /** The picker call (isMobile=false), searching the primary text; the records already picked are left out. */
  function lookupPage(fld, text, filter, primary) {
    return call('POST', '/api/services/app/Data/LookupForPublicForm?' + linkQuery() + '&isMobile=false', {
      linkedListFieldId: Number(fld.lookupId), quickSearch: text, maxResultCount: 20, skipCount: 0,
      ids: fld.value.map(r => r._id), idsFilterOperator: 1, filter, sorting: primary ? primary.id + ' ASC' : ''
    });
  }

  /**
   * The picker's results: records with a primary text (one without cannot be named, so it is not offered), their
   * display fields shown by type, and the status. Task lists show the status first; Task and Process lists grey out
   * closed records (they can still be picked).
   */
  async function describeResults(fld, page, primary) {
    const info = fld.st.formFieldListInfo || {};
    const statusId = info.statusFieldId ? String(info.statusFieldId) : null;
    const projected = (info.projectedFieldIds || []).map(String).filter(pid => pid !== statusId);
    const wanted = projected.concat(statusId ? [statusId] : []);
    const cols = wanted.length ? await displayFields(fld.f.linkedListId, wanted) : new Map();
    const taskList = info.listType === 1;
    const greyClosed = info.listType === 1 || info.listType === 2;
    return (page.items || []).filter(item => primaryText(primary, item)).map(item => {
      const status = statusId ? optionInfo(cols.get(statusId), item[statusId]) : null;
      return {
        _id: item._id, label: primaryText(primary, item),
        extra: projected.map(pid => formatValue(cols.get(pid), item[pid])).filter(Boolean).join(' · '),
        status, closed: !!(greyClosed && status && status.isClosed), statusFirst: taskList
      };
    });
  }

  /** Adds a pick; a single link replaces its pick and its new row. false: the field already holds the most links. */
  function addPick(fld, recordId, label) {
    const single = fld.f.allowMultiple === false;
    if (!single && fld.value.length + fld.rows.length >= MAX_LINKS) return false;
    if (single) { fld.value = []; fld.rows.length = 0; if (fld.drawRows) fld.drawRows(); }
    fld.value.push({ _id: recordId, label });
    return true;
  }

  /** A record picker, for a form field or a cell of a new row (linkedListFieldId is then the column's id). */
  function picker(fld, id) {
    const f = fld.f;
    fld.value = fld.value || [];
    fld.rows = fld.rows || [];
    const single = f.allowMultiple === false;
    // allowSelectLinkedRecords false: only the defaults may be chosen (the server offers only them). The web hides
    // picking only when new records are allowed.
    const canPick = fld.st.allowSelectLinkedRecords !== false || !fld.st.allowCreateLinkedRecords;
    const chips = el('div', { class: 'chips' });
    const results = el('div', { class: 'results', role: 'listbox' });
    const search = el('input', { id, type: 'search', placeholder: t('search'), 'aria-label': fld.ariaLabel, autocomplete: 'off', hidden: !canPick });
    let timer = null;

    const drawChips = () => chips.replaceChildren(...fld.value.map((r, i) => el('span', { class: 'chip' }, r.label,
      el('button', { type: 'button', class: 'link', 'aria-label': t('remove') + ' ' + r.label, onclick: () => { fld.value.splice(i, 1); changed(fld, fld.value); drawChips(); } }, '×'))));
    fld.clearPicks = () => { fld.value = []; drawChips(); changed(fld, fld.value); };
    fld.drawChips = drawChips;

    const pickRecord = (recordId, label) => {
      clearTimeout(timer);
      if (!addPick(fld, recordId, label)) { fld.setError(t('tooManyLinks')); return; }
      results.replaceChildren(); search.value = '';
      changed(fld, fld.value); drawChips();
    };

    const find = async () => {
      try {
        const list = await listOf(f.linkedListId);
        const primary = list.fields.find(x => x.isPrimary);
        const filter = pickerFilter(fld, list);
        if (filter === null) { results.replaceChildren(el('div', { class: 'hint' }, t('pickFirst', { name: fld.cascadeSource().label }))); return; }
        if (search.getRootNode().activeElement !== search) return;
        const page = await lookupPage(fld, search.value.trim(), filter, primary);
        const items = await describeResults(fld, page, primary);
        results.replaceChildren(...items.map(item => {
          const tag = item.status ? el('span', { class: 'tag' }, item.status.label) : null;
          if (tag) paint(tag, item.status.color, true);
          return el('button', {
            type: 'button', class: 'result' + (item.closed ? ' closed' : ''), role: 'option', 'data-id': item._id,
            onclick: () => pickRecord(item._id, item.label)
          }, item.statusFirst ? tag : null, item.label, item.extra ? el('small', {}, ' ' + item.extra) : null, item.statusFirst ? null : tag);
        }), ...(items.length ? [] : [el('div', { class: 'hint' }, t('nothingFound'))]));
      } catch (e) { results.replaceChildren(el('div', { class: 'error' }, t('searchFailed', { message: e.message }))); }
    };
    search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(find, 250); });
    search.addEventListener('focus', find);
    search.addEventListener('blur', () => setTimeout(() => { if (search.getRootNode().activeElement !== search) results.replaceChildren(); }, 200));

    drawChips();
    const parts = [chips, search, results];
    if (!fld.inRow && fld.st.allowCreateLinkedRecords) parts.push(newRows(fld, single));
    return el('div', { class: 'picker' }, parts);
  }

  // ---------- new linked records ----------

  function newRows(fld, single) {
    fld.columns = [];
    fld.rowCalculated = [];
    const table = el('table', { hidden: true });
    const draw = () => {
      const cols = fld.columns.filter(c => !c.hiddenColumn);
      const head = el('tr', {}, cols.map(c => el('th', { scope: 'col' }, c.name, c.required ? el('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null)), el('th', {}, ''));
      table.replaceChildren(el('thead', {}, head), el('tbody', {}, fld.rows.map((row, i) => el('tr', { 'data-temp-id': row._tempId },
        cols.map(col => cellTd(row, col)),
        el('td', {}, el('button', { type: 'button', class: 'link', 'aria-label': t('removeRow'), onclick: () => { fld.rows.splice(i, 1); draw(); changed(fld, fld.value); } }, '×'))))));
      table.hidden = !fld.rows.length;
    };
    const add = el('button', {
      type: 'button', hidden: true, onclick: async () => {
        if (fld.rows.length >= MAX_NEW_ROWS) { fld.setError(t('atMostRows')); return; }
        if (single && (fld.rows.length + fld.value.length) >= 1) { fld.setError(t('onlyOne')); return; }
        if (fld.rows.length + fld.value.length >= MAX_LINKS) { fld.setError(t('tooManyLinks')); return; }
        add.disabled = true;
        try {
          const row = await newRow(fld);
          fld.rows.push(row);
          draw(); changed(fld, fld.value);
          runRowFormulas(fld, row);
        } finally { add.disabled = false; }
      }
    }, t('newRecord', { name: fld.f.name || fld.label }));
    fld.drawRows = draw;
    fld.rowsReady = (async () => {
      try {
        const list = await listOf(fld.f.linkedListId);
        // The columns: the primary field first, then createFieldIds in order, then the linked list's required fields.
        const order = [];
        const want = id => { if (id !== null && id !== undefined && !order.includes(String(id))) order.push(String(id)); };
        const primary = list.fields.find(x => x.isPrimary);
        if (primary) want(primary.id);
        (fld.st.createFieldIds || []).forEach(want);
        list.fields.filter(x => x.isRequired).forEach(x => want(x.id));
        const columns = await fieldsOf(fld.f.linkedListId, order);
        columns.sort((a, b) => order.indexOf(String(a.id)) - order.indexOf(String(b.id)));
        const back = String(fld.f.linkedFieldId || '');
        for (const c of columns) {
          c.readOnly = isReadOnly(c);
          // Not shown: AutoNumber, Count, ProgressBar (and unknown types), the back link, people on external forms.
          c.hiddenColumn = !KNOWN.has(c.dataType) || String(c.id) === back || (!PRIVATE && PEOPLE.includes(c.dataType));
          c.required = !c.hiddenColumn && !c.readOnly && !!(c.isPrimary || c.isRequired);
        }
        fld.columns = columns;
        fld.rowCalculated = columns.filter(c => c.readOnly && !c.isAIField && !c.hiddenColumn);
        // If a required column cannot be filled, no new rows are offered.
        add.hidden = columns.some(c => c.isRequired && (c.hiddenColumn || c.readOnly));
        draw();
      } catch (_) { add.hidden = true; }
    })();
    return el('div', { class: 'rows' }, table, add);
  }

  /** A new row starts with each column's own (list) defaults, resolved before the row is drawn. */
  async function newRow(fld) {
    const row = { _tempId: 'tmp_' + uuid(), cells: {} };
    const usable = fld.columns.filter(c => !c.hiddenColumn);
    await loadPeople(usable.filter(c => PEOPLE.includes(c.dataType)).flatMap(c => personIds(parseLoose(c.defaultValue))));
    for (const col of usable) {
      const raw = col.readOnly || isEmpty(col.defaultValue) ? null : parseLoose(col.defaultValue);
      let start = col.readOnly ? null : valueFrom(col, raw, col.defaultCountryCode);
      if (start === HERE) start = null; // rows do not ask for the current place
      if (LINKS.includes(col.dataType) && start && start.length) start = await namePicks(col.id, col.linkedListId, start);
      const word = col.dataType === DT.DATETIME && /^-\d+$/.test(String(raw ?? '').trim()) ? String(raw).trim() : null;
      row.cells[String(col.id)] = cellOf(fld, row, col, start, word);
    }
    return row;
  }

  function cellOf(fld, row, col, start, word) {
    const cell = {
      f: col, st: {}, id: String(col.id), lookupId: col.id, inRow: true, label: col.name, ariaLabel: col.name,
      domId: 'r' + row._tempId + '-' + col.id, required: col.required, start, word, value: copy(start), rows: [], error: null
    };
    cell.pickIds = pickIdsOf(cell.value);
    // Cascades inside a row: the source is another column of the same row.
    cell.cascadeSource = () => {
      const src = col.cascadedFromFieldId ? row.cells[String(col.cascadedFromFieldId)] : null;
      return src && LINKS.includes(src.f.dataType) ? src : null;
    };
    cell.onChange = value => {
      cell.value = value;
      cell.setError(null);
      fld.setError(null);
      clearCascades(cell, Object.values(row.cells).filter(c => String(c.f.cascadedFromFieldId || '') === cell.id));
      scheduleRowFormulas(fld, row);
    };
    cell.setError = msg => {
      cell.error = msg || null;
      if (!cell.td) return;
      cell.td.classList.toggle('bad', !!msg);
      cell.td.querySelectorAll('.cell-error').forEach(n => n.remove());
      if (msg) cell.td.append(el('div', { class: 'error cell-error', role: 'alert' }, msg));
    };
    return cell;
  }

  function cellTd(row, col) {
    const cell = row.cells[String(col.id)];
    cell.td = el('td', { 'data-column': col.id });
    if (col.readOnly) {
      cell.out = el('output', { 'aria-label': col.name }, formatValue(col, cell.value) || '—');
      cell.td.append(cell.out);
    } else cell.td.append(inputFor(cell));
    cell.setError(cell.error);
    return cell.td;
  }

  // ---------- people ----------

  function userPicker(fld, id) {
    const multi = fld.f.dataType === DT.MULTIUSER;
    const chips = el('div', { class: 'chips' });
    const results = el('div', { class: 'results' });
    const search = el('input', { id, type: 'search', placeholder: t('findPerson'), 'aria-label': fld.ariaLabel, autocomplete: 'off' });
    const list = () => (multi ? (fld.value || []) : (fld.value ? [fld.value] : []));
    const draw = () => chips.replaceChildren(...list().map(u => el('span', { class: 'chip' }, u.fullname,
      el('button', { type: 'button', class: 'link', 'aria-label': t('remove') + ' ' + u.fullname, onclick: () => { changed(fld, multi ? fld.value.filter(x => x.id !== u.id) : null); draw(); } }, '×'))));
    let timer = null;
    search.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        try {
          const found = await users(search.value.trim());
          // Names only: a person's email is never shown.
          results.replaceChildren(...found.map(u => el('button', {
            type: 'button', class: 'result', onclick: () => { changed(fld, multi ? [...(fld.value || []).filter(x => x.id !== u.id), u] : u); results.replaceChildren(); search.value = ''; draw(); }
          }, u.fullname)));
        } catch (e) { results.replaceChildren(el('div', { class: 'error' }, e.message)); }
      }, 250);
    });
    draw();
    return el('div', { class: 'picker' }, chips, search, results);
  }

  // ---------- checks before submit ----------

  function emptyValue(h) {
    const v = h.value;
    switch (h.f.dataType) {
      case DT.PHONE: return !(v && v.number);
      case DT.LINK: case DT.DEPENDENCY: return isEmpty(v) && !(h.rows || []).length;
      case DT.LOCATION: return !(v && String(v.label || '').trim());
      case DT.BOOLEAN: return false; // false counts as filled, so a required box need not be ticked
      case DT.CHECKLIST: return !(v || []).some(i => String(i.label || '').trim());
      default: return isEmpty(v) || (typeof v === 'string' && !v.trim()); // only spaces is empty on the server too
    }
  }

  function problemOf(h, required) {
    if (emptyValue(h)) return required ? t('required') : null;
    const v = h.value;
    switch (h.f.dataType) {
      case DT.EMAIL: return EMAIL_RE.test(v) ? null : t('badEmail');
      case DT.WEBSITE: return WEBSITE_RE.test(v) ? null : t('badWebsite');
      case DT.PHONE: return phoneProblem(v);
      case DT.NUMBER: case DT.CURRENCY: return Number.isFinite(toNumber(v)) ? null : t('badNumber');
      case DT.LINK: case DT.DEPENDENCY: return (v || []).length + (h.rows || []).length > MAX_LINKS ? t('tooManyLinks') : null;
      default: return null;
    }
  }

  function clearErrors() {
    for (const fld of kit.fields) {
      fld.setError(null);
      for (const row of fld.rows || []) for (const cell of Object.values(row.cells)) cell.setError(null);
    }
  }

  function check() {
    clearErrors();
    let ok = true;
    for (const fld of kit.fields) {
      if (!fld.visible || fld.kind === 'calculated') continue;
      const problem = problemOf(fld, fld.required);
      if (problem) { fld.setError(problem); ok = false; continue; }
      let rowsBad = false;
      for (const row of fld.rows || []) for (const col of fld.columns || []) {
        const cell = row.cells[String(col.id)];
        if (!cell || col.readOnly) continue;
        const cellProblem = problemOf(cell, col.required);
        if (cellProblem) { cell.setError(cellProblem); rowsBad = true; }
      }
      if (rowsBad) { fld.setError(t('rowAttention')); ok = false; }
    }
    return ok;
  }

  /** A server error on a new row: under its cell when the answer names the column, else on the field. */
  function markCell(fld, tempId, columnId, message) {
    const row = (fld.rows || []).find(r => r._tempId === tempId);
    const cell = row && columnId ? row.cells[String(columnId)] : null;
    if (cell) cell.setError(message);
    const note = cell ? t('rowAttention') : message;
    if (!(fld.error || '').includes(note)) fld.setError((fld.error ? fld.error + ' ' : '') + note);
  }

  function focusFirstError() {
    const box = kit.root.querySelector('.field.bad');
    const scope = box ? (box.querySelector('td.bad') || box) : null;
    const target = scope && [...scope.querySelectorAll('input, select, textarea, button')]
      .find(n => !n.disabled && n.type !== 'hidden' && n.getClientRects().length);
    (target || kit.banner).focus();
  }

  // ---------- submit ----------

  function showBanner(text) {
    kit.banner.className = 'banner error';
    kit.banner.textContent = text;
  }

  /**
   * Sends the values once, with the Idempotency-Key kept across retries and refusals; a new key only after a success
   * (or a cleared form). 409: the same send is still running, so it waits and sends again with the same key, up to
   * 5 tries. Resolves with the saved record (never show it), or throws the call's error.
   */
  async function send(data) {
    if (PREVIEW) { await sleep(400); kit.savedId = null; return null; }
    kit.key = kit.key || uuid();
    const path = PRIVATE ? '/api/services/app/Data/SubmitPrivateForm?formId=' + enc(kit.form.id)
      : '/api/services/app/Data/SubmitPublicForm?formToken=' + enc(TOKEN);
    for (let tries = 1; ; tries++) {
      try {
        const saved = await call('POST', path, data, { 'Idempotency-Key': kit.key });
        kit.key = null;
        kit.savedId = saved && saved._id;
        return saved;
      } catch (err) {
        const e = err.error || {};
        if (err.kind === 'server' && e.code === 409 && !(e.validationErrors || []).length && tries < 5) { await sleep(1500); continue; }
        throw err;
      }
    }
  }

  async function submit(body) {
    kit.banner.className = 'banner'; kit.banner.textContent = '';
    clearErrors();
    if (!body && !kit.skipClientChecks && !check()) { showBanner(t('fixFields')); focusFirstError(); return { ok: false, stage: 'client' }; }
    const sendButton = kit.sendButton;
    sendButton.disabled = true; sendButton.textContent = t('sending');
    const data = body || payload(false);
    kit.sent = data;
    try {
      await send(data);
    } catch (err) {
      sendButton.disabled = false; sendButton.textContent = kit.sendText;
      return failed(err);
    }
    kit.root.replaceChildren(el('div', { class: 'done', role: 'status' }, markdown(kit.form.submissionMessage || t('sent')),
      PREVIEW ? el('p', { class: 'preview-note' }, t('previewNote')) : null));
    setState('SUBMITTED');
    return PREVIEW ? { ok: true, id: null, preview: true } : { ok: true, id: kit.savedId };
  }

  /** Reads a refused send in the recipe's order: validation errors, then error.code, then error.message. The answers are kept. */
  function readError(err) {
    if (err.kind === 'network') return { ok: false, stage: 'network', message: t('connection'), fieldErrors: [] };
    const e = err.error || {};
    const message = e.message || err.message || '';
    const validation = e.validationErrors || [];
    if (validation.length) {
      const general = [];
      const fieldErrors = [];
      for (const v of validation) {
        const m = {};
        for (const member of v.members || []) { const i = member.indexOf('='); if (i > 0) m[member.slice(0, i)] = member.slice(i + 1); }
        const fld = m.fieldId && kit.byId.get(String(m.fieldId));
        if (fld) fieldErrors.push({ fieldId: fld.id, tempId: m.tempId || null, columnId: m.innerFieldId || null, message: v.message });
        else general.push(v.message);
      }
      return { ok: false, stage: 'server', status: err.status, error: e, message: general.length ? general.join(' ') : t('fixFields'), fieldErrors };
    }
    let text = message;
    let stage = 'server';
    if (e.code === 409) { text = message || t('stillSending'); stage = 'in-progress'; }
    else if (e.code === 429) { text = message || t('tooManySends'); stage = 'rate-limit'; }
    else if (e.code === 423) text = t('readOnly');
    else if (e.code === 601 || e.code === 602) text = message;
    // FormIsDisabled is a raw key; on an external page it comes with HTTP 401 and does not mean "sign in".
    else if (/FormIsDisabled/.test(message)) text = t('closed');
    else if (err.status === 401) text = PRIVATE ? t('signIn') : t('changed');
    return { ok: false, stage, status: err.status, error: e, message: text || t('unavailable'), fieldErrors: [] };
  }

  /** Shows a refused send: errors on fields, rows and cells from `members`, the rest above the Send button. The answers are kept. */
  function failed(err) {
    const r = readError(err);
    for (const fe of r.fieldErrors) {
      const fld = kit.byId.get(fe.fieldId);
      if (fe.tempId) markCell(fld, fe.tempId, fe.columnId, fe.message);
      else fld.setError(fe.message);
    }
    showBanner(r.message);
    focusFirstError();
    return r.stage === 'network' ? { ok: false, stage: 'network' } : { ok: false, stage: r.stage, status: r.status, error: r.error };
  }

  // ---------- mount ----------

  function closed(expired) {
    kit.root.replaceChildren(el('div', { class: 'banner', role: 'status' }, el('p', {}, t('closed')), expired ? el('p', {}, t('expired')) : null));
    setState('CLOSED');
  }

  /** The cover and the logo show only on external pages that are not embedded. */
  function header(form, title) {
    const brandOn = !PRIVATE && !EMBEDDED;
    const parts = [];
    const coverColor = validColor(form.backgroundColor) ? form.backgroundColor : null;
    if (brandOn && (form.backgroundImage || coverColor)) {
      const cover = el('div', { class: 'cover' });
      if (coverColor) cover.style.background = coverColor;
      if (form.backgroundImage) cover.append(formImage(form.backgroundImage, 'cover-img', () => { if (!coverColor) cover.hidden = true; }));
      parts.push(cover);
    }
    if (brandOn && form.companyLogo) parts.push(formImage(form.companyLogo, 'logo'));
    parts.push(el('h1', {}, title));
    if (form.description) parts.push(markdown(form.description));
    return el('header', {}, parts);
  }

  function sectionImage(s) {
    const figure = el('figure', { class: 'section-image' });
    figure.append(formImage(s.image, '', () => { figure.hidden = true; }));
    if (s.imageCaption) figure.append(el('figcaption', { class: 'hint' }, s.imageCaption));
    return figure;
  }

  /** A field's state without its controls: what mount draws and what the headless controller hands out. */
  function fieldModel(st) {
    const f = st.field;
    if (!f || f.isSystemField || !KNOWN.has(f.dataType)) return null;
    if (!PRIVATE && PEOPLE.includes(f.dataType)) return null;
    const start = startOf(st, true);
    const defaultStart = startOf(st, false);
    const listRequired = f.isRequired || (f.isPrimary && !f.isComputed);
    const fld = {
      st, f, id: String(st.fieldId), domId: 'f' + st.fieldId, label: st.name || f.name, kind: kindOf(f),
      start: start === HERE ? null : start, defaultStart: defaultStart === HERE ? null : defaultStart,
      hereStart: start === HERE, hereDefault: defaultStart === HERE,
      logic: parseLogic(st), cascadeFrom: f.cascadedFromFieldId ? String(f.cascadedFromFieldId) : null, error: null, rawKey: 'null'
    };
    fld.value = copy(fld.start);
    fld.formHidden = !(st.isVisible || (listRequired && isEmpty(fld.start)));
    fld.required = !!(st.isRequired || listRequired);
    fld.neverHidden = !!f.isRequired && isEmpty(st.defaultValue) && isEmpty(f.defaultValue);
    fld.word = dateWordOf(st);
    fld.lookupId = fld.id;
    fld.pickIds = pickIdsOf(fld.value);
    fld.cascadeSource = () => (fld.cascadeFrom && kit.byId.get(fld.cascadeFrom)) || null;
    kit.fields.push(fld); kit.byId.set(fld.id, fld);
    return fld;
  }

  function buildField(st) {
    const fld = fieldModel(st);
    if (!fld) return null;
    const f = fld.f;
    const errorBox = el('div', { class: 'error', role: 'alert' });
    fld.setError = msg => { fld.error = msg; errorBox.textContent = msg || ''; if (fld.box) fld.box.classList.toggle('bad', !!msg); };
    if (fld.kind === 'calculated') { fld.out = el('output', { id: fld.domId }, '—'); fld.control = fld.out; }
    else fld.control = inputFor(fld);
    fld.redraw = () => { const fresh = inputFor(fld); fld.control.replaceWith(fresh); fld.control = fresh; };
    const label = el('label', { for: fld.domId }, fld.label, fld.required ? el('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null);
    const help = st.description && f.dataType !== DT.BOOLEAN ? el('div', { class: 'hint' }, st.description) : null;
    fld.box = el('div', { class: 'field', 'data-field-id': fld.id, 'data-name': fld.label }, label, help, fld.control, errorBox);
    return fld;
  }

  /** Location "-1" on an internal page: the browser's current place, if the visitor allows it and has typed nothing. */
  function askHere(fld) {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(pos => {
      const here = { label: CURRENT_LOCATION, lat: pos.coords.latitude, lng: pos.coords.longitude };
      if (fld.hereStart) fld.start = here;
      if (fld.hereDefault) fld.defaultStart = here;
      const v = fld.value;
      if (fld.hereStart && !(v && (v.label || v.lat !== null))) { fld.value = copy(here); fld.redraw(); }
    }, () => { /* refused: the field stays empty */ });
  }

  let renderGen = 0;

  /** Draws the form from the loaded GetByToken answer. Reset draws it again: the answers start over, without a new view. */
  async function render() {
    const gen = ++renderGen;
    const form = kit.form;
    setState('LOADING');
    clearTimeout(calcTimer);
    if (calcAbort) calcAbort.abort();
    kit.fields = []; kit.byId = new Map(); kit.sections = []; kit.logicShown = null;
    kit.key = null; // a cleared form gets a new Idempotency-Key

    const body = el('div', {});
    // Sections in order, each section's fields in array order. The top-level fieldStates only repeat them.
    for (const s of (form.formSections || []).filter(s => (s.fieldStates || []).length)) {
      const secFields = [];
      const secBox = el('section', {}, s.title ? el('h2', {}, s.title) : null, s.description ? markdown(s.description) : null,
        s.image ? sectionImage(s) : null);
      for (const st of s.fieldStates) {
        const fld = buildField(st);
        if (fld) { secFields.push(fld); secBox.append(fld.box); }
      }
      kit.sections.push({ box: secBox, fields: secFields });
      body.append(secBox);
    }
    kit.calculated = kit.fields.filter(f => f.kind === 'calculated' && !f.f.isAIField);

    kit.banner = el('div', { class: 'banner', role: 'alert', tabindex: '-1' });
    const sendText = kit.options.sendText;
    kit.sendText = (typeof sendText === 'string' ? sendText : sendText && (sendText[LANG] || sendText.en)) || t('send');
    kit.sendButton = el('button', { type: 'submit', class: 'primary' }, kit.sendText);
    const resetButton = el('button', { type: 'button', class: 'link', onclick: () => render() }, t('reset'));
    const formEl = el('form', { novalidate: true, onsubmit: e => { e.preventDefault(); submit(); }, onkeydown: enterMovesOn },
      body, kit.banner, el('div', { class: 'actions' }, kit.sendButton, resetButton));
    kit.root.replaceChildren(...[header(form, kit.options.title || form.name), formEl,
      form.endMessage ? el('footer', {}, markdown(form.endMessage)) : null].filter(Boolean));
    updateVisibility();
    for (const fld of kit.fields) if (fld.hereStart || fld.hereDefault) askHere(fld);
    await Promise.all(kit.fields.filter(f => f.rowsReady).map(f => f.rowsReady));
    await Promise.all(kit.fields.filter(f => LINKS.includes(f.f.dataType)).map(nameRecords));
    if (gen !== renderGen || kit.dead) return;
    if (kit.calculated.length) await runFormulas(1);
    if (gen === renderGen) setState('READY');
  }

  /**
   * Enter in a field never sends, as on the web form: a browser sends a form on Enter in any of its inputs, even
   * half-filled. Enter moves to the next field instead, and the last field moves to the Send button; only the Send
   * button sends. Buttons, text areas (a new line) and an IME still composing keep their own Enter.
   */
  const NO_IMPLICIT_SEND = new Set(['submit', 'button', 'reset', 'image', 'checkbox', 'radio', 'file']);
  function enterMovesOn(e) {
    const from = e.target;
    if (e.key !== 'Enter' || e.isComposing || e.defaultPrevented || from.nodeName !== 'INPUT'
      || NO_IMPLICIT_SEND.has(from.type)) return;
    e.preventDefault();
    const shown = n => !n.disabled && n.tabIndex >= 0 && n.type !== 'hidden' && n.getClientRects().length > 0;
    const fields = [...e.currentTarget.querySelectorAll('input, select, textarea')].filter(shown);
    const next = fields[fields.indexOf(from) + 1];
    (next || kit.sendButton).focus();
  }

  /**
   * Draws the form inside `root`. Options for the page builder, all optional:
   * - title: replaces the form's name in the heading and the tab title.
   * - sendText: the Send button's text, a string or { en, ar, tr } picked by the page's language (else English, else
   *   the kit's own "Send").
   * - accent: a CSS colour that wins over the form's `color`, so a page never needs !important to set its accent.
   * - signatureFont: a font file bundled with the page, by relative path (for example "fonts/signature.woff2"). It
   *   turns on Type mode for signatures; without it signatures are Draw only.
   */
  async function mount(root, options) {
    kit.root = root;
    kit.options = options || {};
    top.lang = LANG;
    top.dir = LANG === 'ar' ? 'rtl' : 'ltr';
    top.classList.toggle('embedded', EMBEDDED);
    setState('LOADING');
    root.replaceChildren(el('p', { class: 'hint', role: 'status' }, t('loading')));

    // A link's end date (?e=YYYYMMDD) before the visitor's today closes the page; the form is not loaded (a load counts a view).
    const end = query.get('e') || '';
    if (/^\d{8}$/.test(end) && end < ymd(new Date()).replace(/-/g, '')) { closed(true); return; }

    let form;
    try {
      form = await call('GET', '/api/services/app/Forms/GetByToken?' + linkQuery());
    } catch (e) {
      if (kit.dead) return;
      root.replaceChildren(el('div', { class: 'banner error', role: 'alert' }, t('unavailable')));
      setState('UNAVAILABLE');
      return;
    }
    if (kit.dead) return;
    kit.form = form;
    if (kit.options.title || form.name) env.setTitle(kit.options.title || form.name);
    if (form.isDisabled) { closed(false); return; }
    brand(validColor(kit.options.accent) ? kit.options.accent : form.color);
    await loadMember(form);
    if (kit.dead) return;
    await render();
  }

  /** Internal pages: the member (for "-2"), and people given by id (link variables, defaults), once, before the fields. */
  async function loadMember(form) {
    if (!PRIVATE) return;
    try {
      const info = await call('GET', '/api/services/app/Session/GetCurrentLoginInformations');
      kit.me = info.user && { id: info.user.id, fullname: (info.user.name + ' ' + info.user.surname).trim(), emailAddress: info.user.emailAddress };
    } catch (_) { kit.me = null; }
    const states = (form.formSections || []).flatMap(s => s.fieldStates || []).filter(st => st.field && PEOPLE.includes(st.field.dataType));
    await loadPeople(states.flatMap(st => personIds(rawStart(st, true)).concat(personIds(rawStart(st, false)))));
  }

  // ---------- headless ----------

  /**
   * The headless controller, for a page that draws its own controls. It loads the form, keeps each field's state, runs
   * starting values, logic and formulas, checks and sends the values in the web form's formats, and reads the errors.
   * It draws nothing. Use it or mount(), never both on one page. New rows of linked records are drawn by mount() only.
   */
  function create(options) {
    const onChange = options && typeof options.onChange === 'function' ? options.onChange : null;
    notify = ids => { if (onChange) { try { onChange(ids.map(String)); } catch (_) { /* the page's own error */ } } };
    let loading = null;
    let loaded = false;
    let sent = false;
    const need = id => {
      const fld = kit.byId.get(String(id));
      if (!fld) throw new Error('No field ' + id + ' on this form.');
      return fld;
    };
    const needOf = (id, types) => {
      const fld = need(id);
      if (!types.includes(fld.f.dataType)) throw new Error('Field ' + id + ' is not of this kind.');
      return fld;
    };

    function model() {
      kit.fields = []; kit.byId = new Map(); kit.sections = []; kit.logicShown = null;
      kit.key = null; // a cleared form gets a new Idempotency-Key
      clearTimeout(calcTimer);
      if (calcAbort) calcAbort.abort();
      const sections = [];
      for (const s of (kit.form.formSections || []).filter(s => (s.fieldStates || []).length)) {
        const fields = [];
        for (const st of s.fieldStates) {
          const fld = fieldModel(st);
          if (!fld) continue;
          fld.setError = msg => { fld.error = msg || null; };
          fld.redraw = () => { if (notify) notify([fld.id]); }; // Location "-1": the current place arrived
          if (LINKS.includes(fld.f.dataType)) {
            fld.value = fld.value || [];
            fld.rows = [];
            fld.clearPicks = () => { fld.value = []; changed(fld, fld.value); if (notify) notify([fld.id]); }; // a cascade cleared it
          }
          fields.push(fld);
        }
        sections.push({ title: s.title || '', description: s.description || '', image: s.image || null, imageCaption: s.imageCaption || '', fields });
      }
      kit.calculated = kit.fields.filter(f => f.kind === 'calculated' && !f.f.isAIField);
      updateVisibility();
      for (const fld of kit.fields) if (fld.hereStart || fld.hereDefault) askHere(fld);
      return sections;
    }

    async function start() {
      const end = query.get('e') || '';
      if (/^\d{8}$/.test(end) && end < ymd(new Date()).replace(/-/g, '')) return { state: 'CLOSED', expired: true };
      let form;
      try { form = await call('GET', '/api/services/app/Forms/GetByToken?' + linkQuery()); }
      catch (e) { return { state: 'UNAVAILABLE', error: e }; }
      kit.form = form;
      if (form.isDisabled) return { state: 'CLOSED', expired: false, form };
      await loadMember(form);
      return ready();
    }

    async function ready() {
      sent = false;
      ctl.sections = model();
      await Promise.all(kit.fields.filter(f => LINKS.includes(f.f.dataType)).map(nameRecords));
      if (kit.calculated.length) await runFormulas(1);
      loaded = true;
      return { state: 'READY', form: kit.form, sections: ctl.sections, fields: kit.fields };
    }

    const ctl = {
      sections: [],
      get fields() { return kit.fields; },
      get form() { return kit.form; },
      /** Loads the form (GetByToken once per page load: every call counts as a view). */
      load() {
        // A failed load can be tried again; a loaded form is not loaded twice.
        loading = loading || start().then(res => { if (res.state === 'UNAVAILABLE') loading = null; return res; },
          err => { loading = null; throw err; });
        return loading;
      },
      /** Clears the answers in place, without a new view; the next send gets a new key. Before load(), it loads. */
      reset: () => (loaded ? ready() : ctl.load()),
      field: id => need(id),
      /** Sets a value in the field's own shape (references/kit.md), then runs logic, formulas and cascades. */
      set(id, value) { changed(need(id), value); },
      /** Picks a record from search() for a link field. false: the field already holds the most links. */
      pick(id, item) {
        const fld = needOf(id, LINKS);
        if (!addPick(fld, item._id, item.label)) { fld.setError(t('tooManyLinks')); return false; }
        changed(fld, fld.value);
        return true;
      },
      unpick(id, recordId) { const fld = needOf(id, LINKS); changed(fld, fld.value.filter(r => r._id !== recordId)); },
      /** Records the picker may offer for a link field, searched by their primary text. */
      async search(id, text) {
        const fld = needOf(id, LINKS);
        const list = await listOf(fld.f.linkedListId);
        const primary = list.fields.find(x => x.isPrimary);
        const filter = pickerFilter(fld, list);
        if (filter === null) return [];
        return describeResults(fld, await lookupPage(fld, String(text || '').trim(), filter, primary), primary);
      },
      /** People for a User or MultiUser field (internal pages only): names, never emails to show. */
      findPeople: filter => users(String(filter || '').trim()),
      /** The web form's checks for one file, before upload(): a message, or null. */
      fileProblem: (id, file) => { const fld = needOf(id, [DT.FILE, DT.SIGNATURE]); return fileProblem(fld.f, fld.value || [], file); },
      /** Uploads one file for a File or Signature field and adds it to the field's value. */
      async addFile(id, file) {
        const fld = needOf(id, [DT.FILE, DT.SIGNATURE]);
        const value = await upload(file);
        if (!value) return null;
        fileSizes.set(value, file.size);
        if (fld.f.allowMultiple === false) fld.value = [];
        changed(fld, (fld.value || []).concat([value]));
        return value;
      },
      /** Runs the formulas now; read-only fields then hold their values. */
      formulas: async () => { if (kit.calculated.length) await runFormulas(1); },
      /** A value shown by its field's type and format: names, never an email or an id. */
      format: (id, value) => { const fld = need(id); return formatValue(fld.f, value === undefined ? fld.value : value); },
      /** The page's checks; each field's `error` is set. */
      check() {
        const ok = check();
        return { ok, problems: kit.fields.filter(f => f.error).map(f => ({ fieldId: f.id, label: f.label, message: f.error })) };
      },
      /** Every value the send would carry. */
      payload: () => payload(false),
      /** Checks, then sends with the Idempotency-Key. { ok: true } or a refusal read in the recipe's order. */
      async submit() {
        if (!loaded) return { ok: false, stage: 'not-loaded', message: t('unavailable'), fieldErrors: [] };
        // One send per filled form: after a success, the next send needs reset() (a new key, cleared answers).
        if (sent) return { ok: false, stage: 'sent', message: t('sent'), fieldErrors: [] };
        clearErrors();
        if (!kit.skipClientChecks && !check()) return Object.assign({ stage: 'client', message: t('fixFields') }, ctl.check(), { ok: false });
        const data = payload(false);
        kit.sent = data;
        try { await send(data); } catch (err) {
          const r = readError(err);
          for (const fe of r.fieldErrors) if (!fe.tempId) kit.byId.get(fe.fieldId).setError(fe.message);
          return r;
        }
        sent = true;
        return PREVIEW ? { ok: true, preview: true, submissionMessage: kit.form.submissionMessage || null }
          : { ok: true, submissionMessage: kit.form.submissionMessage || null };
      }
    };
    return ctl;
  }

  kit.submit = submit;
  kit.payload = payload;
  kit.call = call;
  kit.upload = upload;
  kit.check = check;
  kit.field = name => kit.fields.find(f => (f.st.name || f.f.name) === name);

  /** Takes the kit down (mount.js's unmount): nothing still loading draws, no formula call runs, the font goes. */
  function destroy() {
    kit.dead = true;
    renderGen++;
    clearTimeout(calcTimer);
    if (calcAbort) calcAbort.abort();
    if (kit.face && document.fonts) document.fonts.delete(kit.face);
    kit.face = null;
    notify = null;
  }

  return {
    state: kit,
    api: Object.freeze({
      mount,
      create,
      destroy,
      // The data layer, for both ways: the form's calls with the right headers, and its texts.
      get context() { return Object.freeze({ apiBase: API, token: TOKEN, isPrivate: PRIVATE, lang: LANG, embedded: EMBEDDED, inHost: !env.page, preview: PREVIEW }); },
      types: Object.freeze(Object.assign({}, DT)),
      call: (method, path, body, headers, signal) => call(method, path, body, headers, signal),
      upload: file => upload(file),
      fileUrl: fileToken => uploadedUrl(fileToken),
      formImageUrl: fileId => formImageUrl(fileId),
      markdown: text => markdown(text),
      text: (key, vars) => t(key, vars),
      // Phone countries for a page's own country picker: { code, name, dial }, named in the page's language, sorted.
      countries: () => countryList().map(c => ({ code: c.code, name: c.name, dial: DIAL[c.code] }))
    })
  };
  }

  // The page's own kit, made on first use: a page drawn into Workiom never reads the page's globals.
  let pageKit = null;
  function onPage() {
    if (pageKit) return pageKit.api;
    pageKit = makeKit(pageEnv());
    const state = pageKit.state;
    window.__kit = state;
    if (pageKit.api.context.preview) tellEditor();
    return pageKit.api;
  }

  /**
   * Preview in a frame: tells the form editor (the parent window) that this page honours ?preview=1, so the editor
   * may let clicks through, and keeps it told the page's height so the frame can fit it. A page whose kit predates
   * preview never says so, and the editor keeps it read-only. Only a flag and a number go out, so any origin is fine.
   */
  function tellEditor() {
    if (window.parent === window) return;
    const post = msg => { try { window.parent.postMessage(msg, '*'); } catch (_) { /* no parent to tell */ } };
    post({ type: 'workiom-form:preview-ready', version: 1 });
    let last = -1;
    const measure = () => {
      const h = Math.ceil(document.documentElement.scrollHeight);
      if (h !== last) { last = h; post({ type: 'workiom-form:height', height: h }); }
    };
    if (window.ResizeObserver) new ResizeObserver(measure).observe(document.documentElement);
    if (document.body && window.ResizeObserver) new ResizeObserver(measure).observe(document.body);
    window.addEventListener('load', measure);
    measure();
  }

  window.WorkiomFormKit = Object.freeze({
    mount: (root, options) => onPage().mount(root, options),
    create: options => onPage().create(options),
    get context() { return onPage().context; },
    types: Object.freeze(Object.assign({}, DT)),
    call: (method, path, body, headers, signal) => onPage().call(method, path, body, headers, signal),
    upload: file => onPage().upload(file),
    fileUrl: fileToken => onPage().fileUrl(fileToken),
    formImageUrl: fileId => onPage().formImageUrl(fileId),
    markdown: text => onPage().markdown(text),
    text: (key, vars) => onPage().text(key, vars),
    countries: () => onPage().countries(),
    /**
     * A kit of its own for a page drawn into Workiom by mount.js: the same API as WorkiomFormKit, plus destroy().
     * ctx: { form: { token, isPrivate }, headers(), apiBase(), onAuthExpired(), lang?, params?, shell, base }.
     */
    host: ctx => makeKit(hostEnv(ctx)).api
  });
})();
