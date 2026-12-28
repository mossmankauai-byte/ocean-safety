/* Flood alerts in the app. A flash flood is the danger on the trails and in the valleys of the islands, and until December 27, 2026 no card
 * of ours named one. Opens every trail, activity and beach of the four islands, the Outlook, the day plan with its Swap lists and the
 * messages to share on the six made up days of flood.json, with every outside request blocked and the clock pinned.
 *
 *   node tests/nws/flood.mjs        Under a minute.
 *
 * 1. The rule by itself: index.html carries scripts/nws_flood.inc.js word for word, the stronger alert wins, then the one that ends last. A
 *    test, a cancellation and any other flood message count for nothing, an alert without an end counts for a day after our last answer.
 *    Whether a place lies in an area is worked out here in another way, by the angles to its corners and the great circle distance.
 * 2. Which card names which alert, read a second time from the bulletin: every notice word for word, and none on a card it does not speak of.
 *    A place that is one of our beaches says what the beach says. No beach in the area is green, a kids pick or called calm, and one by a
 *    stream reads brown water. A watch changes no call.
 * 3. A card the alert does not speak of is letter for letter what it is on the same day without it.
 * 4. The Outlook, "Best trails now", the bar under the header, the word on the map, the message of a side and the day plan of three days, held
 *    to tables written by hand from the map.
 * 5. When the alerts could not be checked, the card of a place by a stream says so, and no trail by a stream is offered.
 * 6. Whatever is open when an alert comes changes by itself, and is back as it was when the alert is called off.
 * 7. The two older copies of the app, steward.html and p/demo.html.
 * 8. The last line of the lobby screen names a Flash Flood Warning and nothing below one, beside a storm alert too.
 * What a tour says under a flood alert is in tests/tours, the words in Japanese and Hindi in tests/lang, the beach pages in today.mjs.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), text = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const days = JSON.parse(text('tests/nws/flood.json')), ISLANDS = ['kauai', 'maui', 'oahu', 'hawaii'], H = 36e5;
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; };

// Written by hand, so a change to the words of the rule is a change here too.
const CALL = { 'Flash Flood Warning': 'Keep away from streams', 'Flood Warning': 'Keep away from streams and low ground', 'Flood Advisory': 'Keep out of streams', 'Flood Watch': 'Be ready for streams to rise', 'Flash Flood Watch': 'Be ready for streams to rise' };
const RANK = { 'Flash Flood Warning': 3, 'Flood Warning': 2, 'Flood Advisory': 1, 'Flood Watch': -1, 'Flash Flood Watch': -1 };
const NEAR = { trail: 'This trail is in the area it covers, or close to it.', place: 'This place is in the area it covers, or close to it.', beach: 'This beach is in the area it covers, or close to it.' };
const WET = { trail: 'A stream crosses this trail or runs by it.', place: 'A stream or a river runs by this place.', beach: 'A stream reaches the sea here and can carry mud, debris and bacteria into the water.' };
const FFW = 'Flash Flood Warning', FW = 'Flood Warning', FA = 'Flood Advisory', WATCH = 'Flood Watch', PART = 'It covers part of this island.', LINK = 'The latest from the Weather Service: weather.gov/hfo';
// What each side of an island has to say on each day, by its key in the app. + means it starts within 24 hours. A side that is not named says
// nothing. Read by hand: the area over Hanalei and Hāʻena reaches Kōkeʻe on the west side, the one over Mānoa the ridge behind Kailua.
const every = (isl, ev) => Object.fromEntries({ kauai: 'all north east south west', maui: 'all west south north east', oahu: 'all north windward south leeward', hawaii: 'all kona kohala hilo kau' }[isl].split(' ').map((k) => [k, ev]));
const SIDE = [
  { kauai: { all: FFW, north: FFW, east: FA, west: FFW } },
  Object.fromEntries(ISLANDS.map((i) => [i, every(i, '+' + WATCH)])),
  { maui: { all: FFW, east: FFW }, oahu: { all: FA, windward: FA, south: FA }, hawaii: { all: FW, hilo: FW } },
  { kauai: { all: FFW, north: FFW, west: FFW }, maui: { ...every('maui', WATCH), all: FFW, east: FFW }, oahu: every('oahu', WATCH), hawaii: every('hawaii', '+' + WATCH) },
  {},
  { kauai: every('kauai', FW) },
];
// The same for the day plan, today and the two days after it. A plan is for the hours until 7 PM. A storm alert leaves no plan (null).
const PLAN = [
  { kauai: [{ north: FFW, east: FA, west: FFW }] },
  Object.fromEntries(ISLANDS.map((i) => [i, [{}, every(i, WATCH), every(i, WATCH)]])),
  { maui: [{ east: FFW }], oahu: [{ windward: FA, south: FA }], hawaii: [{ hilo: FW }, { hilo: FW }] },
  { kauai: null, maui: [{ ...every('maui', WATCH), east: FFW }, every('maui', WATCH)], oahu: [every('oahu', WATCH), every('oahu', WATCH)], hawaii: [{}, null, null] },
  {},
  { kauai: [every('kauai', FW)] },
];
// The word on the map: a flood warning before high surf, a flood advisory after it, a storm alert before both. '' is what the app says without one.
const CHIP = [{ kauai: FFW }, {}, { maui: FFW, oahu: FA, hawaii: FW }, { maui: FFW }, {}, { kauai: FW }];
ok(SIDE.length === days.length && PLAN.length === days.length && CHIP.length === days.length, `flood.json has ${days.length} days, the tables here ${SIDE.length}`);

// 1. The rule by itself.
const M = vm.createContext({ Date: class extends Date { static now() { return M.T; } } });
const rule = text('scripts/nws_flood.inc.js'); vm.runInContext(text('scripts/nws_surf.inc.js') + rule, M);
const app = text('index.html'), carried = /\/\* NWS FLOOD MATCH start[^\n]*\n([\s\S]*?)\n[ \t]*\/\* NWS FLOOD MATCH end/.exec(app);
const same = (s) => s.split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
ok(carried && same(carried[1]) === same(rule), 'index.html does not carry scripts/nws_flood.inc.js word for word between its NWS FLOOD MATCH marks');
for (const ev in CALL) { const w = M.NWS_FLOOD[ev], all = w && [w.call, w.why, w.act].join(' '); ok(w && w.call === CALL[ev] && w.rank === RANK[ev] && w.why && w.act && !/[\u2012-\u2014]|\bsafe/i.test(all), `${ev}: ${JSON.stringify(w)}`); }
ok(Object.keys(M.NWS_FLOOD).sort().join() === Object.keys(CALL).sort().join(), `the rule reads ${Object.keys(M.NWS_FLOOD)}`);

// The codes of each island, as in big.mjs. The older numbers of Kauaʻi and Hawaiʻi Island are still sent now and then.
const z = (...l) => l.map((n) => 'HIZ' + String(n).padStart(3, '0'));
const CODES = {
  kauai: z(2, 3, 4, 29, 30, 31).concat('HIC007'), oahu: z(5, 6, 7, 8, 9, 10, 11, 32, 33, 34, 35, 36).concat('HIC003'),
  maui: z(17, 18, 19, 20, 21, 22, 45, 46, 47, 48, 49, 50).concat('HIC009'), hawaii: z(23, 24, 25, 26, 27, 28, 51, 52, 53, 54).concat('HIC001'),
};
/** The flood alerts of a day, read a second time from the bulletin: where, from when to when, and the land they cover. */
const alertsOf = (c) => c.features.filter(({ properties: p }) => RANK[p.event] && p.status === 'Actual' && p.messageType !== 'Cancel').map(({ properties: p, geometry: g }) => ({
  ev: p.event, rank: RANK[p.event], isl: ISLANDS.filter((i) => p.geocode.UGC.some((u) => CODES[i].includes(u))), from: Date.parse(p.onset), to: p.ends ? Date.parse(p.ends) : Date.parse(c.now) + 24 * H, end: !!p.ends, area: g ? g.coordinates[0] : null }));
// Kilometers from a point to the edge of an area, below 0 from inside. The corners add up to a full turn only when seen from inside, and every
// edge is walked in 200 steps on the globe. The app draws the land flat around the place instead.
const R = Math.PI / 180, SLACK = 0.1; let near = 0;
const globe = (a, b) => 12742 * Math.asin(Math.sqrt(Math.sin((b[1] - a[1]) * R / 2) ** 2 + Math.cos(a[1] * R) * Math.cos(b[1] * R) * Math.sin((b[0] - a[0]) * R / 2) ** 2));
const known = new Map();
function edge(ring, p) {
  const key = ring.join() + '|' + p.join(); if (known.has(key)) return known.get(key);
  let turn = 0, km = Infinity;
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i], b = ring[i + 1], k = Math.cos(p[1] * R), d = Math.atan2(b[1] - p[1], (b[0] - p[0]) * k) - Math.atan2(a[1] - p[1], (a[0] - p[0]) * k); turn += d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
    for (let s = 0; s <= 200; s++) km = Math.min(km, globe(p, [a[0] + (b[0] - a[0]) * s / 200, a[1] + (b[1] - a[1]) * s / 200]));
  }
  km = Math.abs(turn) > Math.PI ? -km : km; known.set(key, km); return km;
}
/** How far a place goes, in kilometers: 3, a trail as far as it is long, half of it when it comes back the same way or in a loop, never over 12. */
const reach = (x) => x.km ?? Math.min(12, Math.max(3, (x.length_mi || 0) * 1.609 / (x.shape === 'one way' ? 1 : 2)));
/** The alert that speaks of place x from t0 to t1: null for none, undefined when the edge is too close to tell the two ways apart. */
function due(list, isl, x, t0, t1 = t0) {
  let hit = null;
  for (const a of list) {
    if (!a.isl.includes(isl) || t1 < a.from || t0 >= a.to || (a.rank < 0 && !x.stream)) continue;
    if (a.area) { const d = edge(a.area, [x.lon, x.lat]) - reach(x); if (Math.abs(d) < SLACK) { near++; return undefined; } if (d > 0) continue; }
    if (!hit || a.rank > hit.rank || (a.rank === hit.rank && a.to > hit.to)) hit = a;
  }
  return hit;
}
const T0 = Date.parse(days[0].now); M.T = T0;
const one = (ev, more = {}, geometry = null) => ({ geometry, properties: { event: ev, status: 'Actual', messageType: 'Alert', onset: '2027-01-12T09:00:00-10:00', effective: '2027-01-12T08:00:00-10:00', ends: '2027-01-12T14:00:00-10:00', expires: '2027-01-12T10:30:00-10:00', geocode: { UGC: ['HIC007'] }, ...more } });
const found = (features, t = T0, p = { isl: 'kauai', lat: 22.2, lon: -159.5, km: 3, wet: true }) => { const a = M.nwsFlood(M.nwsFloods({ features }), p, t); return a ? a.ev + (a.end ? '' : ' without an end') : ''; };
for (const a in RANK) {
  ok(found([one(a)]) === a && found([one(a, { messageType: 'Update' })]) === a, `${a} does not count`);
  for (const more of [{ status: 'Test' }, { status: 'Exercise' }, { messageType: 'Cancel' }]) ok(found([one(a, more)]) === '', `${a} counts with ${JSON.stringify(more)}`);
  ok(found([one(a)], T0 - 1.5 * H) === '' && found([one(a)], T0 + 3.9 * H) === a && found([one(a)], T0 + 4 * H) === '', `${a} does not go by its hours`);
  ok(found([one(a, { onset: null })], T0 - 1.5 * H) === a, `${a} without an onset does not start when it was sent`);
  ok(found([one(a, { ends: null })], T0 + 23.9 * H) === a + ' without an end' && found([one(a, { ends: null })], T0 + 24 * H) === '', `${a} without an end does not count for a day after our last answer`);
  ok((found([one(a)], T0, { isl: 'kauai', lat: 22.2, lon: -159.5, km: 3, wet: false }) === a) === (RANK[a] > 0), `${a}: a watch is for places by a stream alone`);
  for (const isl of ISLANDS) for (const code of Object.values(CODES).flat()) ok((found([one(a, { geocode: { UGC: [code] } })], T0, { isl, lat: 21, lon: -157, km: 3, wet: true }) === a) === CODES[isl].includes(code), `${a} with the code ${code} ${CODES[isl].includes(code) ? 'does not count' : 'counts'} for ${isl}`);
  for (const b in RANK) if (RANK[a] > RANK[b]) for (const l of [[a, b], [b, a]]) ok(found(l.map((e) => one(e))) === a, `${b} is named before ${a}`);
  for (const l of [0, 1]) { const two = [one(a), one(a, { ends: '2027-01-12T16:00:00-10:00' })]; if (l) two.reverse(); ok(M.nwsFlood(M.nwsFloods({ features: two }), { isl: 'kauai', km: 3, wet: true }, T0).to === T0 + 6 * H, `of two of the kind ${a} the one that ends first is named`); }
}
for (const ev of ['Coastal Flood Statement', 'Coastal Flood Advisory', 'Flood Statement', 'Flash Flood Statement', 'High Surf Warning', 'Tsunami Warning', 'constructor']) ok(found([one(ev)]) === '', `${ev} counts`);
for (const bad of [{ features: [{}] }, {}, null]) ok(M.nwsFloods(bad) === null, `an answer that cannot be read is taken for no alert: ${JSON.stringify(bad)}`);
{ const sq = (x, y) => [[x, y], [x + .1, y], [x + .1, y + .1], [x, y + .1], [x, y]], here = { isl: 'kauai', lat: 22.05, lon: -159.45, km: 0 }, at = (g, p = here) => found([one(FFW, {}, g)], T0, p) === FFW;
  ok(at({ type: 'Polygon', coordinates: [sq(-159.5, 22)] }) && !at({ type: 'Polygon', coordinates: [sq(-159.3, 22)] }), 'an area does not go by its edge');
  ok(at({ type: 'MultiPolygon', coordinates: [[sq(-159.3, 22)], [sq(-159.5, 22)]] }), 'the second part of an area is passed over');
  for (const g of [null, { type: 'Polygon', coordinates: [[[1, 2]]] }, { type: 'Polygon', coordinates: [[[null, 22], [-159, 22], [-159, 23], [null, 22]]] }, { type: 'Point', coordinates: [1, 2] }, { type: 'MultiPolygon', coordinates: [[sq(-159.3, 22)], [[[1]]]] }]) ok(at(g), `an area that cannot be read takes the alert off the island: ${JSON.stringify(g)}`);
  M.T = T0; ok(JSON.stringify(M.nwsKept([...M.nwsFloods({ features: [one(FFW), one(FA, { ends: '2027-01-12T09:30:00-10:00' })] }), null, { ev: 'x' }, { ev: FFW, to: T0 + 1 }]).map((a) => a.ev)) === `["${FFW}"]`, 'the list kept on the phone holds one that has ended or cannot be read'); }
// Points all over the islands, each with a reach of 0 to 12 km. The numbers come from a fixed row, so every run has the same ones.
let seed = 20270112; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, BOX = { kauai: [21.85, 22.25, -159.8, -159.28], maui: [20.55, 21.05, -156.72, -155.95], oahu: [21.24, 21.73, -158.3, -157.63], hawaii: [18.9, 20.28, -156.08, -154.78] };
const hits = { in: 0, out: 0 };
for (const c of days) { M.T = Date.parse(c.now); const mine = alertsOf(c).filter((a) => a.area), its = M.nwsFloods(c).filter((a) => a.area.length);
  for (const isl of ISLANDS) for (let i = 0; i < 250 && mine.length; i++) {
    const [a, b, l, r] = BOX[isl], x = { lat: a + rnd() * (b - a), lon: l + rnd() * (r - l), km: rnd() * 12, stream: i % 2 }, w = due(mine, isl, x, M.T), g = M.nwsFlood(its, { isl, lat: x.lat, lon: x.lon, km: x.km, wet: !!x.stream }, M.T);
    if (w === undefined) continue; hits[w ? 'in' : 'out']++; ok((g ? g.ev : '') === (w ? w.ev : ''), `${c.name}, ${isl} ${x.lat.toFixed(4)}, ${x.lon.toFixed(4)} within ${x.km.toFixed(1)} km: the app has "${g ? g.ev : ''}", the map "${w ? w.ev : ''}"`);
  } }
ok(hits.in > 100 && hits.out > 1000, `too few points to prove much: ${JSON.stringify(hits)}`);
// What the server sends on is read as the full answer is.
const { trimAlerts } = await import(pathToFileURL(path.join(root, 'netlify/functions/wx.mjs')).href);
for (const c of days) { M.T = Date.parse(c.now); ok(JSON.stringify(M.nwsFloods(trimAlerts({ features: c.features }, c.now))) === JSON.stringify(M.nwsFloods(c)), `${c.name}: the app reads other floods from what the server sends`); }
console.log(`rule             ${checks} checks`);

// The pages.
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

async function open(isl, c, file = '', qs = '') {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'Pacific/Honolulu' }), page = await ctx.newPage(); page.errs = []; page.day = c;
  page.on('pageerror', (e) => page.errs.push(e.message)); await page.clock.setFixedTime(new Date(c.now));
  await page.route('**/*', (r) => r.request().url().startsWith(host) ? r.continue() : r.abort());
  await page.route(/\/api\/wx\?k=alerts/, (r) => page.day.features ? r.fulfill({ contentType: 'application/json', body: JSON.stringify(trimAlerts({ features: page.day.features }, page.day.now)) }) : r.fulfill({ status: 502, body: '{}' }));
  await page.addInitScript((i) => { try { localStorage.setItem('os_island', i); } catch (e) {} }, isl);
  await page.goto(`${host}/${file}?island=${isl}${qs}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof getCond === 'function' && typeof B !== 'undefined' && B.length > 0 && typeof scored === 'object' && Object.keys(scored).length > 0, null, { timeout: 30000, polling: 100 });
  await page.evaluate(weather); return page;
}
// A flat, sunny week, which is the dangerous case: a stream rises from rain that fell up the valley.
const weather = async () => {
  const load = async () => {
    LIVE = { wind: 6, wd: 70, cloud: 30, uv: 7, rain: 0, rain72: 0, surf: 0.8, surf_unknown: false, swell_dir: 320, period: 12, tide: 1.2, tt: 'rising', tide_live: true, temp: 78, live: true, wx_live: true }; window._liveFetchedAt = new Date();
    FORECAST = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ date: new Date(Date.now() - 36e6 + i * 864e5).toISOString().slice(0, 10), label: i ? 'D' + i : 'Today', dayName: 'D' + i, shortDate: '', tempMax: 80, tempMin: 70, es: 0.8, surf_unknown: false, swell_dir: 320, period: 12, wind: 6, cloud: 30, precip: 0, precip_chance: 0, uv: 7, brown: false, tide: 1.2, tt: 'rising' }));
  };
  if (typeof fetchLiveFeed === 'function') fetchLiveFeed = load; else fetchLive = async () => { await Promise.all([load(), nwsFetch()]); };
  while (NWS.busy) await NWS.busy; await fetchLive(); await rescore(); if (typeof updateFreshnessIndicator === 'function') updateFreshnessIndicator();
};
// Another day on the same page: the clock moves, the last answer is forgotten, and weather and alerts are asked for again.
async function day(page, c) {
  page.day = c; await page.clock.setFixedTime(new Date(c.now));
  await page.evaluate(async () => { while (NWS.busy) await NWS.busy; clearTimeout(NWS.retry); NWS.list = null; NWS.floods = []; NWS.at = 0; NWS.failed = false; localStorage.removeItem(NWS_KEY); await fetchLive(); await rescore(); if (typeof updateFreshnessIndicator === 'function') updateFreshnessIndicator(); });
}
async function pool(jobs, n = 4) { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); }

/** Runs in the page: everything it shows of its island on one day. It keeps each card word for word under `keep`, and says which cards differ from
 *  those kept under `than`. */
const read = ({ keep, than }) => {
  const sc = document.querySelector('#sc'), T = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim(), txt = (e) => T(e && e.textContent), name = /^(?:Flash )?Flood (?:Warning|Advisory|Watch)$/, has = (n) => { try { return eval(`typeof ${n}`) !== 'undefined'; } catch (e) { return false; } };
  const plain = (h) => T(h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'));
  const notes = () => [...sc.querySelectorAll('.nws-note')].map((e) => ({ flood: name.test(txt(e.querySelector('b'))), red: getComputedStyle(e).backgroundColor === 'rgb(254, 226, 226)', t: plain(e.innerHTML) }));
  const kept = (window.__kept = window.__kept || {}), now = (kept[keep] = {}), was = kept[than], differ = {};
  const put = (k, t) => { t = T(t); now[k] = t; if (was && was[k] !== t) { let i = 0; const o = was[k] || ''; while (i < t.length && t[i] === o[i]) i++; differ[k] = `"${t.slice(Math.max(0, i - 60), i + 90)}", without the alert "${o.slice(Math.max(0, i - 60), i + 90)}"`; } };
  const what = (x) => ({ id: x.id, r: x.r, lat: x.at ? x.at[0] : x.lat, lon: x.at ? x.at[1] : x.lon, stream: !!x.stream, length_mi: x.length_mi, shape: x.shape, far: _floodP(x).km, beach: x.beach_id || '', roof: (x.tags || []).some((k) => k === 'rain_ok' || k === 'indoor') }), cards = [];
  for (const [kind, list, fn] of [['trail', HIKES, 'openHikeSheet'], ['place', ACTS, 'openActSheet']]) for (const x of list) { window[fn](x.id); cards.push({ kind, ...what(x), notes: notes() }); put(`${kind} ${x.id}`, sc.innerHTML); }
  const good = has('OS_PIN_COL') ? OS_PIN_COL.good.toLowerCase() : '#16a34a';
  for (const b of B) {
    openSheet(b.id); const s = scored[b.id] || {}, v = sc.querySelector('.bc-verdict'), pin = ((mkrs[b.id] && mkrs[b.id].options.icon.options.html) || '').toLowerCase(), saved = savedVerdict({ kind: 'beach', id: b.id, item: b }) || {}, own = window._shBeach && _shBeach.id === b.id ? _shBeach : {};
    const parts = [...sc.querySelectorAll('.bc-verdict,.bc-tiles,.pc-chips,.best-time,.wx-bar,.hero')].map(txt).join(' '), qa = b.warning_only || !has('_QA_ANS') ? '' : plain((_QA_ANS || []).join(' '));
    const x = { kind: 'beach', ...what(b), hazard: !!b.warning_only, closed: !!b.park_closed, swims: (b.intents || []).some((i) => i === 'swim' || i === 'snorkel'), notes: notes(), surf: !!nwsFor(b), status: s.status, kid: !!s.kid, pin: !b.warning_only && pin.includes(good), call: txt(v), red: !!v && v.classList.contains('red'), green: !!v && v.classList.contains('green'), flags: (own.flags || []).join(', '), saved: `${saved.status} ${saved.reason || ''}`, qa, parts,
      message: has('shBeachMessage') ? T(shBeachMessage(b.id)) : '' };
    cards.push(x); put('beach ' + b.id, sc.innerHTML);
  }
  const bar = document.querySelector('#nws-bar'), out = { cards, sides: [], plans: [], bar: bar.hidden ? '' : plain(bar.innerHTML), red: getComputedStyle(bar).backgroundColor === 'rgb(254, 226, 226)', chip: txt(document.querySelector('#liveNowVal')), halt: !!nwsHalt() };
  out.lost = HIKES.filter((h) => OUTLOOK_REGIONS.filter((g) => g.r && _sideTrails(g.r).includes(h)).length !== 1).map((h) => h.id);
  for (const g of OUTLOOK_REGIONS) {
    window._outlookRegion = g.key; openOutlookSheet('surf');
    out.sides.push({ key: g.key || 'all', r: g.r || '', notes: notes(), status: g.r ? regionStatus(g.r) : '', trails: bestTrailsForRegion(g.r).map((h) => (h.h || h).id), message: has('shOutlookMessage') ? T(shOutlookMessage(g)) : '' }); put('outlook ' + g.key, sc.innerHTML);
  }
  // The day plan, and what every Swap list of it offers. Food and drink stops stay: a restaurant says itself when it closes.
  if (typeof buildPlanDay === 'function') {
    const stop = (kind, x) => ({ kind, ...what(x) }), LIST = { beach: B, act: ACTS, hike: HIKES, walk: typeof WALKS === 'undefined' ? [] : WALKS, bike: typeof PLAN_BIKE === 'undefined' ? [] : PLAN_BIKE };
    openPlanSheet();
    for (const g of OUTLOOK_REGIONS.filter((x) => x.r)) for (const d of [0, 1, 2]) {
      _planArea = g.r; _planDay = d; _planTours = false; if (typeof planRebuild === 'function') planRebuild(); else { _planSlots = buildPlanDay(); renderPlanDay(); }
      const why = sc.querySelector('.plan-why'), p = { key: g.key, d, why: plain((why || { innerHTML: '' }).innerHTML), good: !!sc.querySelector('.plan-why.good'), stops: _planSlots.filter((s) => LIST[s.kind] && s.ref).map((s) => stop(s.kind, s.ref)), swap: [] }; out.plans.push(p); put(`plan ${g.key} ${d}`, sc.textContent);
      if (has('planApply')) _planSlots.forEach((s, i) => { if (!LIST[s.kind]) return; planSwap(i); for (const e of document.querySelectorAll('.plan-opt')) { const m = /planApply\(\d+,'(\w+)','([^']+)'\)/.exec(e.getAttribute('onclick') || ''), x = m && LIST[m[1]] && LIST[m[1]].find((y) => y.id === m[2]); if (x) p.swap.push(stop(m[1], x)); } renderPlanDay(); });
    }
    _planDay = 0;
  }
  closeSheet(); out.differ = differ; return out;
};

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const when = (t) => { const d = new Date(t - 10 * H), h = d.getUTCHours(), m = d.getUTCMinutes(); return `${DAY[d.getUTCDay()]} ${MONTH[d.getUTCMonth()]} ${d.getUTCDate()}, ${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };
const time = (a, now) => a.from <= now ? `A National Weather Service ${a.ev} is in effect${a.end ? ' until ' + when(a.to) : ''}.` : `A National Weather Service ${a.ev} starts ${when(a.from)}.`;
const notice = (a, now, kind, x) => [`${a.ev} ${CALL[a.ev]}.`, time(a, now), a.area && NEAR[kind], x.stream && WET[kind], M.NWS_FLOOD[a.ev].why, !(kind === 'beach' && a.rank < 0) && M.NWS_FLOOD[a.ev].act, LINK].filter(Boolean).join(' ');
const FLOOD = /(?:Flash )?Flood (?:Warning|Advisory|Watch)/, PRAISE = /calm conditions|conditions are calm|calmer today|look good|good now|marginal for|comfortable|family friendly|enjoy the water/i;
const seen = { mud: 0, long: 0, due: 0, ahead: 0, none: 0, same: 0, beach: 0, stream: 0, watch: 0, side: 0, stop: 0, out: 0, walk: 0, trail: 0, gone: 0 };

/** Holds what a page shows on day i of an island to the bulletin. g: as read, q: the same day without the flood alerts. old: an older copy. */
function judge(i, isl, g, q, old = '') {
  const c = days[i], now = Date.parse(c.now), list = alertsOf(c), at = (s) => `${old ? old + ', ' : ''}${c.name}, ${isl}, ${s}`, side = SIDE[i][isl] || {}, any = list.some((a) => a.isl.includes(isl));
  const byId = Object.fromEntries(g.cards.filter((x) => x.kind === 'beach').map((x) => [x.id, x])), before = Object.fromEntries(q.cards.map((x) => [x.kind + x.id, x]));
  for (const x of g.cards) {
    // A place that is one of our beaches has what the beach has.
    const b = x.beach && byId[x.beach], own = b || x, kind = b ? 'beach' : x.kind, a = due(list, isl, own, now), n = a === null ? due(list, isl, own, now, now + 24 * H) : a, name = `${x.kind} ${x.id}`;
    ok(Math.abs(x.far - reach(x)) < .001, at(`${name}: the app looks ${x.far.toFixed(1)} km around it, a trail of its length goes ${reach(x).toFixed(1)}`)); if (x.far > 3) seen.long++;
    if (a === undefined || n === undefined) continue;
    const mine = x.notes.filter((e) => e.flood), order = x.notes.map((e) => (e.flood ? 'flood' : 'sea')).join();
    if (!n) { seen.none++; ok(!mine.length, at(`${name}: names an alert that does not speak of it: "${mine[0] && mine[0].t.slice(0, 160)}"`)); }
    else {
      seen[a ? 'due' : 'ahead']++; const want = notice(n, now, kind, own);
      ok(mine.length === 1 && mine[0].t === want, at(`${name}: ${mine.length} notices, "${mine[0] ? mine[0].t : ''}", it should say "${want}"`));
      ok(mine[0] && mine[0].red === n.rank > 1, at(`${name}: the notice of a ${n.ev} has the wrong color`));
      // A flood warning comes before high surf, an advisory or a watch after it, and nothing before a storm alert. A beach card is about its water first.
      if (x.notes.length > 1 && !old) ok(order === (x.kind !== 'beach' && a && a.rank > 1 && !c.big?.[isl] ? 'flood,sea' : 'sea,flood'), at(`${name}: the notices stand as ${order}`));
    }
    if (x.kind !== 'beach') continue;
    const was = before['beach' + x.id], on = a && a.rank > 0 ? a : null;
    // Under a storm alert the call is that of the storm, and a flood warning is one more sentence behind it.
    if (g.halt && on && !x.hazard && !old) ok(x.call.startsWith(was.call) && x.call.endsWith(time(on, now)), at(`${name}: the call at the top reads "${x.call}"`));
    if (!on || g.halt) { if (n && n.rank < 0) seen.watch++; for (const k of ['status', 'kid', 'pin', 'saved', 'message', 'qa'].concat(on ? [] : ['call', 'flags', 'parts'])) ok(x[k] === was[k], at(`${name}: ${k} is "${String(x[k]).slice(0, 200)}", without the alert "${String(was[k]).slice(0, 200)}"`)); continue; }
    seen.beach++; if (x.stream) seen.stream++; if (x.hazard) continue;
    ok(x.status !== 'green' && !x.kid && !x.pin && !x.green && !x.saved.startsWith('green'), at(`${name}: green, or offered for kids: ${x.status}, "${x.call}", ${x.saved}`));
    if (x.closed || old) continue;
    const m = PRAISE.exec(x.parts + ' ' + x.qa); ok(!m, at(`${name}: "${m && m[0]}" on the card`)); ok(x.message.includes(time(on, now)) && !/calm/i.test(x.message), at(`${name}: the message reads "${x.message}"`));
    if (!x.surf) { ok(x.call.includes(time(on, now)), at(`${name}: the call at the top does not name it: "${x.call}"`)); ok(!x.swims || x.qa.includes(time(on, now)), at(`${name}: the quick answers do not name it: "${x.qa.slice(0, 300)}"`)); }
    if (x.stream && !x.surf) ok(x.red && /^Stay out of the water today/.test(x.call) && /Brown water likely/.test(x.flags), at(`${name}: a stream reaches the sea here, and the card says "${x.call}" with ${x.flags}`));
  }
  // 3. What the alert does not speak of.
  for (const x of g.cards) { const n = due(list, isl, (x.beach && byId[x.beach]) || x, now, now + 24 * H); if (n !== null) continue; seen.same++; const d = g.differ[`${x.kind} ${x.id}`]; ok(!d, at(`${x.kind} ${x.id} is not what it is without the alert: ${d}`)); }

  // 4. The bar, the word on the map and the sides.
  const ffw = side.all === FFW;
  if (!old) {
    ok(ffw ? g.red && [FFW, PART, LINK].every((s) => g.bar.includes(s)) && (g.halt || g.bar.includes(CALL[FFW] + '.') && g.bar.includes(M.NWS_FLOOD[FFW].act)) : g.bar === q.bar, at(`the bar under the header reads "${g.bar}"`));
    const chip = CHIP[i][isl] || q.chip; ok(g.chip === chip, at(`the word on the map is "${g.chip}", not "${chip}"`));
  }
  if (!old) ok(!g.lost.length, at(`trails that are on no side of the island, or on two: ${g.lost}`));
  for (const s of g.sides) {
    const want = side[s.key] || '', ev = want.replace('+', ''), mine = s.notes.filter((e) => e.flood), was = q.sides.find((y) => y.key === s.key), a = ev && list.find((y) => y.ev === ev && y.isl.includes(isl)), name = `the ${s.key} side`; seen.side++;
    ok(mine.length === (ev ? 1 : 0) && (!ev || [`${ev} ${CALL[ev]}.`, time(a, now), M.NWS_FLOOD[ev].why, M.NWS_FLOOD[ev].act].every((y) => mine[0].t.includes(y)) && mine[0].t.includes(PART) === !!a.area && mine[0].red === a.rank > 1), at(`${name}: the Outlook says "${mine.map((e) => e.t).join(' | ')}", it should name "${want}"`));
    if (!old) ok(s.message.includes(ev && a.from <= now && a.rank > 0 && !g.halt ? time(a, now) + (a.area ? ' ' + PART : '') : 'Kauaʻi Maui Oʻahu Hawaiʻi Island'.split(/ (?!Island)/)[ISLANDS.indexOf(isl)]) && FLOOD.test(s.message) === !!(ev && a.from <= now && a.rank > 0 && !g.halt), at(`${name}: the message reads "${s.message}"`));
    // The color of a side is that of its beaches: red once brown water reaches one of them, and never better than without the alert.
    const LEVEL = { good: 3, ok: 2, neutral: 1, poor: 0 }; ok(LEVEL[s.status || 'ok'] <= LEVEL[was.status || 'ok'], at(`${name} is ${s.status}, and ${was.status} without the alert`));
    const here = g.cards.filter((x) => x.kind === 'beach' && x.r === s.r && !x.hazard), mud = here.find((x) => x.stream && (due(list, isl, x, now) || {}).rank > 0); if (mud && !old && !g.halt && !here.some((x) => x.surf)) { seen.mud++; ok(s.status === 'poor', at(`${name} is ${s.status}, and brown water reaches ${mud.id}`)); }
    for (const id of s.trails) { const x = g.cards.find((y) => y.kind === 'trail' && y.id === id), n = due(list, isl, x, now, now + 24 * H); seen.trail++; ok(!n && !(x.stream && list.some((y) => y.isl.includes(isl) && (y.rank < 0 || side.all) && y.from <= now + 24 * H && y.to > now)), at(`${name}: "Best trails now" offers ${id}`)); }
    seen.gone += was.trails.filter((id) => !s.trails.includes(id)).length;
  }
  for (const p of g.plans) {
    const plan = PLAN[i][isl] === undefined ? [] : PLAN[i][isl], ev = plan && plan[p.d] && plan[p.d][p.key], name = `plan ${p.key} day ${p.d}`, d0 = Date.parse(c.now.slice(0, 11) + '06:00:00-10:00') + p.d * 24 * H, t0 = p.d ? d0 : now, t1 = d0 + 13 * H;
    if (plan === null || plan[p.d] === null) { ok(!p.stops.length && !p.swap.length, at(`${name}: ${p.stops.length} stops under a storm alert`)); continue; }
    const a = ev && list.find((y) => y.ev === ev && y.isl.includes(isl)), wet = list.some((y) => y.isl.includes(isl) && y.from <= t1 && y.to > t0 && (!y.area || side.all));
    ok(ev ? p.why.includes(time(a, now)) && p.why.includes(a.rank > 0 ? 'We left out the trails and beaches in its area.' : 'We left out the trails and beaches by a stream.') && !p.good && p.why.includes(M.NWS_FLOOD[ev].act) === a.rank > 1 : !FLOOD.test(p.why), at(`${name}: "${p.why}", it should name "${ev || 'none'}"`));
    for (const [l, how] of [[p.stops, 'sends people to'], [p.swap, 'offers to swap for']]) for (const x of l) {
      seen.stop++; const f = due(list, isl, x, t0, t1); if (f === undefined) continue;
      // Under an advisory a place with a roof stays, when no stream runs by it. A place by a stream goes wherever on the island it is.
      ok(f ? f.rank === 1 && x.roof && !x.stream && x.kind === 'act' : !x.stream || x.kind === 'beach' || !wet, at(`${name}: ${how} ${x.kind} ${x.id} (${f ? f.ev : 'by a stream'})`));
    }
    const was = q.plans.find((y) => y.key === p.key && y.d === p.d); seen.out += was.stops.filter((x) => !p.stops.some((y) => y.id === x.id)).length;
    // A walk goes by its own place, not by island: one that no alert speaks of stays on offer.
    const here = p.stops.concat(p.swap); for (const x of was.stops.concat(was.swap)) if (/walk|bike/.test(x.kind) && !x.stream && due(list, isl, x, t0, t1) === null) { seen.walk++; ok(here.some((y) => y.id === x.id), at(`${name}: ${x.kind} ${x.id} is gone, and no alert speaks of it`)); }
    // An older copy goes by how a beach is now, on a later day too: one with brown water now is not its pick for tomorrow.
    const left = old && p.d ? was.stops.filter((x) => !p.stops.some((y) => y.id === x.id)) : [], held = left.length && left.every((x) => x.kind === 'beach' && due(list, isl, x, now));
    if (!ev && !wet && !held) ok(!g.differ[`plan ${p.key} ${p.d}`], at(`${name} is not what it is without the alert: ${g.differ[`plan ${p.key} ${p.d}`]}`));
  }
}
const without = (c) => ({ ...c, features: c.features.filter((f) => !/Flood/.test(f.properties.event)) }), quiet = { ...days[0], features: [] };
const errsOf = async (page, what) => { ok(!page.errs.length, `${what}: page error ${page.errs[0]}`); await page.context().close(); };
await pool(ISLANDS.map((isl) => async () => {
  const page = await open(isl, quiet), base = await page.evaluate(read, { keep: 'quiet' });
  for (const [i, c] of days.entries()) {
    let q = base; const bare = without(c), other = bare.features.length > 0; if (other) { await day(page, bare); q = await page.evaluate(read, { keep: 'bare' }); }
    await day(page, c); judge(i, isl, await page.evaluate(read, { keep: 'now', than: other ? 'bare' : 'quiet' }), q);
  }
  // 5. The alerts could not be checked. Without a stream or the sea nobody looked for one, so the card says nothing.
  await day(page, { ...quiet, features: null }); const g = await page.evaluate(read, { keep: 'now' });
  for (const x of g.cards.filter((y) => y.kind !== 'beach' && !y.beach)) { const t = x.notes.map((e) => e.t).join(' '), want = x.stream ? /^(Flood alerts|Surf advisories and flood alerts) could not be checked\./ : null, by = await Promise.resolve(want ? want.test(t) : !/flood/i.test(t)); ok(by, `not checked, ${isl}, ${x.kind} ${x.id}${x.stream ? ' by a stream' : ''}: "${t.slice(0, 160)}"`); }
  for (const s of g.sides) for (const id of s.trails) ok(!g.cards.find((y) => y.kind === 'trail' && y.id === id).stream, `not checked, ${isl}: "Best trails now" offers ${id}, and a stream crosses it`);
  await errsOf(page, isl);
}));
ok(seen.due > 150 && seen.ahead > 50 && seen.long > 100 && seen.mud > 3 && seen.none > 1500 && seen.same > 1500 && seen.beach > 50 && seen.stream > 10 && seen.watch > 10 && seen.stop > 300 && seen.out > 10 && seen.gone > 20, `too little was seen for the checks above to prove much: ${JSON.stringify(seen)}`);
console.log(`cards            ${seen.due} under an alert, ${seen.ahead} with one to come, ${seen.none} with none, ${near} too close to an edge to tell`);
console.log(`the rest         ${seen.side} sides, ${seen.trail} trails offered and ${seen.gone} taken off, ${seen.stop} stops of a plan and ${seen.out} taken off`);

// 6. What is open when the alert comes, and when it is called off.
await pool([['kauai', 0, FFW, [['a beach by a stream', () => openSheet('hanalei')], ['a trail in the area', () => openHikeSheet('kalalau_2mi')], ['a garden by a stream', () => openActSheet('limahuli')], ['the Outlook', () => { window._outlookRegion = 'north'; openOutlookSheet('surf'); }], ['the plan', () => { openPlanSheet(); planSetArea('North Shore'); }]]],
  ['oahu', 1, WATCH, [['a trail by a stream', () => openHikeSheet('manoa_falls')], ['a beach by a stream', () => openSheet('waimea_bay')], ['the plan for tomorrow', () => { openPlanSheet(); planSetArea('Windward'); planSetDay(1); }]]]].map(([isl, i, ev, l]) => async () => {
  const page = await open(isl, quiet), txt = () => page.evaluate(() => document.querySelector('#sc').innerText.replace(/\s+/g, ' ').trim()), now = async (features) => { page.day = { ...days[i], features }; await page.evaluate(async () => { await nwsRefresh(); }); };
  for (const [what, openIt] of l) {
    await now([]); await page.evaluate(openIt); if (/trail/.test(what)) await page.waitForFunction(() => /Climb along the trail/.test(document.querySelector('#sc').innerText), null, { timeout: 5000, polling: 50 }).catch(() => {});   // its line and heights come in a file of their own
    const a = await txt(); await now(days[i].features); const b = await txt(); await now([]); const c = await txt(), at = `${what} on ${isl}, open when a ${ev} comes`;
    ok(a.length > 80 && !FLOOD.test(a), `${at}: "${a.slice(0, 120)}" before`); ok(b.includes(ev), `${at}: goes on with "${b.slice(0, 200)}"`); ok(c === a, `${at}: is not back as it was when the alert is called off: "${c.slice(0, 200)}"`);
    await page.evaluate(() => closeSheet());
  }
  await errsOf(page, `an open card on ${isl}`);
}));

// 7. The two older copies. Their records are those of the map.
await pool([...ISLANDS.map((isl) => ['steward.html', isl]), ['p/demo.html', 'kauai']].map(([file, isl]) => async () => {
  const page = await open(isl, quiet, file), base = await page.evaluate(read, { keep: 'quiet' });
  for (const [i, c] of days.entries()) {
    if (!SIDE[i][isl] && i !== 4) continue;
    let q = base; const bare = without(c), other = bare.features.length > 0; if (other) { await day(page, bare); q = await page.evaluate(read, { keep: 'bare' }); }
    await day(page, c); judge(i, isl, await page.evaluate(read, { keep: 'now', than: other ? 'bare' : 'quiet' }), q, file);
  }
  await errsOf(page, `${file} ${isl}`);
}));

// 8. The lobby screen. It draws itself again when the page comes back into view, or every twelve seconds.
await pool([['', 'kauai', 0], ['', 'maui', 1], ['', 'maui', 2], ['', 'hawaii', 2], ['', 'kauai', 3], ['', 'maui', 3], ['', 'kauai', 5], ['', 'maui', 5], ['steward.html', 'kauai', 0], ['steward.html', 'hawaii', 2]].map(([file, isl, i]) => async () => {
  const c = days[i], page = await open(isl, c, file, '&mode=screen'), a = (SIDE[i][isl] || {}).all === FFW && alertsOf(c).find((x) => x.ev === FFW && x.isl.includes(isl)), at = `lobby screen, ${file || 'index.html'}, ${c.name}, ${isl}`;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  const l = await page.waitForFunction(() => { const e = document.querySelector('#oslFoot'); return document.querySelector('.osl-verdict') && /as of/i.test(e.textContent) && { t: e.textContent, on: e.classList.contains('stale') }; }, null, { timeout: 15000, polling: 100 }).then((h) => h.jsonValue(), () => ({ t: 'nothing' }));
  ok(a ? l.on && l.t.includes(` · ${FFW} for part of the island until ${when(a.to)}. ${CALL[FFW]}.`) : /as of/i.test(l.t) && !FLOOD.test(l.t), `${at}: the last line reads "${l.t}"`);
  await errsOf(page, at);
}));
await br.close(); srv.close();
if (fails.length) { console.log([...new Set(fails)].slice(0, 60).join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks`);
