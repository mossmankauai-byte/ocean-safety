/* Phase 3b, convert the visit. Loaded only by the landing pages listed in data/convert-pages.json.
   1. Counts taps on anything marked data-ev (open_map_click, nearby_click, share_click) through the
      site's existing visit counter (ph.js) when that is on the page. No cookie, nothing typed is read,
      and nothing is sent when ph.js is absent or Do Not Track is on.
   2. Share button: the phone's own share sheet, or copy the link.
   3. On the second visit, offers to add Ocean Safe to the home screen. The visit count stays on this device. */
(function () {
  'use strict';
  var m = location.pathname.match(/^\/((?:[a-z-]+\/)?today)(?:\/([^\/]*))?/);
  var stem = m && m[2] ? m[2].replace(/\.html$/, '') : '';
  var base = { page_tree: m ? m[1] : 'other', page_kind: stem && stem !== 'index' ? 'beach' : 'hub' };

  function send(ev, extra) {
    try {
      if (!window.posthog || typeof window.posthog.capture !== 'function') return;
      var p = { page_tree: base.page_tree, page_kind: base.page_kind };
      for (var k in extra || {}) p[k] = extra[k];
      window.posthog.capture(ev, p);
    } catch (e) { /* counting never breaks the page */ }
  }

  function store(kind) { try { return window[kind]; } catch (e) { return null; } }
  var ls = store('localStorage'), ss = store('sessionStorage');
  function get(s, k) { try { return s ? s.getItem(k) : null; } catch (e) { return null; } }
  function set(s, k, v) { try { if (s) s.setItem(k, v); } catch (e) { /* private mode */ } }

  function share(btn) {
    var link = document.querySelector('link[rel="canonical"]');
    var url = (link && link.href) || location.href;
    var label = btn.querySelector('span');
    function done(text) {
      if (!label) return;
      label.textContent = text;
      setTimeout(function () { label.textContent = 'Share'; }, 2200);
    }
    if (navigator.share) {
      navigator.share({ title: document.title, url: url }).catch(function () { /* closed the sheet */ });
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { done('Link copied'); }, function () { done('Copy failed'); });
    } else {
      done(url);
    }
  }

  document.addEventListener('click', function (ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-ev]') : null;
    if (!el) return;
    var name = el.getAttribute('data-ev');
    if (name === 'share_click') share(el);
    send(name, { pos: el.getAttribute('data-pos') || 'page' });
  }, true);

  /* Add to home screen, second visit on. */
  var visits = parseInt(get(ls, 'os_cv_visits') || '0', 10) || 0;
  if (!get(ss, 'os_cv_seen')) {
    visits += 1;
    set(ls, 'os_cv_visits', String(visits));
    set(ss, 'os_cv_seen', '1');
  }
  var box = document.getElementById('cv-install');
  var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  var counted = false, deferred = null;
  function accepted() { if (!counted) { counted = true; send('install_accept'); } }

  function card(text, yes) {
    if (!box || standalone || visits < 2 || get(ls, 'os_cv_no_install')) return;
    box.textContent = '';
    var wrap = document.createElement('div');
    wrap.className = 'cv-inst';
    var p = document.createElement('div');
    p.textContent = text;
    wrap.appendChild(p);
    if (yes) {
      var a = document.createElement('button');
      a.type = 'button'; a.className = 'cv-yes'; a.textContent = 'Add to home screen';
      a.addEventListener('click', yes);
      wrap.appendChild(a);
    }
    var n = document.createElement('button');
    n.type = 'button'; n.textContent = 'Not now';
    n.addEventListener('click', function () { set(ls, 'os_cv_no_install', '1'); box.textContent = ''; });
    wrap.appendChild(n);
    box.appendChild(wrap);
  }

  window.addEventListener('beforeinstallprompt', function (ev) {
    ev.preventDefault();
    deferred = ev;
    card('Back again? Keep Ocean Safe on your home screen so today\'s conditions are one tap away.', function () {
      if (!deferred) return;
      deferred.prompt();
      if (deferred.userChoice) deferred.userChoice.then(function (c) { if (c && c.outcome === 'accepted') accepted(); });
      deferred = null;
      box.textContent = '';
    });
  });
  window.addEventListener('appinstalled', accepted);

  var ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)) {
    card('Back again? To keep Ocean Safe on your home screen, tap the Share button in Safari, then Add to Home Screen.', null);
  }
})();
