/* OceanSafe growth panels for the sales dashboard Traffic tab.
 *
 * Drop-in: put <div id="os-growth"></div> anywhere and load this file.
 * It reads /api/os-growth (netlify/functions/os-growth.mjs), which counts from
 * PostHog. Nothing here is estimated: if the endpoint fails, the panel says so
 * and shows no numbers.
 *
 * Styling borrows the dashboard's own CSS variables, with fallbacks so the
 * panel also renders on a plain page.
 */
(function () {
  'use strict';
  var API = window.OS_GROWTH_API || '/api/os-growth';

  // Categorical order is fixed; colour follows the entity, never its rank.
  // Validated together on the dark card surface (#103543), adjacent pairs.
  var C = { blue: '#338ced', orange: '#e76624', aqua: '#00a888', yellow: '#d28e05', magenta: '#e24d8b', violet: '#9887ef' };
  var SERIES = {
    people: [
      { k: 'newVisitors', label: 'First time', color: C.blue },
      { k: 'back', label: 'Back from an earlier ' , color: C.orange },
    ],
    channels: [
      { k: 'qr', label: 'QR codes', color: C.blue },
      { k: 'search', label: 'Search', color: C.orange },
      { k: 'ai', label: 'AI assistants', color: C.aqua },
      { k: 'social', label: 'Social', color: C.yellow },
      { k: 'youtube', label: 'YouTube', color: C.magenta },
      { k: 'direct', label: 'Direct or untagged', color: C.violet },
    ],
    where: [
      { k: 'hawaii', label: 'In Hawaiʻi', color: C.blue },
      { k: 'mainland', label: 'US mainland', color: C.orange },
      { k: 'abroad', label: 'Outside the US', color: C.aqua },
    ],
  };

  var CSS = '' +
    '.osg{margin-top:14px;color:var(--ink,#EAF5F8);font-size:13px}' +
    '.osg h3{font-family:Fraunces,Georgia,serif;font-weight:600;font-size:18px;margin:0 0 4px}' +
    '.osg .sub{color:var(--mute,#8FB3BF);font-size:11.5px;margin:0 0 12px}' +
    '.osg .lead{background:var(--card,#103543);border:1px solid var(--line,rgba(255,255,255,.1));border-radius:11px;padding:13px 16px;margin-bottom:12px;font-size:15px;line-height:1.5}' +
    '.osg .lead b{color:var(--deep,#7FD0E0);font-weight:600}' +
    '.osg .bar{display:flex;gap:6px;align-items:center;margin-bottom:12px;flex-wrap:wrap}' +
    '.osg .bar .rl{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--mute,#8FB3BF);margin-right:3px}' +
    '.osg .bar button{appearance:none;background:var(--surf2,#15495a);border:1px solid var(--line,rgba(255,255,255,.1));color:var(--mute,#8FB3BF);font-family:inherit;font-size:13px;font-weight:500;padding:6px 13px;border-radius:8px;cursor:pointer;min-height:32px}' +
    '.osg .bar button[aria-pressed=true]{background:var(--deep,#7FD0E0);color:#0A2731;border-color:transparent}' +
    '.osg .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}' +
    '@media (max-width:700px){.osg .grid{grid-template-columns:1fr}}' +
    '.osg .card{background:var(--card,#103543);border:1px solid var(--line,rgba(255,255,255,.1));border-radius:11px;padding:13px 14px 10px;position:relative;min-width:0}' +
    '.osg .card.wide{grid-column:1/-1}' +
    '.osg .card h4{margin:0;font-size:13px;font-weight:600}' +
    '.osg .card .q{color:var(--mute,#8FB3BF);font-size:11.5px;margin:2px 0 8px}' +
    '.osg .leg{display:flex;flex-wrap:wrap;gap:4px 12px;margin:0 0 6px;font-size:11.5px;color:var(--mute,#8FB3BF)}' +
    '.osg .leg i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;vertical-align:-1px}' +
    '.osg svg{display:block;width:100%;height:auto;overflow:visible}' +
    '.osg svg text{fill:var(--mute,#8FB3BF);font-size:10.5px;font-family:inherit}' +
    '.osg .tip{position:absolute;pointer-events:none;background:#0A2731;border:1px solid var(--line,rgba(255,255,255,.15));border-radius:8px;padding:7px 9px;font-size:12px;line-height:1.45;white-space:nowrap;z-index:5;display:none;box-shadow:0 6px 18px rgba(0,0,0,.35)}' +
    '.osg .tip i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px}' +
    '.osg table{width:100%;border-collapse:collapse;font-size:12.5px;font-variant-numeric:tabular-nums}' +
    '.osg th,.osg td{padding:6px 8px;text-align:right;border-bottom:1px solid var(--line,rgba(255,255,255,.08));white-space:nowrap}' +
    '.osg th:first-child,.osg td:first-child{text-align:left}' +
    '.osg th{color:var(--mute,#8FB3BF);font-weight:500;font-size:11px;letter-spacing:.04em;text-transform:uppercase}' +
    '.osg .tw{overflow-x:auto}' +
    '.osg .part{color:var(--mute,#8FB3BF)}' +
    '.osg .note{color:var(--mute,#8FB3BF);font-size:11.5px;line-height:1.5;margin-top:10px}' +
    '.osg .err{color:var(--mute,#8FB3BF);padding:14px 0}' +
    '.osg-cm{margin:0 24px 96px;background:var(--card,#103543);border:1px solid var(--line2,rgba(255,255,255,.18));border-radius:16px;padding:12px 16px 14px}' +
    '.osg-cm h3{font-weight:500}' +
    '.osg-cm .lead,.osg-cm .card{background:rgba(255,255,255,.03);border-radius:12px}' +
    '@media (max-width:780px){.osg-cm{margin:0 16px 96px}}';

  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTH_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function num(n) { return n == null ? '' : Number(n).toLocaleString('en-US'); }
  function parts(b) { var p = b.slice(0, 10).split('-'); return { y: +p[0], m: +p[1] - 1, d: +p[2] }; }
  function short(b, by) { var p = parts(b); return by === 'week' ? MON[p.m] + ' ' + p.d : MON[p.m]; }
  function full(b, by) { var p = parts(b); return by === 'week' ? 'Week of ' + MON[p.m] + ' ' + p.d + ', ' + p.y : MONTH_FULL[p.m] + ' ' + p.y; }
  function dur(s) { if (s == null || isNaN(s)) return ''; s = Math.round(s); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + (s % 60) + ' s'; }

  // Is this bucket still running? Compare with today's Hawaii date.
  function hstToday() {
    var t = new Date(Date.now() - 10 * 3600 * 1000);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
  }
  function isPartial(b, by) {
    var p = parts(b), t = hstToday();
    if (by === 'month') return p.y === t.y && p.m === t.m;
    var start = Date.UTC(p.y, p.m, p.d), now = Date.UTC(t.y, t.m, t.d);
    return now - start < 7 * 864e5;
  }

  function legend(series) {
    return '<div class="leg">' + series.map(function (s) {
      return '<span><i style="background:' + s.color + '"></i>' + esc(s.label) + '</span>';
    }).join('') + '</div>';
  }

  // Stacked bars, one per bucket. Thin bars, 2px surface gap between segments,
  // rounded top on the last segment only, recessive grid, hover per bar.
  function stacked(el, rows, series, by, unit) {
    // Drawn at the container's real pixel width so text stays 10.5px at any size.
    var W = Math.max(260, el.clientWidth || 600), H = el.closest('.wide') ? 230 : 190, L = 34, R = 6, T = 8, B = 22;
    var totals = rows.map(function (r) { return series.reduce(function (a, s) { return a + (r[s.k] || 0); }, 0); });
    var max = Math.max(1, Math.max.apply(null, totals));
    var step = Math.pow(10, Math.floor(Math.log10(max)));
    var nice = Math.ceil(max / step) * step;
    if (nice / step > 6) step *= 2;
    var iw = W - L - R, ih = H - T - B, n = rows.length;
    var slot = iw / n, bw = Math.max(6, Math.min(34, slot * 0.62));
    var y = function (v) { return T + ih - v / nice * ih; };
    var svg = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img">';
    for (var g = 0; g <= nice; g += step) {
      svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(g) + '" y2="' + y(g) + '" stroke="rgba(255,255,255,.08)"/>' +
        '<text x="' + (L - 6) + '" y="' + (y(g) + 3.5) + '" text-anchor="end">' + num(g) + '</text>';
    }
    var every = Math.ceil(n / 9);
    rows.forEach(function (r, i) {
      var x = L + slot * i + (slot - bw) / 2, base = 0, part = isPartial(r.b, by);
      var segs = series.filter(function (s) { return (r[s.k] || 0) > 0; });
      segs.forEach(function (s, j) {
        var v = r[s.k], y0 = y(base), y1 = y(base + v), h = Math.max(0, y0 - y1 - (j ? 2 : 0));
        var top = j === segs.length - 1, rr = top ? Math.min(4, h / 2, bw / 2) : 0;
        var yTop = y1, yBot = yTop + h;
        var d = 'M' + x + ',' + yBot + 'V' + (yTop + rr) + (rr ? 'Q' + x + ',' + yTop + ' ' + (x + rr) + ',' + yTop : '') +
          'H' + (x + bw - rr) + (rr ? 'Q' + (x + bw) + ',' + yTop + ' ' + (x + bw) + ',' + (yTop + rr) : '') + 'V' + yBot + 'Z';
        svg += '<path d="' + d + '" fill="' + s.color + '"' + (part ? ' fill-opacity=".45"' : '') + '/>';
        base += v;
      });
      if (i % every === 0 || i === n - 1) svg += '<text x="' + (x + bw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(short(r.b, by)) + '</text>';
      svg += '<rect class="hit" data-i="' + i + '" x="' + (L + slot * i) + '" y="' + T + '" width="' + slot + '" height="' + ih + '" fill="transparent"/>';
    });
    svg += '</svg>';
    el.innerHTML = legend(series) + svg + '<div class="tip"></div>';
    var tip = el.querySelector('.tip');
    el.querySelectorAll('.hit').forEach(function (h) {
      h.addEventListener('mouseenter', show); h.addEventListener('mousemove', show); h.addEventListener('focus', show);
      h.addEventListener('mouseleave', function () { tip.style.display = 'none'; });
    });
    function show(ev) {
      var i = +ev.target.getAttribute('data-i'), r = rows[i];
      var html = '<b>' + esc(full(r.b, by)) + (isPartial(r.b, by) ? ' (so far)' : '') + '</b><br>' +
        series.slice().reverse().map(function (s) { return '<i style="background:' + s.color + '"></i>' + esc(s.label) + ': ' + num(r[s.k] || 0); }).join('<br>') +
        '<br>Total: ' + num(totals[i]) + ' ' + unit;
      tip.innerHTML = html; tip.style.display = 'block';
      var box = el.getBoundingClientRect(), tx = ev.clientX - box.left + 12, ty = ev.clientY - box.top - 10;
      if (tx + tip.offsetWidth > box.width) tx = ev.clientX - box.left - tip.offsetWidth - 12;
      tip.style.left = Math.max(0, tx) + 'px'; tip.style.top = Math.max(0, ty) + 'px';
    }
  }

  function headline(rows, by) {
    var done = rows.filter(function (r) { return !isPartial(r.b, by); });
    var cur = rows[rows.length - 1], last = done[done.length - 1], prev = done[done.length - 2];
    if (!last) return '';
    var unitWord = by === 'week' ? 'week' : 'month';
    var name = by === 'week' ? 'The week of ' + short(last.b, by) : MONTH_FULL[parts(last.b).m];
    var s = name + ' had <b>' + num(last.visitors) + '</b> people';
    if (prev) {
      var d = last.visitors - prev.visitors, pct = prev.visitors ? Math.round(Math.abs(d) / prev.visitors * 100) : null;
      s += d === 0 ? ', the same as the ' + unitWord + ' before' :
        ', ' + (d > 0 ? 'up ' : 'down ') + num(Math.abs(d)) + (pct != null ? ' (' + pct + '%)' : '') + ' from ' + num(prev.visitors) + ' the ' + unitWord + ' before';
    }
    s += '. <b>' + num(last.newVisitors) + '</b> were new to OceanSafe';
    if (last.multiDay) s += ' and <b>' + num(last.multiDay) + '</b> used it on more than one day';
    s += '.';
    var peak = done.reduce(function (a, r) { return r.visitors > a.visitors ? r : a; }, done[0]);
    if (peak && peak !== last) s += ' Busiest ' + unitWord + ' so far: ' + esc(full(peak.b, by)) + ' with ' + num(peak.visitors) + '.';
    if (cur && isPartial(cur.b, by)) s += ' <span class="part">' + (by === 'week' ? 'This week' : 'This month') + ' so far: ' + num(cur.visitors) + '.</span>';
    var first = rows[0];
    if (by === 'month' && first) s += ' <span class="part">Since ' + esc(full(first.b, by)) + ', ' + num(rows.reduce(function (a, r) { return a + r.newVisitors; }, 0)) + ' people in all.</span>';
    return s;
  }

  function table(rows, by) {
    var h = '<div class="tw"><table><thead><tr><th>' + (by === 'week' ? 'Week of' : 'Month') + '</th><th>People</th><th>New</th><th>On 2+ days</th><th>Visits</th><th>Pages per visit</th><th>Median visit</th><th>Beach opens</th></tr></thead><tbody>';
    rows.slice().reverse().forEach(function (r) {
      var part = isPartial(r.b, by);
      h += '<tr' + (part ? ' class="part"' : '') + '><td>' + esc(by === 'week' ? short(r.b, by) : full(r.b, by)) + (part ? ' (so far)' : '') + '</td><td>' + num(r.visitors) + '</td><td>' + num(r.newVisitors) +
        '</td><td>' + num(r.multiDay) + '</td><td>' + num(r.visits) + '</td><td>' + (r.pagesPerVisit != null ? r.pagesPerVisit.toFixed(1) : '') +
        '</td><td>' + dur(r.medianVisitSec) + '</td><td>' + num(r.opens) + '</td></tr>';
    });
    return h + '</tbody></table></div>';
  }

  function render(root, d, by) {
    var rows = d.buckets.map(function (r) {
      var o = { b: r.b, back: Math.max(0, r.visitors - r.newVisitors) };
      for (var k in r) if (typeof r[k] !== 'object') o[k] = r[k];
      for (var c in r.channels) o[c] = r.channels[c];
      for (var w in r.where) o[w] = r.where[w];
      return o;
    });
    var unitWord = by === 'week' ? 'week' : 'month';
    var people = SERIES.people.map(function (s) { return s.k === 'back' ? { k: s.k, label: s.label + unitWord, color: s.color } : s; });
    root.querySelector('.lead').innerHTML = headline(rows, by) || 'No visits counted yet.';
    root.querySelector('.body').innerHTML =
      '<div class="grid">' +
      '<div class="card wide"><h4>People per ' + unitWord + '</h4><p class="q">Distinct people, split into first-time visitors and people back from an earlier ' + unitWord + '. A faded bar is still in progress.</p><div data-c="people"></div></div>' +
      '<div class="card"><h4>How new people found OceanSafe</h4><p class="q">First-time visitors by where their first visit came from.</p><div data-c="channels"></div></div>' +
      '<div class="card"><h4>Where people are</h4><p class="q">Location of everyone who visited, from their network.</p><div data-c="where"></div></div>' +
      '<div class="card wide"><h4>' + (by === 'week' ? 'Week' : 'Month') + ' by ' + unitWord + '</h4><p class="q">Every number in the charts above, as a table.</p>' + table(rows, by) + '</div>' +
      '</div>';
    stacked(root.querySelector('[data-c=people]'), rows, people, by, 'people');
    stacked(root.querySelector('[data-c=channels]'), rows, SERIES.channels, by, 'new people');
    stacked(root.querySelector('[data-c=where]'), rows, SERIES.where, by, 'people');
    root.querySelector('.when').textContent = 'Counted in PostHog on oceansafety.app. Updated ' +
      new Date(d.asOf).toLocaleString('en-US', { timeZone: 'Pacific/Honolulu', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' HST.';
  }

  function mount(root) {
    if (!document.getElementById('osg-css')) {
      var st = document.createElement('style'); st.id = 'osg-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    root.classList.add('osg');
    root.innerHTML = '<h3>Growth over time</h3><p class="sub when">Loading…</p>' +
      '<div class="bar"><span class="rl">View</span><button type="button" data-by="month" aria-pressed="true">By month</button><button type="button" data-by="week" aria-pressed="false">By week, last 26</button></div>' +
      '<div class="lead"></div><div class="body"></div>' +
      '<p class="note">Counts real visits to the guest app on oceansafety.app. Known robots (the Amazon data centre in Boardman, Oregon, and one that comes from Singapore) are left out. ' +
      'A person is one browser, so one visitor on a phone and a laptop counts twice, and clearing cookies starts over. ' +
      'Channels come from the first visit’s referrer and tags: taps inside the YouTube and Instagram apps often arrive with neither, so they land in Direct or untagged. ' +
      'Beach and guide pages are counted only once they carry the tracking tag.</p>';
    var cache = {};
    function load(by) {
      root.querySelectorAll('.bar button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-by') === by); });
      if (cache[by]) return render(root, cache[by], by);
      fetch(API + '?by=' + by).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || !d.ok || !d.buckets || !d.buckets.length) throw new Error(d && d.reason || 'empty');
        cache[by] = d; render(root, d, by);
      }).catch(function (e) {
        root.querySelector('.lead').innerHTML = '';
        root.querySelector('.when').textContent = '';
        root.querySelector('.body').innerHTML = '<p class="err">Growth numbers did not load (' + esc(e.message || 'error') + '). Nothing is shown rather than a guess.</p>';
      });
    }
    var view = 'month', rt;
    root.querySelectorAll('.bar button').forEach(function (b) { b.addEventListener('click', function () { view = b.getAttribute('data-by'); load(view); }); });
    // Charts are drawn to the container width, so redraw when it changes
    // (window resize, or the tab becoming visible after being hidden).
    var lastW = 0;
    function redraw() { var w = root.clientWidth; if (w && w !== lastW && cache[view]) { lastW = w; render(root, cache[view], view); } }
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(redraw, 150); });
    if (window.ResizeObserver) new ResizeObserver(function () { clearTimeout(rt); rt = setTimeout(redraw, 150); }).observe(root);
    load(view);
  }

  // On the /sales Company Map there is no mount point in the encrypted page, so
  // sit directly under the Traffic strip (sales-traffic.js), or under the map.
  function autoMount() {
    if (document.getElementById('os-growth') || !document.getElementById('tree')) return;
    var main = document.querySelector('main'); if (!main) return;
    var after = document.getElementById('osTraffic') || main;
    var box = document.createElement('section');
    box.id = 'os-growth'; box.className = 'osg-cm';
    after.parentNode.insertBefore(box, after.nextSibling);
    if (after.id === 'osTraffic') after.style.marginBottom = '14px';
  }
  function init() { autoMount(); var el = document.getElementById('os-growth'); if (el && !el.dataset.osg) { el.dataset.osg = '1'; mount(el); } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  // The dashboard builds its tabs after unlock, so also watch for the mount point.
  if (window.MutationObserver) new MutationObserver(init).observe(document.documentElement, { childList: true, subtree: true });
})();
