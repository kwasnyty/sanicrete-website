// Find Your System — interactive facility map (homepage #find-your-system)
// Markup: index.html .fzx  |  Styles: css/style.css (.fzx)
// Tabs follow the WAI-ARIA tabs pattern; the SVG map is a pointer shortcut to the same tabs.
(function () {
    var root = document.querySelector('.fzx');
    if (!root) return;

    var svg = root.querySelector('.fzx-svg');
    var map = root.querySelector('.fzx-map');
    var tabs = [].slice.call(root.querySelectorAll('.fzx-tab'));
    var ids = tabs.map(function (t) { return t.getAttribute('data-zone'); });
    var tabList = root.querySelector('.fzx-tabs');
    var hole = svg.querySelector('.fzx-hole');
    var outline = svg.querySelector('.fzx-outline');
    var flag = root.querySelector('.fzx-flag');
    var live = root.querySelector('.fzx-live');
    var card = root.querySelector('.fzx-card');
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var current = null;

    function q(sel) { return root.querySelector(sel); }
    function hit(id) { return svg.querySelector('.fzx-hits [data-zone="' + id + '"]'); }
    function pin(id) { return q('.fzx-pin[data-zone="' + id + '"]'); }
    function tab(id) { return q('#fzx-tab-' + id); }
    function name(id) { return tab(id).textContent.replace(/^\d+/, '').trim(); }

    // Floating name label next to a pin (hover preview + selected area on wide screens)
    function showFlag(id) {
        var p = pin(id);
        if (!p) return;
        flag.textContent = name(id);
        flag.style.left = p.style.left;
        flag.style.top = p.style.top;
        // keep the label inside the map
        flag.classList.toggle('is-left', parseFloat(p.style.left) > 62);
        flag.classList.add('is-on');
    }

    function preview(id) {
        root.querySelectorAll('.is-preview').forEach(function (el) { el.classList.remove('is-preview'); });
        if (!id) { if (current) showFlag(current); return; }
        hit(id).classList.add('is-preview');
        pin(id).classList.add('is-preview');
        tab(id).classList.add('is-preview');
        showFlag(id);
    }

    function select(id, opts) {
        opts = opts || {};
        if (ids.indexOf(id) < 0) return;
        var prev = current;
        current = id;
        root.setAttribute('data-zone', id);

        tabs.forEach(function (t) {
            var on = t.getAttribute('data-zone') === id;
            t.setAttribute('aria-selected', on ? 'true' : 'false');
            t.tabIndex = on ? 0 : -1;
            var panel = document.getElementById(t.getAttribute('aria-controls'));
            panel.hidden = !on;
            panel.classList.toggle('is-active', on);
        });
        root.querySelectorAll('.fzx-pin, .fzx-hits polygon, .fzx-stems g').forEach(function (el) {
            el.classList.toggle('is-active', el.getAttribute('data-zone') === id);
        });

        var h = hit(id);
        hole.setAttribute('points', h.getAttribute('data-hole'));
        outline.setAttribute('points', h.getAttribute('points'));
        if (!reduce && prev !== id) {
            // restart the outline draw-in
            outline.classList.remove('is-drawing');
            void outline.getBoundingClientRect();
            outline.classList.add('is-drawing');
        }
        showFlag(id);

        // keep the chosen tab visible in the horizontal strip (phones)
        var t = tab(id);
        if (tabList.scrollWidth > tabList.clientWidth) {
            var left = t.offsetLeft - (tabList.clientWidth - t.offsetWidth) / 2;
            tabList.scrollTo({ left: left, behavior: reduce || opts.instant ? 'auto' : 'smooth' });
        }
        if (opts.focusTab) t.focus();
        if (opts.announce && live) {
            var sys = document.querySelector('#fzx-panel-' + id + ' .fzx-system');
            live.textContent = name(id) + ': ' + (sys ? sys.textContent : '');
        }
        if (opts.reveal) {
            // stacked layout: bring the card into view if it's off-screen
            var r = card.getBoundingClientRect();
            if (r.top > window.innerHeight - 120) {
                card.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
            }
        }
    }

    function step(d, opts) {
        var i = (ids.indexOf(current) + d + ids.length) % ids.length;
        select(ids[i], opts);
    }

    // --- tabs: click + roving keyboard focus ---
    tabs.forEach(function (t) {
        t.addEventListener('click', function () { select(t.getAttribute('data-zone')); });
        t.addEventListener('mouseenter', function () { preview(t.getAttribute('data-zone')); });
        t.addEventListener('mouseleave', function () { preview(null); });
    });
    tabList.addEventListener('keydown', function (e) {
        var k = e.key, i = ids.indexOf(current);
        if (k === 'ArrowRight' || k === 'ArrowDown') i = (i + 1) % ids.length;
        else if (k === 'ArrowLeft' || k === 'ArrowUp') i = (i - 1 + ids.length) % ids.length;
        else if (k === 'Home') i = 0;
        else if (k === 'End') i = ids.length - 1;
        else return;
        e.preventDefault();
        select(ids[i], { focusTab: true });
    });

    // --- map: hover previews, click/tap selects ---
    svg.querySelectorAll('.fzx-hits polygon').forEach(function (p) {
        var id = p.getAttribute('data-zone');
        p.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') preview(id); });
        p.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') preview(null); });
        p.addEventListener('click', function () {
            select(id, { announce: true, reveal: true });
        });
    });
    root.querySelectorAll('.fzx-pin').forEach(function (p) {
        var id = p.getAttribute('data-zone');
        p.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') preview(id); });
        p.addEventListener('click', function () { select(id, { announce: true, reveal: true }); });
    });
    map.addEventListener('pointerleave', function () { preview(null); });

    // --- prev / next ---
    q('.fzx-prev').addEventListener('click', function () { step(-1, { announce: true }); });
    q('.fzx-next').addEventListener('click', function () { step(1, { announce: true }); });

    // --- analytics (existing site helper; no-op if gtag isn't loaded) ---
    root.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('.fzx-quote');
        if (a && typeof scTrack === 'function') scTrack('facility_map_quote_click', a.getAttribute('data-zone'), 0);
    });

    select(root.getAttribute('data-default') || ids[0], { instant: true });
    root.classList.add('is-ready');
})();
