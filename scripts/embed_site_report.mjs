#!/usr/bin/env node
// Monthly widget report for one site.
//
//   node scripts/embed_site_report.mjs --tag your-shop --month 2026-12
//   node scripts/embed_site_report.mjs --sample
//
// Writes one branded single-file HTML page (print it to PDF from the browser) to
// site-reports/, which is git-ignored so a real report is never published.
//
// What it is: counts of what visitors opened inside the widget on one site owner's
// site, for one calendar month in Hawaii time. Usage counts only. It is not a
// forecast, not proof that anyone went anywhere, and not a safety statement.
//
// Rules this script keeps:
//   - Totals only. No query returns a row about one visitor.
//   - Any row under the minimum count (default 10, --min) is left out.
//   - A month with fewer widget loads than the minimum produces no tables at all.
//   - Nothing is sent. Nick reads the file and sends it himself.
//   - The PostHog key comes from the environment (POSTHOG_API_KEY), same as
//     netlify/functions/os-traffic.mjs. It is never written anywhere.
//
// Not counted yet: which forecast day a visitor tapped. The app sends no event for
// it, so the report says so instead of guessing.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NO_ROBOTS } from '../netlify/functions/data/robots.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HOST = (process.env.POSTHOG_HOST || 'https://us.posthog.com').replace(/\/+$/, '');
const KEY = process.env.POSTHOG_API_KEY || '';
const PID = process.env.POSTHOG_PROJECT_ID || '482151';

const ISLAND_NAMES = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
const ACTIVITY_NAMES = { all: 'All beaches', swim: 'Swim', snorkel: 'Snorkel', walk: 'Walk',
  photography: 'Photo', tidepools: 'Tidepools', hazards: 'Hazards' };
const TAB_NAMES = { beaches: 'Beaches', trails: 'Trails', acts: 'Family', plan: 'Plan', shopping: 'Town' };
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAYPARTS = [
  ['Early morning, 5 to 8', [5, 6, 7]], ['Morning, 8 to 11', [8, 9, 10]],
  ['Midday, 11 to 2', [11, 12, 13]], ['Afternoon, 2 to 5', [14, 15, 16]],
  ['Evening, 5 to 9', [17, 18, 19, 20]], ['Night, 9 to 5', [21, 22, 23, 0, 1, 2, 3, 4]],
];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];

function args(argv) {
  const o = { min: 10, out: join(ROOT, 'site-reports'), sample: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--sample') o.sample = true;
    else if (a === '--tag') o.tag = argv[++i];
    else if (a === '--month') o.month = argv[++i];
    else if (a === '--min') o.min = Number(argv[++i]);
    else if (a === '--out') o.out = resolve(argv[++i]);
    else if (a === '--name') o.name = argv[++i];
    else fail('Unknown option ' + a);
  }
  return o;
}
function fail(msg) { console.error(msg); process.exit(1); }

// The tag goes into a query as text, so it is held to the same shape the app accepts.
const tagOk = (t) => /^[a-z0-9-]{2,28}$/.test(t || '');
const monthOk = (m) => /^20\d\d-(0[1-9]|1[0-2])$/.test(m || '');

function monthWindow(m) {
  const [y, mo] = m.split('-').map(Number);
  const ny = mo === 12 ? y + 1 : y, nm = mo === 12 ? 1 : mo + 1;
  return { from: `${m}-01`, to: `${ny}-${String(nm).padStart(2, '0')}-01`, label: `${MONTHS[mo - 1]} ${y}` };
}

async function hog(query) {
  const r = await fetch(`${HOST}/api/projects/${PID}/query/`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: { kind: 'HogQLQuery', query } }),
  });
  if (!r.ok) throw new Error('posthog_' + r.status);
  return (await r.json())?.results || [];
}

function beachIndex() {
  const idx = {};
  try {
    const d = JSON.parse(readFileSync(join(ROOT, 'embed', 'beaches.json'), 'utf8'));
    for (const isl of Object.keys(d)) for (const b of d[isl]) idx[b.id] = { island: isl, area: b.r, name: b.name };
  } catch (e) { /* no lookup: areas fall under Other */ }
  return idx;
}

async function collect(tag, month) {
  const w = monthWindow(month);
  const HST = `toTimeZone(timestamp, 'Pacific/Honolulu')`;
  // Same production filter as os-traffic.mjs, narrowed to this site's framed widget.
  const BASE = `properties.embed_ref = 'w-${tag}' AND toString(properties.embedded) = 'true'
    AND properties.$host IN ('oceansafety.app', 'ocean-safety.netlify.app')
    AND ${NO_ROBOTS}
    AND distinct_id NOT IN (SELECT DISTINCT distinct_id FROM events WHERE event = 'team_device')
    AND toDate(${HST}) >= toDate('${w.from}') AND toDate(${HST}) < toDate('${w.to}')`;
  const q = {
    totals: `SELECT countIf(event = 'embed_loaded'), count(DISTINCT distinct_id),
        countIf(event = '$pageview' AND properties.kind = 'beach') FROM events WHERE ${BASE}`,
    beaches: `SELECT coalesce(properties.id, ''), any(coalesce(properties.name, '')), count() c FROM events
        WHERE event = '$pageview' AND properties.kind = 'beach' AND ${BASE} GROUP BY 1 ORDER BY c DESC LIMIT 300`,
    startIsland: `SELECT coalesce(properties.island, ''), count() c FROM events
        WHERE event = 'embed_loaded' AND ${BASE} GROUP BY 1`,
    pickIsland: `SELECT coalesce(properties.label, ''), count() c FROM events
        WHERE event IN ('island_pick', 'island_switch') AND ${BASE} GROUP BY 1`,
    activities: `SELECT coalesce(properties.label, ''), count() c FROM events
        WHERE event = 'subtab_tap' AND properties.tab = 'beaches' AND ${BASE} GROUP BY 1`,
    tabs: `SELECT coalesce(properties.tab, ''), count() c FROM events
        WHERE event = '$pageview' AND coalesce(properties.tab, '') != '' AND ${BASE} GROUP BY 1`,
    weekdays: `SELECT toDayOfWeek(${HST}), count() c FROM events
        WHERE event = 'embed_loaded' AND ${BASE} GROUP BY 1`,
    hours: `SELECT toHour(${HST}), count() c FROM events
        WHERE event = 'embed_loaded' AND ${BASE} GROUP BY 1`,
  };
  const keys = Object.keys(q);
  const res = await Promise.all(keys.map((k) => hog(q[k])));
  const r = Object.fromEntries(keys.map((k, i) => [k, res[i]]));
  const t = r.totals[0] || [0, 0, 0];
  return {
    loads: Number(t[0]) || 0, browsers: Number(t[1]) || 0, opens: Number(t[2]) || 0,
    beaches: r.beaches.map(([id, name, c]) => ({ id, name, c: Number(c) })),
    startIsland: r.startIsland.map(([k, c]) => ({ k, c: Number(c) })),
    pickIsland: r.pickIsland.map(([k, c]) => ({ k, c: Number(c) })),
    activities: r.activities.map(([k, c]) => ({ k, c: Number(c) })),
    tabs: r.tabs.map(([k, c]) => ({ k, c: Number(c) })),
    weekdays: r.weekdays.map(([k, c]) => ({ k: Number(k), c: Number(c) })),
    hours: r.hours.map(([k, c]) => ({ k: Number(k), c: Number(c) })),
  };
}

// Made-up numbers in the shape collect() returns. Used for --sample only.
function sampleData() {
  const b = (id, name, c) => ({ id, name, c });
  return {
    loads: 1284, browsers: 962, opens: 2141,
    beaches: [b('hanalei', 'Hanalei Bay', 412), b('poipu', 'Poʻipū Beach Park', 356), b('tunnels', 'Tunnels (Mākua)', 288),
      b('anini', 'ʻAnini Beach', 231), b('kee', 'Keʻe Beach', 204), b('lydgate', 'Lydgate Beach Park', 171),
      b('salt_pond', 'Salt Pond Beach', 143), b('shipwreck', 'Shipwreck Beach (Keoneloa)', 118),
      b('kalapaki', 'Kalapakī Beach', 96), b('polihale', 'Polihale State Park', 71), b('kealia', 'Keālia Beach', 38),
      b('secret', 'Secret Beach (Kauapea)', 7), b('lumahai', 'Lumahaʻi Beach', 4), b('pakala', 'Pakalā (Infinities)', 2)],
    startIsland: [{ k: 'kauai', c: 1284 }],
    pickIsland: [{ k: 'maui', c: 64 }, { k: 'oahu', c: 41 }, { k: 'hawaii', c: 6 }],
    activities: [{ k: 'snorkel', c: 388 }, { k: 'swim', c: 342 }, { k: 'hazards', c: 127 }, { k: 'tidepools', c: 84 },
      { k: 'walk', c: 52 }, { k: 'photography', c: 8 }],
    tabs: [{ k: 'beaches', c: 1490 }, { k: 'trails', c: 214 }, { k: 'plan', c: 176 }, { k: 'acts', c: 131 }, { k: 'shopping', c: 88 }],
    weekdays: [[1, 148], [2, 139], [3, 151], [4, 167], [5, 212], [6, 251], [7, 216]].map(([k, c]) => ({ k, c })),
    hours: [[5, 9], [6, 31], [7, 74], [8, 118], [9, 131], [10, 122], [11, 96], [12, 88], [13, 81], [14, 77], [15, 69],
      [16, 64], [17, 71], [18, 79], [19, 66], [20, 48], [21, 27], [22, 14], [23, 8], [0, 4], [1, 2], [2, 1], [3, 1], [4, 3]]
      .map(([k, c]) => ({ k, c })),
  };
}

// Rows under the minimum are dropped. The caller prints how many were dropped, never their counts.
function suppress(rows, min) {
  const kept = rows.filter((r) => r.c >= min).sort((a, b) => b.c - a.c);
  return { kept, hidden: rows.length - kept.length };
}
function merge(rows) {
  const m = new Map();
  for (const r of rows) m.set(r.label, (m.get(r.label) || 0) + r.c);
  return [...m].map(([label, c]) => ({ label, c }));
}
// For lists with a fixed order (weekdays, time of day): filtered, not sorted.
function fixed(rows, min) {
  const kept = rows.filter((r) => r.c >= min);
  return { kept, hidden: rows.filter((r) => r.c > 0).length - kept.length };
}

function shape(d, min) {
  const idx = beachIndex();
  const beaches = d.beaches.map((b) => ({ label: b.name || (idx[b.id] && idx[b.id].name) || b.id, c: b.c }));
  const areas = merge(d.beaches.map((b) => {
    const hit = idx[b.id];
    return { label: hit ? `${ISLAND_NAMES[hit.island]}: ${hit.area}` : 'Other beaches', c: b.c };
  }));
  const islands = merge([...d.startIsland, ...d.pickIsland].filter((r) => ISLAND_NAMES[r.k])
    .map((r) => ({ label: ISLAND_NAMES[r.k], c: r.c })));
  const hourMap = new Map(d.hours.map((h) => [h.k, h.c]));
  return {
    beaches: suppress(merge(beaches), min),
    areas: suppress(areas, min),
    islands: suppress(islands, min),
    activities: suppress(d.activities.filter((r) => r.k && r.k !== 'all')
      .map((r) => ({ label: ACTIVITY_NAMES[r.k] || r.k, c: r.c })), min),
    tabs: suppress(d.tabs.map((r) => ({ label: TAB_NAMES[r.k] || r.k, c: r.c })), min),
    weekdays: fixed(WEEKDAYS.map((label, i) => ({ label, c: (d.weekdays.find((x) => x.k === i + 1) || {}).c || 0 })), min),
    dayparts: fixed(DAYPARTS.map(([label, hrs]) => ({ label, c: hrs.reduce((s, h) => s + (hourMap.get(h) || 0), 0) })), min),
  };
}

// The logo and icon are inlined so the page still looks right as an email attachment.
function dataUri(rel, type) {
  try { return `data:${type};base64,` + readFileSync(join(ROOT, rel)).toString('base64'); } catch (e) { return ''; }
}
const LOGO = dataUri('icons/logo-128.webp', 'image/webp');
const FAVICON = dataUri('icons/favicon-32.png', 'image/png');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n) => Number(n).toLocaleString('en-US');

function table(title, note, set, min, limit) {
  const rows = limit ? set.kept.slice(0, limit) : set.kept;
  const max = Math.max(1, ...rows.map((r) => r.c));
  const body = rows.length
    ? rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th><td class="bar"><i style="width:${Math.max(2, Math.round(r.c / max * 100))}%"></i></td><td class="n">${num(r.c)}</td></tr>`).join('')
    : `<tr><td class="none" colspan="3">Nothing reached ${min} this month.</td></tr>`;
  const more = set.kept.length - rows.length;
  const foot = [more > 0 ? `${more} more not listed.` : '', set.hidden > 0 ? `${set.hidden} under ${min} not shown.` : ''].filter(Boolean).join(' ');
  return `<section><h2>${esc(title)}</h2><p class="note">${esc(note)}</p><table>${body}</table>${foot ? `<p class="foot">${esc(foot)}</p>` : ''}</section>`;
}

function render({ tag, name, month, min, data, sample }) {
  const w = monthWindow(month);
  const who = name || `Site tag w-${tag}`;
  const enough = data.loads >= min;
  const s = enough ? shape(data, min) : null;
  const stat = (v, l) => `<div class="stat"><b>${v}</b><span>${esc(l)}</span></div>`;
  const body = enough ? `
<div class="stats">
  ${stat(num(data.loads), 'times the widget loaded')}
  ${stat(data.browsers >= min ? num(data.browsers) : `under ${min}`, 'browsers, at most')}
  ${stat(data.opens >= min ? num(data.opens) : `under ${min}`, 'beach pages opened')}
</div>
<div class="grid">
${table('Beaches opened most', 'Times a beach page was opened in the widget.', s.beaches, min, 10)}
${table('Areas', 'The beach pages above, grouped by shore.', s.areas, min, 8)}
${table('Islands', 'Widget loads by starting island, plus island changes.', s.islands, min)}
${table('Activity filters used', 'Taps on a filter above the map.', s.activities, min)}
${table('Sections opened', 'Tabs opened along the bottom of the guide.', s.tabs, min)}
${table('Day of the week', 'When the widget loaded, Hawaiʻi time.', s.weekdays, min)}
${table('Time of day', 'When the widget loaded, Hawaiʻi time.', s.dayparts, min)}
</div>` : `<p class="empty">The widget loaded fewer than ${min} times this month, so there is nothing to report yet. We do not show counts under ${min}.</p>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#0f4c5c">
<title>${sample ? 'Sample widget report' : 'Widget report, ' + esc(who) + ', ' + w.label} | OceanSafe</title>
<link rel="icon" type="image/png" sizes="32x32" href="${FAVICON}">
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,600&display=swap" rel="stylesheet">
<style>
:root{--ocean:#0b485b;--gold:#e2a332;--warm:#fdf2d6;--surface:#fffdf7;--ink:#16211f;--mute:#566463;--border:#e3e0d3}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'DM Sans',system-ui,sans-serif;color:var(--ink);background:var(--warm);line-height:1.45;-webkit-font-smoothing:antialiased}
.wrap{max-width:860px;margin:0 auto;padding:0 18px 40px}
header.top{display:flex;align-items:center;gap:11px;margin:0 -18px;padding:10px 18px;background:var(--ocean);color:var(--warm);font-weight:600}
.logo{width:42px;height:42px}
.brand{font-family:Fraunces,Georgia,serif;font-size:20px;line-height:1.1;letter-spacing:-.01em}.brand small{display:block;font-family:'DM Sans',system-ui,sans-serif;font-size:10.5px;font-weight:600;color:var(--warm);opacity:.8;letter-spacing:.04em;text-transform:uppercase}
h1,h2{font-family:Fraunces,Georgia,serif}
.sample{background:var(--gold);color:#3a2e08;font-weight:700;font-size:13px;padding:8px 12px;border-radius:10px;margin:6px 0 4px}
h1{font-size:25px;line-height:1.18;margin:12px 0 4px;letter-spacing:-.01em}
.sub{color:#33403f;font-size:14.5px;margin-bottom:14px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:12px}
.stat{background:var(--ocean);color:#fff;border-radius:14px;padding:12px 14px}
.stat b{display:block;font-size:24px;line-height:1.1}
.stat span{font-size:12px;opacity:.85}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
section{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:12px 14px;break-inside:avoid}
h2{font-size:14px;color:var(--ocean)}
.note{font-size:11.5px;color:var(--mute);margin-bottom:6px}
table{width:100%;border-collapse:collapse;font-size:12.5px}
th{text-align:left;font-weight:500;padding:2px 8px 2px 0;width:46%}
td.bar{padding:2px 0}
td.bar i{display:block;height:8px;border-radius:4px;background:var(--gold)}
td.n{text-align:right;padding-left:8px;font-variant-numeric:tabular-nums;font-weight:600;width:1%;white-space:nowrap}
td.none,.foot{font-size:11.5px;color:var(--mute)}
.foot{margin-top:4px}
.empty{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px;font-size:14.5px}
.fine{font-size:11.5px;color:#566463;margin-top:12px}
.fine p{margin-bottom:4px}
@media(max-width:640px){.grid{grid-template-columns:1fr}.stats{grid-template-columns:1fr}}
.pfoot{margin-top:18px;padding-top:12px;border-top:1px solid rgba(11,72,91,.18);font-size:12px;color:#566463;text-align:center}.pfoot b{color:#0b485b}
@page{size:letter;margin:.4in}
@media print{body{background:#fff}.wrap{max-width:none;padding:0}header.top{margin:0}.grid{grid-template-columns:1fr 1fr}.stats{grid-template-columns:repeat(3,1fr)}.stat,.sample,td.bar i,header.top{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style>
</head>
<body>
<div class="wrap">
<header class="top"><img class="logo" src="${LOGO}" width="42" height="42" alt=""><span class="brand">OceanSafe<small>Hawaiʻi beach guide</small></span></header>
${sample ? '<p class="sample">Sample report. Every number on this page is made up to show the layout. No real site or visitor is shown.</p>' : ''}
<h1>What visitors opened in your widget</h1>
<p class="sub">${esc(who)}, ${w.label}. Counts from the OceanSafe widget on your site.</p>
${body}
<div class="fine">
<p><b>What this is.</b> Counts of what visitors opened inside the widget on your site in the month you asked for. It is not a forecast, it does not show where anyone went, and it says nothing about whether a beach was safe.</p>
<p><b>How it is counted.</b> No cookies, no names, and nothing from visitors with Do Not Track on. Totals only: any row under ${min} is left out, and we never report on one visitor. "Browsers" is a ceiling, since one person on two devices counts twice.</p>
<p><b>Not counted.</b> Which forecast day a visitor looked at. Times are Hawaiʻi time and show when the widget was used, not when a visit was planned.</p>
</div>
<p class="pfoot"><b>OceanSafe</b> Hawaiʻi beach guide. oceansafety.app</p>
</div>
</body>
</html>
`;
}

async function main() {
  const o = args(process.argv.slice(2));
  if (!Number.isInteger(o.min) || o.min < 10) fail('--min must be a whole number, 10 or more.');
  let data;
  if (o.sample) {
    o.tag = 'sample-shop'; o.name = o.name || 'Sample Surf Shop'; o.month = o.month || '2026-11';
    if (!monthOk(o.month)) fail('--month must look like 2026-12.');
    data = sampleData();
  } else {
    if (!tagOk(o.tag)) fail('--tag is the site tag without the w- prefix: letters, digits and hyphens, 2 to 28 long.');
    if (!monthOk(o.month)) fail('--month must look like 2026-12.');
    if (!KEY) fail('POSTHOG_API_KEY is not set. Set it in the environment, or run with --sample for a made-up layout check.');
    data = await collect(o.tag, o.month);
  }
  const html = render({ tag: o.tag, name: o.name, month: o.month, min: o.min, data, sample: o.sample });
  if (/[\u2013\u2014]/.test(html)) fail('Refusing to write: the report contains an em or en dash.');
  mkdirSync(o.out, { recursive: true });
  const file = join(o.out, o.sample ? 'sample-report.html' : `widget-report-${o.tag}-${o.month}.html`);
  writeFileSync(file, html);
  console.log(`${file}\nwidget loads: ${data.loads >= o.min ? data.loads : 'under ' + o.min}, minimum row count: ${o.min}`);
}

main().catch((e) => fail('Report failed: ' + e.message));
