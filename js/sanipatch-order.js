/* SaniPatch order box: quantity + color + ZIP -> live delivered price -> Square checkout link.
   Talks to /api/shipping/quote and /api/sanipatch/checkout. Card details only ever go to Square. */
(function () {
  var box = document.getElementById('sp-order');
  if (!box) return;
  var API = (window.SC_API_BASE || '/api').replace(/\/$/, '');
  var $ = function (s) { return box.querySelector(s); };
  var qty = $('#sp-qty'), zip = $('#sp-zip'), out = $('#sp-result'), go = $('#sp-checkout'), err = $('#sp-err');
  var quote = null, timer = null;

  function color() { var c = box.querySelector('input[name="sp-color"]:checked'); return c ? c.value : ''; }
  function money(n) { return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 0 }); }
  function token() { var t = box.querySelector('[name="cf-turnstile-response"]'); return t ? t.value : ''; }
  function setErr(m) { err.textContent = m || ''; err.style.display = m ? 'block' : 'none'; }

  function getQuote() {
    quote = null; go.disabled = true; setErr('');
    var z = (zip.value || '').trim();
    if (!/^\d{5}$/.test(z)) { out.innerHTML = '<span class="sp-muted">Enter a 5-digit ZIP to see shipping &amp; handling.</span>'; return; }
    out.innerHTML = '<span class="sp-muted">Getting the delivered price…</span>';
    fetch(API + '/shipping/quote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kits: Number(qty.value), zip: z }) })
      .then(function (r) { return r.json(); })
      .then(function (q) {
        if (!q.ok) { out.innerHTML = ''; setErr(q.pallet ? 'More than 12 kits ships by pallet. Use the PO / pallet request and we\'ll quote freight.' : (q.error || 'Couldn\'t price that ZIP.')); return; }
        quote = q;
        out.innerHTML =
          '<div class="sp-line"><span>' + q.kits + ' × SaniPatch kit</span><span>' + money(q.subtotal) + '</span></div>' +
          '<div class="sp-line"><span>Shipping &amp; handling to ' + q.city + ', ' + q.state + '</span><span>' + money(q.shipping) + '</span></div>' +
          '<div class="sp-line sp-total"><span>Total</span><span>' + money(q.total) + '</span></div>' +
          '<div class="sp-muted">UPS Ground' + (q.days ? ', about ' + q.days + ' business day' + (q.days > 1 ? 's' : '') + ' in transit' : '') + '. Ships in 1–2 business days. Sales tax, if any, at checkout.</div>';
        go.disabled = !color();
        if (!color()) setErr('Pick a color.');
      })
      .catch(function () { out.innerHTML = ''; setErr('Couldn\'t reach our pricing right now. Call 734-550-9445 and we\'ll take your order.'); });
  }
  function later() { clearTimeout(timer); timer = setTimeout(getQuote, 350); }

  qty.addEventListener('change', getQuote);
  zip.addEventListener('input', function () { zip.value = zip.value.replace(/\D/g, '').slice(0, 5); later(); });
  Array.prototype.forEach.call(box.querySelectorAll('input[name="sp-color"]'), function (r) {
    r.addEventListener('change', function () { if (quote) { go.disabled = false; setErr(''); } });
  });

  go.addEventListener('click', function () {
    if (!quote || !color()) return;
    go.disabled = true; var label = go.innerHTML; go.innerHTML = 'Opening secure checkout…'; setErr('');
    var start = Date.now();
    (function wait() {   // give Turnstile up to ~6 s to finish its invisible check
      if (!token() && !window.SC_TURNSTILE_OFF && box.querySelector('.cf-turnstile') && Date.now() - start < 6000) return setTimeout(wait, 250);
      fetch(API + '/sanipatch/checkout', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kits: quote.kits, color: color(), zip: quote.zip, ts: token(), vid: (function () { try { return localStorage.getItem('sc_vid') || ''; } catch (e) { return ''; } })() }) })
        .then(function (r) { return r.json(); })
        .then(function (r) {
          if (r.ok && r.url) {
            try { if (typeof window.scTrack === 'function') window.scTrack('begin_checkout', 'sanipatch', r.shipping + quote.subtotal); } catch (e) {}
            // Remember the order so thanks.html (Square's redirect after payment) can report the real total to Google Ads.
            try { localStorage.setItem('sc_sp_order', JSON.stringify({ value: Number(r.shipping) + Number(quote.subtotal), kits: quote.kits, color: color(), at: Date.now() })); } catch (e) {}
            location.href = r.url; return;
          }
          setErr(r.error || 'Checkout isn\'t available right now. Call 734-550-9445.'); go.disabled = false; go.innerHTML = label;
          try { if (window.turnstile) window.turnstile.reset(); } catch (e) {}
        })
        .catch(function () { setErr('Couldn\'t open checkout. Please try again or call 734-550-9445.'); go.disabled = false; go.innerHTML = label; });
    })();
  });
  getQuote();
})();
