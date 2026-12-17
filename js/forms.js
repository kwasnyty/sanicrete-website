/* SaniCrete forms -> our own backend (/api/form/<id>), replacing Formspree.
 * - Adds _t (ms on page), _page and _ref so each lead shows where it came from.
 * - Photos go straight to S3 with a signed upload, so big phone photos never hit the form post.
 *   If that fails the form still posts normally with the file attached.
 * Works on any <form data-sc-form="quote|sanipatch|careers">. Page scripts that tweak
 * _subject etc. on 'submit' still run first (they are attached before this file loads). */
(function () {
  var API = window.SC_API_BASE || '/api';
  var loadedAt = Date.now();

  // First-touch referrer + landing page for this browser session
  try {
    if (!sessionStorage.getItem('sc_ref')) {
      var r = document.referrer && document.referrer.indexOf(location.host) === -1 ? document.referrer : '(direct)';
      var q = location.search && /utm_|gclid|fbclid|li_fat_id/.test(location.search) ? ' ' + location.search : '';
      sessionStorage.setItem('sc_ref', r + q + ' | landed on ' + location.pathname);
    }
  } catch (e) {}

  function hidden(form, name, value) {
    var el = form.querySelector('input[type=hidden][name="' + name + '"]');
    if (!el) { el = document.createElement('input'); el.type = 'hidden'; el.name = name; form.appendChild(el); }
    el.value = value;
    return el;
  }

  function uploadOne(file) {
    return fetch(API + '/upload-url', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ filename: file.name, contentType: file.type, size: file.size })
    }).then(function (r) { if (!r.ok) throw new Error('upload-url ' + r.status); return r.json(); })
      .then(function (s) {
        var fd = new FormData();
        Object.keys(s.fields).forEach(function (k) { fd.append(k, s.fields[k]); });
        fd.append('file', file);   // must be last
        return fetch(s.url, { method: 'POST', body: fd }).then(function (r) {
          if (!r.ok) throw new Error('s3 ' + r.status);
          return s.key;
        });
      });
  }

  // ---- Cloudflare Turnstile: invisible bot check (only shows a checkbox to suspicious visitors) ----
  var SITEKEY = window.SC_TURNSTILE_SITEKEY || '0x4AAAAAAGx1zZ8Wivj7LKSj';
  function loadTurnstile() {
    if (window.SC_TURNSTILE_OFF || document.getElementById('sc-ts-js')) return;
    var s = document.createElement('script');
    s.id = 'sc-ts-js'; s.async = true; s.defer = true;
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    document.head.appendChild(s);
  }
  function addWidget(form) {
    if (window.SC_TURNSTILE_OFF || form.querySelector('.cf-turnstile')) return;
    var d = document.createElement('div');
    d.className = 'cf-turnstile';
    d.setAttribute('data-sitekey', SITEKEY);
    d.setAttribute('data-appearance', 'interaction-only');
    d.setAttribute('data-size', 'flexible');
    d.style.margin = '8px 0';
    var btn = form.querySelector('[type=submit]');
    if (btn && btn.parentNode) btn.parentNode.insertBefore(d, btn); else form.appendChild(d);
  }
  function tokenOf(form) { var t = form.querySelector('[name="cf-turnstile-response"]'); return t ? t.value : ''; }
  // Wait (max ~8 s) for the Turnstile token so a fast submit doesn't go out without it.
  function whenToken(form, cb) {
    if (window.SC_TURNSTILE_OFF || !form.querySelector('.cf-turnstile')) return cb();
    var start = Date.now();
    (function poll() { if (tokenOf(form) || Date.now() - start > 8000) return cb(); setTimeout(poll, 250); })();
  }

  function wire(form) {
    var id = form.getAttribute('data-sc-form');
    form.setAttribute('action', API + '/form/' + id);
    addWidget(form);
    form.addEventListener('submit', function (e) {
      if (e.defaultPrevented || form.__scSending) return;   // page validation said no, or already handled
      hidden(form, '_t', String(Date.now() - loadedAt));
      hidden(form, '_page', location.href);
      try { hidden(form, '_ref', (window.scLeadSource && window.scLeadSource()) || sessionStorage.getItem('sc_ref') || ''); } catch (err) {}

      var inputs = Array.prototype.filter.call(form.querySelectorAll('input[type=file]'), function (i) { return i.files && i.files.length; });
      var needToken = !window.SC_TURNSTILE_OFF && form.querySelector('.cf-turnstile') && !tokenOf(form);
      if ((!inputs.length && !needToken) || !window.fetch || !window.FormData) return;   // plain post

      e.preventDefault();
      form.__scSending = true;
      var btn = form.querySelector('[type=submit]');
      var label = btn && btn.innerHTML;
      if (btn) { btn.disabled = true; btn.innerHTML = inputs.length ? 'Uploading photo…' : 'Sending…'; }

      var jobs = [];
      inputs.forEach(function (i) { Array.prototype.forEach.call(i.files, function (f) { jobs.push(uploadOne(f)); }); });
      jobs.push(new Promise(function (res) { whenToken(form, function () { res(null); }); }));
      Promise.all(jobs).then(function (keys) {
        keys = keys.filter(Boolean);
        keys.forEach(function (k) { var h = document.createElement('input'); h.type = 'hidden'; h.name = '_upload'; h.value = k; form.appendChild(h); });
        inputs.forEach(function (i) { i.disabled = true; });   // photo already in S3, don't send it twice
      }).catch(function (err) {
        if (window.console) console.warn('photo upload fell back to form post', err);
      }).then(function () {
        if (btn) btn.innerHTML = 'Sending…';
        HTMLFormElement.prototype.submit.call(form);   // native submit, skips handlers
        setTimeout(function () { if (btn) { btn.disabled = false; btn.innerHTML = label; } form.__scSending = false; }, 15000);
      });
    });
  }

  function init() {
    var forms = document.querySelectorAll('form[data-sc-form]');
    Array.prototype.forEach.call(forms, wire);
    if (forms.length) loadTurnstile();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
