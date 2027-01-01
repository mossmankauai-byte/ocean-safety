/* Usage detail for the /sales Company Map, laid out like ParcelSheet's usage page.
 *
 * sales.html decrypts the map and document.write()s it, then appends this script,
 * so the encrypted map never needs re-encrypting. It reads /api/os-detail (the
 * PostHog proxy, key stays server side) in eight parts and draws each block as it
 * lands, under the growth panels (sales-growth.js) or the Traffic strip.
 *
 * Navigating it (Nick, 2026-12-14: "more granular and easier to navigate"): a toolbar
 * that stays on screen with the range, four filters (source, island, device, where
 * they are) and a jump menu; every section folds; long tables show 12 rows until
 * "Show all"; rows in the source, island, device and where tables are tappable and
 * narrow the whole page to that slice.
 *
 * Read only. Aggregates only: no person ids, no full links, no addresses.
 */
(function () {
  'use strict';
  if (document.getElementById('osDetail')) return;

  var API = window.OS_DETAIL_API || '/api/os-detail';
  var KEY = 'cm:detailDays';
  var RANGES = [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days']];
  var days = 30, seq = 0;
  try { days = Number(localStorage.getItem(KEY)) || 30; } catch (e) {}
  var FKEY = 'cm:detailFilter', SKEY = 'cm:detailShut';
  var F = {};
  try { F = JSON.parse(localStorage.getItem(FKEY) || '{}') || {}; } catch (e) {}
  var shut = {};
  try { shut = JSON.parse(localStorage.getItem(SKEY) || '{}') || {}; } catch (e) {}
  if (!RANGES.some(function (r) { return r[0] === days; })) days = 30;

  var CHANNELS = { youtube: 'YouTube', qr: 'QR code scan', partner: 'Partner link (?ref=)', ai: 'AI assistant', search: 'Search engine',
    social: 'Social', other_site: 'Another website', direct: 'Direct or untagged' };
  var ISLANDS = { kauai: 'Kauaʻi', oahu: 'Oʻahu', maui: 'Maui', hawaii: 'Hawaiʻi Island' };
  var TABS = { beaches: 'Beaches', hikes: 'Trails', acts: 'Family', activities: 'Tours', shopping: 'Shopping', stays: 'Stays', planner: 'Planner', plan: 'Planner' };
  var REGIONS = { hawaii: 'In Hawaiʻi', mainland: 'US mainland', abroad: 'Outside the US', unknown: 'Unknown' };
  var EVENTS = { $pageview: 'Page or tab view', poi_dwell: 'Beach or place opened', tab_dwell: 'Time on an app tab',
    outbound_click: 'Outbound click', affiliate_click: 'Partner offer click', $pageleave: 'Page left', $autocapture: 'Tap or click (auto)',
    $web_vitals: 'Speed reading', $exception: 'Script error', $set: 'Profile update', $identify: 'Identify', $rageclick: 'Repeated tap',
    culture_on: 'Culture turned on', culture_off: 'Culture turned off', culture_card: 'Culture card opened',
    culture_card_dwell: 'Time on a Culture card', culture_tab: 'Culture card tab', culture_species: 'Species tapped',
    culture_spotted: 'Species marked seen', culture_story: 'Story video opened', culture_real_photo: 'Real photo shown', culture_voice: 'Name read aloud',
    culture_protocol: 'Visitor protocol opened', culture_where: 'Where am I tapped', culture_path: 'Culture tour step',
    layer_tap: 'Layers menu tap', subtab_tap: 'Subtab tap', island_switch: 'Island switched', island_pick: 'Island picked on arrival',
    outlook_open: "Today's Outlook opened", video_play: 'Video started', video_watch: 'Video watched',
    tour_lead: 'Tour lead', promo_tap: 'Partner promo tap', promo_request: 'Partner promo request',
    embed_loaded: 'Widget map loaded', embed_open: 'Our page opened from a widget', embed_copy: 'Widget code copied', embed_email: 'Widget code emailed',
    share_menu: 'Share sheet opened', share_tap: 'Share tapped', share_sent: 'Share finished on a beach page', share_landing: 'Visit from a shared link',
    page_map: 'Page with a place for the live map', page_map_used: 'Live map used inside a page', open_map_click: 'Live map opened from a page', nearby_click: 'Nearby beach tapped on a beach page',
    amenity_tap: 'Amenity tap', amenity_request: 'Amenity request', file_open: 'Map to print or table opened' };
  var WAYS = { card: 'Card picture', msg: 'Message (text, or copied)', wa: 'WhatsApp', line: 'LINE', copy: 'Copied link' };
  var KINDS = { beach: 'Beach', hike: 'Trail', act: 'Activity', market: 'Farmers market', food: 'Food', stay: 'Stay', tour: 'Tours', channel: 'Rip current', outlook: "Today's Outlook", list: 'Island list' };
  var SIDES = { all: 'Whole island', kau: 'Kaʻū', hilo: 'Hilo and Puna' };
  // How the actions table is grouped. Anything not listed falls into "Other".
  var GROUPS = [
    ['Culture layer', /^culture_/],
    ['Map and tabs', /^(layer_tap|subtab_tap|island_switch|island_pick|outlook_open)$/],
    ['Videos', /^video_/],
    ['Partner taps', /^(tour_lead|promo_|amenity_)/],
    ['Files of our pages', /^file_open$/]
  ];
  var FILTERS = [
    ['ch', 'Source', CHANNELS],
    ['isl', 'Island', ISLANDS],
    ['dev', 'Device', { Mobile: 'Phone', Desktop: 'Computer', Tablet: 'Tablet' }],
    ['rg', 'Where they are', REGIONS]
  ];
  var SECTIONS = [
    ['top', 'Headline'], ['where', 'Where from'], ['widget', 'Widget'], ['pagemap', 'Map on our pages'], ['share', 'Shares'], ['trip', 'Before and after landing'], ['islands', 'Islands'], ['opened', 'What they opened'],
    ['did', 'What they did'], ['clicks', 'Clicks out'], ['who', 'Who and when'], ['days', 'By day'],
    ['weeks', 'By week'], ['all', 'Every count']
  ];

  function css() {
    return ''
      + '#osDetail{margin:0 24px 96px;background:var(--card,#103543);border:1px solid var(--line2,rgba(255,255,255,.14));border-radius:16px;padding:14px 16px 18px;font-variant-numeric:tabular-nums;color:var(--ink,#EAF5F8);font-size:13px}'
      + '#osDetail .dh{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:4px}'
      + '#osDetail .dh b{font-family:Fraunces,Georgia,serif;font-weight:500;font-size:18px}'
      + '#osDetail .dh small{color:var(--mute,#9fb7bf);font-size:13px}'
      + '#osDetail .sub{color:var(--mute,#9fb7bf);margin:0 0 12px;font-size:12.5px;line-height:1.45}'
      + '#osDetail .rng{margin-left:auto;display:inline-flex;border:1px solid var(--line,rgba(255,255,255,.1));border-radius:999px;padding:3px}'
      + '#osDetail .rng button{font:13px/1.5 Inter,-apple-system,system-ui,sans-serif;color:var(--mute,#9fb7bf);padding:5px 12px;border-radius:999px;background:none;border:0;cursor:pointer}'
      + '#osDetail .rng button[aria-pressed="true"]{background:var(--surf2,rgba(255,255,255,.1));color:var(--ink,#EAF5F8)}'
      + '#osDetail .tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:0 0 6px}'
      + '#osDetail .tile{background:rgba(255,255,255,.03);border:1px solid var(--line,rgba(255,255,255,.1));border-radius:12px;padding:9px 12px}'
      + '#osDetail .tile b{display:block;font:500 22px/1.15 Fraunces,Georgia,serif}'
      + '#osDetail .tile span{display:block;font-size:12.5px;color:var(--ink,#EAF5F8)}'
      + '#osDetail .tile small{display:block;font-size:11.5px;color:var(--mute,#9fb7bf);margin-top:2px}'
      + '#osDetail .tile i{display:block;font-style:normal;font-size:11.5px;font-weight:600;margin-top:2px}'
      + '#osDetail .up{color:var(--good,#5fd39a)}#osDetail .dn{color:#e88e7b}#osDetail .eq{color:var(--mute,#9fb7bf)}'
      + '#osDetail h3{font-family:Fraunces,Georgia,serif;font-weight:500;font-size:16px;margin:18px 0 6px}'
      + '#osDetail h4{font-size:12.5px;font-weight:600;color:var(--mute,#9fb7bf);letter-spacing:.02em;margin:12px 0 6px}'
      + '#osDetail .grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}'
      + '#osDetail .wrap{overflow-x:auto;border:1px solid var(--line,rgba(255,255,255,.1));border-radius:12px;background:rgba(255,255,255,.02)}'
      + '#osDetail table{border-collapse:collapse;width:100%;font-size:12.5px}'
      + '#osDetail th,#osDetail td{padding:6px 10px;border-bottom:1px solid var(--line,rgba(255,255,255,.08));text-align:right;white-space:nowrap}'
      + '#osDetail th:first-child,#osDetail td:first-child{text-align:left}'
      + '#osDetail td.l{text-align:left;white-space:normal}'
      + '#osDetail thead th{font-weight:600;color:var(--mute,#9fb7bf);position:sticky;top:0;background:var(--card,#103543)}'
      + '#osDetail tr:last-child td{border-bottom:0}'
      + '#osDetail td.z{opacity:.35}'
      + '#osDetail .bar{display:inline-block;height:6px;background:var(--ocean,#338ced);border-radius:3px;vertical-align:middle;margin-left:8px;opacity:.7}'
      + '#osDetail .tall{max-height:420px;overflow-y:auto}'
      + '#osDetail .msg{color:var(--mute,#9fb7bf);font-size:13px;padding:8px 0}'
      + '#osDetail .hours{display:grid;grid-template-columns:repeat(24,1fr);gap:3px;align-items:end;height:90px;padding:8px 10px 0}'
      + '#osDetail .hours div{background:var(--ocean,#338ced);opacity:.7;border-radius:3px 3px 0 0;min-height:2px}'
      + '#osDetail .hlab{display:grid;grid-template-columns:repeat(24,1fr);gap:3px;padding:2px 10px 8px;color:var(--mute,#9fb7bf);font-size:10.5px;text-align:center}'
      + '#osDetail .bar2{position:sticky;top:0;z-index:5;background:var(--card,#103543);margin:0 -16px 6px;padding:8px 16px;border-bottom:1px solid var(--line,rgba(255,255,255,.1));display:flex;flex-wrap:wrap;gap:8px;align-items:center}'
      + '#osDetail .bar2 .rng{margin-left:0}'
      + '#osDetail .fls{display:flex;flex-wrap:wrap;gap:6px;align-items:center}'
      + '#osDetail .fl{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--mute,#9fb7bf)}'
      + '#osDetail select{font:12.5px Inter,-apple-system,system-ui,sans-serif;color:var(--ink,#EAF5F8);background:rgba(255,255,255,.06);border:1px solid var(--line,rgba(255,255,255,.14));border-radius:8px;padding:4px 6px}'
      + '#osDetail select option{color:#102a33}'
      + '#osDetail.filtered select{border-color:var(--gold,#e2a332)}'
      + '#osDetail .clr,#osDetail .more,#osDetail .fold{font:12.5px Inter,-apple-system,system-ui,sans-serif;color:var(--ink,#EAF5F8);background:rgba(255,255,255,.06);border:1px solid var(--line,rgba(255,255,255,.14));border-radius:999px;padding:4px 10px;cursor:pointer}'
      + '#osDetail .clr{border-color:var(--gold,#e2a332);color:var(--gold,#e2a332)}'
      + '#osDetail .jump{display:flex;gap:6px;overflow-x:auto;width:100%;padding-bottom:2px;scrollbar-width:thin}'
      + '#osDetail .jump a{flex:none;font-size:12.5px;color:var(--mute,#9fb7bf);text-decoration:none;padding:3px 9px;border-radius:999px;border:1px solid var(--line,rgba(255,255,255,.1))}'
      + '#osDetail .jump a:hover{color:var(--ink,#EAF5F8);border-color:var(--line2,rgba(255,255,255,.3))}'
      + '#osDetail .fnote{width:100%;margin:0;font-size:12.5px;color:var(--gold,#e2a332)}'
      + '#osDetail details.sec{border-top:1px solid var(--line,rgba(255,255,255,.08));scroll-margin-top:170px}'
      + '#osDetail details.sec>summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:8px}'
      + '#osDetail details.sec>summary::-webkit-details-marker{display:none}'
      + '#osDetail details.sec>summary::before{content:"";width:7px;height:7px;border-right:2px solid var(--mute,#9fb7bf);border-bottom:2px solid var(--mute,#9fb7bf);transform:rotate(-45deg);transition:transform .15s}'
      + '#osDetail details.sec[open]>summary::before{transform:rotate(45deg)}'
      + '#osDetail details.sec>summary h3{margin:14px 0 10px}'
      + '#osDetail .capped:not(.all):not(.searching) tbody tr:nth-child(n+13){display:none}'
      + '#osDetail .more{margin:6px 0 0}'
      + '#osDetail .find{font:12.5px Inter,-apple-system,system-ui,sans-serif;color:var(--ink,#EAF5F8);background:rgba(255,255,255,.04);border:1px solid var(--line,rgba(255,255,255,.14));border-radius:8px;padding:5px 9px;margin:0 0 6px;width:min(320px,100%)}'
      + '#osDetail tr.pick{cursor:pointer}'
      + '#osDetail tr.pick:hover td{background:rgba(255,255,255,.04)}'
      + '#osDetail .note{color:var(--mute,#9fb7bf);font-size:12px;margin:16px 0 0;line-height:1.5}'
      + '@media(max-width:860px){#osDetail .grid2{grid-template-columns:1fr}}'
      + '@media(max-width:780px){#osDetail{margin:0 16px 96px}}';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return n === null || n === undefined || isNaN(n) ? '0' : Number(n).toLocaleString('en-US'); }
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
  var CAP = 12;
  function table(head, rows, empty, find) {
    if (!rows.length) return '<div class="wrap"><table><tbody><tr><td>' + esc(empty || 'None in this range.') + '</td></tr></tbody></table></div>';
    var long = rows.length > CAP;
    return (find && long ? '<input class="find" type="search" placeholder="Find in ' + rows.length + ' rows" aria-label="Find a row">' : '')
      + '<div class="wrap' + (long ? ' capped' : '') + '"><table><thead><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('')
      + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>'
      + (long ? '<button type="button" class="more" data-n="' + rows.length + '">Show all ' + rows.length + '</button>' : '');
  }
  // A row that narrows the page to one slice when tapped (source, island, device, where).
  function pickRow(key, val) { return '<tr class="pick" data-fk="' + key + '" data-fv="' + esc(val) + '" title="Show only this">'; }
  function barred(n, max) { return fmt(n) + '<span class="bar" style="width:' + Math.max(2, Math.round(60 * (Number(n) || 0) / (max || 1))) + 'px"></span>'; }
  function maxOf(rows, i) { return Math.max.apply(null, rows.map(function (r) { return Number(r[i]) || 0; }).concat([1])); }

  // ---------- blocks ----------
  function drawCore(d) {
    var t = d.totals || {}, p = d.prev || {};
    var mob = t.people ? Math.round(100 * (t.mobile || 0) / t.people) + '%' : '0%';
    var back = t.people ? Math.max(0, t.people - (t.firstTime || 0)) : 0;
    var pback = p.people ? Math.max(0, p.people - (p.firstTime || 0)) : 0;
    var T = [
      ['People', t.people, p.people, 'browsers on the site'],
      ['Visits', t.visits, p.visits, 'separate sessions'],
      ['Page and tab views', t.pageviews, p.pageviews, ''],
      ['Pages per visit', t.pagesPerVisit, p.pagesPerVisit, 'average'],
      ['Median visit', secs(t.medianVisitSec), null, 'first to last action', t.medianVisitSec, p.medianVisitSec],
      ['One page visits', (t.onePagePct || 0) + '%', null, 'left after one view', t.onePagePct, p.onePagePct, true],
      ['First time', t.firstTime, p.firstTime, 'never seen before this range'],
      ['Came back', back, pback, 'seen before this range'],
      ['Two or more days', t.multiDay, null, 'used it on more than one day'],
      ['Beach and place opens', t.opens, p.opens, fmt(t.openers) + ' people opened one'],
      ['Outbound clicks', t.outbound, p.outbound, 'maps, county, state sites'],
      ['Partner offer clicks', t.affiliate, p.affiliate, 'tours, stays, rentals'],
      ['From a QR scan', t.qr, p.qr, 'people'],
      ['From a partner link', t.partner, p.partner, 'people, ?ref= links'],
      ['From YouTube', t.youtube, p.youtube, 'people, tagged or referred'],
      ['From search', t.search, p.search, 'people, Google, Bing and others'],
      ['From AI assistants', t.ai, p.ai, 'people, ChatGPT, Perplexity, Claude'],
      ['On a phone', mob, null, 'share of people'],
    ];
    document.getElementById('osDtTiles').innerHTML = T.map(function (x) {
      var cur = x.length > 4 ? x[4] : x[1], prev = x.length > 4 ? x[5] : x[2];
      var shown = typeof x[1] === 'string' ? x[1] : fmt(x[1]);
      var dl = (prev === null || prev === undefined) && x.length <= 4 ? '' : delta(cur, prev, x[6]);
      return '<div class="tile"><b>' + shown + '</b><span>' + esc(x[0]) + '</span>' + dl + (x[3] ? '<small>' + esc(x[3]) + '</small>' : '') + '</div>';
    }).join('');

    var cols = [['People', 'people'], ['Visits', 'visits'], ['Views', 'pageviews'], ['Opens', 'opens'], ['Outbound', 'outbound'],
      ['Partner', 'affiliate'], ['QR', 'qr'], ['YouTube', 'youtube'], ['Search', 'search'], ['AI', 'ai']];
    var row = function (lab) { return function (r) { return '<tr><td>' + esc(lab(r.b)) + '</td>' + cols.map(function (c) { return cell(r[c[1]]); }).join('') + '</tr>'; }; };
    var head = function (first) { return [first].concat(cols.map(function (c) { return c[0]; })); };
    document.getElementById('osDtDaily').innerHTML = table(head('Day'), (d.daily || []).map(row(function (b) { return b; })));
    document.getElementById('osDtWeekly').innerHTML = table(head('Week of'), (d.weekly || []).map(row(function (b) { return 'Mon ' + String(b).slice(0, 10); })));
  }

  function drawWhere(d) {
    var ch = d.channels || [];
    var mx = maxOf(ch, 1);
    document.getElementById('osDtChannels').innerHTML = table(['Channel', 'People', 'Visits', 'Beach opens', 'Outbound and partner clicks'],
      ch.map(function (r) { return pickRow('ch', r[0]) + '<td>' + esc(CHANNELS[r[0]] || r[0]) + '</td><td>' + barred(r[1], mx) + '</td>' + cell(r[2]) + cell(r[3]) + cell(r[4]) + '</tr>'; }));
    document.getElementById('osDtRefs').innerHTML = table(['Website', 'People', 'Visits'],
      (d.referrers || []).map(function (r) { return '<tr><td>' + esc(r[0]) + '</td>' + cell(r[1]) + cell(r[2]) + '</tr>'; }), 'No other website sent anyone in this range.');
    document.getElementById('osDtPartners').innerHTML = table(['Partner tag', 'Page opened', 'People', 'Visits', 'Last visit'],
      (d.partners || []).map(function (r) { return '<tr><td class="l">' + esc(r[0] || 'blank') + '</td><td class="l">' + esc(r[1]) + '</td>' + cell(r[2]) + cell(r[3]) + '<td>' + esc(String(r[4]).slice(0, 10)) + '</td></tr>'; }), 'No partner links in this range.');
    document.getElementById('osDtTags').innerHTML = table(['Source', 'Medium', 'Campaign', 'People'],
      (d.campaigns || []).map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td class="l">' + esc(r[1]) + '</td><td class="l">' + esc(r[2]) + '</td>' + cell(r[3]) + '</tr>'; }), 'No tagged links used in this range.');

    var is = d.islands || [], mi = maxOf(is, 1);
    document.getElementById('osDtIslands').innerHTML = table(['Island', 'People', 'Visits', 'Beach opens', 'Clicks out'],
      is.map(function (r) { return pickRow('isl', r[0]) + '<td>' + esc(ISLANDS[r[0]] || r[0]) + '</td><td>' + barred(r[1], mi) + '</td>' + cell(r[2]) + cell(r[3]) + cell(r[4]) + '</tr>'; }));

    document.getElementById('osDtRegions').innerHTML = table(['Where they are', 'People'],
      (d.regions || []).map(function (r) { return pickRow('rg', r[0]) + '<td>' + esc(REGIONS[r[0]] || r[0]) + '</td>' + cell(r[1]) + '</tr>'; }));
    // Fold small cities into one line so no row can stand for one person.
    var big = [], small = 0;
    (d.cities || []).forEach(function (r) { if ((Number(r[2]) || 0) >= 3 && r[0] !== 'Unknown') big.push(r); else small += Number(r[2]) || 0; });
    var mc = maxOf(big, 2);
    document.getElementById('osDtCities').innerHTML = table(['City', 'State or country', 'People'],
      big.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td class="l">' + esc(r[1]) + '</td><td>' + barred(r[2], mc) + '</td></tr>'; })
        .concat(small ? ['<tr><td>Smaller places and unknown</td><td></td>' + cell(small) + '</tr>'] : []));
    document.getElementById('osDtDevices').innerHTML = table(['Device', 'People'],
      (d.devices || []).map(function (r) { return (/^(Mobile|Desktop|Tablet)$/.test(r[0]) ? pickRow('dev', r[0]) : '<tr>') + '<td>' + esc(r[0]) + '</td>' + cell(r[1]) + '</tr>'; }));
    document.getElementById('osDtSystems').innerHTML = table(['System', 'People'],
      (d.systems || []).map(function (r) { return '<tr><td>' + esc(r[0]) + '</td>' + cell(r[1]) + '</tr>'; }));

    var hrs = new Array(24).fill(0);
    (d.hours || []).forEach(function (r) { hrs[Number(r[0])] = Number(r[1]) || 0; });
    var mh = Math.max.apply(null, hrs.concat([1]));
    document.getElementById('osDtHours').innerHTML = '<div class="wrap"><div class="hours">' + hrs.map(function (n, h) {
      return '<div title="' + h + ':00, ' + n + ' people" style="height:' + Math.max(2, Math.round(80 * n / mh)) + 'px"></div>';
    }).join('') + '</div><div class="hlab">' + hrs.map(function (n, h) { return '<span>' + (h % 3 ? '' : (h % 12 || 12) + (h < 12 ? 'a' : 'p')) + '</span>'; }).join('') + '</div></div>';
  }

  function drawWhat(d) {
    var b = d.beaches || [], mb = maxOf(b, 2);
    document.getElementById('osDtBeaches').innerHTML = table(['Beach or place', 'Kind', 'Opens', 'People', 'Median time'],
      b.map(function (r) { return '<tr><td class="l">' + esc(r[0]) + '</td><td class="l">' + esc(r[1]) + '</td><td>' + barred(r[2], mb) + '</td>' + cell(r[3]) + '<td>' + secs(r[4]) + '</td></tr>'; }), null, true);
    var lp = d.landing || [], ml = maxOf(lp, 1);
    document.getElementById('osDtLanding').innerHTML = table(['First page of the visit', 'Visits', 'People'],
      lp.map(function (r) { return '<tr><td class="l">' + esc(r[0]) + '</td><td>' + barred(r[1], ml) + '</td>' + cell(r[2]) + '</tr>'; }));
    document.getElementById('osDtTabs').innerHTML = table(['App tab', 'Views', 'People', 'Median time'],
      (d.tabs || []).map(function (r) { return '<tr><td>' + esc(TABS[r[0]] || r[0]) + '</td>' + cell(r[1]) + cell(r[2]) + '<td>' + secs(r[3]) + '</td></tr>'; }));
    document.getElementById('osDtPages').innerHTML = table(['Page', 'Views', 'People'],
      (d.pages || []).map(function (r) { return '<tr><td class="l">' + esc(r[0]) + '</td>' + cell(r[1]) + cell(r[2]) + '</tr>'; }));
    document.getElementById('osDtClicks').innerHTML = table(['Kind', 'Went to', 'Clicked from', 'Clicks', 'People'],
      (d.clicks || []).map(function (r) {
        return '<tr><td>' + (r[0] === 'affiliate_click' ? 'Partner offer' : 'Outbound') + '</td><td class="l">' + esc(r[1]) + '</td><td class="l">' + esc(r[2] || 'not set') + '</td>' + cell(r[3]) + cell(r[4]) + '</tr>';
      }), 'No clicks out of the app in this range.');
    document.getElementById('osDtEvents').innerHTML = table(['Event', 'Name in PostHog', 'Count', 'People'],
      (d.events || []).map(function (r) { return '<tr><td>' + esc(EVENTS[r[0]] || r[0]) + '</td><td class="l">' + esc(r[0]) + '</td>' + cell(r[1]) + cell(r[2]) + '</tr>'; }));
  }

  // The free /embed/ widget: our own page first, then every site that has it.
  function drawWidget(d) {
    var f = (d.funnel || [])[0] || [], sites = d.sites || [], card = d.card || [];
    var sum = function (i) { return sites.reduce(function (n, r) { return n + (Number(r[i]) || 0); }, 0); };
    var tile = function (big, name, small) { return '<div class="tile"><b>' + esc(big) + '</b><span>' + esc(name) + '</span><small>' + esc(small) + '</small></div>'; };
    var ppl = function (n) { return fmt(n) + (Number(n) === 1 ? ' person' : ' people'); };
    var live = sites.filter(function (r) { return Number(r[2]) > 0; }).length;
    document.getElementById('osDtWidget').innerHTML = '<div class="tiles">'
      + tile(fmt(f[0]), 'Widget page visits', ppl(f[1]))
      + tile(fmt(f[2]), 'Beaches opened in the preview', ppl(f[3]))
      + tile(fmt(f[4]), 'Map code copied', ppl(f[5]))
      + tile(fmt(f[8]), 'Map code emailed', ppl(f[9]))
      + tile(fmt(f[6]), 'Small card code copied', ppl(f[7]))
      + tile(fmt(f[10]), 'Post text copied or emailed', ppl(f[11]))
      + tile(fmt(live), 'Site tags with the map live', fmt(sum(2)) + ' map loads')
      + tile(fmt(sum(5)), 'Clicks into the full map', 'from a map widget')
      + '</div><h4>Sites using the map</h4>'
      + table(['Site tag', 'Website', 'Map loads', 'People', 'Beaches opened', 'Clicks into the full map', 'Shares'],
        sites.map(function (r) { return '<tr><td class="l">' + esc(String(r[0]).replace(/^w-/, '')) + '</td><td class="l">' + esc(r[1] || 'not sent') + '</td>' + cell(r[2]) + cell(r[3]) + cell(r[4]) + cell(r[5]) + cell(r[6]) + '</tr>'; }), 'No site has loaded the map in this range.', true)
      + '<h4>Clicks from the small card</h4>'
      + table(['Website', 'Clicks', 'People', 'Shares'],
        card.map(function (r) { return '<tr><td class="l">' + esc(r[0]) + '</td>' + cell(r[1]) + cell(r[2]) + cell(r[3]) + '</tr>'; }), 'No clicks from the small card in this range.');
  }

  // The live map on our own pages: the half that sees it against the half that does not.
  function drawPagemap(d) {
    var by = {}, pct = function (a, b) { return Number(b) ? Math.round(1000 * a / b) / 10 : 0; };
    (d.halves || []).forEach(function (r) { by[r[0]] = r; });
    var KIND = { beach: 'Beach pages', hub: 'Island pages', guide: 'Guides', month: 'Month guides', list: 'Lists', shore: 'Shore pages', town: 'Towns, ports and hotels',
      food: 'Food pages', season: 'Seasons', statewide: 'Pages about all islands', place: 'One trail, market or activity', places: 'Lists of trails, markets and activities', map: 'The map page' };
    document.getElementById('osDtPagemap').innerHTML = table(['Half', 'People who read a page', 'Used the map in the page', 'Opened the full map', 'Reached the map either way', 'Out of 100 readers'],
      [['a', 'Page shows the live map'], ['b', 'Page as it was']].filter(function (h) { return by[h[0]]; }).map(function (h) {
        var r = by[h[0]];
        return '<tr><td>' + h[1] + '</td>' + cell(r[1]) + cell(r[2]) + cell(r[3]) + cell(r[4]) + cell(pct(r[4], r[1]), String) + '</tr>';
      }), 'Nobody has read a page with the live map in this range.')
      + '<h4>Where it gets used</h4>'
      + table(['Kind of page', 'People who saw the map', 'Used it', 'Out of 100'],
        (d.kinds || []).map(function (r) { return '<tr><td>' + esc(KIND[r[0]] || r[0] || 'not set') + '</td>' + cell(r[1]) + cell(r[2]) + cell(pct(r[2], r[1]), String) + '</tr>'; }), 'Nothing yet in this range.');
  }

  // Shares from the app, and the visits that came back on them.
  function drawShare(d) {
    var t = (d.totals || [])[0] || [], fresh = ((d.fresh || [])[0] || [])[0], sent = Number(t[1]) || 0, back = Number(t[3]) || 0;
    var tile = function (big, name, small) { return '<div class="tile"><b>' + esc(big) + '</b><span>' + esc(name) + '</span><small>' + esc(small) + '</small></div>'; };
    var ppl = function (n) { return fmt(n) + (Number(n) === 1 ? ' person' : ' people'); };
    document.getElementById('osDtShare').innerHTML = '<div class="tiles">'
      + tile(fmt(sent), 'Shares', 'by ' + ppl(t[2]))
      + tile(fmt(t[0]), 'Share sheet opened', '')
      + tile(fmt(back), 'Visits from a shared link', ppl(t[4]))
      + tile(fmt(fresh), 'New people from a share', 'first visit ever came from one')
      + tile(sent ? (Math.round(10 * back / sent) / 10).toString() : 'none yet', 'Visits for each share', '')
      + '</div><h4>How it was sent</h4>'
      + table(['Way', 'Shares', 'People who shared', 'Visits back', 'People who came'],
        (d.ways || []).map(function (r) { return '<tr><td>' + esc(WAYS[r[0]] || r[0] || 'not set') + '</td>' + cell(r[1]) + cell(r[2]) + cell(r[3]) + cell(r[4]) + '</tr>'; }), 'Nothing shared in this range.')
      + '<h4>What was shared</h4>'
      + table(['Place', 'Kind', 'Island', 'Shares', 'Visits back'],
        (d.things || []).map(function (r) {
          var id = String(r[2]), nm = r[0] === 'outlook' ? SIDES[id] || id.charAt(0).toUpperCase() + id.slice(1)
            : r[0] === 'list' ? (ISLANDS[r[1]] || r[1]) + ' beaches today' : r[3] || id.replace(/_/g, ' ');
          return '<tr><td>' + esc(nm || 'The app itself') + '</td><td class="l">' + esc(KINDS[r[0]] || r[0]) + '</td><td class="l">' + esc(ISLANDS[r[1]] || r[1]) + '</td>' + cell(r[4]) + cell(r[5]) + '</tr>';
        }), 'Nothing shared in this range.', true)
      + '<h4>On the beach pages</h4><p class="sub">Where most people from search land. Finished means the phone\'s share menu was used and not just closed, or the message was copied.</p>'
      + table(['Page', 'People who read one', 'Opened the live map', 'People who shared', 'Out of 100 readers', 'Shares', 'Finished', 'Came on a shared link'],
        (d.pages || []).map(function (r) {
          return '<tr><td>' + (r[0] === 'list' ? 'Island lists' : 'Beach pages') + '</td>' + cell(r[1]) + cell(r[2]) + cell(r[3])
            + cell(Number(r[1]) ? Math.round(1000 * r[3] / r[1]) / 10 : 0, String) + cell(r[4]) + cell(r[5]) + cell(r[6]) + '</tr>';
        }), 'No beach page was read in this range.');
  }

  // Before the trip and after landing. Same browser only, so every "came back" number is a floor.
  function drawTrip(d) {
    var p = (d.planners || [])[0] || [], by = {};
    (d.island || []).forEach(function (r) { by[r[0]] = r; });
    var pl = by.planned || [], nw = by['new'] || [];
    var on = (Number(pl[1]) || 0) + (Number(nw[1]) || 0);
    var pct = function (a, b) { return Number(b) ? Math.round(100 * (Number(a) || 0) / b) + '%' : 'none yet'; };
    var one = function (n) { return n === null || n === undefined || isNaN(n) ? '0' : (Math.round(n * 10) / 10).toString(); };
    var tile = function (big, name, small) { return '<div class="tile"><b>' + esc(big) + '</b><span>' + esc(name) + '</span><small>' + esc(small) + '</small></div>'; };
    var gap = p[4];
    document.getElementById('osDtTrip').innerHTML = '<div class="tiles">'
      + tile(fmt(p[0]), 'Looked before the trip', 'first seen away from Hawaiʻi')
      + tile(fmt(p[1]), 'Looked at two or more things', pct(p[1], p[0]) + ' of them')
      + tile(fmt(p[2]), 'Used it after landing', pct(p[2], p[0]) + ' of them so far, at least')
      + tile(fmt(p[3]), 'Opened a beach on island', 'after looking from home')
      + tile(Number(p[2]) ? fmt(gap) : 'none yet', 'Days from first look to landing', 'median')
      + tile(pct(pl[1], on), 'Island users who planned with us', fmt(pl[1]) + ' of ' + fmt(on) + ' people')
      + '</div><h4>Use on island in this range</h4>'
      + table(['Who', 'People', 'Visits each', 'Days each', 'Beach opens each', 'More than one day', 'Opened a beach'],
        [['Looked before the trip', pl], ['First found us in Hawaiʻi', nw]].map(function (x) {
          var r = x[1];
          return '<tr><td>' + x[0] + '</td>' + cell(r[1]) + cell(r[3], one) + cell(r[4], one) + cell(r[5], one) + '<td>' + pct(r[6], r[1]) + '</td><td>' + pct(r[7], r[1]) + '</td></tr>';
        }))
      + '<h4>By the month they first looked</h4>'
      + table(['Month', 'Looked before the trip', 'Two or more things', 'Used after landing', 'Rate', 'Opened a beach on island'],
        (d.months || []).map(function (r) {
          return '<tr><td>' + esc(String(r[0]).slice(0, 7)) + '</td>' + cell(r[1]) + cell(r[2]) + cell(r[3]) + '<td>' + pct(r[3], r[1]) + '</td>' + cell(r[4]) + '</tr>';
        }));
  }

  // Named actions, grouped, then by label (which card, which tab, which layer, which video).
  function drawDid(d) {
    var rows = d.actions || [], by = {};
    rows.forEach(function (r) {
      var g = 'Other';
      for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][1].test(r[0])) { g = GROUPS[i][0]; break; }
      (by[g] = by[g] || []).push(r);
    });
    var names = GROUPS.map(function (g) { return g[0]; }).concat(['Other']);
    var html = '';
    names.forEach(function (g) {
      var list = by[g]; if (!list) return;
      var mx = maxOf(list, 2);
      html += '<h4>' + esc(g) + '</h4>' + table(['Action', 'Which', 'Count', 'People', 'Median time'],
        list.map(function (r) {
          var lb = String(r[1] || '').replace(/^ahupuaa\|/, 'Ahupuaʻa: ').replace(/^moku\|/, 'Moku: ');
          return '<tr><td>' + esc(EVENTS[r[0]] || r[0]) + '</td><td class="l">' + esc(lb || 'not set') + '</td><td>' + barred(r[2], mx) + '</td>'
            + cell(r[3]) + '<td>' + (r[4] === null || r[4] === undefined ? '' : secs(r[4])) + '</td></tr>';
        }), null, list.length > CAP);
    });
    document.getElementById('osDtDid').innerHTML = html || '<div class="msg">No named actions in this range. Culture, layer, island and video taps are counted from the Dec 2026 update on.</div>';
  }

  // ---------- frame ----------
  function frame(box) {
    var ph = function (id) { return '<div id="' + id + '"><div class="msg">Loading.</div></div>'; };
    var sec = function (k, title, inner) {
      return '<details class="sec" id="osSec-' + k + '"' + (shut[k] ? '' : ' open') + ' data-k="' + k + '"><summary><h3>' + esc(title) + '</h3></summary>' + inner + '</details>';
    };
    var sel = function (f) {
      return '<label class="fl"><span>' + esc(f[1]) + '</span><select data-f="' + f[0] + '"><option value="">All</option>'
        + Object.keys(f[2]).map(function (k) { return '<option value="' + esc(k) + '">' + esc(f[2][k]) + '</option>'; }).join('')
        + '</select></label>';
    };
    box.innerHTML = '<div class="dh"><b id="osDtHead">Usage detail</b><small id="osDtAsOf"></small></div>'
      + '<p class="sub">Every number is counted in PostHog for oceansafety.app, with known crawlers removed. Arrows compare with the same length of time just before. Days are Hawaiʻi time.</p>'
      + '<div class="bar2">'
      + '<div class="rng" role="group" aria-label="Date range">'
      + RANGES.map(function (r) { return '<button type="button" data-days="' + r[0] + '">' + r[1] + '</button>'; }).join('')
      + '</div>'
      + '<div class="fls">' + FILTERS.map(sel).join('') + '<button type="button" class="clr" hidden>Clear filters</button>'
      + '<button type="button" class="fold" data-fold="1">Fold all</button><button type="button" class="fold" data-fold="0">Open all</button></div>'
      + '<nav class="jump" aria-label="Jump to a section">'
      + (document.getElementById('osTraffic') ? '<a href="#osTraffic">Strip</a>' : '')
      + (document.getElementById('os-growth') ? '<a href="#os-growth">Growth</a>' : '')
      + SECTIONS.map(function (x) { return '<a href="#osSec-' + x[0] + '">' + esc(x[1]) + '</a>'; }).join('')
      + '</nav>'
      + '<p class="fnote" id="osDtFnote" hidden></p>'
      + '</div>'
      + sec('top', 'Headline', '<div class="tiles" id="osDtTiles"><div class="msg">Loading the latest numbers.</div></div>')
      + sec('where', 'Where people came from', '<p class="sub">Each person is counted once, by how they first arrived in this range. Tap a row to see only those visits.</p>' + ph('osDtChannels')
        + '<h4>Partner links, by tag</h4><p class="sub">The name after ?ref= in the link. Names with demo or your- in them are our own sample pages.</p>' + ph('osDtPartners')
        + '<div class="grid2"><div><h4>Websites that sent people</h4>' + ph('osDtRefs') + '</div><div><h4>Tagged links</h4>' + ph('osDtTags') + '</div></div>')
      + sec('widget', 'Widget on other sites', '<p class="sub">The free map at /embed/. Our own preview is left out of the site numbers. The small card is only counted when someone clicks it, because it sends nothing from the site it sits on.</p>' + ph('osDtWidget'))
      + sec('pagemap', 'Live map on our own pages', '<p class="sub">Half of browsers see the live map near the top of our search pages and half see the page as it was, picked at random and kept, so the difference between the two rows is what the map does. The map loading by itself is not counted, only a tap or a drag. The map page, /hawaii-map/, and the trail, market and activity pages show it to everyone and are only in the second table.</p>' + ph('osDtPagemap'))
      + sec('share', 'Shares', '<p class="sub">The Share buttons on place cards and Today\'s Outlook, and Text your group on the beach pages. A share is a tap on Text your group, WhatsApp, LINE or Copy link. We never see who it went to. A visit counts here when it opens a link made by one of those buttons.</p>' + ph('osDtShare'))
      + sec('trip', 'Before and after landing', '<p class="sub">Follows the same browser from home to Hawaiʻi, using the device clock and the network location. The after landing numbers are a floor: someone who plans on a laptop and lands with a phone counts as two people, Safari forgets a site after 7 days without a tap, and most lookers have not traveled yet or never will. People first found in Hawaiʻi include residents. The filters above do not change this section.</p>' + ph('osDtTrip'))
      + sec('islands', 'By island', '<p class="sub">From the island picked in the app or the island page visited. The app opens on Kauaʻi, so nearly everyone counts there; the other rows are people who switched or landed on that island. Someone who looked at two islands counts in both. Tap a row to see only that island.</p>' + ph('osDtIslands'))
      + sec('opened', 'What they opened', ph('osDtBeaches')
        + '<div class="grid2"><div><h4>Where visits start</h4>' + ph('osDtLanding') + '</div><div><h4>Pages</h4>' + ph('osDtPages') + '</div></div>'
        + '<h4>App tabs</h4>' + ph('osDtTabs'))
      + sec('did', 'What they did', '<p class="sub">Named taps inside the app: the Culture layer (cards, tabs, species, time on a card), the layers menu, subtabs, island switches, Today\'s Outlook, videos and partner taps, each split by what was tapped.</p>' + ph('osDtDid'))
      + sec('clicks', 'Clicks out of the app', '<p class="sub">Partner offer clicks are the affiliate links (tours, stays, rentals). Outbound is everything else, like Google Maps and county sites.</p>' + ph('osDtClicks'))
      + sec('who', 'Who and when', '<div class="grid2"><div><h4>Where they are</h4>' + ph('osDtRegions') + '</div><div><h4>Device</h4>' + ph('osDtDevices') + '<h4>System</h4>' + ph('osDtSystems') + '</div></div>'
        + '<h4>Top cities</h4>' + ph('osDtCities')
        + '<h4>Time of day, Hawaiʻi time</h4>' + ph('osDtHours'))
      + sec('days', 'By day', ph('osDtDaily'))
      + sec('weeks', 'By week, last 13 weeks', ph('osDtWeekly'))
      + sec('all', 'Every count', ph('osDtEvents'))
      + '<p class="note">People are browsers, so one person on a phone and a laptop counts twice, and a cleared browser counts again. Ad blockers and Do Not Track hide some visits. Pages outside the app only count where the PostHog tag is installed. City comes from the network, so a phone on a mainland carrier can show a mainland city. Filters by source and island keep or drop whole visits; device and where they are apply to each event.</p>';
  }

  function filterQS() {
    return FILTERS.map(function (f) { return F[f[0]] ? '&' + f[0] + '=' + encodeURIComponent(F[f[0]]) : ''; }).join('');
  }
  function syncFilters(box) {
    var on = [];
    FILTERS.forEach(function (f) {
      var s = box.querySelector('select[data-f="' + f[0] + '"]'); if (s) s.value = F[f[0]] || '';
      if (F[f[0]]) on.push(f[1] + ': ' + (f[2][F[f[0]]] || F[f[0]]));
    });
    box.querySelector('.clr').hidden = !on.length;
    var n = document.getElementById('osDtFnote');
    n.hidden = !on.length;
    n.textContent = on.length ? 'Showing only ' + on.join(', ') + '. The strip and growth charts above are not filtered.' : '';
    box.classList.toggle('filtered', !!on.length);
  }
  function setFilter(box, k, v) {
    if (v) F[k] = v; else delete F[k];
    try { localStorage.setItem(FKEY, JSON.stringify(F)); } catch (e) {}
    load(box);
  }

  function mount() {
    var tree = document.getElementById('tree'), main = document.querySelector('main');
    if (!tree || !main) return false;
    var after = document.getElementById('os-growth') || document.getElementById('osTraffic') || main;
    var st = document.createElement('style'); st.textContent = css(); document.head.appendChild(st);
    var box = document.createElement('section');
    box.id = 'osDetail'; box.setAttribute('aria-labelledby', 'osDtHead');
    after.parentNode.insertBefore(box, after.nextSibling);
    if (after !== main) after.style.marginBottom = '14px';
    frame(box);
    box.querySelector('.rng').addEventListener('click', function (e) {
      var b = e.target.closest('[data-days]'); if (!b) return;
      days = Number(b.dataset.days);
      try { localStorage.setItem(KEY, String(days)); } catch (err) {}
      load(box);
    });
    box.addEventListener('change', function (e) {
      var s = e.target.closest('select[data-f]'); if (s) setFilter(box, s.getAttribute('data-f'), s.value);
    });
    box.addEventListener('input', function (e) {
      if (!e.target.classList || !e.target.classList.contains('find')) return;
      var q = e.target.value.trim().toLowerCase(), wrap = e.target.nextElementSibling;
      if (!wrap) return;
      wrap.classList.toggle('searching', !!q);
      wrap.querySelectorAll('tbody tr').forEach(function (tr) { tr.hidden = !!q && tr.textContent.toLowerCase().indexOf(q) < 0; });
    });
    box.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('.clr')) { F = {}; try { localStorage.removeItem(FKEY); } catch (err) {} load(box); return; }
      var more = t.closest('.more');
      if (more) {
        var w = more.previousElementSibling, all = w.classList.toggle('all');
        more.textContent = all ? 'Show fewer' : 'Show all ' + more.getAttribute('data-n');
        return;
      }
      var fold = t.closest('.fold');
      if (fold) {
        var close = fold.getAttribute('data-fold') === '1';
        box.querySelectorAll('details.sec').forEach(function (d) { d.open = !close; shut[d.getAttribute('data-k')] = close; });
        try { localStorage.setItem(SKEY, JSON.stringify(shut)); } catch (err) {}
        return;
      }
      var a = t.closest('.jump a');
      if (a) {
        var to = document.querySelector(a.getAttribute('href'));
        if (to) { e.preventDefault(); if (to.tagName === 'DETAILS') to.open = true; to.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
        return;
      }
      var row = t.closest('tr.pick');
      if (row) setFilter(box, row.getAttribute('data-fk'), F[row.getAttribute('data-fk')] === row.getAttribute('data-fv') ? '' : row.getAttribute('data-fv'));
    });
    box.addEventListener('toggle', function (e) {
      var d = e.target; if (!d.classList || !d.classList.contains('sec')) return;
      shut[d.getAttribute('data-k')] = !d.open;
      try { localStorage.setItem(SKEY, JSON.stringify(shut)); } catch (err) {}
    }, true);
    load(box);
    return true;
  }

  function load(box) {
    box.querySelectorAll('[data-days]').forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.dataset.days) === days)); });
    syncFilters(box);
    var mine = ++seq;
    [['core', drawCore, ['osDtTiles', 'osDtDaily', 'osDtWeekly']],
     ['where', drawWhere, ['osDtChannels', 'osDtPartners', 'osDtRefs', 'osDtTags', 'osDtIslands', 'osDtRegions', 'osDtCities', 'osDtDevices', 'osDtSystems', 'osDtHours']],
     ['what', drawWhat, ['osDtBeaches', 'osDtLanding', 'osDtTabs', 'osDtPages', 'osDtClicks', 'osDtEvents']],
     ['did', drawDid, ['osDtDid']],
     ['widget', drawWidget, ['osDtWidget']],
     ['pagemap', drawPagemap, ['osDtPagemap']],
     ['share', drawShare, ['osDtShare']],
     ['trip', drawTrip, ['osDtTrip']]].forEach(function (p) {
      p[2].forEach(function (id) { var el = document.getElementById(id); if (el) el.style.opacity = '.5'; });
      var fail = function () {
        if (mine !== seq) return;
        p[2].forEach(function (id) { var el = document.getElementById(id); if (el) { el.style.opacity = ''; el.innerHTML = '<div class="msg">This part could not load right now. Try again in a minute.</div>'; } });
      };
      fetch(API + '?part=' + p[0] + '&days=' + days + filterQS()).then(function (r) { return r.json(); }).then(function (d) {
        if (mine !== seq) return;
        if (!d || !d.ok) return fail();
        p[2].forEach(function (id) { var el = document.getElementById(id); if (el) el.style.opacity = ''; });
        p[1](d);
        if (p[0] === 'core' && d.asOf) {
          document.getElementById('osDtAsOf').textContent = 'Updated ' + new Date(d.asOf).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Pacific/Honolulu' }) + ' Hawaiʻi time';
        }
      }).catch(fail);
    });
  }

  function init() { if (!document.getElementById('osDetail') && mount() && obs) obs.disconnect(); }
  var obs = window.MutationObserver ? new MutationObserver(init) : null;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  if (obs && !document.getElementById('osDetail')) obs.observe(document.documentElement, { childList: true, subtree: true });
})();
