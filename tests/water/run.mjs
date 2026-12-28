// Checks for /api/water and what the app does with it.
//   node tests/water/run.mjs            server parsing, then the app in a real browser
// No outside requests: State and USGS answers below are short copies of real ones from Dec 23 2026.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import handler, { GAUGES, readRivers, readAdvisories, readOthers, readTests, wktKm } from '../../netlify/functions/water.mjs';
import DATA from '../../netlify/functions/data/beaches.json' with { type: 'json' };
import STATIONS from '../../netlify/functions/data/water-stations.json' with { type: 'json' };

const root = path.resolve(import.meta.dirname, '../..');
const NOW = Date.parse('2026-12-24T08:00:00Z');
const on = (i) => DATA.beaches.filter((b) => b.island === i);
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('ok', name); };

// ---- rivers
const feat = (site, hoursAgo, value) => ({ properties: { monitoring_location_id: 'USGS-' + site, time: new Date(NOW - hoursAgo * 36e5).toISOString(), value } });
const day = (site, v, last = v) => ({ features: [...Array(24)].map((_, i) => feat(site, 23.5 - i, String(i === 23 ? last : v))) });
ok('every gauge entry points at a real beach marked as a stream beach', () => {
  for (const [isl, m] of Object.entries(GAUGES)) for (const id of Object.keys(m)) {
    const b = on(isl).find((x) => x.id === id);
    assert.ok(b && b.stream_mouth, `${isl} ${id}`);
  }
});
ok('river below its line is not high, above it is', () => {
  assert.equal(readRivers(day('16330000', 11), GAUGES.oahu, NOW).waimea_bay.high, false);
  assert.equal(readRivers(day('16330000', 90), GAUGES.oahu, NOW).waimea_bay.high, true);
});
ok('a river that just rose, and one that just fell, both read high', () => {
  assert.equal(readRivers(day('16330000', 5, 80), GAUGES.oahu, NOW).waimea_bay.high, true);
  assert.equal(readRivers(day('16330000', 90, 40), GAUGES.oahu, NOW).waimea_bay.high, true);
});
ok('a gauge that is out (null) or silent for 6 hours gives no reading, never a zero', () => {
  assert.deepEqual(readRivers({ features: [feat('16330000', 1, null)] }, GAUGES.oahu, NOW), {});
  assert.deepEqual(readRivers({ features: [feat('16330000', 7, '900')] }, GAUGES.oahu, NOW), {});
  assert.equal(readRivers({ error: 'x' }, GAUGES.oahu, NOW), null);
});
ok('Honolii uses its second gauge when its own is out', () => {
  const j = { features: [feat('16717000', 1, null), ...day('16704000', 1500).features] };
  const r = readRivers(j, GAUGES.hawaii, NOW).honolii;
  assert.equal(r.name, 'Wailuku River'); assert.equal(r.high, true);
});

// ---- advisories
const poly = (s) => ({ locationType: 'AA', geometry: `POLYGON ((${s}))` });
const ev = (o) => ({ type: 'Brown Water Advisory', status: 'Open', islandId: 2, postedDate: '2026-12-01T02:13:02.3500000', title: 'x', ...o });
const kalihiwai = ev({ locationName: 'Kalihiwai Bay Beach Park', locations: [poly('-159.4276 22.2177, -159.4265 22.2175, -159.4261 22.2172, -159.4269 22.2166, -159.4278 22.2164, -159.4286 22.2164, -159.4290 22.2166, -159.4288 22.2169, -159.4289 22.2172, -159.4290 22.2174, -159.4276 22.2177')] });
const gillins = ev({ locationName: "Gillin's Beach", locations: [poly('-159.4159 21.8888, -159.4150 21.8889, -159.4145 21.8884, -159.4160 21.8880, -159.4171 21.8879, -159.4176 21.8882, -159.4159 21.8888')] });
const hanamaulu = ev({ locationName: "Hanama'ulu Beach", locations: [poly('-159.3382 21.9932, -159.3391 21.9951, -159.3404 21.9953, -159.3412 21.9947, -159.3407 21.9921, -159.3399 21.9908, -159.3384 21.9916, -159.3382 21.9932')] });
const waimeaBact = ev({ type: 'Beach Advisory', islandId: 3, title: 'Bacteria Threshold Exceedance Advisory at Waimea Bay Shoreline, O‘ahu', locations: [{ locationType: 'SP', geometry: 'POINT (-158.063667 21.639736)' }] });
ok('distance: inside a polygon is 0, a point is measured', () => {
  assert.equal(wktKm('POLYGON ((-1 -1, 1 -1, 1 1, -1 1, -1 -1))', 0, 0), 0);
  assert.ok(Math.abs(wktKm('POINT (-158 21)', 21.01, -158) - 1.1057) < 0.01);
});
ok('State advisories land on the right beach only, with the Hawaii date', () => {
  const a = readAdvisories({ list: [kalihiwai, gillins, hanamaulu, waimeaBact] }, 'kauai', on('kauai'));
  assert.deepEqual(a.map((x) => x.beaches), [['kalihiwai'], ['mahaulepu'], ['hanamaulu']]);
  assert.equal(a[0].posted, '2026-11-30');
  const o = readAdvisories({ list: [kalihiwai, waimeaBact] }, 'oahu', on('oahu'));
  assert.deepEqual(o, [{ type: 'bacteria', place: 'Waimea Bay Shoreline', posted: '2026-11-30', wide: false, beaches: ['waimea_bay'] }]);
});
ok('closed advisories and permit notices are left out, island wide ones kept, unreadable is null', () => {
  assert.deepEqual(readAdvisories({ list: [{ ...kalihiwai, status: 'Closed' }, { ...kalihiwai, type: 'Permit Exceedance' }] }, 'kauai', on('kauai')), []);
  assert.equal(readAdvisories({ list: [ev({ isIslandWide: true })] }, 'kauai', on('kauai'))[0].wide, true);
  assert.equal(readAdvisories({ list: [ev({ isStatewide: true, islandId: null })] }, 'maui', on('maui'))[0].wide, true);
  assert.equal(readAdvisories(null, 'kauai', on('kauai')), null);
});

ok('names come with their ʻokina, an English apostrophe stays, and markup never leaves the server', () => {
  const at = (name) => readAdvisories({ list: [ev({ isIslandWide: false, locationName: name, locations: kalihiwai.locations })] }, 'kauai', on('kauai'))[0].place;
  assert.deepEqual(["Hanama'ulu Beach", "Gillin's Beach", "'Anini Beach", 'Kapa\u2018a (Kealia side)', "Po'ipu (Ko'a Kea)", "Children\u2019s Pool"].map(at),
    ['Hanamaʻulu Beach', "Gillin's Beach", 'ʻAnini Beach', 'Kapaʻa (Kealia side)', 'Poʻipu (Koʻa Kea)', 'Children\u2019s Pool']);
  assert.equal(at('Mill <img src=x onerror=alert(1)> Pier  <b'), 'Mill Pier b');
});
ok('a place that is none of our beaches is kept apart, with its type and its day', () => {
  const niumalu = ev({ locationName: 'Niumalu Beach Park', locations: [{ locationType: 'SP', geometry: 'POINT (-159.3625 21.9536)' }] }), l = { list: [kalihiwai, niumalu, waimeaBact] };
  assert.deepEqual(readOthers(l, 'kauai', on('kauai')), [{ type: 'brown', place: 'Niumalu Beach Park', posted: '2026-11-30' }]);
  assert.equal(readAdvisories(l, 'kauai', on('kauai')).length, 1); assert.equal(readOthers(null, 'kauai', on('kauai')), null);
});

// ---- tests
const smp = (stationId, d, amount) => ({ amount, sampleTest: { sample: { stationId, sampleDate: d + 'T00:00:00.0000000', sampler: 'someone@doh.hawaii.gov', receivedByName: 'Some One' } } });
ok('newest test wins, higher of two on one day, old ones carry a date and no number', () => {
  const t = readTests({ list: [smp(142, '2026-12-21', 10), smp(142, '2026-12-21', 200), smp(142, '2026-12-14', 5)] }, { kalapaki: [142], ala_moana: [438] }, STATIONS.stations, NOW);
  assert.deepEqual(t.kalapaki, { d: '2026-12-21', place: 'Kalapaki Beach Park', v: 200, lim: 130, over: true });
  assert.deepEqual(t.ala_moana, { d: '2024-06-12', place: 'Ala Moana Park, D.H.', old: true });
  assert.equal(readTests(undefined, {}, {}, NOW), null);
});

// ---- the whole handler, sources mocked
const realFetch = globalThis.fetch;
const call = async (island, map, query = 'island=' + island) => {
  globalThis.fetch = async (u) => { const k = Object.keys(map).find((x) => String(u).includes(x)); return k && map[k] ? new Response(JSON.stringify(map[k])) : new Response('', { status: 503 }); };
  try { return await handler(new Request('https://x/api/water?' + query)); } finally { globalThis.fetch = realFetch; }
};
const full = await call('kauai', { 'usgs.gov': day('16068000', 300), '/events': { list: [kalihiwai] }, 'sample-test-results': { list: [smp(142, new Date(Date.now() - 864e5).toISOString().slice(0, 10), 10)] } });
const fullText = await full.text();
ok('no staff names or emails leave the server', () => assert.ok(!/doh\.hawaii\.gov|Some One|sampler/.test(fullText)));
ok('a full answer is cached 15 minutes', () => assert.match(full.headers.get('netlify-cdn-cache-control'), /s-maxage=900/));
const down = await call('oahu', {});
const downBody = await down.json();
ok('all sources down: three nulls, kept one minute', () => {
  assert.deepEqual([downBody.rivers, downBody.adv, downBody.tests], [null, null, null]);
  assert.match(down.headers.get('netlify-cdn-cache-control'), /s-maxage=60$/);
});
const four = await call('', { '/events': { list: [{ ...kalihiwai, createdBy: { email: 'someone@doh.hawaii.gov' } }, waimeaBact, ev({ isStatewide: true, islandId: null, type: 'Sewage Spill' })] } }, 'k=adv');
const fourText = await four.text(), fourBody = JSON.parse(fourText);
ok('the open advisories of all four islands in one answer, and nothing else in it', () => {
  assert.deepEqual(Object.keys(fourBody), ['at', 'adv']); assert.deepEqual(Object.keys(fourBody.adv).sort(), ['hawaii', 'kauai', 'maui', 'oahu']);
  assert.deepEqual(Object.fromEntries(Object.entries(fourBody.adv).map(([k, l]) => [k, l.map((a) => a.type)])), { kauai: ['brown', 'sewage'], oahu: ['bacteria', 'sewage'], maui: ['sewage'], hawaii: ['sewage'] });
  assert.ok(!/doh\.hawaii\.gov|createdBy/.test(fourText)); assert.match(four.headers.get('netlify-cdn-cache-control'), /s-maxage=900/);
});
const noFour = await call('', {}, 'k=adv'), noFourBody = await noFour.json();
ok('State list down: null for all four, never an empty list, kept one minute', () => { assert.equal(noFourBody.adv, null); assert.match(noFour.headers.get('netlify-cdn-cache-control'), /s-maxage=60$/); });
ok('each kind of answer has its own shared copy', () => { for (const r of [full, four]) assert.match(r.headers.get('netlify-vary'), /^query=(?=.*\bisland\b)(?=.*\bk\b)/); });
const odd = await (await call('nowhere', {})).json();
ok('unknown island reads as Kauai', () => assert.equal(odd.island, 'kauai'));

// ---- the app
const require = createRequire(import.meta.url);
let pw; try { pw = require(path.join(root, '.github/tools/node/node_modules/playwright')); } catch { pw = require('playwright'); }
const srv = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png' }[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(0, r));
const host = `http://127.0.0.1:${srv.address().port}`;
const br = await pw.chromium.launch();
const shots = process.env.SHOTS;
async function app(island, water, { lang = 'en', scale = 1 } = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: scale });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.route('**/*', (r) => {
    const u = r.request().url();
    if (u.includes('/api/water')) return water ? r.fulfill({ json: water }) : r.fulfill({ status: 503, body: '' });
    return u.startsWith(host) ? r.continue() : r.abort();
  });
  await page.addInitScript(([i, l]) => { localStorage.setItem('os_island', i); localStorage.setItem('os_lang', l); }, [island, lang]);
  await page.goto(`${host}/index.html?island=${island}&lang=${lang}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof score === 'function' && B.length > 0 && map);
  await page.waitForTimeout(1500);
  const read = (ids) => page.evaluate(async (ids) => {
    LIVE = { wind: 8, wd: 70, cloud: 30, uv: 7, rain: 0, rain72: 0, surf: 1, surf_unknown: false, swell_dir: 180, period: 9, tide: 1.2, tt: 'rising', tide_live: true };
    window._liveFetchedAt = new Date();
    await rescore();
    const o = {};
    for (const id of ids) { const b = B.find((x) => x.id === id); const c = await getCond(b), s = score(b, c, ['swim', 'snorkel']); o[id] = { status: s.status, reason: s.reason, brown: !!c.brown, kid: !!s.kid }; }
    o._island = getIslandConditions().brown;
    return o;
  }, ids);
  const sheet = async (id) => { await page.evaluate((id) => openSheet(id), id); await page.waitForTimeout(400); return page.evaluate(() => document.getElementById('sheet').innerText); };
  return { page, errs, read, sheet, close: () => ctx.close() };
}
const at = new Date().toISOString(), today = new Date(Date.now() - 36e6).toISOString().slice(0, 10);
const W = (o) => ({ at, island: 'oahu', rivers: {}, adv: [], tests: {}, ...o });
const river = { name: 'Waimānalo Stream', high: true, now: 40, avg: 20, cfs: 9, t: at };

const base = await app('oahu', null), b0 = await base.read(['bellows', 'waimea_bay', 'kaimana', 'waikiki']);
const baseSheet = await base.sheet('waikiki');
ok('feed down: nothing added, nothing claimed', () => { assert.equal(b0.bellows.brown, false); assert.ok(!/State bacteria test|State brown/.test(baseSheet)); });
await base.close();

const a1 = await app('oahu', W({ rivers: { bellows: river, waimea_bay: { ...river, name: 'Waimea River' } },
  adv: [{ type: 'bacteria', place: 'Sans Souci', posted: today, wide: false, beaches: ['kaimana'] }],
  tests: { waikiki: { d: '2024-06-12', place: 'Moana Beach, Waikiki', old: true }, bellows: { d: today, place: 'Bellows', v: 10, lim: 130, over: false } } }), { scale: shots ? 2 : 1 });
const r1 = await a1.read(['bellows', 'kaimana', 'waikiki', 'waimea_bay']);
ok('high river turns the beach to brown water', () => assert.deepEqual([r1.bellows.brown, r1.bellows.reason], [true, 'Brown water likely after heavy rain']));
ok('a State bacteria advisory stops a go and a kid tag, and is not called brown water', () => assert.deepEqual([r1.kaimana.status, r1.kaimana.reason, r1.kaimana.brown, r1.kaimana.kid], ['hidden', 'State bacteria advisory', false, false]));
ok('other beaches keep their verdict', () => assert.deepEqual(r1.waikiki, b0.waikiki));
const s1 = await a1.sheet('bellows'); if (shots) await a1.page.screenshot({ path: `${shots}/river.png` });
ok('card: river line and dated test', () => { assert.match(s1, /Runoff likely\. Bacteria may be higher near the river mouth\./); assert.match(s1, /State bacteria test, .*10 per 100 mL/); assert.match(s1, /does not tell you about the water now/); });
const s2 = await a1.sheet('waimea_bay');
ok('caution beaches show the river line too', () => assert.match(s2, /River gauge running high: Waimea River/));
const s3 = await a1.sheet('kaimana');
ok('card: bacteria advisory', () => { assert.match(s3, /Stay out of the water today/); assert.match(s3, /State bacteria advisory\. Stay out of the water here today/); assert.match(s3, /Not today\. A State water quality advisory|State bacteria advisory/); });
const s4 = await a1.sheet('waikiki');
ok('old test: date, no number', () => { assert.match(s4, /is from Jun 12, 2024\. That is too old/); assert.ok(!/per 100 mL/.test(s4)); });
for (const s of [s1, s2, s3, s4]) ok('no clean or safe claim, no dash in the new lines', () => { const own = s.split('\n').filter((l) => /State (bacteria|brown|sewage)|River gauge/.test(l)).join(' '); assert.ok(!/\bclean\b|\bsafe\b|[\u2013\u2014]/i.test(own), own); });
ok('no page errors', () => assert.deepEqual(a1.errs.filter((e) => !/addLayer/.test(e)), []));
await a1.close();

const a2 = await app('oahu', W({ adv: [{ type: 'brown', place: 'Sans Souci', posted: '2026-10-09', wide: false, beaches: ['kaimana'] }] }), { scale: shots ? 2 : 1 });
const r2 = await a2.read(['kaimana']);
ok('one bay under a State brown water advisory does not turn the island brown', () => { assert.equal(r2.kaimana.reason, 'State brown water advisory'); assert.equal(r2._island, false); });
await a2.sheet('kaimana'); if (shots) await a2.page.screenshot({ path: `${shots}/advisory.png` });
await a2.close();

const a3 = await app('oahu', W({ adv: [{ type: 'brown', place: '', posted: today, wide: true, beaches: [] }] }));
const r3 = await a3.read(['kaimana', 'waikiki']);
ok('island wide: stream beaches stop, others show the notice', () => { assert.equal(r3.waikiki.reason, 'State brown water advisory'); assert.notEqual(r3.kaimana.reason, 'State brown water advisory'); assert.equal(r3._island, true); });
const s5 = await a3.sheet('kaimana');
ok('card: island wide wording', () => assert.match(s5, /This covers the whole island/));
await a3.close();

const a4 = await app('oahu', W({ at: new Date(Date.now() - 4 * 36e5).toISOString(), rivers: { bellows: river } }));
const r4 = await a4.read(['bellows']);
ok('an answer older than 3 hours is not used', () => assert.equal(r4.bellows.brown, false)); await a4.close();

for (const lang of ['ja', 'hi']) {
  const x = await app('oahu', W({ rivers: { bellows: river }, adv: [{ type: 'bacteria', place: 'Sans Souci', posted: today, wide: false, beaches: ['kaimana'] }], tests: { bellows: { d: today, place: 'Bellows', v: 10, lim: 130, over: false } } }), { lang });
  await x.read(['bellows']);
  // The top verdict line ("reason. Surf 0.4 ft, wind 8 mph.") shows in English for every reason today.
  const t = ((await x.sheet('bellows')) + (await x.sheet('kaimana'))).replace(/^.*Surf [\d.]+ ft, wind.*$/gm, '');
  ok(`${lang}: new lines are translated`, () => assert.ok(!/Runoff likely|State bacteria (test|advisory)|One sample on one day|River gauge|Posted /.test(t), (t.match(/.*(Runoff likely|State bacteria|One sample|River gauge|Posted ).*/g) || []).join('\n')));
  await x.close();
}
await br.close(); srv.close();
console.log(`PASS ${n} checks`);
