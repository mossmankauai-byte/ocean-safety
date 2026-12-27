/* Trails and activities by the sea carry the surf alerts of their shore, as a beach card does. Opens every trail and activity
 * card of the four islands on made up days, with every outside request blocked and the clock pinned.
 *
 *   node tests/nws/places.mjs        About half a minute.
 *
 * 1. A place with shores of its own (sea on the record) names the alert in force at one of them, a Warning before an Advisory,
 *    and the one that starts within 24 hours when it is the stronger one or comes to the same shore. Worked out here a second
 *    time from scripts/nws_surf.inc.js, and for the real alerts of Dec 27 2026 held to a list written by hand.
 * 2. A place that is one of our beaches (beach_id) says word for word what the card of that beach says, State advisory included.
 * 3. A place with neither never shows a surf note.
 * 4. When the alerts could not be checked, every place by the sea says so and no other does.
 * 5. "Best trails now" holds no trail by the sea while an alert covers its shore, starts there within 24 hours or could not be
 *    checked, and does hold some on a day with no alert.
 * 6. A card that is open when an alert arrives changes without being opened again, also when no beach of ours is under it.
 * 7. In Japanese and Hindi no English is left in the notes.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const cases = JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/cases.json'), 'utf8'));
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; };
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

// The matcher itself is held to the beaches by run.mjs. Here it answers for a shore: {zone, facing, isl}.
const M = vm.createContext({ Date }); vm.runInContext(fs.readFileSync(path.join(root, 'scripts/nws_surf.inc.js'), 'utf8'), M);
const DAY = 864e5, short = (a) => a.ev.replace('High Surf ', '');
function expected(c, isl, sea) {
  const now = Date.parse(c.now), list = M.nwsRead({ features: c.features }), b = sea.map(([zone, facing]) => ({ zone, facing, isl })), on = b.map((x) => M.nwsFind(list, x, now)), warn = on.some((a) => a && a.warn), any = on.some(Boolean);
  const due = b.map((x, i) => (on[i] && M.nwsNext(list, on[i], x) ? null : M.nwsSoon(list, x, now, now + DAY)));
  const at = warn ? on.findIndex((a) => a && a.warn) : on.findIndex(Boolean), next = due.filter((a, i) => a && (!any || i === at || (a.warn && !warn))).sort((x, y) => x.from - y.from)[0];
  const then = any && M.nwsNext(list, on[at], b[at]);
  return { on: any ? short(on[at]) : '', then: then && then.ev !== on[at].ev ? short(then) : '', next: next ? short(next) : '' };
}
// The real alerts of Dec 27 2026, 8 AM, read against the bulletin by hand: in force > the one that follows, + one that starts elsewhere on the trail.
const DEC27 = {
  kauai: { kalalau_2mi: 'Advisory > Warning', mahaulepu_trail: '', mahaulepu_wildlife: '', spouting_horn: '' },
  maui: { waihee_coastal_dunes: 'Advisory > Warning', kapalua_coastal: 'Advisory > Warning', hoapili_kings_hwy: '', kuloa_point: '', piilani_trail: 'Advisory > Warning', kealia_boardwalk: '', keanae_arboretum: 'Advisory > Warning', oheo_gulch_kipahulu: '', kealia_pond: '' },
  oahu: { kaena_point_north: 'Advisory > Warning', kaena_point_waianae: 'Advisory > Warning', kaena_point_trail: 'Advisory > Warning', halona_blowhole_lookout: '', laie_point_state_wayside: '' },
  hawaii: { pololu_valley: 'Advisory', kaawaloa_captain_cook: '', papakolea_green_sand: '', place_of_refuge: '', kaloko_honokohau: '', kiholo_bay: '', onomea_donkey: 'Advisory', puna_trail: 'Advisory', ala_kahakai: '', hi_puuhonua_honaunau: '', hi_liliuokalani_gardens: 'Advisory', hi_hawaii_tropical_garden: 'Advisory' },
};
// Made up: a trail around a point has two shores, here Kaʻena on Oʻahu and Kapalua on Maui. One shore is under the first alert, the
// second alert starts at the other one in ten hours. It is named only when it is the stronger one.
const alert = (ev, from, to, zones, where) => ({ properties: { event: 'High Surf ' + ev, status: 'Actual', messageType: 'Alert', onset: from, ends: to, description: `* WHAT...Large breaking waves.\n* WHERE...${where}`, geocode: { UGC: zones } } });
const two = (now, then) => ({ name: `two shores, ${now} then ${then}`, now: '2026-12-23T08:00:00-10:00', features: [alert(now, '2026-12-23T06:00:00-10:00', '2026-12-24T06:00:00-10:00', ['HIZ007', 'HIZ017'], 'North facing shores of Oahu and Maui.'), alert(then, '2026-12-23T18:00:00-10:00', '2026-12-24T18:00:00-10:00', ['HIZ006', 'HIZ018'], 'West facing shores of Oahu and Maui.')] });
const TWO = { 'two shores, Advisory then Warning': 'Advisory + Warning', 'two shores, Advisory then Advisory': 'Advisory', 'two shores, Warning then Advisory': 'Warning' }, POINTS = ['kaena_point_north', 'kaena_point_waianae', 'kaena_point_trail', 'kapalua_coastal'];

async function open(isl, c, lang) {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'Pacific/Honolulu' }), page = await ctx.newPage(); page.errs = []; page.day = c;
  page.on('pageerror', (e) => page.errs.push(e.message)); await page.clock.setFixedTime(new Date(c.now));
  await page.route('**/*', (r) => r.request().url().startsWith(host) ? r.continue() : r.abort());
  await page.route(/\/api\/wx\?k=alerts/, async (r) => { if (page.gate) await page.gate; return page.day.features ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: new Date(page.day.now).toISOString(), features: page.day.features }) }) : r.fulfill({ status: 502, body: '{}' }); });
  await page.addInitScript((i) => { try { localStorage.setItem('os_island', i); } catch (e) {} }, isl);
  await page.goto(`${host}/?island=${isl}${lang ? '&lang=' + lang : ''}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof getCond === 'function' && typeof B !== 'undefined' && B.length > 0 && typeof scored === 'object' && Object.keys(scored).length > 0, null, { timeout: 30000, polling: 100 });
  if (lang) await page.waitForFunction(() => window._i18nText && _i18nText('This place is close to the water.'), null, { timeout: 15000, polling: 50 });
  await weather(page); return page;
}
const weather = (page) => page.evaluate(async () => {
  fetchLiveFeed = async () => { LIVE = { wind: 6, wd: 70, cloud: 30, uv: 7, rain: 0, rain72: 0, surf: 1, surf_unknown: false, swell_dir: 320, period: 12, tide: 1.2, tt: 'rising', tide_live: true, temp: 78, live: true, wx_live: true }; window._liveFetchedAt = new Date(); };
  while (NWS.busy) await NWS.busy; await fetchLive(); await rescore();
});
// Another day on the same page: the clock moves, the last answer is forgotten and the alerts are asked for again.
async function day(page, c) {
  page.day = c; await page.clock.setFixedTime(new Date(c.now));
  await page.evaluate(async () => { while (NWS.busy) await NWS.busy; clearTimeout(NWS.retry); NWS.list = null; NWS.at = 0; NWS.failed = false; localStorage.removeItem(NWS_KEY); await nwsFetch(); await rescore(); });
}
async function pool(jobs, n = 4) { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); }

const read = (adv) => {
  const sc = document.querySelector('#sc'), plain = (l) => [...l].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).join(' '), out = [], best = new Set();
  const keep = WATER.d; WATER.d = { island: ACTIVE.slug, at: new Date().toISOString(), adv };
  for (const [kind, list, openIt] of [['hike', HIKES, openHikeSheet], ['act', ACTS, openActSheet]]) for (const x of list) {
    openIt(x.id); const notes = sc.querySelectorAll('.nws-note'), slot = sc.querySelector('[data-nws-place]');
    const e = { kind, id: x.id, sea: x.sea || null, beach: x.beach_id || '', note: plain(notes), n: notes.length, red: /#b91c1c/.test(slot.innerHTML), all: slot.textContent.replace(/\s+/g, ' ').trim() };
    if (x.beach_id) { const b = B.find((y) => y.id === x.beach_id); e.own = b ? plain([Object.assign(document.createElement('div'), { innerHTML: nwsNote(b) + _stateAdvNotice(b, { water: waterFor(b) }) })]) : null; }
    out.push(e);
  }
  WATER.d = keep; closeSheet();
  for (const g of [null, ...OUTLOOK_REGIONS.map((x) => x.r)]) for (const h of bestTrailsForRegion(g)) best.add((h.h || h).id);
  return { out, best: [...best], shut: HIKES.filter((h) => h.status).map((h) => h.id) };
};
const seen = { sea: 0, beach: 0, none: 0, on: 0, next: 0, two: 0, adv: 0, bestSea: 0 };
const DAYS = [...cases, two('Advisory', 'Warning'), two('Advisory', 'Advisory'), two('Warning', 'Advisory'), { name: 'not checked', now: '2026-12-27T08:00:00-10:00', features: null }];
await pool(['kauai', 'maui', 'oahu', 'hawaii'].map((isl) => async () => {
  const page = await open(isl, DAYS[0]);
  for (const c of DAYS) {
    await day(page, c); const adv = [{ type: 'brown', wide: false, posted: '2026-12-20', beaches: { kauai: ['kapaa_beach_park'], maui: ['baldwin'], oahu: ['pokai_bay'], hawaii: ['kahaluu'] }[isl] }];
    const { out, best, shut } = await page.evaluate(read, adv);
    for (const e of out) {
      const at = `${isl} ${c.name} ${e.id}`;
      if (!e.sea && !e.beach) { seen.none++; ok(!e.all, `${at}: a place away from the sea says "${e.all.slice(0, 90)}"`); continue; }
      if (e.beach) {
        seen.beach++; if (/State brown water/.test(e.all)) seen.adv++;
        if (ok(e.own != null, `${at}: no beach ${e.beach} here`)) ok(e.all === e.own, `${at}: says "${e.all.slice(0, 120)}", the beach "${e.own.slice(0, 120)}"`);
        if (!c.features) ok(/could not be checked/.test(e.all), `${at}: does not say that the alerts could not be checked`);
        continue;
      }
      seen.sea++;
      if (!c.features) { ok(/could not be checked/.test(e.note) && !e.red, `${at}: does not say that the alerts could not be checked`); continue; }
      const x = expected(c, isl, e.sea), say = `${x.on}${x.then ? ' > ' + x.then : ''}${x.next ? ' + ' + x.next : ''}`; if (x.on) seen.on++; if (x.next) seen.next++;
      const got = `${(/A National Weather Service High Surf (\w+) is in effect/.exec(e.note) || ['', ''])[1]}${(/ A High Surf (\w+) follows/.exec(e.note) || ['', '']).map((w, i) => (i && w ? ' > ' + w : '')).join('')}${(/A National Weather Service High Surf (\w+) starts/.exec(e.note) || ['', '']).map((w, i) => (i && w ? ' + ' + w : '')).join('')}`;
      ok(got === say, `${at}: the card says "${got}", the bulletin "${say}"`); ok(e.red === !!x.on, `${at}: ${e.red ? 'red' : 'amber'} with "${say}"`); ok(e.n === (say ? 1 : 0), `${at}: ${e.n} notes`);
      if (say) ok(/close to the water\./.test(e.note) && /Stay well back from the shore/.test(e.note) === !!x.on, `${at}: "${e.note.slice(0, 200)}"`);
      if (TWO[c.name] && POINTS.includes(e.id)) { seen.two++; ok(say === TWO[c.name], `${at}: "${say}", it should be "${TWO[c.name]}"`); }
      if (c.name === 'follows') { const want = DEC27[isl][e.id]; ok(want === say, `${at}: "${say}", read by hand "${want}"`); }
    }
    for (const id of best) { const e = out.find((o) => o.kind === 'hike' && o.id === id); if (e.sea) seen.bestSea++; ok(!(e.sea && e.all), `${isl} ${c.name}: "Best trails now" holds ${id} with "${e.all.slice(0, 80)}"`); }
    if (c.name === 'all_clear') for (const e of out.filter((o) => o.kind === 'hike' && o.sea)) ok(!e.all, `${isl}: ${e.id} has a note on a day with no alert`);
  }
  if (Object.keys(DEC27[isl]).length) { const have = (await page.evaluate(() => HIKES.concat(ACTS).filter((x) => x.sea).map((x) => x.id))).sort(); ok(JSON.stringify(have) === JSON.stringify(Object.keys(DEC27[isl]).sort()), `${isl}: the list written by hand and the records differ: ${have.join(' ')}`); }
  ok(!page.errs.length, `${isl}: page error ${page.errs[0]}`); await page.context().close();
}));
ok(seen.on > 60 && seen.next > 10 && seen.two === 12 && seen.adv > 20 && seen.bestSea > 3 && seen.beach > 200 && seen.none > 1000, `too little was seen for the checks above to prove much: ${JSON.stringify(seen)}`);
console.log(`cards            ${seen.sea} by the sea (${seen.on} under an alert, ${seen.next} with one to come), ${seen.beach} at a beach, ${seen.none} away from the sea, on ${DAYS.length} days`);

// 6. An open card. The first answer is held back, then an alert that covers no beach of ours: east facing shores of Maui in the zone of Waiheʻe.
const clear = cases.find((c) => c.name === 'all_clear'), east = { ...clear, features: [alert('Advisory', '2026-12-23T12:00:00-10:00', '2026-12-24T18:00:00-10:00', ['HIZ017'], 'East facing shores of Maui.')] };
await pool([['hike', 'waihee_coastal_dunes', 'openHikeSheet'], ['act', 'keanae_arboretum', 'openActSheet']].map(([kind, id, fn]) => async () => {
  const page = await open('maui', clear), zone = kind === 'act' ? 'HIZ047' : 'HIZ017', c = JSON.parse(JSON.stringify(east)); c.features[0].properties.geocode.UGC = [zone];
  let go; page.gate = new Promise((r) => { go = r; }); page.day = c;
  await page.evaluate(([fn, id]) => { NWS.list = null; NWS.at = 0; window[fn](id); nwsRefresh(); const s = document.querySelector('#sheet'); s.scrollTop = 60; }, [fn, id]);
  const note = () => page.evaluate(() => (document.querySelector('#sc [data-nws-place]') || { textContent: 'closed' }).textContent.replace(/\s+/g, ' ').trim());
  ok(/^Checking for surf advisories/.test(await note()), `${id}: while the alerts are asked for the card says "${await note()}"`);
  const before = await page.evaluate(() => document.querySelector('#sheet').scrollTop); go();
  await page.waitForFunction(() => /is in effect/.test((document.querySelector('#sc [data-nws-place]') || { textContent: '' }).textContent), null, { timeout: 5000, polling: 50 }).catch(() => {});
  const r = await page.evaluate(() => ({ beaches: B.filter((b) => nwsFor(b)).map((b) => b.id), top: document.querySelector('#sheet').scrollTop }));
  ok(/High Surf Advisory is in effect until/.test(await note()), `${id}: the open card never named the alert that came in: "${await note()}"`); ok(r.top === before, `${id}: the card jumped from ${before} to ${r.top}`);
  if (kind === 'hike') ok(!r.beaches.length, `the made up alert covers ${r.beaches.join(', ')}, so it proves nothing about a trail alone`);
  ok(!page.errs.length, `${id}: page error ${page.errs[0]}`); await page.context().close();
}));

// 7. Every text node on its own, because that is what the translation layer works on.
const KEEP = /OceanSafe|weather\.gov\/hfo|High Surf (?:Advisory|Warning)|\b(?:AM|PM)\b/g; let texts = 0;
await pool([['kauai', 'follows'], ['maui', 'not_started'], ['oahu', 'follows'], ['hawaii', 'south_summer']].flatMap(([isl, name]) => ['ja', 'hi'].map((lang) => async () => {
  const page = await open(isl, cases.find((c) => c.name === name), lang);
  for (const c of [page.day, { ...page.day, features: null }]) {
    await day(page, c);
    const l = await page.evaluate(async () => {
      const tick = () => new Promise((r) => { const m = new MessageChannel(); m.port1.onmessage = r; requestAnimationFrame(() => requestAnimationFrame(() => m.port2.postMessage(0))); }), out = [];
      for (const [list, fn] of [[HIKES, openHikeSheet], [ACTS, openActSheet]]) for (const x of list) if (x.sea) { fn(x.id); await tick(); const w = document.createTreeWalker(document.querySelector('#sc [data-nws-place]'), NodeFilter.SHOW_TEXT, null); let n; while ((n = w.nextNode())) if (n.nodeValue.trim()) out.push([x.id, n.nodeValue.replace(/\s+/g, ' ').trim()]); }
      return out;
    });
    for (const [id, t] of l) { texts++; ok(!/[A-Za-z]{3,}/.test(t.replace(KEEP, '')), `${lang} ${isl} ${id}: English left, "${t.slice(0, 140)}"`); }
  }
  ok(!page.errs.length, `${lang} ${isl}: page error ${page.errs[0]}`); await page.context().close();
})));
ok(texts > 150, `only ${texts} texts read in translation`);
console.log(`in translation   ${texts} texts read`);
await br.close(); srv.close();
if (fails.length) { console.log([...new Set(fails)].slice(0, 60).join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks`);
