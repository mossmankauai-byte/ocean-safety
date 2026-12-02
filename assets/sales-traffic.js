/* Traffic strip for the /sales Company Map.
 *
 * sales.html decrypts the map and document.write()s it, then appends this script.
 * Mounting it this way means the encrypted map never has to be re-encrypted to add
 * the numbers. It reads /api/os-traffic (the PostHog proxy, key stays server side)
 * and draws one strip between the legend and "What we need done".
 *
 * Read only. No sends, no writes, nothing leaves the page but the GET.
 */
(function () {
  'use strict';
  if (document.getElementById('osTraffic')) return;

  var anchor = document.querySelector('section.tasks') || document.querySelector('main');
  if (!anchor) return;

  var KEY = 'cm:trafficDays';
  var days = 30;
  try { days = Number(localStorage.getItem(KEY)) || 30; } catch (e) {}
  if ([7, 30, 90].indexOf(days) < 0) days = 30;

  var css = ''
    + '#osTraffic{max-width:1240px;margin:16px auto 0;background:var(--card);border:1px solid var(--line2);border-radius:16px;padding:16px 18px 18px;font-variant-numeric:tabular-nums}'
    + '#osTraffic .th{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px}'
    + '#osTraffic .th b{font-size:15px}'
    + '#osTraffic .th small{color:var(--mute);font-size:12.5px}'
    + '#osTraffic .rng{margin-left:auto;display:inline-flex;background:rgba(255,255,255,.06);border:1px solid var(--line);border-radius:9px;padding:2px}'
    + '#osTraffic .rng button{font:500 12.5px/1 Inter,-apple-system,system-ui,sans-serif;color:var(--mute);padding:6px 12px;border-radius:7px;background:none;border:0;cursor:pointer;transition:background .2s,color .2s}'
    + '#osTraffic .rng button[aria-pressed="true"]{background:var(--ink);color:var(--bg);box-shadow:0 1px 3px rgba(0,0,0,.3)}'
    + '#osTraffic .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}'
    + '#osTraffic .kpi{background:rgba(255,255,255,.03);border:1px solid var(--line);border-radius:12px;padding:12px 14px}'
    + '#osTraffic .kpi b{display:block;font:500 26px/1.15 Fraunces,Georgia,serif}'
    + '#osTraffic .kpi span{display:block;font-size:12.5px;color:var(--mute)}'
    + '#osTraffic .kpi i{font-style:normal;font-size:12px;font-weight:600}'
    + '#osTraffic .up{color:#6FD39A}#osTraffic .dn{color:#F08C7A}#osTraffic .eq{color:var(--mute)}'
    + '#osTraffic .row{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:10px;margin-top:10px}'
    + '#osTraffic .box{background:rgba(255,255,255,.03);border:1px solid var(--line);border-radius:12px;padding:12px 14px;min-width:0}'
    + '#osTraffic .box h3{margin:0 0 8px;font-size:12.5px;font-weight:600;color:var(--mute);letter-spacing:.02em}'
    + '#osTraffic .spark svg{display:block;width:100%;height:96px}'
    + '#osTraffic ol{list-style:none;margin:0;padding:0}'
    + '#osTraffic li{display:grid;grid-template-columns:1fr auto;gap:8px;font-size:13px;padding:4px 0 6px;position:relative}'
    + '#osTraffic li .bar{position:absolute;left:0;bottom:1px;height:2px;border-radius:2px;background:var(--ocean);opacity:.55}'
    + '#osTraffic li span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '#osTraffic .empty,#osTraffic .msg{color:var(--mute);font-size:13px}'
    + '@media(max-width:860px){#osTraffic{margin:16px 12px 0}#osTraffic .kpis{grid-template-columns:repeat(2,1fr)}#osTraffic .row{grid-template-columns:1fr}}';
  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  var box = document.createElement('section');
  box.id = 'osTraffic';
  box.setAttribute('aria-labelledby', 'osTrHead');
  box.innerHTML = '<div class="th"><b id="osTrHead">Traffic</b><small id="osTrAsOf"></small>'
    + '<div class="rng" role="group" aria-label="Date range">'
    + [7, 30, 90].map(function (d) { return '<button type="button" data-days="' + d + '">' + d + ' days</button>'; }).join('')
    + '</div></div><div id="osTrBody"><div class="msg">Loading the latest numbers.</div></div>';
  anchor.parentNode.insertBefore(box, anchor);

  var body = document.getElementById('osTrBody');
  var asOf = document.getElementById('osTrAsOf');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return (Number(n) || 0).toLocaleString('en-US'); }
  function delta(cur, prev) {
    cur = Number(cur) || 0; prev = Number(prev) || 0;
    if (!prev) return cur ? '<i class="up">new this range</i>' : '<i class="eq">none either range</i>';
    var p = Math.round((cur - prev) / prev * 100);
    if (p === 0) return '<i class="eq">same as the prior ' + days + ' days</i>';
    return '<i class="' + (p > 0 ? 'up' : 'dn') + '">' + (p > 0 ? '+' : '') + p + '% vs the prior ' + days + ' days</i>';
  }
  function kpi(val, label, cur, prev) {
    return '<div class="kpi"><b>' + val + '</b><span>' + label + '</span>' + (prev === undefined ? '' : delta(cur, prev)) + '</div>';
  }
  function list(rows, nameFn) {
    if (!rows || !rows.length) return '<div class="empty">None in this range.</div>';
    var max = Math.max.apply(null, rows.map(function (r) { return Number(r[1]) || 0; }).concat([1]));
    return '<ol>' + rows.map(function (r) {
      return '<li><span>' + esc(nameFn ? nameFn(r[0]) : r[0]) + '</span><span>' + fmt(r[1]) + '</span>'
        + '<span class="bar" style="width:' + Math.max(2, Math.round((Number(r[1]) || 0) / max * 100)) + '%"></span></li>';
    }).join('') + '</ol>';
  }
  function partner(slug) {
    return String(slug).replace(/[-_]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }
  function spark(pts) {
    if (!pts || pts.length < 2) return '<div class="empty">Not enough days yet.</div>';
    var W = 600, H = 96, max = Math.max.apply(null, pts.map(function (p) { return Number(p[1]) || 0; }).concat([1]));
    var step = W / (pts.length - 1);
    var xy = pts.map(function (p, i) { return [(i * step).toFixed(1), (H - 4 - (Number(p[1]) || 0) / max * (H - 12)).toFixed(1)]; });
    var line = xy.map(function (q, i) { return (i ? 'L' : 'M') + q[0] + ' ' + q[1]; }).join(' ');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="People per day">'
      + '<defs><linearGradient id="osTrG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5CC4DC" stop-opacity=".35"/><stop offset="1" stop-color="#5CC4DC" stop-opacity="0"/></linearGradient></defs>'
      + '<path d="' + line + ' L' + W + ' ' + H + ' L0 ' + H + ' Z" fill="url(#osTrG)"/>'
      + '<path d="' + line + '" fill="none" stroke="var(--ocean)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
  }

  function render(t) {
    var T = t.totals || {};
    // A function build without qr totals: fall back to the qr row in sources.
    var qr = T.qr, prevQr = T.prevQr;
    if (qr === undefined || qr === null || isNaN(qr)) {
      var row = (t.sources || []).filter(function (r) { return r[0] === 'qr'; })[0];
      qr = row ? row[1] : 0;
      prevQr = undefined;
    }
    var mob = T.users ? Math.round((T.mobile || 0) / T.users * 100) + '%' : '0%';
    body.innerHTML = '<div class="kpis">'
      + kpi(fmt(T.users), 'people on the site', T.users, T.prevUsers)
      + kpi(fmt(qr), 'people from a partner QR scan', qr, prevQr)
      + kpi(fmt(T.opens), 'beach pages opened', T.opens, T.prevOpens)
      + kpi(mob, 'on a phone')
      + '</div><div class="row">'
      + '<div class="box spark"><h3>People per day</h3>' + spark(t.daily) + '</div>'
      + '<div class="box"><h3>QR scans by partner</h3>'
      + (t.qrPartners ? list(t.qrPartners, partner) : '<div class="empty">Shows once this release is live.</div>') + '</div>'
      + '<div class="box"><h3>Where people came from</h3>' + list(t.sources) + '</div>'
      + '</div>';
    if (t.asOf) {
      var d = new Date(t.asOf);
      asOf.textContent = 'Updated ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Pacific/Honolulu' }) + ' Hawaii time';
    }
  }

  function load() {
    box.querySelectorAll('[data-days]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.days) === days));
    });
    body.style.opacity = '.55';
    fetch('/api/os-traffic?days=' + days)
      .then(function (r) { return r.json(); })
      .then(function (t) {
        body.style.opacity = '';
        if (!t || !t.ok) { body.innerHTML = '<div class="msg">The numbers could not load right now. Try again in a minute.</div>'; return; }
        render(t);
      })
      .catch(function () {
        body.style.opacity = '';
        body.innerHTML = '<div class="msg">The numbers could not load right now. Try again in a minute.</div>';
      });
  }

  box.querySelector('.rng').addEventListener('click', function (e) {
    var b = e.target.closest('[data-days]');
    if (!b) return;
    days = Number(b.dataset.days);
    try { localStorage.setItem(KEY, String(days)); } catch (err) {}
    load();
  });

  load();
})();
