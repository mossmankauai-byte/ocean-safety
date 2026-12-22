/* Search, AI and rivals rankings for the /sales Company Map.
 *
 * sales.html decrypts the map, document.write()s it, then appends this script.
 * It draws one section under the usage detail (sales-detail.js). Two blocks are
 * live and the Refresh button reads them again: visits from AI assistants
 * (/api/os-ai) and the Tranco ranks. The third is a dated snapshot in
 * assets/sales-search.json, read by hand from Google Search Console, Bing
 * Webmaster Tools, Google's first page and ChatGPT. Refresh cannot re-measure
 * that one, it only picks up a newer file. Update it by editing the file.
 * Read only; nothing leaves the page but the GETs.
 */
(function () {
  'use strict';
  if (document.getElementById('osRank')) return;
  var DATA = window.OS_RANK_DATA || '/assets/sales-search.json';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return n === null || n === undefined || isNaN(n) ? '0' : Number(n).toLocaleString('en-US'); }
  function day(s) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m[2] - 1] + ' ' + Number(m[3]) : String(s || ''); }
  function secs(s) {
    if (s === null || s === undefined || isNaN(s)) return 'none';
    s = Math.round(s);
    return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + (s % 60 ? (s % 60) + ' s' : '');
  }
  function rangeWord() { return days === 1 ? 'yesterday' : 'prior ' + days + ' days'; }
  function delta(cur, prev, lowerIsBetter) {
    cur = Number(cur) || 0; prev = Number(prev) || 0;
    if (!prev) return cur ? '<i class="up">new vs ' + rangeWord() + '</i>' : '<i class="eq">none in either</i>';
    var p = Math.round((cur - prev) / prev * 100);
    if (p === 0) return '<i class="eq">same as ' + rangeWord() + '</i>';
    var good = lowerIsBetter ? p < 0 : p > 0;
    return '<i class="' + (good ? 'up' : 'dn') + '">' + (p > 0 ? '+' : '') + p + '% vs ' + rangeWord() + '</i>';
  }
  function cell(n, f) { return '<td' + (Number(n) ? '' : ' class="z"') + '>' + (f ? f(n) : fmt(n)) + '</td>'; }
  function table(head, rows, empty) {
    if (!rows.length) return '<div class="wrap"><table><tbody><tr><td>' + esc(empty || 'None in this range.') + '</td></tr></tbody></table></div>';
    return '<div class="wrap"><table><thead><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('')
      + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  function barred(n, max) { return fmt(n) + '<span class="bar" style="width:' + Math.max(2, Math.round(60 * (Number(n) || 0) / (max || 1))) + 'px"></span>'; }
  function maxOf(rows, i) { return Math.max.apply(null, rows.map(function (r) { return Number(r[i]) || 0; }).concat([1])); }

  function css() {
    return ''
      + '#osRank{margin:0 24px 96px;background:var(--card,#103543);border:1px solid var(--line2,rgba(255,255,255,.14));border-radius:16px;padding:14px 16px 18px;font-variant-numeric:tabular-nums;color:var(--ink,#EAF5F8);font-size:13px}'
      + '#osRank .sub{color:var(--mute,#9fb7bf);margin:0 0 12px;font-size:12.5px;line-height:1.45}'
      + '#osRank .tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:0 0 6px}'
      + '#osRank .tile{background:rgba(255,255,255,.03);border:1px solid var(--line,rgba(255,255,255,.1));border-radius:12px;padding:9px 12px}'
      + '#osRank .tile b{display:block;font:500 22px/1.15 Fraunces,Georgia,serif}'
      + '#osRank .tile span{display:block;font-size:12.5px;color:var(--ink,#EAF5F8)}'
      + '#osRank .tile small{display:block;font-size:11.5px;color:var(--mute,#9fb7bf);margin-top:2px}'
      + '#osRank .tile i{display:block;font-style:normal;font-size:11.5px;font-weight:600;margin-top:2px}'
      + '#osRank .up{color:var(--good,#5fd39a)}#osRank .dn{color:#e88e7b}#osRank .eq{color:var(--mute,#9fb7bf)}'
      + '#osRank h3{font-family:Fraunces,Georgia,serif;font-weight:500;font-size:16px;margin:18px 0 6px}'
      + '#osRank h4{font-size:12.5px;font-weight:600;color:var(--mute,#9fb7bf);letter-spacing:.02em;margin:12px 0 6px}'
      + '#osRank .grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}'
      + '#osRank .wrap{overflow-x:auto;border:1px solid var(--line,rgba(255,255,255,.1));border-radius:12px;background:rgba(255,255,255,.02)}'
      + '#osRank table{border-collapse:collapse;width:100%;font-size:12.5px}'
      + '#osRank th,#osRank td{padding:6px 10px;border-bottom:1px solid var(--line,rgba(255,255,255,.08));text-align:right;white-space:nowrap}'
      + '#osRank th:first-child,#osRank td:first-child{text-align:left}'
      + '#osRank td.l{text-align:left;white-space:normal}'
      + '#osRank thead th{font-weight:600;color:var(--mute,#9fb7bf);position:sticky;top:0;background:var(--card,#103543)}'
      + '#osRank tr:last-child td{border-bottom:0}'
      + '#osRank td.z{opacity:.35}'
      + '#osRank .msg{color:var(--mute,#9fb7bf);font-size:13px;padding:8px 0}'
      + '#osRank td.us{font-weight:700;color:var(--ink,#EAF5F8)}#osRank td.top{color:var(--good,#5fd39a);font-weight:700}#osRank th.us{color:var(--ink,#EAF5F8)}'
      + '#osRank h3{margin-top:0}'
      + '#osRank .rng{display:inline-flex;border:1px solid var(--line,rgba(255,255,255,.1));border-radius:999px;padding:3px}'
      + '#osRank .rng button{font:12.5px/1.5 Inter,-apple-system,system-ui,sans-serif;color:var(--mute,#9fb7bf);padding:4px 11px;border-radius:999px;background:none;border:0;cursor:pointer}'
      + '#osRank .rng button[aria-pressed="true"]{background:var(--surf2,rgba(255,255,255,.1));color:var(--ink,#EAF5F8)}'
      + '#osRank .bar2{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 14px}'
      + '#osRank .rf{display:inline-flex;align-items:center;gap:7px;font:600 13px/1.4 Inter,-apple-system,system-ui,sans-serif;color:var(--ink,#EAF5F8);background:var(--surf2,rgba(255,255,255,.1));border:1px solid var(--line2,rgba(255,255,255,.14));border-radius:999px;padding:8px 15px;min-height:36px;cursor:pointer}'
      + '#osRank .rf:hover{border-color:var(--gold,#e2a332)}#osRank .rf:focus-visible{outline:2px solid var(--gold,#e2a332);outline-offset:2px}'
      + '#osRank .rf[disabled]{opacity:.6;cursor:default}#osRank .rf[disabled] svg{animation:osRkSpin 1s linear infinite}'
      + '@keyframes osRkSpin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){#osRank .rf[disabled] svg{animation:none}}'
      + '#osRank .bar2 span{color:var(--mute,#9fb7bf);font-size:12.5px}'
      + '#osRank details{margin:12px 0}#osRank summary{font-size:12.5px;font-weight:600;color:var(--ink,#EAF5F8);cursor:pointer;padding:9px 0}#osRank summary:focus-visible{outline:2px solid var(--gold,#e2a332);outline-offset:2px}'
      + '#osRank td.yes{color:var(--good,#5fd39a);font-weight:700}'
      + '#osRank .tr-grp{margin:12px 0 4px;font-size:11.5px;font-weight:700;letter-spacing:.06em;color:var(--mute,#9fb7bf)}'
      + '#osRank .tr-row{display:grid;grid-template-columns:150px 1fr 110px 70px;gap:10px;align-items:center;padding:5px 0;border-bottom:1px solid var(--line,rgba(255,255,255,.06))}'
      + '#osRank .tr-row.us{font-weight:700}'
      + '#osRank .tr-row b{font-weight:600;text-align:right}'
      + '#osRank .tr-row i{font-style:normal;font-size:11.5px;text-align:right}'
      + '#osRank .tr-axis{position:relative;height:16px}'
      + '#osRank .tr-axis:before{content:"";position:absolute;left:0;right:0;top:7px;height:2px;background:var(--line,rgba(255,255,255,.1));border-radius:2px}'
      + '#osRank .tr-dot{position:absolute;top:3px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:var(--ocean,#338ced)}'
      + '#osRank .tr-row.us .tr-dot{background:var(--gold,#e2a332)}'
      + '#osRank .tr-goal{margin:0 0 12px;padding:10px 12px;border-left:3px solid var(--gold,#e2a332);background:rgba(226,163,50,.08);border-radius:6px;font-size:13px;line-height:1.5}'
      + '#osRank .tr-gt{position:absolute;top:0;width:2px;height:16px;margin-left:-1px;background:var(--gold,#e2a332);opacity:.55}'
      + '#osRank .tr-old{position:absolute;top:7px;height:2px;background:var(--ocean,#338ced);opacity:.5}'
      + '#osRank .tr-scale{display:grid;grid-template-columns:150px 1fr 110px 70px;gap:10px;font-size:10.5px;color:var(--mute,#9fb7bf)}'
      + '#osRank .tr-scale div{display:flex;justify-content:space-between}'
      + '@media(max-width:620px){#osRank .tr-row,#osRank .tr-scale{grid-template-columns:96px 1fr 70px}#osRank .tr-row i,#osRank .tr-scale>span:last-child{display:none}}'
      + '@media(max-width:860px){#osRank .grid2{grid-template-columns:1fr}}'
      + '@media(max-width:780px){#osRank{margin:0 16px 96px}}';
  }

  // Search and AI rankings: a dated snapshot read by hand from Search Console,
  // Bing Webmaster Tools and Google results, kept in assets/sales-search.json.
  function drawSearch(x) {
    var g = x.google || {}, b = x.bing || {}, r = x.rivals || {};
    var p = x.previous || {}, pg = p.google || {}, pa = p.ai || {}, pb = p.bing || {}, cg = x.chatgpt;
    var vs = function (cur, prev) {
      if (!prev || cur === null || cur === undefined) return '';
      var d = Math.round((cur - prev) / prev * 100);
      return d ? '<i class="' + (d > 0 ? 'up' : 'dn') + '">' + (d > 0 ? '+' : '') + d + '% since ' + day(p.readOn) + '</i>' : '<i class="eq">same as ' + day(p.readOn) + '</i>';
    };
    var tile = function (v, lab, small, dl) { return '<div class="tile"><b>' + v + '</b><span>' + esc(lab) + '</span>' + (dl || '') + (small ? '<small>' + esc(small) + '</small>' : '') + '</div>'; };
    var gai = g.ai || {}, ot = g.openToday || {};
    var html = '<p class="sub">Read by hand on ' + day(x.readOn) + ' from Google Search Console, Bing Webmaster Tools and ChatGPT. These need a signed in reading, so the Refresh button does not re-measure this block. It shows a newer reading once one is saved. Google covers ' + esc(g.range) + '; Bing covers ' + esc(b.range) + '.</p>'
      + '<div class="tiles">'
      + (cg ? tile(cg.linked + ' of ' + cg.asked, 'ChatGPT questions that linked us', cg.before) : '')
      + tile(fmt(g.clicks), 'Google clicks', fmt(g.impressions) + ' times shown, ' + g.ctrPct + '% clicked', vs(g.clicks, pg.clicks))
      + tile(g.position, 'Average Google position', 'across every search we showed up in')
      + tile(fmt(gai.clicks), 'Clicks from Google AI answers', fmt(gai.impressions) + ' times shown, ' + gai.ctrPct + '% clicked', vs(gai.clicks, pa.clicks))
      + tile('#' + ot.position, '"Is it open today" searches', ot.queries + ' questions, ' + fmt(ot.impressions) + ' times shown, ' + ot.clicks + ' clicks')
      + tile(fmt(b.copilotCitations), 'Times Bing Copilot cited us', (b.topCited ? fmt(b.topCited[1]) + ' of them for ' + b.topCited[0] : ''), vs(b.copilotCitations, pb.copilotCitations))
      + tile(fmt(b.clicks), 'Bing clicks', fmt(b.impressions) + ' times shown', vs(b.clicks, pb.clicks))
      + '</div>'
      + (gai.trend ? '<p class="sub">Google AI answers: ' + esc(gai.trend) + '</p>' : '')
      + (b.trend ? '<p class="sub">Bing: ' + esc(b.trend) + '</p>' : '')
      + (cg ? '<details><summary>Which questions ChatGPT linked us for, asked ' + day(cg.askedOn) + '</summary><p class="sub">' + esc(cg.how) + '</p>'
        + table(['Question', 'Island', day(cg.beforeOn), day(cg.askedOn)], (cg.questions || []).map(function (q) {
          var yn = function (v) { return '<td class="' + (v ? 'yes' : 'z') + '">' + (v ? 'Linked' : 'No') + '</td>'; };
          return '<tr><td class="l">' + esc(q[0]) + '</td><td>' + esc(q[1]) + '</td>' + yn(q[2]) + yn(q[3]) + '</tr>';
        })) + '</details>' : '')
      + '<div class="grid2"><div><h4>Top Google searches</h4>'
      + table(['Search', 'Clicks', 'Shown'], (g.topQueries || []).map(function (q) { return '<tr><td class="l">' + esc(q[0]) + '</td>' + cell(q[1]) + cell(q[2]) + '</tr>'; }))
      + '</div><div><h4>Pages Google AI answers sent people to</h4>'
      + table(['Page', 'Clicks'], (g.topAiPages || []).map(function (q) { return '<tr><td class="l">' + esc(q[0]) + '</td>' + cell(q[1]) + '</tr>'; }))
      + '</div></div>';
    if (r.queries && r.sites) {
      html += '<h4>Rivals on Google, checked ' + day(r.checkedOn) + '</h4><p class="sub">' + esc(r.how) + ' A dash means not on the first page. Green marks who is first among these sites.</p>'
        + table(['Search'].concat(r.sites.map(function (s) { return s[1]; })), r.queries.map(function (q) {
          var ranks = q[1], best = Math.min.apply(null, ranks.filter(function (n) { return n; }).concat([99]));
          return '<tr><td class="l">' + esc(q[0]) + '</td>' + ranks.map(function (n, i) {
            var cls = (i === 0 ? 'us' : '') + (n && n === best ? ' top' : '');
            return '<td class="' + cls + '">' + (n ? '#' + n : '<span style="opacity:.35">-</span>') + '</td>';
          }).join('') + '</tr>';
        }));
      var wins = r.queries.filter(function (q) { return q[1][0]; }).length;
      html += '<p class="sub">OceanSafe is on the first page for ' + wins + ' of these ' + r.queries.length + ' searches' + (r.winsBefore ? '. It was ' + r.winsBefore + ' on ' + day(p.readOn) : '') + '.</p>';
    }
    document.getElementById('osRkBody').innerHTML = html;
  }

  // Rival sites on the whole web, like ParcelSheet's usage page: the free Tranco
  // ranking (tranco-list.eu), built from Chrome, Cloudflare, Cisco and Majestic data.
  // A rank, not a visit count: 1 is the most visited site. Read straight from
  // Tranco by the browser, one site a second as Tranco asks, kept 12 hours.
  var RIVALS = [
    ['Beach safety and conditions', [
      ['oceansafety.app', 'OceanSafe', true], ['safebeachday.com', 'Safe Beach Day'], ['safetoswimhawaii.com', 'Safe to Swim Hawaii'],
      ['hawaiibeachsafety.com', 'Hawaii Beach Safety'], ['snorkelbob.com', 'Snorkel Bob'], ['surfline.com', 'Surfline']]],
    ['Hawaiʻi visitor guides', [
      ['gohawaii.com', 'Go Hawaii'], ['hawaii-guide.com', 'Hawaii Guide'], ['to-hawaii.com', 'To Hawaii'],
      ['lovebigisland.com', 'Love Big Island'], ['kauai.com', 'Kauai.com']]],
    ['Travel sites, for scale', [['alltrails.com', 'AllTrails'], ['tripadvisor.com', 'Tripadvisor']]],
  ];
  // The goal Nick chose on 16 Dec 2026: pass Safe Beach Day on Tranco. Their rank
  // is read live from Tranco; the numbers here are the 15 Dec research and the plan
  // in seo-research/tranco-10k-report-2026-12-15.md. Edit them when re-measured.
  var GOAL = { site: 'safebeachday.com', name: 'Safe Beach Day', rankThen: 1056154, networks: 308,
    linksNow: 3, linksOn: '15 Dec 2026', marker: 'On the Tranco list by 15 Jan 2027', due: 'in 6 to 12 months' };
  var TR_KEY = 'cm:tranco', TR_TTL = 12 * 3600e3;
  function trCache() { try { var c = JSON.parse(localStorage.getItem(TR_KEY) || '{}'); return c && c.sites ? c : { sites: {} }; } catch (e) { return { sites: {} }; } }
  function trSave(c) { try { localStorage.setItem(TR_KEY, JSON.stringify(c)); } catch (e) {} }
  // Position on a log scale from rank 100 (right) to 10 million (left): further right is more visited.
  function trX(rank) { var lo = 2, hi = 7, v = Math.log10(Math.max(100, Math.min(1e7, rank))); return Math.round(100 * (hi - v) / (hi - lo)); }
  var goalAt = GOAL.rankThen;
  function goalTick() { return '<span class="tr-gt" style="left:' + trX(goalAt) + '%" title="Goal: ' + esc(GOAL.name) + '"></span>'; }
  function trRow(site, data) {
    var rk = (data && data.ranks) || [], now = rk[0], old = rk[rk.length - 1];
    var cls = 'tr-row' + (site[2] ? ' us' : '');
    if (!data) return '<div class="' + cls + '"><span>' + esc(site[1]) + '</span><div class="tr-axis">' + goalTick() + '</div><b>Loading</b><i></i></div>';
    if (!now) return '<div class="' + cls + '"><span>' + esc(site[1]) + '</span><div class="tr-axis">' + goalTick() + '</div><b style="opacity:.6">Not ranked yet</b><i></i></div>';
    var x = trX(now.rank), x0 = old ? trX(old.rank) : x, ch = old ? old.rank - now.rank : 0;
    var pct = old && old.rank ? Math.round(100 * ch / old.rank) : 0;
    var move = !old || old === now || !pct ? '<i class="eq">steady</i>' : '<i class="' + (ch > 0 ? 'up' : 'dn') + '">' + (ch > 0 ? 'up ' : 'down ') + Math.abs(pct) + '%</i>';
    return '<div class="' + cls + '" title="' + esc(site[0]) + ': ' + (old ? '#' + fmt(old.rank) + ' on ' + old.date + ', ' : '') + '#' + fmt(now.rank) + ' on ' + now.date + '"><span>' + esc(site[1]) + '</span>'
      + '<div class="tr-axis">' + goalTick() + '<span class="tr-old" style="left:' + Math.min(x, x0) + '%;width:' + Math.abs(x - x0) + '%"></span><span class="tr-dot" style="left:' + x + '%"></span></div>'
      + '<b>#' + fmt(now.rank) + '</b>' + move + '</div>';
  }
  function drawRivals(c) {
    var el = document.getElementById('osRkTranco'); if (!el) return;
    var days = 0;
    RIVALS.forEach(function (g) { g[1].forEach(function (s) {
      var rk = (c.sites[s[0]] || {}).ranks || [];
      if (rk.length > 1) days = Math.max(days, Math.round((Date.parse(rk[0].date) - Date.parse(rk[rk.length - 1].date)) / 864e5));
    }); });
    var tg = ((c.sites[GOAL.site] || {}).ranks || [])[0], us = ((c.sites['oceansafety.app'] || {}).ranks || [])[0];
    var target = tg ? tg.rank : GOAL.rankThen;
    goalAt = target;
    var where = us ? (us.rank <= target ? 'Passed: OceanSafe #' + fmt(us.rank) + ', ' + GOAL.name + ' #' + fmt(target) + '.' : 'OceanSafe #' + fmt(us.rank) + ', ' + fmt(us.rank - target) + ' places to go.') : 'OceanSafe is not on the list yet. First marker: ' + GOAL.marker.charAt(0).toLowerCase() + GOAL.marker.slice(1) + '.';
    var goalHtml = '<div class="tr-goal"><b>Goal: pass ' + esc(GOAL.name) + ' (#' + fmt(target) + ' today) ' + esc(GOAL.due) + '.</b> ' + esc(where)
      + ' It takes links from about ' + GOAL.networks + ' separate networks. We had ' + GOAL.linksNow + ' linking sites on ' + esc(GOAL.linksOn) + ' (Bing Webmaster Tools).</div>';
    el.innerHTML = goalHtml + '<div class="tr-scale"><span></span><div><span>10M</span><span>1M</span><span>100k</span><span>10k</span><span>1k</span><span>100</span></div><span>Rank today</span><span>' + (days ? 'vs ' + days + ' days ago' : '') + '</span></div>'
      + RIVALS.map(function (g) { return '<div class="tr-grp">' + esc(g[0].toUpperCase()) + '</div>' + g[1].map(function (s) { return trRow(s, c.sites[s[0]]); }).join(''); }).join('');
  }
  // Resolves with how many sites could not be read. force reads every site again, not only the old ones.
  function loadRivals(force) {
    return new Promise(function (finish) {
    var c = trCache(), now = Date.now(), bad = 0;
    drawRivals(c);
    var due = [];
    RIVALS.forEach(function (g) { g[1].forEach(function (s) { var d = c.sites[s[0]]; if (force || !d || now - d.at > TR_TTL) due.push(s[0]); }); });
    (function next(i) {
      if (i >= due.length) return finish(bad);
      fetch('https://tranco-list.eu/api/ranks/domain/' + encodeURIComponent(due[i])).then(function (r) { return r.ok ? r.json() : null; }).then(function (o) {
        if (o) {
          var rk = ((o && o.ranks) || []).filter(function (x) { return x && x.rank > 0 && /^\d{4}-\d{2}-\d{2}$/.test(x.date); })
            .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
          c.sites[due[i]] = { at: Date.now(), ranks: rk };
          trSave(c); drawRivals(c);
        } else bad++;
      }).catch(function () { bad++; }).then(function () { setTimeout(function () { next(i + 1); }, 1100); });
    })(0);
    });
  }

  // AI assistants sending people to the map, live from /api/os-ai (PostHog).
  var aiDays = 30;
  function aiDelta(c, p) {
    c = Number(c) || 0; p = Number(p) || 0;
    if (!p) return c ? '<i class="up">new vs prior ' + aiDays + ' days</i>' : '';
    var x = Math.round(100 * (c - p) / p);
    return x ? '<i class="' + (x > 0 ? 'up' : 'dn') + '">' + (x > 0 ? '+' : '') + x + '% vs prior ' + aiDays + ' days</i>' : '<i class="eq">same as prior ' + aiDays + ' days</i>';
  }
  function drawAi(d) {
    var el = document.getElementById('osRkAi'); if (!el) return;
    if (!d || !d.ok) { el.innerHTML = '<div class="msg">These numbers could not load right now. Try again in a minute.</div>'; return; }
    var t = d.totals || {}, p = d.prev || {};
    var share = t.aiVisits ? Math.round(100 * t.aiMapVisits / t.aiVisits) + '%' : '0%';
    var tile = function (v, lab, dl, small) { return '<div class="tile"><b>' + v + '</b><span>' + esc(lab) + '</span>' + (dl || '') + (small ? '<small>' + esc(small) + '</small>' : '') + '</div>'; };
    el.innerHTML = '<div class="tiles">'
      + tile(fmt(t.aiMapVisits), 'Map opens from AI assistants', aiDelta(t.aiMapVisits, p.aiMapVisits), fmt(t.aiMapPeople) + ' people landed on a beach, trail or island map')
      + tile(fmt(t.aiVisits), 'Visits from AI assistants', aiDelta(t.aiVisits, p.aiVisits), fmt(t.aiPeople) + ' people')
      + tile(share, 'Of AI visits opened a map', '', 'the rest landed on a page')
      + tile(fmt(t.mapVisits), 'Place link opens, any source', aiDelta(t.mapVisits, p.mapVisits), 'arrived on a beach, rip current or trail link')
      + tile(fmt(t.mapNoRef), 'Place links opened with no referrer', '', 'many assistant apps hide where a visit came from, so some of these are AI too')
      + '</div><div class="grid2"><div><h4>By assistant</h4>'
      + table(['Assistant', 'Visits', 'Map opens', 'People'], (d.byAssistant || []).map(function (r) { return '<tr><td>' + esc(r[0]) + '</td>' + cell(r[1]) + cell(r[2]) + cell(r[3]) + '</tr>'; }), 'No visits from an AI assistant in this range.')
      + '</div><div><h4>What the map opened on</h4>'
      + table(['Map link', 'Opens from AI'], (d.byKind || []).map(function (r) { return '<tr><td>' + esc(r[0]) + '</td>' + cell(r[1]) + '</tr>'; }), 'No AI map opens in this range.')
      + '</div></div>';
  }
  // Resolves true when the numbers loaded. force skips the 10 minute shared copy.
  var aiSeq = 0;
  function loadAi(force) {
    var mine = ++aiSeq;
    var el = document.getElementById('osRkAi'); if (el) el.style.opacity = '.55';
    document.querySelectorAll('#osRkAiRng [data-days]').forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.dataset.days) === aiDays)); });
    var done = function (d) { if (mine === aiSeq) { if (el) el.style.opacity = ''; drawAi(d); } return !!(d && d.ok); };
    return fetch('/api/os-ai?days=' + aiDays + (force ? '&t=' + Math.floor(Date.now() / 60000) : '')).then(function (r) { return r.json(); }).then(done, function () { return done(null); });
  }
  function loadSearch() {
    return fetch(DATA, { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (x) { drawSearch(x); return x; }).catch(function () {
      var el = document.getElementById('osRkBody');
      if (!el.querySelector('.tiles')) el.innerHTML = '<div class="msg">Rankings could not load right now.</div>';
      return null;
    });
  }
  // One pass over everything in the section. The button is off until the last part answers.
  function loadAll(force) {
    var btn = document.getElementById('osRkRefresh'), st = document.getElementById('osRkWhen');
    btn.disabled = true; btn.lastChild.textContent = force ? 'Refreshing' : 'Loading';
    if (force) st.textContent = 'Reading AI visits and site ranks again, about 20 seconds.';
    return Promise.all([loadAi(force), loadRivals(force), loadSearch()]).then(function (r) {
      var miss = [];
      if (!r[0]) miss.push('AI visits');
      if (r[1]) miss.push(r[1] + ' site rank' + (r[1] === 1 ? '' : 's'));
      if (!r[2]) miss.push('the Google, Bing and ChatGPT reading');
      var t = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Pacific/Honolulu' });
      st.textContent = 'Checked ' + t + ' Hawaiʻi time.' + (miss.length ? ' Could not load: ' + miss.join(', ') + '.' : '')
        + (r[2] ? ' Google, Bing and ChatGPT were last read ' + day(r[2].readOn) + '.' : '');
      btn.disabled = false; btn.lastChild.textContent = 'Refresh';
    });
  }

  function mount() {
    if (!document.getElementById('tree')) return false;
    var after = document.getElementById('osDetail') || document.getElementById('os-growth') || document.getElementById('osTraffic') || document.querySelector('main');
    if (!after) return false;
    var st = document.createElement('style'); st.textContent = css(); document.head.appendChild(st);
    var box = document.createElement('section');
    box.id = 'osRank'; box.setAttribute('aria-labelledby', 'osRkHead');
    box.innerHTML = '<div class="bar2"><button type="button" class="rf" id="osRkRefresh"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/></svg><span style="color:inherit;font-size:inherit">Refresh</span></button><span id="osRkWhen" role="status"></span></div>'
      + '<h3 id="osRkHead">OceanSafe and rival sites</h3>'
      + '<p class="sub">How popular each website is on the whole web, from the free Tranco ranking (tranco-list.eu, built from Chrome, Cloudflare, Cisco and Majestic data). Further right is more visited. The gold tick is the goal. The faint line runs from the oldest day Tranco gives, about a month back, to today. A rank, not a visit count. A new site shows Not ranked yet until it is on the list.</p>'
      + '<div id="osRkTranco"><div class="msg">Loading.</div></div>'
      + '<h3 style="margin-top:22px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">AI assistants opening our map'
      + '<span class="rng" id="osRkAiRng" role="group" aria-label="Date range" style="margin-left:auto">' + [7, 30, 90].map(function (n) { return '<button type="button" data-days="' + n + '">' + n + ' days</button>'; }).join('') + '</span></h3>'
      + '<p class="sub">Counted in PostHog: a visit is from an assistant when ChatGPT, Perplexity, Claude, Copilot, Gemini or another assistant is named as where it came from. A map open is a visit that landed on a map link within its first 20 seconds, the kind the OceanSafe connector and the beach pages hand to assistants. Questions answered inside the assistant without a tap are not counted here.</p>'
      + '<div id="osRkAi"><div class="msg">Loading.</div></div>'
      + '<h3 style="margin-top:22px">Search and AI rankings</h3><div id="osRkBody"><div class="msg">Loading.</div></div>';
    after.parentNode.insertBefore(box, after.nextSibling);
    if (after.tagName !== 'MAIN') after.style.marginBottom = '14px';
    loadAll(false);
    box.querySelector('#osRkRefresh').addEventListener('click', function () { loadAll(true); });
    box.querySelector('#osRkAiRng').addEventListener('click', function (e) { var b = e.target.closest('[data-days]'); if (b) { aiDays = Number(b.dataset.days); loadAi(); } });
    return true;
  }
  // Wait a moment for the usage detail to mount so this sits under it.
  function init() { if (!document.getElementById('osRank') && (document.getElementById('osDetail') || waited) && mount() && obs) obs.disconnect(); }
  var waited = false, obs = window.MutationObserver ? new MutationObserver(init) : null;
  setTimeout(function () { waited = true; init(); }, 1500);
  if (obs) obs.observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
