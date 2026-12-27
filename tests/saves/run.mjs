/* A place saved with the heart is still there the next time, on every island. Until December 27, 2026 the app looked every saved
 * place up in Kauaʻi's lists and dropped the ones it did not find: on Maui, Oʻahu and Hawaiʻi Island a heart lit up and the place was
 * gone at once, and "Save this day" saved nothing. Opens the app on a phone, with every outside request blocked, and taps hearts.
 *
 *   node tests/saves/run.mjs        About 20 seconds.
 *
 * 1. On each island a place of every kind, saved by its heart, counts in the badge and stands in the saved list: at once, after a
 *    reload, and after a visit to the other three islands, whose lists do not show it. A tap on it opens its card.
 * 2. "Save this day" keeps every stop of the plan that has a heart.
 * 3. The place of a partner, which lands after the start, is kept when it comes late, and when it does not come one day.
 * 4. A tap on the heart, and "Clear all", take off what the list shows and nothing of another island. What an older app left behind
 *    is not counted.
 * 5. No id stands on two islands or twice on one, because a saved place does not say which island it is on.
 * 6. The older copies, steward.html and p/demo.html, keep a place too.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; }, same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

/** One visitor: a phone that keeps what it saves. town: what the partner listings answer, and after how many milliseconds. */
async function visitor(name, file = '/') {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'Pacific/Honolulu' }), page = await ctx.newPage(), v = { page, town: null, late: 0 };
  page.on('pageerror', (e) => ok(false, `${name}: page error ${e.message}`));
  await page.route('**/*', (r) => r.request().url().startsWith(host) ? r.continue() : r.abort());
  await page.route(/\/api\/wx\?k=alerts/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: new Date().toISOString(), features: [] }) }));
  await page.route(/\/rpc\/get_town_listings/, async (r) => { const t = v.town; if (!t) return r.abort(); await new Promise((d) => setTimeout(d, v.late)); return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(t) }).catch(() => {}); });
  v.go = async (isl) => {
    await page.goto(`${host}${file}?island=${isl}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof B !== 'undefined' && B.length > 0 && typeof scored === 'object' && B.some((b) => scored[b.id]) && document.getElementById('savedCount'), null, { timeout: 30000, polling: 50 });
  };
  // What the visitor sees: the number on the badge and the rows of the list, by the place their bin takes off.
  v.see = () => page.evaluate(() => {
    openSavedSheet(); const keys = [...document.querySelectorAll('#savedBody [title="Remove from saved"]')].map((e) => /toggleSaved\('(\w+)','([^']+)'\)/.exec(e.getAttribute('onclick')).slice(1).join(':')).sort(), head = document.getElementById('savedCount2').textContent; closeSheet();
    return { badge: +document.getElementById('savedCount').textContent, head: parseInt(head, 10), keys };
  });
  v.has = async (want, where) => { const s = await v.see(), k = [...want].sort(); same(s.keys, k, `${where}: the list`); same([s.badge, s.head], [k.length, k.length], `${where}: the badge and the head of the list`); };
  return v;
}

/** Saves one place of every kind this island has, by the heart a visitor would tap: on its card, in a row of the plan or in a list of Waikīkī. */
const tapAll = async () => {
  const lists = { beach: B.filter((b) => !b.warning_only), hike: HIKES, act: ACTS, food: FOODS, grocery: GROCERIES, gas: GAS_STATIONS, craft: LOCAL_CRAFTS, market: FMARKETS, drink: DRINKS, venue: VENUES }, out = [], bad = [];
  const tap = (kind, id) => {
    const h = [...document.querySelectorAll(`[data-heart="${kind}:${id}"]`)].find((e) => e.offsetParent); if (!h) return bad.push(`${kind}:${id} has no heart to tap`);
    h.click(); out.push(`${kind}:${id}`); if (!h.classList.contains('saved')) bad.push(`${kind}:${id}: the heart does not light up`);
  };
  for (const [kind, l] of Object.entries(lists)) { if (!l.length) continue; const x = l[l.length - 1]; window[KBG_SAVED_KIND_META[kind].open](x.id); tap(kind, x.id); closeSheet(); }
  if (_planIsKauai()) for (const [area, kind, at] of [['West Side', 'walk', 'Afternoon'], ['East Side', 'bike', 'Afternoon']]) { openPlanSheet(); _planArea = area; planRebuild(); const s = _planSlots.find((x) => x.when === at); if (s.kind === kind) tap(kind, s.ref.id); else bad.push(`no ${kind} in the plan of the ${area}`); closeSheet(); }
  if (ACTIVE.zones) { openDistrictView(ACTIVE.zones[0].sections[2]); _dvRender(); const e = document.querySelector('#distView [data-heart^="wspoi:"]'); if (e) tap('wspoi', e.dataset.heart.slice(6)); else bad.push('no heart in the lists of Waikīkī'); closeDistrictView(); }
  return { out, bad };
};
const ISLANDS = ['kauai', 'maui', 'oahu', 'hawaii'], mine = {}, ids = {};

// 1. Four islands, one phone.
const a = await visitor('four islands');
for (const isl of ISLANDS) {
  await a.go(isl); await a.has([], `${isl}, first visit`);
  const t = await a.page.evaluate(tapAll); t.bad.forEach((m) => ok(false, `${isl}: ${m}`)); mine[isl] = t.out; ok(t.out.length >= (isl === 'kauai' ? 12 : 8), `${isl}: only ${t.out.length} kinds of place were saved`);
  await a.has(mine[isl], `${isl}, after the taps`); await a.go(isl); await a.has(mine[isl], `${isl}, after a reload`);
  ids[isl] = await a.page.evaluate(() => { const o = []; for (const [k, m] of Object.entries(KBG_SAVED_KIND_META)) m.arr.forEach((x) => o.push(`${k}:${x.id}`)); return o; });
}
for (const isl of ISLANDS) {
  await a.go(isl); await a.has(mine[isl], `${isl}, after the other islands`);
  const gone = await a.page.evaluate((keys) => keys.filter((k) => { const [kind, id] = k.split(/:(.*)/), m = KBG_SAVED_KIND_META[kind], x = m.arr.find((y) => y.id === id); if (!x) return true; if (kind === 'wspoi') return typeof window[m.open] !== 'function'; window[m.open](id); const t = document.getElementById('sc').textContent; closeSheet(); return !/plan-day/.test(document.getElementById('sc').innerHTML) && !t.includes(x.name); }), mine[isl]);
  same(gone, [], `${isl}: saved places that open no card of theirs`);
}
await a.page.waitForSelector('#kbgSavesCarryBanner', { timeout: 6000 }).catch(() => {});
same(await a.page.evaluate(() => (document.querySelector('#kbgSavesCarryBanner span + span') || {}).textContent), `You have ${mine.hawaii.length} saved places from before`, 'the greeting on Hawaiʻi Island');

// 4. One tap takes one place off, and "Clear all" the rest of this island.
const first = mine.maui[0]; await a.go('maui');
await a.page.evaluate((k) => { const [kind, id] = k.split(':'); window[KBG_SAVED_KIND_META[kind].open](id); document.querySelector(`#sc [data-heart="${k}"]`).click(); closeSheet(); }, first);
await a.go('maui'); await a.has(mine.maui.filter((k) => k !== first), 'maui, one heart tapped again');
const clearAll = () => { window.confirm = () => true; openSavedSheet(); const e = [...document.querySelectorAll('#savedBody button')].find((x) => /^Clear all/.test(x.textContent)); if (e) e.click(); closeSheet(); };
await a.page.evaluate(clearAll);
await a.has([], 'maui, cleared'); await a.go('maui'); await a.has([], 'maui, cleared and opened again');
for (const isl of ['kauai', 'oahu', 'hawaii']) { await a.go(isl); await a.has(mine[isl], `${isl}, after Maui was cleared`); }

// 2 and the rest of 4. A day of the plan on each island, on a phone with what an older app left behind.
const b = await visitor('a day of the plan'); await b.page.addInitScript(() => { if (!localStorage.kbg_saves_v1) localStorage.kbg_saves_v1 = JSON.stringify({ 'beach:poipu': 1, 'act:mahaulepu_trail': 2, 'food:a_place_long_gone': 3, nonsense: 4 }); });
const day = {};
for (const isl of ISLANDS) {
  await b.go(isl); const was = isl === 'kauai' ? ['beach:poipu', 'act:mahaulepu_wildlife'] : []; await b.has(was, `${isl}, with an older app's saves`);
  day[isl] = await b.page.evaluate(() => { openPlanSheet(); const k = _planSlots.filter((s) => s.ref && s.kind !== 'tour').map((s) => `${s.kind}:${s.ref.id}`); [...document.querySelectorAll('#sc .plan-save')].find((e) => e.textContent === 'Save this day').click(); closeSheet(); return k; });
  ok(day[isl].length >= 3, `${isl}: a plan of ${day[isl].length} stops`); day[isl] = [...new Set([...was, ...day[isl]])]; await b.go(isl); await b.has(day[isl], `${isl}, the day saved`);
}
await b.go('kauai'); await b.has(day.kauai, 'kauai, after the days of the others');

// 3. A partner's place on Maui.
const c = await visitor('a partner'), row = { slug: 'test-cafe', name: 'Test Cafe', category: 'food', region: 'South Maui', lat: 20.75, lon: -156.45, placement: 'partner_pick' }, landed = () => c.page.waitForFunction(() => FOODS.some((x) => x.id === 'tp_test-cafe'), null, { timeout: 10000, polling: 50 });
c.town = [row]; await c.go('maui'); await landed();
await c.page.evaluate(() => { openFoodSheet('tp_test-cafe'); document.querySelector('#sc [data-heart="food:tp_test-cafe"]').click(); closeSheet(); openSheet('kaanapali'); document.querySelector('#sc [data-heart="beach:kaanapali"]').click(); closeSheet(); });
await c.has(['food:tp_test-cafe', 'beach:kaanapali'], 'maui, a partner saved');
c.late = 1500; await c.go('maui'); await c.has(['beach:kaanapali'], 'maui, before the partner lands'); await landed(); same(await c.page.evaluate(() => document.getElementById('savedCount').textContent), '2', 'the badge once the partner has landed'); await c.has(['food:tp_test-cafe', 'beach:kaanapali'], 'maui, after the partner lands');
c.town = null; c.late = 0; await c.go('maui'); await c.page.waitForTimeout(300); await c.has(['beach:kaanapali'], 'maui, no answer from the partner listings');
c.town = [row]; await c.go('maui'); await landed(); await c.has(['food:tp_test-cafe', 'beach:kaanapali'], 'maui, the partner back the next day');

// 5. The ids. The lists of Waikīkī are in the app itself, so only Oʻahu may show them.
const seen = new Map(); for (const isl of ISLANDS) for (const k of ids[isl]) { ok(!seen.has(k), `${k} stands on ${seen.get(k)} and on ${isl}`); seen.set(k, isl); } ok(seen.size > 900, `only ${seen.size} ids were read`);

// 6. The older copies.
for (const [file, isls] of [['/steward.html', ['oahu', 'kauai']], ['/p/demo.html', ['kauai']]]) {
  const d = await visitor(file, file), kept = {};
  for (const isl of isls) { await d.go(isl); kept[isl] = await d.page.evaluate(() => { const o = []; for (const [open, x, kind] of [['openSheet', B.find((b) => !b.warning_only), 'beach'], ['openHikeSheet', HIKES[0], 'hike'], ['openFoodSheet', FOODS[0], 'food']]) { window[open](x.id); document.querySelector(`#sc [data-heart="${kind}:${x.id}"]`).click(); closeSheet(); o.push(`${kind}:${x.id}`); } return o; }); await d.go(isl); await d.has(kept[isl], `${file} on ${isl}`); }
  if (isls[1]) { await d.go(isls[0]); await d.has(kept[isls[0]], `${file} on ${isls[0]}, after ${isls[1]}`); await d.page.evaluate(clearAll); await d.go(isls[1]); await d.has(kept[isls[1]], `${file} on ${isls[1]}, after ${isls[0]} was cleared`); }
}
await br.close(); srv.close();
console.log(`${ISLANDS.map((i) => `${i} ${mine[i].length} kinds, ${day[i].length} stops`).join('; ')}; ${seen.size} ids; ${checks} checks`);
if (fails.length) { console.log(fails.slice(0, 40).join('\n')); console.log(`FAIL: ${fails.length} of ${checks}`); process.exit(1); }
console.log('PASS');
