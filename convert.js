/* Phase 3b, convert the visit. Loaded by every beach page and the four island lists (scripts/build_convert.py).
   1. Counts taps on anything marked data-ev (open_map_click, nearby_click) through the site's existing
      visit counter (ph.js) when that is on the page. No cookie, nothing typed is read, and nothing is
      sent when ph.js is absent or Do Not Track is on.
   2. Text your group: a ready message in the phone's own share menu, or copied where there is none.
      Counted as the app counts its Share sheet (share_tap, share_landing), so /sales adds them up.
      share_sent says the menu was finished or the copy worked. Who it went to is never known here.
   3. On the second visit, offers to add OceanSafe to the home screen. The visit count stays on this device.
   Test: node tests/share/pages.mjs */
(function () {
  'use strict';
  var m = location.pathname.match(/^\/((?:[a-z-]+\/)?today)(?:\/([^\/]*))?/);
  var stem = m && m[2] ? m[2].replace(/\.html$/, '') : '';
  var base = { page_tree: m ? m[1] : 'other', page_kind: stem && stem !== 'index' ? 'beach' : 'hub' };
  // The same words the app's share events use, so one beach is one row whichever button sent it.
  var island = { 'today': 'kauai', 'oahu/today': 'oahu', 'maui/today': 'maui', 'big-island/today': 'hawaii' }[base.page_tree] || '';
  var what = { kind: base.page_kind === 'hub' ? 'list' : 'beach', id: base.page_kind === 'hub' ? '' : stem, island: island, lang: 'en' };
  var framed = window.parent !== window;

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

  /* The message says what this page says now: an alert first, else the beach's one line and its lifeguard
     hours, which scripts/build_convert.py wrote on the button. It carries no wave or wind number and never calls
     the water calm. Under an alert the beach's own line stays out, because it can read as leave to go in. Under a
     tsunami, a storm or a flood alert the page hands over what to do (data-do), and the message ends there: nobody is
     told to look at the live reading before they go. A flood watch says only that streams may rise, so under one the
     beach keeps its line. A State water advisory (data-water) is named after a surf or a flood alert, and left out under a
     tsunami or a storm alert. One that closes the beach (data-out) takes the place of the beach's own line, and so does
     the dated line from the last time the State's list was read, while it cannot be read. */
  function message(btn) {
    var place = btn.getAttribute('data-place'), say = btn.getAttribute('data-say') || '', h1 = document.querySelector('h1');
    if (!place) return (h1 ? h1.textContent.trim() : document.title) + ': ';
    if (what.kind === 'list') return place + '. ' + say.replace(/\.$/, '') + ': ';
    var text = function (id) { var el = document.getElementById(id); return el ? el.textContent : ''; };
    var now = text('nws-today'), glance = text('tldr'), stay = 'Stay out of the water, even if it looks calm.';
    var slot = document.getElementById('nws-today') || btn, act = slot.getAttribute('data-do') || '', water = slot.getAttribute('data-water') || '';
    var on = now.match(/A National Weather Service [^.]+ is in effect[^.]*\./g) || [];
    var next = /A (?:High Surf|Tsunami|Hurricane|Tropical Storm) [^.]+ follows[^.]*\./.exec(now);
    var soon = now.match(/A National Weather Service [^.]+ starts [^.]+\./g) || [];
    var sea = function (t) { return !/ Flood (?:Warning|Advisory|Watch) /.test(t); };
    // Nothing on the sea: it is not checked yet, or the check failed, or there is none. In the first two cases the
    // message gives the alert this page was written with, and when that was.
    var none = !on.concat(soon).some(sea);
    var was = none && /NWS (?:surf )?alert: (?!Flash Flood|Flood)([^(]+?) \(/.exec(glance), at = /\(([^()]+), read ([^()]+)\)/.exec(glance);
    var parts = [place + '.'].concat(on, next ? next[0] : [], soon);
    if (none && /could not be checked/.test(now)) parts.push('Surf advisories could not be checked just now.');
    if (was) parts.push('Earlier reading' + (at ? ' (' + at[1] + ', ' + at[2] + ')' : '') + ': ' + was[1] + '.');
    if (water) parts.push(water);
    if (act && was && act.indexOf(stay) < 0) parts.push(stay);
    parts.push(act || (on.some(sea) || was ? stay : slot.getAttribute('data-out') ? '' : say));
    parts.push(act ? 'Open the live page: ' : 'Conditions change, so open the live reading before you go: ');
    return parts.filter(Boolean).join(' ');
  }
  function link(via) {
    var c = document.querySelector('link[rel="canonical"]');
    var here = /(^localhost$|^127\.|netlify\.app$)/.test(location.hostname) ? location.origin : 'https://oceansafety.app';
    return here + (c ? new URL(c.href).pathname : location.pathname) + '?via=' + via;
  }
  var menu = !!navigator.share && !framed;
  function share(btn) {
    var text = message(btn) + link('msg'), name = (btn.getAttribute('data-place') || '').replace(/, [^,]+$/, '');
    var props = { channel: 'msg', name: name };
    for (var k in what) props[k] = what[k];
    send('share_tap', props);
    var sent = function () { send('share_sent', props); };
    if (!menu) { copy(text, btn, sent); return; }
    // The link rides inside the text, as in the app: passed as its own url, some share targets drop the text.
    try { navigator.share({ title: btn.getAttribute('data-place') || document.title, text: text }).then(sent, function () { /* closed the menu */ }); }
    catch (e) { copy(text, btn, sent); }
  }
  // The older copy command goes first: it also works inside another site's page, and it finishes within the tap.
  function copy(text, btn, then) {
    var label = btn.querySelector('span'), ok = false;
    function say(t) { if (label) { label.textContent = t; setTimeout(function () { label.textContent = 'Copy message'; }, 2200); } }
    function done() { say('Message copied'); then(); }
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.readOnly = true; ta.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      ok = document.execCommand('copy'); ta.remove(); btn.focus({ preventScroll: true });
    } catch (e) { /* try the newer call */ }
    if (ok) return done();
    try { navigator.clipboard.writeText(text).then(done, function () { say('Copy failed'); }); } catch (e) { say('Copy failed'); }
  }
  if (!menu) [].forEach.call(document.querySelectorAll('.cv-share span'), function (el) { el.textContent = 'Copy message'; });

  /* A visit on a shared link, counted once: the tag then leaves the address, so a reload or a second share is not
     one more visit. ph.js runs before this file and marks the rest of the visit with the same tag. */
  try {
    var u = new URL(location.href), via = u.searchParams.get('via');
    if (via !== null) {
      if (/^(msg|wa|line|copy)$/.test(via) && !framed) send('share_landing', { via: via, kind: what.kind, id: what.id, island: island, lang: 'en' });
      u.searchParams.delete('via');
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    }
  } catch (e) { /* an old browser keeps the tag */ }

  document.addEventListener('click', function (ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-ev]') : null;
    if (!el) return;
    var name = el.getAttribute('data-ev');
    if (name === 'share_click') share(el);
    else send(name, { pos: el.getAttribute('data-pos') || 'page' });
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
    card('Back again? Keep OceanSafe on your home screen so today\'s conditions are one tap away.', function () {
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
    card('Back again? To keep OceanSafe on your home screen, tap the Share button in Safari, then Add to Home Screen.', null);
  }
})();
