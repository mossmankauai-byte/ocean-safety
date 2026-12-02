/* Company Map motion layer for /sales.
 *
 * sales.html decrypts the map, document.write()s it, then appends this script
 * (same pattern as sales-traffic.js and sales-growth.js), so the locked map
 * itself is not changed. This file changes only how the map moves and feels:
 *
 *  - Motion (motion.dev, MIT, github.com/motiondivision/motion) springs each
 *    level of the branching tree in: areas, then topics, then documents, with
 *    the connecting lines drawn after the cards settle.
 *  - Lenis (MIT, github.com/darkroomengineering/lenis) gives the page smooth,
 *    momentum scrolling and glides the view to whatever just opened.
 *  - Hovering a document shows a picture of the page it opens. The pictures
 *    are taken by .github/workflows/company-map-shots.yml.
 *
 * Both libraries are vendored in /assets/vendor so the page has no new outside
 * dependency. If either fails to load, the map works exactly as before.
 * Respects prefers-reduced-motion throughout.
 */
(function () {
  'use strict';
  if (window.__osFlow || !document.getElementById('tree')) return;
  window.__osFlow = true;

  var REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var SHEET = 'cubic-bezier(.32,.72,0,1)';            // iOS sheet curve
  var SPRING = { type: 'spring', stiffness: 260, damping: 28, mass: 0.9 };
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- look ---------- */
  var css = ''
    /* Lenis base rules (from lenis/dist/lenis.css) */
    + 'html.lenis,html.lenis body{height:auto}'
    + '.lenis:not(.lenis-autoToggle).lenis-stopped{overflow:clip}'
    + '.lenis [data-lenis-prevent]{overscroll-behavior:contain}'
    + '.lenis.lenis-smooth iframe{pointer-events:none}'
    /* frosted header that stays put while the tree scrolls under it */
    + '@media (min-width:781px){header{position:sticky;top:0}}'
    + 'header{z-index:15;background:rgba(10,39,49,.72);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);transition:box-shadow .4s ' + SHEET + ',border-color .4s}'
    + 'header.osf-lifted{box-shadow:0 10px 30px rgba(0,0,0,.28);border-bottom-color:var(--line2)}'
    + 'header h1{letter-spacing:-.012em}'
    + '.legend{transition:opacity .4s}'
    /* cards: soft lift on hover, a small press on click, a calm glow when chosen */
    + '.node,.doc{transition:transform .55s ' + SHEET + ',box-shadow .55s ' + SHEET + ',border-color .3s,background .3s!important;will-change:transform}'
    + '.node:hover{transform:translateY(-3px);box-shadow:0 14px 34px rgba(0,0,0,.30)}'
    + '.doc:hover{transform:translateY(-2px);box-shadow:0 10px 26px rgba(0,0,0,.26)}'
    + '.node:active,.doc:active{transform:scale(.975);transition-duration:.15s!important}'
    + '.node[aria-expanded="true"],.node.sel{box-shadow:0 0 0 1px var(--ocean),0 16px 40px rgba(0,0,0,.32),0 0 36px rgba(92,196,220,.14)}'
    + '.root{transition:box-shadow .6s ' + SHEET + '}'
    + '.c-branches,.docpanel{transition:none}'
    /* segmented switch with a sliding pill */
    + '.views{position:relative}'
    + '.views button{position:relative;z-index:1;transition:color .35s}'
    + '.views button[aria-selected="true"]{background:transparent!important}'
    + '.osf-pill{position:absolute;top:4px;bottom:4px;left:0;border-radius:999px;background:var(--surf2);box-shadow:0 2px 10px rgba(0,0,0,.25);z-index:0;transition:transform .5s ' + SHEET + ',width .5s ' + SHEET + '}'
    /* lines draw on after the cards land */
    + '#wires{transition:opacity .45s ease}'
    + '#wires.osf-hide{opacity:0}'
    /* document sheet: iOS sheet curve, blurred backdrop */
    + '.drawer{transition:transform .62s ' + SHEET + '!important}'
    + '.scrim{transition:opacity .45s ease,-webkit-backdrop-filter .45s,backdrop-filter .45s!important}'
    + '.scrim.on{-webkit-backdrop-filter:blur(6px) saturate(120%);backdrop-filter:blur(6px) saturate(120%)}'
    + '.panel,.tasks{scroll-behavior:smooth}'
    /* hover preview */
    + '.osf-peek{position:fixed;z-index:60;width:340px;pointer-events:none;border-radius:18px;overflow:hidden;background:rgba(14,52,65,.82);-webkit-backdrop-filter:saturate(180%) blur(24px);backdrop-filter:saturate(180%) blur(24px);border:1px solid var(--line2);box-shadow:0 24px 60px rgba(0,0,0,.45);opacity:0;transform:translateY(6px) scale(.96);transform-origin:var(--ox,0) 50%;transition:opacity .28s ease,transform .45s ' + SHEET + '}'
    + '.osf-peek.on{opacity:1;transform:none}'
    + '.osf-peek .im{position:relative;aspect-ratio:16/10;background:#081f27 center top/cover no-repeat}'
    + '.osf-peek .im img{width:100%;height:100%;object-fit:cover;object-position:top;display:block;opacity:0;transition:opacity .35s}'
    + '.osf-peek .im img.ok{opacity:1}'
    + '.osf-peek .ph{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:18px;color:var(--mute);font-size:13px;line-height:1.4}'
    + '.osf-peek .ph svg{width:30px;height:30px;stroke:var(--deep);fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;display:block;margin:0 auto 8px}'
    + '.osf-peek .cap{padding:10px 14px 12px}'
    + '.osf-peek .cap b{display:block;font-size:13.5px;font-weight:600;color:var(--ink)}'
    + '.osf-peek .cap small{display:block;font-size:12px;color:var(--mute);margin-top:2px}'
    + '@media (prefers-reduced-motion:reduce){.node:hover,.doc:hover{transform:none}.osf-peek{transform:none}}';
  var st = document.createElement('style');
  st.id = 'osFlowCss';
  st.textContent = css;
  document.head.appendChild(st);

  /* inner scroll areas keep their own native scrolling */
  ['drawer', 'panel', 'whoDlg'].forEach(function (id) { var el = $(id); if (el) el.setAttribute('data-lenis-prevent', ''); });
  var tasks = document.querySelector('.tasks');
  if (tasks && matchMedia('(min-width:1100px)').matches) tasks.setAttribute('data-lenis-prevent', '');

  /* ---------- libraries ---------- */
  function load(src) {
    return new Promise(function (res) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = function () { res(true); };
      s.onerror = function () { res(false); };
      document.head.appendChild(s);
    });
  }
  var M = null, lenis = null;
  var ready = REDUCED ? Promise.resolve() : Promise.all([
    load('/assets/vendor/motion-14.12.0.min.js'),
    load('/assets/vendor/lenis-1.3.25.min.js')
  ]).then(function () {
    M = window.Motion && window.Motion.animate ? window.Motion : null;
    if (window.Lenis) {
      try { lenis = new window.Lenis({ autoRaf: true, lerp: 0.11, wheelMultiplier: 0.95 }); } catch (e) { lenis = null; }
    }
  });

  /* ---------- header lifts once the page scrolls ---------- */
  var head = document.querySelector('header');
  function onScroll() { if (head) head.classList.toggle('osf-lifted', window.scrollY > 4); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- segmented switch ---------- */
  var views = document.querySelector('.views'), pill = null;
  function placePill(instant) {
    if (!views) return;
    var on = views.querySelector('[aria-selected="true"]');
    if (!on) return;
    if (!pill) { pill = document.createElement('span'); pill.className = 'osf-pill'; views.insertBefore(pill, views.firstChild); }
    if (instant) pill.style.transition = 'none';
    pill.style.width = on.offsetWidth + 'px';
    pill.style.transform = 'translateX(' + on.offsetLeft + 'px)';
    if (instant) { pill.offsetWidth; pill.style.transition = ''; }
  }
  placePill(true);
  window.addEventListener('resize', function () { placePill(true); });

  /* ---------- springs for each level of the tree ---------- */
  function rise(els, opts) {
    els = Array.prototype.filter.call(els || [], function (e) { return e && e.offsetParent !== null; });
    if (!els.length || !M) return Promise.resolve();
    opts = opts || {};
    var a = M.animate(els,
      { opacity: [0, 1], y: [opts.y || 18, 0], scale: [opts.s || 0.97, 1], filter: ['blur(6px)', 'blur(0px)'] },
      { delay: M.stagger(opts.gap || 0.045, { startDelay: opts.start || 0 }), type: 'spring', stiffness: SPRING.stiffness, damping: SPRING.damping, mass: SPRING.mass,
        filter: { duration: 0.35, ease: 'easeOut' }, opacity: { duration: 0.3, ease: 'easeOut' } });
    return (a && a.finished ? a.finished : Promise.resolve()).then(function () {
      els.forEach(function (e) { e.style.transform = ''; e.style.filter = ''; e.style.opacity = ''; });
    }, function () {});
  }
  function wiresAfter(p) {
    var w = $('wires');
    if (!w || !M) return;
    w.classList.add('osf-hide');
    p.then(function () {
      if (typeof window.drawWires === 'function') window.drawWires();
      requestAnimationFrame(function () { w.classList.remove('osf-hide'); });
    });
  }
  function glideTo(el, offset, force) {
    if (!el) return;
    var r = el.getBoundingClientRect(), vh = window.innerHeight;
    if (!force && r.top > 90 && r.bottom < vh - 40) return;     // already in view
    var y = window.scrollY + r.top - (offset || 110);
    if (lenis) lenis.scrollTo(y, { duration: 1.1, easing: function (t) { return 1 - Math.pow(1 - t, 4); } });
    else window.scrollTo({ top: y, behavior: REDUCED ? 'auto' : 'smooth' });
  }

  var prev = null;
  function snap() { return { view: window.view, b: window.selBranch, t: window.openTopic, doc: window.curDoc }; }
  var phone = matchMedia('(max-width:780px)');

  function afterRender(a, b) {
    placePill(false);
    if (!M) return;
    if (b.doc !== a.doc) return;                                 // drawer opened or closed: leave the tree alone
    if (b.view !== a.view) {
      var p0 = rise(document.querySelectorAll('#root, #branches .node'), { gap: 0.04, y: 22 });
      wiresAfter(p0);
      return;
    }
    if (b.b !== a.b && b.b) {
      var tops = phone.matches
        ? document.querySelectorAll('#branches .node[data-b="' + b.b + '"] + .acc > .node')
        : document.querySelectorAll('#topics .node');
      var p1 = rise(tops, { gap: 0.05 });
      wiresAfter(p1);
      p1.then(function () { glideTo(phone.matches ? tops[0] : $('topics'), phone.matches ? 140 : 200); });
      return;
    }
    if (b.t !== a.t && b.t) {
      var docs = phone.matches
        ? document.querySelectorAll('.node[data-t="' + b.t + '"] + .docs .doc')
        : document.querySelectorAll('#docpanel .doc');
      var p2 = rise(docs, { gap: 0.035, y: 14 });
      wiresAfter(p2);
      p2.then(function () {
        if (phone.matches) { glideTo(docs[0], 140); return; }
        var dp = $('docpanel');                                    // show the documents, keep their topic row in sight
        if (dp && dp.getBoundingClientRect().bottom > window.innerHeight - 20) glideTo($('topics'), 110, true);
      });
    }
  }

  ready.then(function () {
    var orig = window.renderAll;
    if (typeof orig !== 'function') return;
    window.renderAll = function () {
      var a = prev || snap();
      var r = orig.apply(this, arguments);
      var b = snap();
      prev = b;
      try { afterRender(a, b); } catch (e) {}
      return r;
    };
    prev = snap();
    /* first reveal, once the map is on screen */
    var first = rise(document.querySelectorAll('header > *, .legend, .views, #root, #branches .node, .hint'), { gap: 0.035, y: 16, s: 0.985 });
    wiresAfter(first);
    if (tasks && !phone.matches) rise(document.querySelectorAll('.tasks .th, .tasks .tlist > li'), { gap: 0.02, y: 10, start: 0.15 });
  });

  /* ---------- hover preview of the page a document opens ---------- */
  if (!FINE) return;
  var SHOTS = {}, shotsBase = '/assets/company-map/shots/';
  fetch('/assets/company-map/shots.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) { if (j && j.shots) SHOTS = j.shots; }).catch(function () {});

  var ICON = {
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    pdf: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M9.5 17v-4h1.3a1.3 1.3 0 010 2.6H9.5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'
  };
  function keyFor(u) {
    if (!u) return null;
    var o = location.origin + '/';
    if (u.indexOf(o) === 0) return '/' + u.slice(o.length);
    return u;
  }
  function where(u) {
    try { var x = new URL(u, location.href); return x.origin === location.origin ? 'oceansafety.app' + x.pathname : x.host + (x.pathname === '/' ? '' : x.pathname); } catch (e) { return ''; }
  }

  var peek = document.createElement('div');
  peek.className = 'osf-peek';
  peek.setAttribute('aria-hidden', 'true');
  document.body.appendChild(peek);
  var timer = null, curEl = null;

  function fill(d) {
    var k = d.k, key = keyFor(d.u), file = key && SHOTS[key];
    var ph = '', sub = '';
    if (k === 'page' || k === 'pdf') sub = 'Opens ' + where(d.u);
    if (k === 'file') { ph = '<div class="ph"><div><svg viewBox="0 0 24 24">' + (d.f === 'pdf' ? ICON.pdf : ICON.doc) + '</svg>Private ' + (d.f === 'pdf' ? 'PDF' : 'document') + ', opens inside the map</div></div>'; sub = 'Kept behind this page’s password'; }
    else if (k === 'compare') { ph = '<div class="ph"><div><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11M15 9v11"/></svg>A side by side table of every dashboard</div></div>'; }
    else if (k === 'ext') { ph = '<div class="ph"><div><svg viewBox="0 0 24 24">' + ICON.doc + '</svg>' + (d.u ? 'Write-up, opens in a new tab' : 'Notes inside the map') + '</div></div>'; }
    else if (k === 'link') { ph = '<div class="ph"><div><svg viewBox="0 0 24 24">' + ICON.lock + '</svg>Opens on its own page with its own password</div></div>'; }
    else if (k === 'ask') { ph = '<div class="ph"><div><svg viewBox="0 0 24 24">' + ICON.clock + '</svg>Finished, not shared online yet</div></div>'; sub = 'Leave a note to ask for it'; }
    else if (k === 'traffic') { ph = '<div class="ph"><div><svg viewBox="0 0 24 24">' + ICON.chart + '</svg>Live visitor numbers</div></div>'; sub = 'Updates every few minutes'; }
    else if (!file) { ph = '<div class="ph"><div><svg viewBox="0 0 24 24">' + (k === 'pdf' ? ICON.pdf : ICON.doc) + '</svg>No picture yet</div></div>'; }
    var esc = window.esc || function (s) { return String(s); };
    peek.innerHTML = '<div class="im">' + (file ? '<img alt="" src="' + shotsBase + file + '">' : '') + ph + '</div>'
      + '<div class="cap"><b>' + esc(d.t) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
    var img = peek.querySelector('img');
    if (img) {
      var done = function () { img.classList.add('ok'); };
      if (img.complete && img.naturalWidth) done(); else { img.onload = done; img.onerror = function () { img.remove(); }; }
    }
  }
  function place(el) {
    var r = el.getBoundingClientRect(), W = 340, H = peek.offsetHeight || 280, gap = 14, vw = window.innerWidth, vh = window.innerHeight;
    var right = r.right + gap + W < vw - 8;
    var x = right ? r.right + gap : r.left - gap - W;
    if (x < 8) { x = Math.min(Math.max(8, r.left), vw - W - 8); }
    var y = Math.min(Math.max(12, r.top + r.height / 2 - H / 2), vh - H - 12);
    peek.style.left = x + 'px'; peek.style.top = y + 'px';
    peek.style.setProperty('--ox', right ? '0' : '100%');
  }
  function show(el) {
    var m = window.DOCS && window.DOCS[el.getAttribute('data-d')];
    if (!m) return;
    fill(m.doc);
    place(el);
    requestAnimationFrame(function () { place(el); peek.classList.add('on'); });
  }
  function hide() { clearTimeout(timer); timer = null; curEl = null; peek.classList.remove('on'); }

  document.addEventListener('mouseover', function (e) {
    var el = e.target.closest && e.target.closest('[data-d]');
    if (el === curEl) return;
    if (e.target.closest('.gl')) { hide(); curEl = null; return; }           // a glossary word shows its own definition
    if (!el || (window.curDoc && $('drawer') && $('drawer').contains(el))) { hide(); return; }
    hide();
    curEl = el;
    timer = setTimeout(function () { if (curEl === el) show(el); }, peek.classList.contains('on') ? 0 : 280);
  });
  document.addEventListener('mouseleave', hide);
  window.addEventListener('scroll', hide, { passive: true });
  document.addEventListener('click', hide, true);
})();
