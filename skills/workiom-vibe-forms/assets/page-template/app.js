/* The classic form page: the kit's mount() draws the whole form into #app.
 * index.html loads this file as a classic script and it runs against the page (external forms, the embed code,
 * Workiom's fallback frame). mount.js imports it when Workiom draws an internal form into the app, and calls
 * create(root, env) itself; env then carries the form, the session and the wrapper (references/mount.md).
 */
(function (global) {
  'use strict';

  // The page's options (references/kit.md): title, accent, sendText, signatureFont. All optional.
  var OPTIONS = {};

  function create(root, env) {
    var Kit = env ? global.WorkiomFormKit.host(env) : global.WorkiomFormKit;
    Kit.mount(root.getElementById('app'), OPTIONS);
    return { destroy: function () { if (Kit.destroy) Kit.destroy(); } };
  }

  global.WorkiomFormPage = { create: create };

  // Loaded by index.html as a classic script: run against the page. mount.js imports this file as a module
  // instead, where there is no currentScript, and calls create() itself.
  if (document.currentScript) create(document, null);
})(globalThis);
