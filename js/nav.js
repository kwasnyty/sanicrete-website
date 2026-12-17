// Mobile menu toggle
document.getElementById('mobileToggle').addEventListener('click', function() {
    var menu = document.getElementById('navMenu');
    menu.classList.toggle('active');
    // Close all dropdowns when closing menu
    if (!menu.classList.contains('active')) {
        document.querySelectorAll('.nav-item.dropdown-open').forEach(function(item) {
            item.classList.remove('dropdown-open');
        });
    }
});

// Mobile dropdown toggles
document.querySelectorAll('.nav-item').forEach(function(item) {
    var link = item.querySelector('.nav-link');
    var dropdown = item.querySelector('.dropdown');
    if (!dropdown || !link) return;

    link.addEventListener('click', function(e) {
        // Only toggle on mobile (when hamburger is visible)
        if (window.innerWidth <= 768) {
            e.preventDefault();
            e.stopPropagation();
            // Close other open dropdowns
            document.querySelectorAll('.nav-item.dropdown-open').forEach(function(other) {
                if (other !== item) other.classList.remove('dropdown-open');
            });
            item.classList.toggle('dropdown-open');
        }
    });
});

// Close menu when clicking outside
document.addEventListener('click', function(e) {
    if (!e.target.closest('.nav')) {
        document.getElementById('navMenu').classList.remove('active');
        document.querySelectorAll('.nav-item.dropdown-open').forEach(function(item) {
            item.classList.remove('dropdown-open');
        });
    }
});

// Phone-click conversion tracking is handled by each tel: link through scTrack().
// Keep it in one place so a single click cannot fire two Google Ads actions.

// Lead source: remember where this visitor came from (any page), so a quote form sent
// later from contact.html still says "Google Ads" or "LinkedIn Ads" instead of "(direct)".
// First touch is kept 90 days; a new paid click (gclid / utm / li_fat_id) replaces it.
(function () {
  try {
    var q = location.search || '';
    var paid = /[?&](gclid|gbraid|wbraid|utm_source|utm_medium|li_fat_id|fbclid)=/.test(q);
    var ext = document.referrer && document.referrer.indexOf(location.host) === -1 ? document.referrer : '';
    var old = null;
    try { old = JSON.parse(localStorage.getItem('sc_src') || 'null'); } catch (e) {}
    if (old && Date.now() - old.at > 90 * 864e5) old = null;
    if (old && !paid) return;
    if (!paid && !ext && old) return;
    var p = new URLSearchParams(q), src = '(direct)';
    if (p.get('gclid') || p.get('gbraid') || p.get('wbraid')) src = 'Google Ads';
    else if (/linkedin/i.test(p.get('utm_source') || '') || p.get('li_fat_id')) src = 'LinkedIn Ads';
    else if (p.get('utm_source')) src = p.get('utm_source') + (p.get('utm_medium') ? ' / ' + p.get('utm_medium') : '');
    else if (/google\./i.test(ext)) src = 'Google (organic)';
    else if (/bing\.|duckduckgo|yahoo\./i.test(ext)) src = 'Search (organic)';
    else if (/linkedin\./i.test(ext)) src = 'LinkedIn (organic)';
    else if (ext) src = ext;
    var keep = ['gclid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'li_fat_id']
      .filter(function (k) { return p.get(k); })
      .map(function (k) { return k + '=' + p.get(k).slice(0, 80); }).join('&');
    localStorage.setItem('sc_src', JSON.stringify({
      src: src, ref: ext || '(none)', q: keep, landed: location.pathname, at: Date.now()
    }));
  } catch (e) {}
})();
window.scLeadSource = function () {
  try {
    var s = JSON.parse(localStorage.getItem('sc_src') || 'null');
    if (!s) return '';
    return s.src + ' | landed on ' + s.landed + ' ' + new Date(s.at).toISOString().slice(0, 10) +
      (s.q ? ' | ' + s.q : '') + (s.ref && s.ref !== '(none)' && s.src !== s.ref ? ' | from ' + s.ref.slice(0, 120) : '');
  } catch (e) { return ''; }
};

// LinkedIn Insight Tag (Campaign Manager account 506500106, partner 1131338): every page,
// so LinkedIn can count site visits and the quote-request conversion (thanks.html?from=quote).
(function () {
  try {
    if (window._sc_li_loaded) return; window._sc_li_loaded = true;
    window._linkedin_partner_id = '1131338';
    window._linkedin_data_partner_ids = window._linkedin_data_partner_ids || [];
    window._linkedin_data_partner_ids.push(window._linkedin_partner_id);
    if (!window.lintrk) { window.lintrk = function (a, b) { window.lintrk.q.push([a, b]); }; window.lintrk.q = []; }
    var s = document.createElement('script'); s.type = 'text/javascript'; s.async = true;
    s.src = 'https://snap.licdn.com/li.lms-analytics/insight.min.js';
    (document.getElementsByTagName('script')[0] || document.head).parentNode.insertBefore(s, document.getElementsByTagName('script')[0] || null);
  } catch (e) {}
})();
