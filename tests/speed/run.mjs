/* The app holds still while it starts, and asks each question once. Until December 27, 2026 the map moved down and back as the
 * header filled in: a layout shift of 0.20 on a phone, where Google calls 0.10 the limit for good. The first version of the early
 * requests asked a question twice when the server refused it.
 * Opens index.html on a phone 412px wide, with every outside request blocked. The page arrives in pieces over a second, and the
 * answers of /api/ are made up here and held back, the way a slow connection holds them back. On a fast one everything lands
 * before the first paint, nothing is seen to move, and every check here would pass whatever the page did.
 *
 *   node tests/speed/run.mjs            About 15 seconds.
 *   node tests/speed/run.mjs --print    Also prints what was measured at each start.
 *
 * 1. From its first frame to the settled screen the map stays where it is and keeps its size, within 2px: on Kauaʻi, on another
 *    island, at a tour link and inside a partner's frame at two widths. On the phone the four buttons that float on the map stay
 *    too.
 * 2. The layout shift of each start, as the browser counts it, is under 0.03.
 * 3. A start asks for live conditions, for surf alerts and for water advisories once each, and asks no address twice. That
 *    holds only while the script in <head> and the code it asks for (fetchLiveFeed, nwsFetch, waterFetch) name the same
 *    address, letter for letter.
 * 4. When the server refuses one of the three, it is still asked once, the app starts, and no error is thrown.
 * 5. A small picture of ours that does not come leaves its place empty, never the browser's broken picture, and shows when it
 *    loads after all. That is a beach card opened for the first time with no signal: the stored app has only the pictures that
 *    were on screen before.
 * 6. "New version available" comes up when a new version takes over an open page, and never on a first visit, where the worker
 *    that takes over is the first one. On a first visit that worker gets the list of the pictures on screen, once. The worker
 *    here is a stand in: it takes over when the test says so.
 * 7. The time beside LIVE is when the server took the reading, at the start and at a later refresh. The host hands out one it
 *    has kept for up to 70 minutes and says for how long (Age), and the app's limit of 90 minutes counts from the reading.
 *
 * On the day it was written it failed on the app of the day before (34 of 102 checks) and on eight ways of breaking this one:
 * the room held for the hint lines, for the filter row or for the pills row taken away, a button started 24px off, the address
 * of live conditions or of water advisories changed in <head> alone, a refused answer asked again, a tour link not marked. One
 * it lets through: the 7-DAY button taking its place inside the header, a move of a few pixels sideways that stays under the
 * limit.
 * Not here: the stored app itself (sw.js), and the fonts of the pages, which need DM Sans, and that is not in the repo.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const H = 36e5, DAY = 24 * H, wait = (ms) => new Promise((r) => setTimeout(r, ms));

// A day with a surf alert in force, so the alert line lands too. The same made up day the surf alert tests use.
const day = JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/cases.json'), 'utf8')).find((c) => c.name === 'dec23_advisory');
const NOW = Date.parse(day.now);
// A tour of Kauaʻi that is sold today, for the tour link.
const tour = Object.entries(JSON.parse(fs.readFileSync(path.join(root, 'scripts/data/tours_sold.json'), 'utf8')).tours).find(([, t]) => t.island === 'kauai')[0];

/** What /api/wx?k=live answers. The shores are those of Kauaʻi and of Oʻahu: the app reads the ones its island has. */
function feed(now) {
  const local = now - 10 * H, midnight = Math.floor(local / DAY) * DAY, iso = (t, n = 16) => new Date(t).toISOString().slice(0, n);
  const hours = Array.from({ length: 240 }, (_, i) => midnight + (i - 72) * H), days = Array.from({ length: 10 }, (_, i) => midnight + (i - 3) * DAY), sea = days.slice(3);
  const marine = (h) => ({ wave_height: h, wave_direction: 330, wave_period: 14, swell_wave_height: h, swell_wave_period: 14, swell_wave_direction: 330, wind_wave_height: 1, wind_wave_period: 4, wind_wave_direction: 70 });
  const daily = (h) => ({ time: sea.map((t) => iso(t, 10)), wave_height_max: sea.map((_, i) => h + i / 4), wave_direction_dominant: sea.map(() => 330), wave_period_max: sea.map(() => 14) });
  const shores = { 'North Shore': 2.6, 'South Shore': 0.6, 'East Side': 1.4, 'West Side': 1.9, Honolulu: 0.7, Windward: 1.3, Leeward: 1.1 };
  return {
    w: {
      current: { time: iso(Math.floor(local / 9e5) * 9e5), temperature_2m: 76, relative_humidity_2m: 70, precipitation: 0, cloud_cover: 30, wind_speed_10m: 12, wind_direction_10m: 60, uv_index: 5 },
      hourly: { time: hours.map((t) => iso(t)), precipitation: hours.map((_, i) => (i % 9 ? 0 : 0.4)), precipitation_probability: hours.map((_, i) => i % 60), temperature_2m: hours.map(() => 76), cloud_cover: hours.map(() => 30), wind_speed_10m: hours.map(() => 12), wind_direction_10m: hours.map(() => 60), uv_index: hours.map(() => 5), weather_code: hours.map(() => 1) },
      daily: { time: days.map((t) => iso(t, 10)), temperature_2m_max: days.map((_, i) => 78 + (i % 3)), temperature_2m_min: days.map(() => 69), precipitation_sum: days.map((_, i) => i % 4), precipitation_probability_max: days.map((_, i) => 10 * (i % 5)), wind_speed_10m_max: days.map((_, i) => 9 + (i % 4)),
        uv_index_max: days.map(() => 6), cloud_cover_mean: days.map(() => 35), weather_code: days.map(() => 1), sunrise: days.map((t) => iso(t + 7.25 * H)), sunset: days.map((t) => iso(t + 18.05 * H)) },
    },
    s: { current: { time: iso(local), ...marine(2.4) }, daily: daily(2.4) }, q: null,
    td: { predictions: Array.from({ length: 24 }, (_, i) => ({ t: iso(midnight + i * H).replace('T', ' '), v: (0.9 + 0.7 * Math.cos(i / 12.42 * 2 * Math.PI)).toFixed(3) })) },
    sm: Object.fromEntries(Object.entries(shores).map(([k, h]) => [k, marine(h)])), smd: Object.fromEntries(Object.entries(shores).map(([k, h]) => [k, daily(h)])),
  };
}
/** Every answer of /api/ at a start, by kind. side is the weather of each shore, one point for each. */
const ANSWER = {
  live: () => feed(NOW),
  alerts: () => ({ at: new Date(NOW).toISOString(), features: day.features }),
  water: (u) => ({ at: new Date(NOW).toISOString(), island: u.searchParams.get('island'), rivers: {}, adv: [], tests: {} }),
  side: (u) => u.searchParams.get('lats').split(',').map((_, i) => ({ current: { temperature_2m: 74 + i, wind_speed_10m: 8 + i, uv_index: 4 }, daily: { precipitation_probability_max: [10 * i] } })),
};
// How long each answer is held back when the connection is slow, in milliseconds. The page itself takes about a second.
const HELD = { live: 2400, water: 2700, alerts: 3000, side: 3300 }, SETTLE = 4300, PIECES = 24, GAP = 45;
// The most layout shift a start may have. The starts read 0.007 to 0.016 on the day this was written, and 0.17 to 0.39 before.
const LIMIT = 0.03;

const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), p = decodeURIComponent(u.pathname);
  // A partner's page: nothing but the frame, as wide as asked.
  if (p === '/frame') { r.writeHead(200, { 'content-type': TYPE['.html'] }); return r.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><iframe src="/?ref=w-preview&island=kauai" style="border:0;display:block;width:${Number(u.searchParams.get('w'))}px;height:700px"></iframe>`); }
  const f = path.join(root, p === '/' ? 'index.html' : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' });
  if (path.basename(f) !== 'index.html') return fs.createReadStream(f).pipe(r);
  // The app's page comes in pieces, so the browser paints the header and the empty map before the script at the end has run.
  const all = fs.readFileSync(f), size = Math.ceil(all.length / PIECES); let at = 0;
  const next = () => { if (r.destroyed) return; r.write(all.subarray(at, at + size)); at += size; if (at < all.length) setTimeout(next, GAP); else r.end(); }; next();
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

/** Runs in the page and in a frame, before anything else: the browser's own count of layout shift with what moved, and where the
 *  map and its buttons stand in every frame that is drawn. */
const watch = () => {
  const S = window.__speed = { shift: 0, moved: [], at: {} }, name = (n) => !n || n.nodeType !== 1 ? 'text' : n.tagName.toLowerCase() + (n.id ? '#' + n.id : typeof n.className === 'string' && n.className.trim() ? '.' + n.className.trim().split(/\s+/)[0] : '');
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (e.hadRecentInput) continue; S.shift += e.value;
    for (const s of e.sources || []) { const dy = Math.round(s.currentRect.y - s.previousRect.y), dx = Math.round(s.currentRect.x - s.previousRect.x);
      if ((dy || dx) && S.moved.length < 40) S.moved.push(`${name(s.node)} ${dy ? Math.abs(dy) + 'px ' + (dy > 0 ? 'down' : 'up') : Math.abs(dx) + 'px sideways'}`); } } }).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
  const tick = () => {
    for (const id of ['map', 'liveNow', 'layersBtn', 'cultureToggle', 'videoBtn']) {
      const el = document.getElementById(id), r = el && el.getBoundingClientRect(); if (!r || !r.width || !r.height) continue;
      const now = [Math.round(r.top * 10) / 10, Math.round(r.height * 10) / 10], seen = S.at[id] || (S.at[id] = []), last = seen[seen.length - 1];
      if (!last || last[0] !== now[0] || last[1] !== now[1]) seen.push(now);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

/** Runs in the page before anything else: a stand in for the browser's service workers. back: this phone was here before, so a
 *  worker is in charge from the start. window.__takeOver() lets a worker take over, as the first one does on a first visit and
 *  a new version does later, and says whether the page now offers a new version and how long each list was that it sent. */
const standIn = (back) => {
  const got = [], worker = { postMessage: (m) => got.push(m) }, sw = new EventTarget(), add = sw.addEventListener.bind(sw); let now = back ? worker : null;
  Object.defineProperties(sw, { controller: { get: () => now }, register: { value: async () => ({}) }, addEventListener: { value: (...a) => { add(...a); window.__waits = true; } } });
  Object.defineProperty(navigator, 'serviceWorker', { value: sw });
  window.__takeOver = () => { now = worker; sw.dispatchEvent(new Event('controllerchange')); return { offer: !!document.getElementById('swUpdateToast'), lists: got.filter((m) => m.type === 'CACHE_URLS').map((m) => m.payload.urlsToCache.length) }; };
};

/** One start of the app. slow: the answers are held back. refuse: the kind of request the server answers with an error. lost:
 *  the pictures that never come, by the start of their address. visit: 'first' or 'back', with the stand in for the workers.
 *  kept: for how many seconds the host has had the live reading, at the start and at the refresh after it. */
async function start({ name, url, frame = false, slow = true, refuse = '', lost = '', visit = '', kept = null }) {
  const ctx = await br.newContext({ serviceWorkers: visit ? 'allow' : 'block', viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true, timezoneId: 'Pacific/Honolulu' });
  const page = await ctx.newPage(), asked = [], errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  // A clock that is set hides from the page which files it loaded, and the list for the worker is made of those.
  if (visit) await page.addInitScript(standIn, visit === 'back'); else await page.clock.setFixedTime(new Date(NOW));
  await page.addInitScript(watch);
  await page.route('**/*', (r) => r.request().url().startsWith(host) && !(lost && r.request().url().startsWith(host + lost)) ? r.continue() : r.abort());
  await page.route(/\/api\//, async (r) => {
    const u = new URL(r.request().url()), kind = u.pathname === '/api/water' ? 'water' : u.searchParams.get('k') || u.pathname;
    asked.push({ kind, address: u.pathname + u.search });
    await wait(slow ? HELD[kind] || 300 : 40);
    if (kind === refuse || !ANSWER[kind]) return r.fulfill({ status: kind === refuse ? 502 : 404, contentType: 'application/json', body: '{"error":"made up"}' }).catch(() => {});
    const age = kept && kind === 'live' ? { age: String(kept[asked.filter((a) => a.kind === kind).length - 1]) } : {};
    return r.fulfill({ headers: { 'content-type': 'application/json', ...age }, body: JSON.stringify(ANSWER[kind](u)) }).catch(() => {});
  });
  await page.goto(host + url, { waitUntil: 'domcontentloaded' });
  let view = page; if (frame) for (let i = 0; i < 200 && !(view = page.frames().find((f) => f.url().includes('ref=w-preview'))); i++) await wait(25);
  if (!view) { await ctx.close(); return { name, frame, refuse, up: false, asked, errs: ['the frame never opened'], shift: 0, moved: [], at: {}, pins: 0 }; }
  const up = await view.waitForFunction(() => { const l = document.getElementById('loader'); return (!l || l.classList.contains('hide') || getComputedStyle(l).display === 'none') && document.querySelectorAll('.leaflet-marker-icon').length > 0; }, null, { timeout: 30000, polling: 100 }).then(() => true, () => false);
  await page.waitForTimeout(slow ? SETTLE : 1500);
  // The 7-DAY button shows only once a forecast has landed, so it stands for a live reading in the header.
  const seen = await view.evaluate(() => { const b = document.getElementById('hdrFcToggle'); return { ...window.__speed, pins: document.querySelectorAll('.leaflet-marker-icon').length, reading: !!b && b.getClientRects().length > 0 }; });
  const gone = !lost ? null : await view.evaluate(async (from) => {
    const none = [...document.images].filter((i) => i.src.startsWith(from) && i.complete && !i.naturalWidth), one = none[0];
    const res = { none: none.length, drawn: none.filter((i) => getComputedStyle(i).visibility !== 'hidden').length };
    if (one) { const came = new Promise((r) => { one.addEventListener('load', r, { once: true }); setTimeout(r, 3000); }); one.src = '/icons/logo-128.webp'; await came; res.back = one.naturalWidth > 0 && getComputedStyle(one).visibility === 'visible'; }
    return res;
  }, host + lost);
  // A worker takes over, and later another one.
  const took = !visit ? null : await page.waitForFunction(() => window.__waits, null, { timeout: 20000 }).then(() => page.evaluate(() => [window.__takeOver(), window.__takeOver()]), () => []);
  const once = [...asked];
  const old = !kept ? null : await view.evaluate(async () => { const s = () => Math.round((Date.now() - window._liveFetchedAt) / 1000), l = [s(), surfDataStale()]; await fetchLiveFeed(); return [...l, s(), surfDataStale()]; });
  await ctx.close();
  return { name, frame, refuse, visit, up, asked: once, errs, gone, took, kept, old, ...seen };
}

const STILL = [
  { name: 'Kauaʻi', url: '/?island=kauai' },
  { name: 'Kauaʻi, answers at once', url: '/?island=kauai', slow: false },
  { name: 'Oʻahu', url: '/?island=oahu' },
  { name: 'a tour link', url: `/?island=kauai&tour=${tour}` },
  { name: 'a partner frame 432px wide', url: '/frame?w=432', frame: true },
  { name: 'a partner frame 360px wide', url: '/frame?w=360', frame: true },
];
const REFUSED = ['live', 'alerts', 'water'].map((kind) => ({ name: `Kauaʻi, ${kind} refused`, url: '/?island=kauai', slow: false, refuse: kind }));
const LOST = [{ name: 'a beach card whose small pictures do not come', url: '/?island=kauai&beach=hanalei', slow: false, lost: '/icons/drawn/int-' }];
const VISITS = [{ name: 'a first visit', url: '/?island=kauai', slow: false, visit: 'first' }, { name: 'a later visit', url: '/?island=kauai', slow: false, visit: 'back' }];
const KEPT = [{ name: 'a reading the host has kept', url: '/?island=kauai', slow: false, kept: [1200, 5700] }];
// Three starts at a time: each has its own browser context, and no check here reads a clock.
const all = [...STILL, ...REFUSED, ...LOST, ...VISITS, ...KEPT], out = [];
for (let i = 0; i < all.length; i += 3) out.push(...await Promise.all(all.slice(i, i + 3).map(start)));
await br.close(); srv.close();

const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); };
const BUTTONS = { liveNow: 'the list button', layersBtn: 'the Layers button', cultureToggle: 'the Culture button', videoBtn: 'the videos button' };
// A header that lands within a pixel or two of the room held for it is still. The moves this test is for were 39px and more.
const NEAR = 2, span = (l, i) => l.length ? Math.max(...l.map((v) => v[i])) - Math.min(...l.map((v) => v[i])) : 0, way = (l, i) => l.map((v) => Math.round(v[i])).filter((v, k, a) => v !== a[k - 1]).join(', then ');
for (const s of out) {
  const one = s.asked.filter((a) => ['live', 'alerts', 'water'].includes(a.kind)), times = (k) => one.filter((a) => a.kind === k).length, twice = s.asked.map((a) => a.address).filter((a, i, l) => l.indexOf(a) !== i);
  ok(s.up && s.pins > 0, `${s.name}: the app did not start (${s.pins} pins)`);
  ok(s.errs.length === 0, `${s.name}: page error: ${s.errs.join(' | ').slice(0, 300)}`);
  // 3 and 4. Once each, refused or not.
  for (const k of ['live', 'alerts', 'water']) ok(times(k) === 1, `${s.name}: ${k} was asked ${times(k)} times, not once${times(k) ? ': ' + one.filter((a) => a.kind === k).map((a) => a.address).join(' and ') : ''}. The script in <head> and the code it asks for must name the same address`);
  ok(twice.length === 0, `${s.name}: asked twice: ${[...new Set(twice)].join(', ')}`);
  // 5. No broken picture, and one that comes later is seen.
  if (s.gone) {
    ok(s.gone.none > 0, `${s.name}: the card asked for none of them, so this was not checked`);
    ok(s.gone.drawn === 0, `${s.name}: ${s.gone.drawn} of ${s.gone.none} stand there as the browser's broken picture (NO BROKEN PICTURES in <head>)`);
    ok(s.gone.back, `${s.name}: one that loaded later stayed hidden`);
    continue;
  }
  // 6. A new version is offered when there is one.
  if (s.visit) {
    const [one = {}, two = {}] = s.took, first = s.visit === 'first';
    ok(s.took.length === 2, `${s.name}: the app never waited for a worker, so this was not checked`);
    ok(one.offer === !first, first ? `${s.name}: "New version available" came up when the first worker took over (firstVisit, where index.html registers sw.js)` : `${s.name}: a new version took over and the app did not say so`);
    if (first) ok(two.offer, `${s.name}: a new version took over while the page was still open and the app did not say so`);
    ok(String(two.lists && two.lists.map((n) => n > 0)) === (first ? 'true' : ''), `${s.name}: the worker was sent ${two.lists ? two.lists.length : 'no'} lists of pictures (${two.lists}), not ${first ? 'one' : 'none'}`);
    continue;
  }
  // 7. As old as the host says, and past 90 minutes no longer live.
  if (s.kept) {
    ok(String(s.old) === String([s.kept[0], false, s.kept[1], true]), `${s.name}: kept for ${s.kept.join(' and ')} seconds, and the app takes it for ${s.old[0]} and ${s.old[2]} seconds old (too old to call live: ${s.old[1]} and ${s.old[3]}, not false and true). See the Age header in the script in <head> and in fetchLiveFeed`);
    continue;
  }
  // A refused answer may move the map: "Surf advisories could not be checked" is a line of its own above it.
  if (s.refuse) continue;
  // 1 and 2. Nothing moves.
  const map = s.at.map || [], why = s.moved.length ? ` The browser saw: ${[...new Set(s.moved)].slice(0, 6).join(', ')}.` : '';
  ok(map.length > 0, `${s.name}: the map was never drawn`);
  ok(span(map, 0) <= NEAR, `${s.name}: the map moved ${Math.round(span(map, 0))}px while the app started (${way(map, 0)} from the top).${why}`);
  ok(span(map, 1) <= NEAR, `${s.name}: the map changed its height by ${Math.round(span(map, 1))}px while the app started (${way(map, 1)}).${why}`);
  if (!s.frame) {
    for (const [id, what] of Object.entries(BUTTONS)) ok(span(s.at[id] || [], 0) <= NEAR, `${s.name}: ${what} moved ${Math.round(span(s.at[id] || [], 0))}px (${way(s.at[id] || [], 0)} from the top). Where it stands before the app starts is in the CSS: .live-now-chip and the three under it`);
    ok((s.at.liveNow || []).length > 0, `${s.name}: the list button was never drawn, so its place was not checked`);
    ok(s.reading, `${s.name}: no live reading reached the header, so the room held for it was not checked`);
  }
  ok(s.shift < LIMIT, `${s.name}: layout shift ${s.shift.toFixed(4)}, and the limit here is ${LIMIT}.${why}`);
}
if (process.argv.includes('--print')) for (const s of out) console.log(`${s.name}: shift ${s.shift.toFixed(4)}, map ${way(s.at.map || [], 0) || 'never drawn'} from the top and ${way(s.at.map || [], 1)} high, buttons ${Object.keys(BUTTONS).map((id) => way(s.at[id] || [], 0) || 'none').join(' | ')}, asked ${s.asked.map((a) => a.kind).join(' ')}${s.moved.length ? ', the browser saw: ' + [...new Set(s.moved)].slice(0, 8).join(', ') : ''}`);
if (fails.length) { console.log(fails.join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks, ${out.length} starts of the app`);
