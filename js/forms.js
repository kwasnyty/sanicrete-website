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

  function wire(form) {
    var id = form.getAttribute('data-sc-form');
    form.setAttribute('action', API + '/form/' + id);
    form.addEventListener('submit', function (e) {
      if (e.defaultPrevented || form.__scSending) return;   // page validation said no, or already handled
      hidden(form, '_t', String(Date.now() - loadedAt));
      hidden(form, '_page', location.href);
      try { hidden(form, '_ref', sessionStorage.getItem('sc_ref') || ''); } catch (err) {}

      var inputs = Array.prototype.filter.call(form.querySelectorAll('input[type=file]'), function (i) { return i.files && i.files.length; });
      if (!inputs.length || !window.fetch || !window.FormData) return;   // plain post

      e.preventDefault();
      form.__scSending = true;
      var btn = form.querySelector('[type=submit]');
      var label = btn && btn.innerHTML;
      if (btn) { btn.disabled = true; btn.innerHTML = 'Uploading photo…'; }

      var jobs = [];
      inputs.forEach(function (i) { Array.prototype.forEach.call(i.files, function (f) { jobs.push(uploadOne(f)); }); });
      Promise.all(jobs).then(function (keys) {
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

  function init() { Array.prototype.forEach.call(document.querySelectorAll('form[data-sc-form]'), wire); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
