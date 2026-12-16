/* SaniCrete website chat + page-view tracking (replaces Tidio).
   Talks to /api/chat (Claude answers from the website content, hands off to the team)
   and /api/t (page views). One file, no dependencies. Turn off with window.SC_CHAT_DISABLED = true. */
(function () {
  if (window.__scChat) return; window.__scChat = 1;
  var API = (window.SC_API_BASE || '/api').replace(/\/$/, '');
  var LS = safeStore(window.localStorage), SS = safeStore(window.sessionStorage);

  // ---------- visitor id + page-view beacon ----------
  // First-touch referrer + landing page for this browser session (same format as forms.js).
  if (!SS.get('sc_ref')) {
    var r0 = document.referrer && document.referrer.indexOf(location.host) === -1 ? document.referrer : '(direct)';
    var q0 = location.search && /utm_|gclid|fbclid|li_fat_id/.test(location.search) ? ' ' + location.search : '';
    SS.set('sc_ref', r0 + q0 + ' | landed on ' + location.pathname);
  }
  var vid = LS.get('sc_vid'), first = !vid;
  if (!vid) { vid = rid(); LS.set('sc_vid', vid); }
  try {
    fetch(API + '/t', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ vid: vid, path: location.pathname + location.search, title: document.title.slice(0, 200), ref: document.referrer || '', first: first }) });
  } catch (e) {}
  if (window.SC_CHAT_DISABLED) return;

  // ---------- state ----------
  var conv = parse(LS.get('sc_chat')) || null;          // { id, token }
  var cache = parse(SS.get('sc_chat_msgs')) || [];      // messages shown this session
  var status = SS.get('sc_chat_status') || 'bot';
  var busy = false, pollTimer = null, restored = false;
  var SITEKEY = window.SC_TURNSTILE_SITEKEY || '0x4AAAAAAGx1zZ8Wivj7LKSj', tsToken = '', tsWidget = null;

  // ---------- styles ----------
  var css = '' +
    '#scc-btn{position:fixed;right:20px;bottom:20px;width:60px;height:60px;border-radius:50%;background:#1e3a5f;color:#fff;border:0;cursor:pointer;box-shadow:0 6px 24px rgba(21,41,66,.35);z-index:9990;display:flex;align-items:center;justify-content:center;transition:transform .2s,background .2s}' +
    '#scc-btn:hover{transform:scale(1.06);background:#152942}#scc-btn svg{width:28px;height:28px}' +
    '#scc-btn .dot{position:absolute;top:2px;right:2px;width:16px;height:16px;border-radius:50%;background:#e53e3e;border:2px solid #fff;display:none}#scc-btn.unread .dot{display:block}' +
    '#scc-tease{position:fixed;right:20px;bottom:92px;max-width:260px;background:#fff;color:#2d3748;border-radius:14px;padding:12px 34px 12px 14px;font:14px/1.45 "Open Sans",system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.16);z-index:9990;cursor:pointer;animation:scc-in .3s ease}' +
    '#scc-tease b{display:block;color:#1e3a5f;font-family:Montserrat,system-ui,sans-serif;margin-bottom:2px}' +
    '#scc-tease .x{position:absolute;top:6px;right:8px;border:0;background:none;font-size:18px;color:#999;cursor:pointer;line-height:1}' +
    '#scc-panel{position:fixed;right:20px;bottom:92px;width:370px;max-width:calc(100vw - 24px);height:560px;max-height:calc(100vh - 120px);background:#fff;border-radius:16px;box-shadow:0 12px 48px rgba(21,41,66,.28);z-index:9991;display:none;flex-direction:column;overflow:hidden;font:15px/1.5 "Open Sans",system-ui,sans-serif;color:#2d3748;animation:scc-in .25s ease}' +
    '#scc-panel.open{display:flex}' +
    '@keyframes scc-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}' +
    '#scc-head{background:linear-gradient(135deg,#1e3a5f,#2d4a6f);color:#fff;padding:14px 16px;display:flex;align-items:center;gap:10px}' +
    '#scc-head .av{width:38px;height:38px;border-radius:50%;background:#fff;color:#1e3a5f;display:flex;align-items:center;justify-content:center;font:700 15px Montserrat,system-ui,sans-serif;flex:none}' +
    '#scc-head .t{flex:1;min-width:0}#scc-head .n{font:700 16px Montserrat,system-ui,sans-serif}' +
    '#scc-head .s{font-size:12.5px;opacity:.85;display:flex;align-items:center;gap:6px}#scc-head .dot{width:8px;height:8px;border-radius:50%;background:#48bb78;flex:none}#scc-head .dot.off{background:#a0aec0}' +
    '#scc-head button{background:none;border:0;color:#fff;cursor:pointer;padding:6px;opacity:.85;font-size:22px;line-height:1}#scc-head button:hover{opacity:1}' +
    '#scc-log{flex:1;overflow-y:auto;padding:16px 14px 6px;background:#f5f7fa}' +
    '.scc-m{max-width:85%;margin:0 0 10px;padding:9px 13px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word;font-size:14.5px}' +
    '.scc-m a{color:inherit;text-decoration:underline}' +
    '.scc-ai{background:#fff;border:1px solid #e0e4ea;border-bottom-left-radius:4px}' +
    '.scc-team{background:#e8f0fe;border:1px solid #c7d7fb;border-bottom-left-radius:4px}.scc-team .by{display:block;font-size:11.5px;color:#1D4FD7;font-weight:600;margin-bottom:2px}' +
    '.scc-visitor{background:#2563EB;color:#fff;margin-left:auto;border-bottom-right-radius:4px}' +
    '.scc-typing{display:inline-flex;gap:4px;padding:12px 14px}.scc-typing i{width:7px;height:7px;border-radius:50%;background:#a0aec0;animation:scc-b 1.2s infinite}.scc-typing i:nth-child(2){animation-delay:.15s}.scc-typing i:nth-child(3){animation-delay:.3s}' +
    '@keyframes scc-b{0%,60%,100%{opacity:.35;transform:none}30%{opacity:1;transform:translateY(-3px)}}' +
    '.scc-card{background:#fff;border:1px solid #c7d7fb;border-radius:14px;padding:12px;margin:0 0 10px;font-size:14px}' +
    '.scc-card b{display:block;color:#1e3a5f;margin-bottom:6px;font-size:14px}' +
    '.scc-card input{width:100%;box-sizing:border-box;border:1px solid #e0e4ea;border-radius:9px;padding:8px 10px;font:14px "Open Sans",system-ui,sans-serif;margin:0 0 6px}' +
    '.scc-card .row{display:flex;gap:6px;align-items:center}.scc-card button{border:0;border-radius:9px;padding:8px 12px;font:600 13px "Open Sans",system-ui,sans-serif;cursor:pointer}' +
    '.scc-card .go{background:#2563EB;color:#fff}.scc-card .no{background:none;color:#6b7280}.scc-card .err{color:#c53030;font-size:12.5px;margin-top:4px}' +
    '#scc-chips{display:flex;flex-wrap:wrap;gap:6px;padding:4px 14px 10px;background:#f5f7fa}' +
    '#scc-chips button{border:1px solid #2563EB;color:#2563EB;background:#fff;border-radius:16px;padding:6px 12px;font:600 13px "Open Sans",system-ui,sans-serif;cursor:pointer}#scc-chips button:hover{background:#2563EB;color:#fff}' +
    '#scc-form{display:flex;align-items:flex-end;gap:8px;padding:10px 12px;border-top:1px solid #e0e4ea;background:#fff}' +
    '#scc-in{flex:1;border:1px solid #e0e4ea;border-radius:12px;padding:9px 12px;font:14.5px/1.4 "Open Sans",system-ui,sans-serif;resize:none;max-height:110px;outline:none;color:#2d3748}#scc-in:focus{border-color:#2563EB}' +
    '#scc-send{width:40px;height:40px;border-radius:50%;border:0;background:#2563EB;color:#fff;cursor:pointer;flex:none;display:flex;align-items:center;justify-content:center}#scc-send:disabled{background:#a0aec0;cursor:default}' +
    '#scc-foot{font-size:11px;color:#8a94a6;text-align:center;padding:0 10px 8px;background:#fff}#scc-foot a{color:#8a94a6}' +
    '@media (max-width:520px){#scc-panel{right:0;bottom:0;width:100vw;max-width:100vw;height:100%;max-height:100%;border-radius:0}#scc-panel.open~#scc-btn{display:none}#scc-btn{right:14px;bottom:14px}#scc-tease{right:14px;bottom:84px}}' +
    '@media print{#scc-btn,#scc-panel,#scc-tease{display:none!important}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // ---------- markup ----------
  var ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  var ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var panel = el('div', { id: 'scc-panel', role: 'dialog', 'aria-label': 'Chat with SaniCrete' });
  panel.innerHTML =
    '<div id="scc-head"><div class="av">SC</div><div class="t"><div class="n">SaniCrete</div><div class="s"><span class="dot"></span><span class="st"></span></div></div>' +
    '<button type="button" aria-label="Minimize chat" class="min">&#8211;</button></div>' +
    '<div id="scc-log" aria-live="polite"></div><div id="scc-chips"></div>' +
    '<form id="scc-form"><textarea id="scc-in" rows="1" maxlength="2000" placeholder="Type your question…" aria-label="Your message"></textarea>' +
    '<button id="scc-send" type="submit" aria-label="Send"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4l17.5-7.5a1 1 0 0 0 0-1.8L3.4 3.6a1 1 0 0 0-1.4 1.1L4 11l9 1-9 1-2 6.3a1 1 0 0 0 1.4 1.1z"/></svg></button></form>' +
    '<div id="scc-foot">AI assistant, answers from sanicrete.com and can make mistakes · <a href="/privacy.html">Privacy</a></div>';
  var btn = el('button', { id: 'scc-btn', type: 'button', 'aria-label': 'Open chat' });
  btn.innerHTML = ICON_CHAT + '<span class="dot"></span>';
  document.body.appendChild(panel); document.body.appendChild(btn);
  var log = panel.querySelector('#scc-log'), chips = panel.querySelector('#scc-chips'),
      form = panel.querySelector('#scc-form'), input = panel.querySelector('#scc-in'), send = panel.querySelector('#scc-send');

  var GREETING = "Hi! I'm SaniCrete's assistant. Ask me about flooring for your plant, SaniPatch repair kits, or getting a quote.";
  var CHIPS = ['Get a quote', 'Which floor do I need?', 'SaniPatch repair kit', 'Talk to a person'];

  function officeOpen() {
    try {
      var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23' })
        .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
      var h = +p.hour; return p.weekday !== 'Sat' && p.weekday !== 'Sun' && h >= 7 && h < 17;
    } catch (e) { return false; }
  }
  function setHeader() {
    var open = officeOpen();
    panel.querySelector('.dot').className = 'dot' + (open ? '' : ' off');
    panel.querySelector('.st').textContent = status === 'live'
      ? 'Chatting with the SaniCrete team'
      : status === 'handed_off'
        ? (open ? 'Team notified, someone will follow up soon' : 'Team notified, back next business day')
        : (open ? 'AI assistant · team online until 5pm ET' : 'AI assistant · team back 7am ET');
    if (status === 'live') panel.querySelector('.dot').className = 'dot';
  }

  // ---------- rendering ----------
  function render() {
    log.innerHTML = '';
    addBubble({ role: 'ai', text: GREETING });
    cache.forEach(addBubble);
    chips.innerHTML = '';
    if (!cache.length) CHIPS.forEach(function (c) {
      var b = el('button', { type: 'button' }); b.textContent = c;
      b.onclick = function () { submit(c === 'Which floor do I need?' ? 'Which flooring system do I need for my plant?' : c); };
      chips.appendChild(b);
    });
    scroll();
  }
  function addBubble(m) {
    var d = el('div', { 'class': 'scc-m scc-' + (m.role === 'visitor' ? 'visitor' : m.role === 'team' ? 'team' : 'ai') });
    d.innerHTML = (m.role === 'team' ? '<span class="by">' + esc(m.author || 'SaniCrete team') + '</span>' : '') + fmt(m.text);
    log.appendChild(d); return d;
  }
  function fmt(t) {
    return esc(t)
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,!?:;])/g, function (_, pre, u) {
        var same = /^https?:\/\/(www\.)?sanicrete\.com/i.test(u);
        return pre + '<a href="' + u + '"' + (same ? '' : ' target="_blank" rel="noopener"') + '>' + u.replace(/^https?:\/\/(www\.)?sanicrete\.com/i, 'sanicrete.com') + '</a>';
      })
      .replace(/(^|\s)([\w.+-]+@[\w-]+\.[\w.]+\w)/g, '$1<a href="mailto:$2">$2</a>')
      .replace(/(^|[\s(])((?:\+?1[\s.-])?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4})/g, function (_, pre, n) { return pre + '<a href="tel:' + n.replace(/[^\d+]/g, '') + '">' + n + '</a>'; });
  }
  function scroll() { log.scrollTop = log.scrollHeight; }
  function save() { SS.set('sc_chat_msgs', JSON.stringify(cache.slice(-80))); SS.set('sc_chat_status', status); }

  // ---------- open / close ----------
  function open() {
    hideTease(); panel.classList.add('open'); btn.innerHTML = ICON_X + '<span class="dot"></span>'; btn.classList.remove('unread'); btn.setAttribute('aria-label', 'Close chat');
    SS.set('sc_chat_open', '1'); setHeader(); render(); restore(); startPoll(); prepTurnstile();
    setTimeout(function () { if (window.innerWidth > 520) input.focus(); }, 60);
  }
  function close() {
    panel.classList.remove('open'); btn.innerHTML = ICON_CHAT + '<span class="dot"></span>'; btn.setAttribute('aria-label', 'Open chat');
    SS.set('sc_chat_open', ''); startPoll();
  }
  btn.onclick = function () { panel.classList.contains('open') ? close() : open(); };
  panel.querySelector('.min').onclick = close;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel.classList.contains('open')) close(); });

  // Bring back a conversation from an earlier visit (other tab / days later).
  function restore() {
    if (restored || !conv || cache.length) { restored = true; return; }
    restored = true;
    getJSON(API + '/chat/' + encodeURIComponent(conv.id) + '?t=' + encodeURIComponent(conv.token)).then(function (r) {
      if (!r || !r.messages) { if (r && r.error) { conv = null; LS.set('sc_chat', ''); } return; }
      cache = r.messages; status = r.status || status; save(); setHeader(); render();
    });
  }

  // Team replies arrive by polling once the chat is with a person (handed off or live):
  // every 8 s with the panel open, every 25 s closed (with a red dot on the bubble).
  function startPoll() {
    stopPoll();
    if (!conv || (status !== 'handed_off' && status !== 'live')) return;
    var isOpen = panel.classList.contains('open');
    pollTimer = setInterval(function () {
      if (document.hidden || busy) return;
      var last = '';
      for (var i = cache.length - 1; i >= 0; i--) if (cache[i].sk) { last = cache[i].sk; break; }
      getJSON(API + '/chat/' + encodeURIComponent(conv.id) + '?t=' + encodeURIComponent(conv.token) + '&after=' + encodeURIComponent(last)).then(function (r) {
        if (!r || !r.messages) return;
        if (r.status && r.status !== status) { status = r.status; setHeader(); }
        var have = {}; cache.forEach(function (m) { if (m.sk) have[m.sk] = 1; });
        var fresh = r.messages.filter(function (m) { return !have[m.sk] && m.role !== 'visitor'; });
        if (!fresh.length) return;
        cache = cache.concat(fresh); save();
        if (panel.classList.contains('open')) { fresh.forEach(addBubble); scroll(); }
        else { btn.classList.add('unread'); if (fresh.some(function (m) { return m.role === 'team'; })) open(); }
      });
    }, isOpen ? 8000 : 25000);
  }
  function stopPoll() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }

  // ---------- sending ----------
  form.onsubmit = function (e) { e.preventDefault(); submit(input.value); };
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(input.value); } });
  input.addEventListener('input', function () { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 110) + 'px'; });

  function submit(text) {
    text = String(text || '').trim();
    if (!text || busy) return;
    busy = true; send.disabled = true; input.value = ''; input.style.height = 'auto'; chips.innerHTML = '';
    var mine = { role: 'visitor', text: text }; cache.push(mine); addBubble(mine);
    var typing = el('div', { 'class': 'scc-m scc-ai scc-typing' }); typing.innerHTML = '<i></i><i></i><i></i>';
    log.appendChild(typing); scroll();
    if (!SS.get('sc_chat_tracked')) { SS.set('sc_chat_tracked', '1'); try { if (typeof window.scTrack === 'function') window.scTrack('chat_started', 'sc-chat', 200); } catch (e) {} }

    var body = { text: text, vid: vid, page: location.pathname, ref: SS.get('sc_ref') || '' };
    if (conv) { body.id = conv.id; body.token = conv.token; }
    new Promise(function (res) { waitToken(res); }).then(function () {
      if (!conv && tsToken) { body.ts = tsToken; tsToken = ''; }
      return fetch(API + '/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (r) {
        typing.remove();
        if (r.id && r.token) { conv = { id: r.id, token: r.token }; LS.set('sc_chat', JSON.stringify(conv)); var tb = document.getElementById('scc-ts'); if (tb) tb.remove(); }
        else if (r.error === 'verify' && window.turnstile && tsWidget) { try { window.turnstile.reset(tsWidget); } catch (e) {} }
        if (r.status) status = r.status;
        var msgs = r.messages && r.messages.length ? r.messages
          : r.status === 'live' ? []
          : [{ role: 'ai', text: r.error === 'empty message' ? 'Type a question and press send.' : 'Sorry, something went wrong on our end. Please call 734-550-9445 or email info@sanicrete.com.' }];
        msgs.forEach(function (m) { cache.push(m); addBubble(m); });
        if (r.askContact) contactCard();
        save(); setHeader(); scroll(); startPoll();
      })
      .catch(function () {
        typing.remove();
        var m = { role: 'ai', text: "I couldn't reach the server. Check your connection, or call 734-550-9445 / email info@sanicrete.com." };
        addBubble(m); scroll();
      })
      .then(function () { busy = false; send.disabled = false; });
  }

  // ---------- Cloudflare Turnstile for the first message (invisible unless the visitor looks suspicious) ----------
  function prepTurnstile() {
    if (conv || window.SC_TURNSTILE_OFF || tsWidget !== null) return;
    tsWidget = false;
    var box = el('div', { id: 'scc-ts' }); box.style.cssText = 'padding:0 14px 6px;background:#f5f7fa';
    panel.insertBefore(box, form);
    function go() {
      try {
        tsWidget = window.turnstile.render(box, { sitekey: SITEKEY, appearance: 'interaction-only', size: 'flexible',
          callback: function (t) { tsToken = t; }, 'expired-callback': function () { tsToken = ''; }, 'error-callback': function () { tsToken = ''; } });
      } catch (e) { tsWidget = null; }
    }
    if (window.turnstile) return go();
    var s = document.getElementById('sc-ts-js');
    if (!s) { s = document.createElement('script'); s.id = 'sc-ts-js'; s.async = true; s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; document.head.appendChild(s); }
    s.addEventListener('load', go);
  }
  function waitToken(cb) {
    if (conv || window.SC_TURNSTILE_OFF || tsToken) return cb();
    var start = Date.now();
    (function poll() { if (tsToken || Date.now() - start > 8000) return cb(); setTimeout(poll, 250); })();
  }

  // ---------- "want a follow-up?" card (shown once per chat, after the 2nd question) ----------
  function contactCard() {
    if (!conv || log.querySelector('.scc-card')) return;
    var card = el('div', { 'class': 'scc-card' });
    card.innerHTML = '<b>Want someone from SaniCrete to follow up?</b>' +
      '<input class="nm" placeholder="Name (optional)" autocomplete="name" maxlength="80">' +
      '<input class="ct" placeholder="Email or phone" autocomplete="email" maxlength="120">' +
      '<div class="row"><button type="button" class="go">Send</button><button type="button" class="no">No thanks</button></div><div class="err"></div>';
    log.appendChild(card); scroll();
    card.querySelector('.no').onclick = function () { card.remove(); };
    card.querySelector('.go').onclick = function () {
      var b = this; b.disabled = true;
      fetch(API + '/chat/' + encodeURIComponent(conv.id) + '/contact', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: conv.token, name: card.querySelector('.nm').value, contact: card.querySelector('.ct').value }) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (!x.ok) { card.querySelector('.err').textContent = x.j.error || 'Please check that and try again.'; b.disabled = false; return; }
          card.remove(); if (x.j.status) status = x.j.status;
          (x.j.messages || []).forEach(function (m) { cache.push(m); addBubble(m); });
          save(); setHeader(); scroll(); startPoll();
          try { if (typeof window.scTrack === 'function') window.scTrack('chat_contact', 'sc-chat', 150); } catch (e) {}
        })
        .catch(function () { card.querySelector('.err').textContent = "Couldn't send. Please try again."; b.disabled = false; });
    };
  }

  // ---------- teaser (once per visit, desktop, after 25 s) ----------
  var tease;
  function hideTease() { if (tease) { tease.remove(); tease = null; } }
  if (!SS.get('sc_chat_teased') && !conv && window.innerWidth > 520) {
    setTimeout(function () {
      var pop = document.getElementById('sc-popup');
      if (panel.classList.contains('open') || (pop && getComputedStyle(pop).display !== 'none')) return;
      SS.set('sc_chat_teased', '1');
      tease = el('div', { id: 'scc-tease', role: 'button', tabindex: '0' });
      tease.innerHTML = '<b>Questions about your floor?</b>Ask here, we answer fast.<button class="x" type="button" aria-label="Dismiss">&times;</button>';
      tease.onclick = function (e) { if (e.target.className === 'x') { hideTease(); return; } open(); };
      document.body.appendChild(tease);
    }, 25000);
  }

  if (SS.get('sc_chat_open') === '1' && window.innerWidth > 520) open();
  else startPoll();   // phones: don't cover every new page

  // ---------- utils ----------
  function el(tag, attrs) { var e = document.createElement(tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function parse(s) { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function rid() { var a = new Uint8Array(12); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256; }); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function getJSON(u) { return fetch(u, { headers: { accept: 'application/json' } }).then(function (r) { return r.json(); }).catch(function () { return null; }); }
  function safeStore(s) {
    return { get: function (k) { try { return s.getItem(k); } catch (e) { return null; } },
             set: function (k, v) { try { v ? s.setItem(k, v) : s.removeItem(k); } catch (e) {} } };
  }
})();
