/* Every weather reading on our site comes through our own server. No network, no browser.
 *
 *   node tests/nws/pages_feed.mjs
 *
 * 1. /api/wx?k=beaches: every beach page finds its own beach, at its own spot, in one answer for the island.
 * 2. k=rain asks for the grid the app draws, k=plan for the shores the day planner shows, both in the same order.
 * 3. A missing reading is null, a poor answer is kept five minutes, and a request we did not make is refused.
 * 4. With OPEN_METEO_KEY set, every call goes to Open-Meteo's paid hosts and the key is in no answer.
 * 5. No page and no script a browser runs asks Open-Meteo itself.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import wx, { PAGE_POINTS, RAIN_GRID } from '../../netlify/functions/wx.mjs';
import mcp from '../../netlify/functions/mcp.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let checks = 0; const ok = (c, m) => { checks++; assert.ok(c, m); };

let asked = [], mode = {};
const isMarine = (u) => new URL(u).hostname.includes('marine-api');
globalThis.fetch = async (u) => {
  u = String(u); asked.push(u);
  const url = new URL(u), at = url.searchParams;
  if (!url.hostname.endsWith('open-meteo.com')) return new Response('{}', { status: 503 });
  const kind = isMarine(u) ? 'm' : 'w', how = mode[kind];
  if (how === 'once' && asked.filter((x) => x === u).length === 1) throw new Error('missed');
  if (how === 'down') return new Response('{}', { status: 500 });
  const las = at.get('latitude').split(','), los = at.get('longitude').split(',');
  // Each reading names its own point and its own field, so a mix up between places or fields cannot pass.
  let out = las.map((la, i) => {
    const fill = (p) => Object.fromEntries((at.get(p) || '').split(',').filter(Boolean).map((f) => [f, how === 'null' ? null : `${f}@${la},${los[i]}`]));
    const hours = Array.from({ length: 48 }, (_, h) => `2026-12-${26 + Math.floor(h / 24)}T${String(h % 24).padStart(2, '0')}:00`), n = +(at.get('forecast_days') || 1);
    const o = { utc_offset_seconds: -36000, current: { time: kind === 'm' ? '2026-12-26T10:45' : '2026-12-26T11:00', ...fill('current') }, daily: { time: Array.from({ length: n }, (_, d) => `d${d}`) } };
    for (const [f, v] of Object.entries(fill('daily'))) o.daily[f] = Array(n).fill(v);
    if (at.get('hourly')) o.hourly = { time: hours, precipitation: hours.map((_, h) => i + h / 100) };
    return o;
  });
  // The endpoint only passes numbers on, so turn the names into numbers that can be told apart.
  out = JSON.parse(JSON.stringify(out), (k, v) => (typeof v === 'string' && v.includes('@') ? code(v) : v));
  if (how === 'one') out.at(-1).current = { time: '2026-12-26T10:45' };
  if (how === 'short') out = out.slice(1);
  return new Response(JSON.stringify(out.length > 1 ? out : out[0]), { status: 200 });
};
const codes = new Map(), code = (s) => { if (!codes.has(s)) codes.set(s, 1000 + codes.size); return codes.get(s); };
const call = async (q, m = {}) => { asked = []; mode = m; const r = await wx(new Request('https://x.test/api/wx?' + q)), t = await r.text(); return { r, t, j: JSON.parse(t), edge: r.headers.get('netlify-cdn-cache-control') }; };
const FULL = /s-maxage=1800/, BRIEF = /s-maxage=300$/;

// ── 1. the beach pages ──
const TREES = { kauai: 'today', maui: 'maui/today', oahu: 'oahu/today', hawaii: 'big-island/today' };
const W = { air: 'temperature_2m', rain: 'precipitation', wind: 'wind_speed_10m', gust: 'wind_gusts_10m', dir: 'wind_direction_10m', uv: 'uv_index', wind_max: 'wind_speed_10m_max', gust_max: 'wind_gusts_10m_max', uv_max: 'uv_index_max', rain_sum: 'precipitation_sum' };
const M = { wave: 'wave_height', period: 'wave_period', wave_max: 'wave_height_max' };
let pages = 0;
for (const [isl, tree] of Object.entries(TREES)) {
  const { r, j, edge } = await call('k=beaches&island=' + isl), P = PAGE_POINTS[isl];
  ok(r.status === 200 && FULL.test(edge) && asked.length === 2 && j.time === '2026-12-26T10:45' && Date.now() - Date.parse(j.at) < 5000, `${isl}: answer, time and cache`);
  ok(asked.every((u) => /[?&]forecast_days=1(&|$)/.test(u)) && asked.some((u) => u.includes('temperature_unit=fahrenheit') && u.includes('wind_speed_unit=mph') && u.includes('precipitation_unit=inch')) && asked.some((u) => u.includes('length_unit=imperial')), `${isl}: units`);
  for (const f of fs.readdirSync(path.join(root, tree)).filter((x) => x.endsWith('.html'))) {
    const h = read(`${tree}/${f}`), B = /var B=(\{.*?\});/.exec(h); if (!B) continue;
    const b = JSON.parse(B[1]), id = f.slice(0, -5), pt = P.b[id], got = j.b[id]; pages++;
    ok(b.id === id && b.nws.isl === isl, `${isl}/${id}: the page asks for ${b.nws.isl}/${b.id}`);
    // The points are kept to four digits, some eleven meters.
    ok(pt && Math.abs(pt[2] - b.lat) < 0.00006 && Math.abs(pt[3] - b.lon) < 0.00006, `${isl}/${id}: no reading for this page, or the beach moved. Put its spot in PAGE_ONLY in wx.mjs, or run scripts/build_card_points.mjs`);
    for (const [k, field] of Object.entries(W)) assert.equal(got[k], codes.get(`${field}@${P.w[pt[0]].join()}`), `${isl}/${id} ${k}`);
    for (const [k, field] of Object.entries(M)) assert.equal(got[k], codes.get(`${field}@${P.m[pt[1]].join()}`), `${isl}/${id} ${k}`);
    checks += 13;
  }
  let a = await call('k=beaches&island=' + isl, { m: 'once' }); ok(asked.length === 3 && FULL.test(a.edge), `${isl}: a missed wave call is asked again`);
  a = await call('k=beaches&island=' + isl, { m: 'down' }); ok(a.r.status === 200 && BRIEF.test(a.edge) && a.j.time === '2026-12-26T11:00' && Object.values(a.j.b).every((x) => x.wave === null && x.wave_max === null && x.wind !== null), `${isl}: no waves`);
  a = await call('k=beaches&island=' + isl, { w: 'down' }); ok(BRIEF.test(a.edge) && Object.values(a.j.b).every((x) => x.wind === null && x.air === null && x.wave !== null), `${isl}: no weather`);
  a = await call('k=beaches&island=' + isl, { m: 'null', w: 'null' }); ok(BRIEF.test(a.edge) && Object.values(a.j.b).every((x) => Object.values(x).every((v) => v === null)), `${isl}: a missing reading is null, never zero`);
  for (const how of ['one', 'short']) { a = await call('k=beaches&island=' + isl, { m: how }); ok(BRIEF.test(a.edge) && Object.values(a.j.b).some((x) => x.wave === null), `${isl}: ${how}`); }
  a = await call('k=beaches&island=' + isl, { m: 'down', w: 'down' }); ok(a.r.status === 200 && BRIEF.test(a.edge) && a.j.b === null && a.j.time === null, `${isl}: nothing answered`);
}
ok(pages === 154, `${pages} beach pages, expected 154`);
for (const [isl, P] of Object.entries(PAGE_POINTS)) for (const [l, k] of [[P.w, 0], [P.m, 1]]) ok(l.every((_, i) => Object.values(P.b).some((v) => v[k] === i)), `${isl}: a point no page reads is asked for`);

// ── 2. the rain layer and the day planner ──
const app = read('index.html'), old = read('steward.html'), demo = read('p/demo.html');
const cut = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const boxes = new Function(`${cut(app, 'const ISLANDS = {', '\n};')}\n};return ISLANDS;`)();
for (const isl of Object.keys(TREES)) {
  const { r, j, edge } = await call('k=rain&island=' + isl);
  ok(r.status === 200 && FULL.test(edge) && asked.length === 1 && j.length === 20 && j[0].hourly.time.length === 48 && j[0].utc_offset_seconds === -36000 && j.slice(1).every((p) => !p.hourly.time), `${isl}: rain answer`);
  ok(j.every((p, i) => p.hourly.precipitation[5] === i + 0.05), `${isl}: rain points in order`);
  const sent = new URL(asked[0]).searchParams, pts = sent.get('latitude').split(',').map((la, i) => [+la, +sent.get('longitude').split(',')[i]]);
  for (const [name, s] of [['index.html', app], ['steward.html', old]]) {
    const grid = new Function('window', 'ACTIVE', cut(s, 'const _FC_GRID=(function()', 'function _fcColor(mm)') + ';return _FC_GRID;')({ ACTIVE: 1 }, boxes[isl]);
    assert.deepEqual(pts, grid, `${isl}: the grid in ${name} is not RAIN_GRID in wx.mjs`); checks++;
  }
  for (const how of ['down', 'short']) { const a = await call('k=rain&island=' + isl, { w: how }); ok(a.r.status === 502 && a.edge === 'no-store', `${isl}: rain ${how}`); }
  // and every shore the app asks for with k=side is let through
  const c = boxes[isl].regions.map((x) => x.centroid), a = await call(`k=side&lats=${c.map((x) => x.lat)}&lons=${c.map((x) => x.lon)}&island=${isl}`);
  ok(a.r.status === 200 && [].concat(a.j).length === c.length, `${isl}: weather by shore`);
}
assert.deepEqual(new Function('window', cut(demo, 'const _FC_GRID=(function()', 'function _fcColor(mm)') + ';return _FC_GRID;')({}), RAIN_GRID.kauai[0].flatMap((a) => RAIN_GRID.kauai[1].map((o) => [a, o])), 'the grid in p/demo.html'); checks++;
{
  const { r, j, edge } = await call('k=plan'), sent = new URL(asked.find((u) => !isMarine(u))).searchParams;
  const pts = new Function(`${cut(read('plan.html'), 'var REGION_PTS=[', '];')}];return REGION_PTS;`)();
  ok(r.status === 200 && FULL.test(edge) && asked.length === 2 && j.f.length === 3 && j.m.length === 3 && j.f[0].time.length === 8 && j.m[2].wave_height_max.length === 8, 'planner answer');
  ok(sent.get('latitude') === pts.map((p) => p.lat).join() && sent.get('longitude') === pts.map((p) => p.lon).join(), 'the shores in plan.html are not PLAN_PTS in wx.mjs');
  for (const m of [{ m: 'down' }, { w: 'down' }, { m: 'short' }]) { const a = await call('k=plan', m); ok(a.r.status === 502 && a.edge === 'no-store', 'planner ' + JSON.stringify(m)); }
}

// ── 3. requests we did not make ──
for (const q of ['k=beaches', 'k=beaches&island=', 'k=beaches&island=lanai', 'k=beaches&island=constructor', 'k=beaches&island=maui&zz=1', 'k=beaches&island=maui&island=oahu', 'k=rain', 'k=rain&island=lanai', 'k=rain&island=maui&x=1', 'k=plan&x=1',
  'k=side&lats=40.7&lons=-74', 'k=side&lats=21.9,51.5&lons=-159.5,-0.1', 'k=side&lats=21.9,21.8&lons=-159.5', `k=side&lats=${Array(9).fill('21.9')}&lons=${Array(9).fill('-159.5')}`]) {
  const a = await call(q); ok(a.r.status === 400 && !asked.length, 'bad request answered: ' + q);
}

// ── 4. the key ──
const KEY = 'os-test-key/1+2';
const every = ['k=live&island=kauai', 'k=live&island=hawaii&lat=19.64&lon=-155.99', 'k=side&lats=22.2,21.9&lons=-159.5,-159.4', 'k=cards&island=maui', 'k=beaches&island=oahu', 'k=rain&island=kauai', 'k=plan', 'k=alerts', 'k=beaches&island=zz'];
const rpc = async () => { asked = []; mode = {}; const r = await mcp(new Request('http://x.test/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_beach_conditions', arguments: { beach: 'Hanalei Bay' } } }) })); return { r, t: await r.text() }; };
const log = console.log, logged = []; 
for (const key of ['', KEY, `  ${KEY}\n`]) {
  if (key) process.env.OPEN_METEO_KEY = key; else delete process.env.OPEN_METEO_KEY;
  for (const q of [...every, 'mcp']) for (const m of q === 'mcp' ? [{}] : [{}, { m: 'down', w: 'down' }]) {
    console.log = (...a) => logged.push(a.join(' '));
    let a; try { a = q === 'mcp' ? await rpc() : await call(q, m); } finally { console.log = log; }
    const feeds = asked.filter((u) => new URL(u).hostname.endsWith('open-meteo.com')), rest = asked.filter((u) => !feeds.includes(u));
    if (!['k=alerts', 'k=beaches&island=zz'].includes(q)) ok(feeds.length >= 1, `${q}: no feed asked`);
    ok(feeds.every((u) => key ? /^https:\/\/customer-(marine-)?api\.open-meteo\.com\//.test(u) && new URL(u).searchParams.getAll('apikey').join() === KEY : /^https:\/\/(marine-)?api\.open-meteo\.com\//.test(u) && !u.includes('apikey')), `${q}: ${key ? 'paid' : 'free'} hosts, asked ${feeds[0]}`);
    ok(!rest.some((u) => /apikey|os-test-key/.test(u)), `${q}: the key went to another service`);
    ok(!/apikey|os-test-key/.test(a.t + JSON.stringify([...a.r.headers])), `${q}: the key is in the answer`);
    if (/^k=(cards|beaches|rain|plan)/.test(q)) ok(a.r.headers.get('x-weather-plan') === (key ? 'paid' : 'free'), `${q}: says which feed it is on`);
  }
}
delete process.env.OPEN_METEO_KEY;
ok(!/apikey|os-test-key/.test(logged.join('\n')), 'the key is in a log line');

// ── 5. nothing a browser runs asks Open-Meteo ──
const files = execFileSync('git', ['ls-files', '*.html', '*.js', '*.mjs', '_headers'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter((f) => f && !/^(scripts|tests|tools|netlify\/functions)\//.test(f));
const direct = files.filter((f) => fs.existsSync(path.join(root, f)) && /(?:^|[^-\w])(?:customer-)?(?:marine-)?api\.open-meteo\.com/.test(read(f)));
ok(files.length > 1500 && !direct.length, `asks Open-Meteo from the browser: ${direct.slice(0, 5)}`);
for (const f of ['scripts/calm_now_live.inc.js', 'scripts/data/today_cond_script.js']) ok(!/open-meteo\.com/.test(read(f)), f);
console.log(`PASS: ${checks} checks`);
