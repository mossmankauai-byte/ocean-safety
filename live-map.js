/* The live map on our search pages. scripts/live_map.py writes its box (#live-map) near the top of each page. The map
   is the app itself in a frame (?ref=w-page, see OS_PAGE in index.html), brought in after the page has loaded and
   when the reader gets near it.
   Half of the browsers get it, so what it does can be counted. Which half is drawn once, kept on the device as one
   letter (os_lm, a or b) and read by the line under the box before the page is painted. ?lm=a or ?lm=b picks one.
   A box marked data-all is for everyone: /hawaii-map/ and the trail, activity and market pages.
   Sent, through the site's own counter (ph.js) and only when that is on the page:
     page_map       a page with the box was read, and which half read it
     page_map_used  the first tap, click or drag on the map, or on an island above it. Never the map just loading.
   Test: node tests/live-map/run.mjs */
(function () {
  'use strict';
  var el = document.getElementById('live-map');
  // The surf, tsunami and storm alerts, on every page with this box (scripts/page_alert.mjs). The beach pages and the pages
  // with the calm list have a script of their own for them.
  if (el && el.getAttribute('data-kind') !== 'beach' && !document.getElementById('calm-now')) {
    var alerts = document.createElement('script');
    alerts.src = '/assets/page-alert.js';
    document.head.appendChild(alerts);
  }
  if (!el || window.parent !== window) return;
  var on = !el.hidden, box = el.querySelector('.lm-box'), full = el.querySelector('.lm-full');
  var view = el.getAttribute('data-view'), frame = null, used = false;
  var picks = [].slice.call(el.querySelectorAll('.lm-isl a'));
  var base = { half: el.hasAttribute('data-all') ? 'all' : on ? 'a' : 'b', kind: el.getAttribute('data-kind') };

  function send(ev, extra) {
    try {
      if (!window.posthog || typeof window.posthog.capture !== 'function') return;
      var p = {};
      [base, extra || {}].forEach(function (o) { for (var k in o) p[k] = o[k]; });
      window.posthog.capture(ev, p);
    } catch (e) { /* counting never breaks the page */ }
  }
  function use(how) { if (!used) { used = true; send('page_map_used', { how: how }); } }

  send('page_map');
  if (!on || !box) return;

  function load() {
    if (frame) return;
    frame = document.createElement('iframe');
    frame.title = el.getAttribute('data-name') || 'Live map';
    frame.setAttribute('data-place', (/^Beaches near (.+) on the live map$/.exec(frame.title) || ['', ''])[1]);   // the app marks it
    frame.src = '/?ref=w-page&' + view;
    frame.addEventListener('load', function () { box.classList.add('lm-on'); });
    box.appendChild(frame);
  }
  window.addEventListener('message', function (e) {
    if (frame && e.source === frame.contentWindow && e.origin === location.origin && e.data && e.data.type === 'os:map-used') use('map');
  });

  // Pages about all four islands: the island links above the map change the map in place.
  function pick(a) {
    view = a.getAttribute('href').replace(/^\/\?/, '');
    picks.forEach(function (x) { if (x === a) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
    if (full) full.setAttribute('href', '/?' + view);
    if (frame) frame.contentWindow.location.replace('/?ref=w-page&' + view);
  }
  if (picks.length) {
    var kept = null;
    try { kept = localStorage.getItem('os_island'); } catch (e) { /* storage is off */ }
    picks.forEach(function (a) {
      if (kept && new RegExp('island=' + kept + '(&|$)').test(a.getAttribute('href'))) pick(a);
      a.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        e.preventDefault(); pick(a); load(); use('island');
      });
    });
  }
  // The link in the box, seen while the map is not in yet: on a slow or metered line it is what brings the map in.
  var go = box.querySelector('.lm-go');
  if (go) go.addEventListener('click', function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault(); load();
  });
  if (full) full.addEventListener('click', function () { send('open_map_click', { pos: 'map' }); });

  function near() {
    if (!('IntersectionObserver' in window)) return load();
    var io = new IntersectionObserver(function (list) {
      if (!list.some(function (x) { return x.isIntersecting; })) return;
      io.disconnect();
      if (window.requestIdleCallback) requestIdleCallback(load, { timeout: 1200 }); else setTimeout(load, 200);
    }, { rootMargin: '500px 0px' });
    io.observe(box);
  }
  var line = navigator.connection || {};
  if (line.saveData || /(^|-)2g$/.test(line.effectiveType || '')) return;
  if (document.readyState === 'complete') near(); else window.addEventListener('load', near);
})();
