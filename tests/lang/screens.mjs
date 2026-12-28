/* Does a Japanese or Hindi visitor get the app's own screens in their language? tests/lang/run.mjs reads the records without a
 * browser. This one opens index.html, with every outside request blocked, and reads each text as it stands on the screen, because
 * the translation layer swaps one text node at a time: a sentence with a number in it needs an element of its own and a pattern.
 * Until December 27, 2026 the safety notice every visitor accepts, the first screen ("Which island are you on?") and the box
 * jellyfish, runoff and reef warnings came out in English, and nothing said so.
 *
 * It opens them on ordinary days and under alerts: the made up tsunami and storm days of tests/nws/big.json, where every screen
 * has to say what to do, the real surf alerts of December 27, 2026, and the made up flood days of tests/nws/flood.json.
 *
 *   node tests/lang/screens.mjs [--print]        About 80 seconds.
 *
 * A name, or a line of a record that has no translation yet, may be in English. Everything the app itself says may not, and a
 * sentence put together from a pattern may not keep an English word inside. When this fails, add the text to data/i18n-ja.js and
 * data/i18n-hi.js (a new block at the end), or a pattern when it holds a number.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const NOW = '2026-12-27T10:20:00-10:00', left = new Map(), count = { ja: 0, hi: 0 }, swaps = { ja: 0, hi: 0 }; let errs = [];
const days = (f) => JSON.parse(fs.readFileSync(path.join(root, 'tests/nws', f), 'utf8')), BIG = days('big.json'), SURF = days('cases.json').find((c) => c.name === 'follows');
// The flood days are in January. Here they are moved to the days the forecast below has.
const FLOOD = days('flood.json').map((c) => JSON.parse(JSON.stringify(c).replace(/2027-01-(\d\d)/g, (_, d) => `2026-12-${+d + 15}`)));

/** Every text and label under `sel` that a visitor can see or hear, once the translation layer is done with it. */
const read = async (sel) => {
  const tick = () => new Promise((r) => { const m = new MessageChannel(); m.port1.onmessage = r; requestAnimationFrame(() => requestAnimationFrame(() => m.port2.postMessage(0))); });
  await tick(); await tick(); const out = [], norm = (s) => s.replace(/\s+/g, ' ').trim();
  for (const e of document.querySelectorAll(sel)) {
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, null); let n;
    while ((n = w.nextNode())) { const p = n.parentElement; if (p && !p.closest('script,style,template,noscript,[hidden],[style*="display:none"],.leaflet-control-attribution')) out.push(norm(n.nodeValue)); }
    for (const x of [e, ...e.querySelectorAll('[aria-label],[title],[placeholder]')]) for (const a of ['aria-label', 'title', 'placeholder']) if (x.getAttribute && x.getAttribute(a)) out.push(norm(x.getAttribute(a)));
  }
  return [...new Set(out)].filter(Boolean);
};
/** Every line of every record, because a name may stay as it is (a long dash in it is shown as "to"), and every translation as the dictionary holds it, names and all. */
const records = (lang) => { const s = new Set(Object.values(I18N[lang]).map((x) => x.replace(/\s+/g, ' ').trim())), all = [B, HIKES, ACTS, FMARKETS, FOODS, FOOD_TRUCKS, GROCERIES, LOCAL_CRAFTS, GAS_STATIONS, DRINKS, CHANNELS, VENUES, WALKS, PLAN_BIKE, TOURS_LIBRARY, Object.values(P)]; const add = (v, d = 0) => { if (typeof v === 'string') for (const x of [v, v.replace(/\s*[\u2013\u2014]\s*/g, ' to ')]) s.add(x.replace(/\s+/g, ' ').trim()); else if (v && typeof v === 'object' && d < 3) Object.values(v).forEach((x) => add(x, d + 1)); }; all.forEach((L) => L && add(L)); return [...s]; };
const KEEP = /OceanSafe|weather\.gov\/hfo|oceansafety\.app(?:\/\w+)?|tsunami\.coast\.noaa\.gov|High Surf (?:Advisory|Warning)|Tsunami (?:Warning|Advisory|Watch)|(?:Hurricane|Tropical Storm) (?:Warning|Watch)|(?:Flash )?Flood (?:Warning|Advisory|Watch)|Open-Meteo|Open Beauty Facts|Longs Drugs|Viator|GetYourGuide|Google|OpenStreetMap|CartoDB|Leaflet|Act 104|English|(?:\b|(?<=\d))(?:AM|PM|LIVE|ft|mph|mi|mm|mL|UV|NWS|NOAA|USGS|EN|II|III|SPF)\b/g;

async function open(isl, lang, tz) {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: tz }), page = await ctx.newPage(); page.day = { now: NOW, features: [] };
  page.on('pageerror', (e) => errs.push(`${lang} ${isl}: ${e.message}`)); await page.clock.setFixedTime(new Date(NOW));
  await page.route('**/*', (r) => r.request().url().startsWith(host) ? r.continue() : r.abort());
  await page.route(/\/api\/wx\?k=alerts/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: new Date(page.day.now).toISOString(), features: page.day.features }) }));
  if (isl) await page.addInitScript((i) => { try { localStorage.setItem('os_island', i); } catch (e) {} }, isl);
  await page.goto(`${host}/?${isl ? `island=${isl}&` : ''}lang=${lang}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof B !== 'undefined' && B.length > 0 && typeof scored === 'object' && Object.keys(scored).length > 0 && window._i18nText && _i18nText('Stay out of the water today'), null, { timeout: 30000, polling: 100 });
  return page;
}
async function visit(isl, lang) {
  const page = await open(isl, lang, lang === 'ja' ? 'Asia/Tokyo' : 'Asia/Kolkata'), own = new Set(await page.evaluate(records, lang));
  const take = async (where, sel = '#sc') => {
    for (const t of await page.evaluate(read, sel)) {
      count[lang]++; const c = t.replace(/^[\d.]+ ?(?:mi|マイル|मील) ?[·・] ?/, '');
      // A stop of the day plan prints a clipped tip, the side of the island and a price in one line: each part has to pass by itself.
      const fine = (x) => { const cut = x.replace(/…$/, ''); return !/[A-Za-z]{3,}/.test(x.replace(KEEP, '')) || own.has(x) || cut !== x && [...own].some((o) => o.startsWith(cut)); };
      if (fine(t) || fine(c) || c.split(/ · |・/).every(fine) || /^Photo:/.test(t)) continue;
      const k = `${lang} "${t.slice(0, 200)}"`; if (!left.has(k)) left.set(k, `${isl}, ${where}`);
    }
  };
  /** Opens the day plan, and then the Swap list of one of its stops, another one each time. */
  let turn = 0; const plan = async (a, d, where) => {
    await page.evaluate(([a, d]) => { openPlanSheet(); _planArea = a; _planDay = d; _planSlots = null; renderPlanDay(); }, [a, d]); await take(`the day plan, ${a}, day ${d}, ${where}`);
    if (await page.evaluate((k) => { const l = [...document.querySelectorAll('#sc .plan-day .plan-slot')].filter((e, i) => _planSlots[i].ref && _planSlots[i].kind !== 'tour'); if (l.length) l[k % l.length].click(); return l.length; }, turn++)) { swaps[lang]++; await take(`the Swap list, ${a}, day ${d}, ${where}`, '#sc .plan-dd'); }
    await page.evaluate(() => closeSheet());
  };
  const day = (more) => page.evaluate(async (more) => {
    fetchLiveFeed = async () => {
      LIVE = { wind: 12, wd: 60, cloud: 30, uv: 7, rain: 0, rain72: 0, surf: 1, surf_unknown: false, swell_dir: 320, period: 12, tide: 1.2, tt: 'rising', tide_live: true, temp: 78, live: true, wx_live: true, precip_chance: 10, rain_state: 'off', rain_at: null, ...more };
      LIVE.tide_day = Array.from({ length: 25 }, (_, i) => 1 + Math.cos(i / 2)); LIVE.rain_hourly = { mm: Array.from({ length: 12 }, (_, i) => more.wet ? i % 4 : 0), t: Array.from({ length: 12 }, (_, i) => `2026-12-27T${String(10 + i).padStart(2, '0')}:00`) }; window._liveFetchedAt = new Date();
      FORECAST = Array.from({ length: 7 }, (_, i) => ({ date: `202${i < 5 ? 6 : 7}-${i < 5 ? '12-' + (27 + i) : '01-0' + (i - 4)}`, label: ['Today', 'Tmrw', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i], dayName: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i], shortDate: '12/27', tempMax: 80, tempMin: 70, es: [1, 1.5, 2.5, 4, 7, 99, 1][i], surf_unknown: i === 5, swell_dir: 320, period: 12, shores: null, wind: 12, cloud: 30, precip: i * 6, precip_chance: i * 15, uv: 6, weatherCode: 1, brown: i === 4 }));
      renderHeaderForecast();
    };
    while (NWS.busy) await NWS.busy; await fetchLive(); await rescore();
  }, more);
  const card = async (where, id, c) => { await page.evaluate(async ([id, c]) => { await rescore(); Object.assign(scored[id]._c, c); openSheet(id); document.querySelectorAll('#sc details').forEach((d) => { d.open = true; }); }, [id, c]); await take(where); await page.evaluate(() => closeSheet()); };
  await day({}); await take('the map', '#topbar,#tabs,#subtabs,.leaflet-marker-pane,#offline-bar,#shoreBar,.shore-bar');
  await take('the safety notice', '#disclaimerModal');
  await page.evaluate(() => openIslandGate()); await page.waitForTimeout(200); await take('the first screen', '#islandGate'); await page.evaluate(() => _gateClose());
  const ids = await page.evaluate(() => { const f = (g) => (B.find(g) || {}).id; return [...new Set([f((b) => b.reef && !b.warning_only), f((b) => /none/.test(b.lg) && !b.warning_only), f((b) => /full/.test(b.lg)), f((b) => b.warning_only), f((b) => WQ_NOTES[b.id])].filter(Boolean))]; });
  const adv = (type, wide, place) => ({ water: { adv: [{ type, wide, place, posted: '2026-12-20' }] } }), test = (d, v, more) => ({ water: { test: { d, place: 'Hanalei Bay', v, ...more } } });
  for (const [where, c] of [['a card on an ordinary day', {}], ['box jellyfish days', { jelly: { active: true } }], ['the days with most box jellyfish', { jelly: { active: true, peak: true } }], ['the note on a reef in small surf', { reefUnderstate: true, es: 2.2 }], ['big surf', { es: 6.5 }], ['no surf reading', { es: 99, surf_unknown: true }],
    ['brown water', { brown: true }], ['a State brown water advisory', adv('brown', false, 'Hanalei Bay')], ['a State brown water advisory for the island', adv('brown', true)], ['a river running high', { water: { river: { high: true, name: 'Hanalei River' } } }], ['a State bacteria advisory', adv('bacteria')], ['a State sewage advisory', adv('sewage')], ['a bacteria test', test('2026-12-15', 22)], ['a high bacteria test', test('2026-12-15', 422, { over: true })], ['an old bacteria test', test('2024-06-11', 10, { old: true })], ['a falling tide', { tt: 'falling', es: 3.2 }], ['a strong wind', { wind: 32, wd: 180 }], ['a strong sun', { uv: 12 }]])
    for (const id of ids) await card(where, id, c);
  for (const more of [{ wet: 1, rain_state: 'on', rain_until: new Date(2026, 11, 27, 15), rain: 12 }, { rain_state: 'off', rain_at: new Date(2026, 11, 27, 14), uv: 0 }, { surf: null, surf_unknown: true }, { surf: 5, wind: 27, wd: 180 }]) {
    await day(more); const f = JSON.stringify(more).slice(0, 60); await take(`the map with ${f}`, '#topbar,#offline-bar,.leaflet-marker-pane');
    for (const r of await page.evaluate(() => OUTLOOK_REGIONS.map((x) => x.key))) { await page.evaluate((r) => { window._outlookRegion = r; openOutlookSheet('surf'); }, r); await take(`the outlook, ${r}, ${f}`); await page.evaluate(() => closeSheet()); }
    for (const a of await page.evaluate(() => _planAreas().map((x) => x.key))) for (const d of [0, 2, 4]) await plan(a, d, f);
    await page.evaluate(() => { const s = B.filter((b) => !b.warning_only).slice(0, 5); s.forEach((b) => { if (!isSaved('beach', b.id)) toggleSaved('beach', b.id); }); openSavedSheet(); }); await take(`the saved list, ${f}`); await page.evaluate(() => closeSheet());
  }
  await day({}); for (const id of await page.evaluate(() => CHANNELS.map((c) => c.id))) { await page.evaluate((id) => openChannelSheet(id), id); await take(`the current ${id}`); await page.evaluate(() => closeSheet()); }
  const places = await page.evaluate(() => { const one = (l, g) => (l.find(g) || {}).id; return [['openHikeSheet', one(HIKES, (h) => h.sea)], ['openHikeSheet', one(HIKES, (h) => !h.sea && !h.beach_id)], ['openActSheet', one(ACTS, (a) => a.sea)], ['openActSheet', one(ACTS, (a) => a.beach_id)], ['openActSheet', one(ACTS, (a) => !a.sea && !a.beach_id)], ['openFoodSheet', FOODS[0].id], ['openMarketSheet', FMARKETS[0].id], ['openChannelSheet', CHANNELS[0].id]].filter((x) => x[1]); });
  for (const c of [...BIG.filter((c) => c.big[isl]), SURF, ...FLOOD]) {
    page.day = c; await page.clock.setFixedTime(new Date(c.now));
    await page.evaluate(async () => { while (NWS.busy) await NWS.busy; clearTimeout(NWS.retry); NWS.list = null; NWS.at = 0; NWS.failed = false; localStorage.removeItem(NWS_KEY); await nwsFetch(); });
    // On a flood day also a beach, a trail and an activity in the area, one of each by a stream and one that is not, and the sides it is on.
    const wet = await page.evaluate(() => {
      const t = Date.now(), on = (x) => nwsFloodFor(x) || nwsFloodFor(x, t, t + NWS_AHEAD), two = (l) => [(x) => x.stream, (x) => !x.stream].map((f) => (l.find((x) => f(x) && on(x)) || {}).id).filter(Boolean);
      return { beaches: two(B), places: [...two(HIKES).map((id) => ['openHikeSheet', id]), ...two(ACTS.filter((a) => !a.beach_id)).map((id) => ['openActSheet', id])], sides: _planAreas().map((x) => x.key).filter((k) => nwsFloodArea(k) || nwsFloodArea(k, t, t + NWS_AHEAD)) };
    });
    if (FLOOD.includes(c) && !wet.beaches.length) continue;
    await day({}); await take(`the map, ${c.name}`, '#topbar,#tabs,#subtabs,#nws-bar,#offline-bar,.leaflet-marker-pane,#shoreBar,.shore-bar');
    for (const id of new Set([...ids, ...wet.beaches])) await card(`a beach card, ${c.name}`, id, {});
    for (const [fn, id] of [...places, ...wet.places]) { await page.evaluate(([fn, id]) => window[fn](id), [fn, id]); await take(`${fn} ${id}, ${c.name}`); await page.evaluate(() => closeSheet()); }
    for (const r of await page.evaluate(() => OUTLOOK_REGIONS.map((x) => x.key))) { await page.evaluate((r) => { window._outlookRegion = r; openOutlookSheet('surf'); }, r); await take(`the outlook, ${r}, ${c.name}`); await page.evaluate(() => closeSheet()); }
    for (const a of [...wet.sides, ...await page.evaluate(() => _planAreas().map((x) => x.key))].slice(0, 2)) for (const d of [0, 1, 2]) await plan(a, d, c.name);
    for (const d of [0, 1, 2]) { await page.evaluate((d) => openToursSheet(d), d); await take(`the tours, day ${d}, ${c.name}`); await page.evaluate(() => closeSheet()); }
    await page.evaluate(() => openSavedSheet()); await take(`the saved list, ${c.name}`); await page.evaluate(() => closeSheet());
    await page.evaluate(() => openIslandGate()); await page.waitForTimeout(200); await take(`the first screen, ${c.name}`, '#islandGate'); await page.evaluate(() => _gateClose());
  }
  // Code is no text. On a slow connection the last script of the page can arrive after the dictionary, in pieces, and a translated piece does not run.
  const code = await page.evaluate(async () => { const s = document.createElement('script'), t = '// one · two\nwindow.late = 1;'; s.type = 'text/plain'; s.textContent = t; document.body.append(s); await new Promise((r) => setTimeout(r, 300)); return s.textContent === t ? '' : s.textContent; });
  if (code) errs.push(`${lang} ${isl}: the translation layer rewrote a script: ${code}`);
  // The greeting for a visitor who has saved places from before.
  for (const n of [5, 1]) {
    await page.evaluate((n) => { const l = getSavedCards(); l.slice(n).forEach((c) => toggleSaved(c.kind, c.id)); }, n); await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#kbgSavesCarryBanner', { timeout: 20000, state: 'attached' }); await take(`the greeting, ${n} saved`, '#kbgSavesCarryBanner');
  }
  await page.context().close();
}
await Promise.all([['kauai', 'ja'], ['oahu', 'ja'], ['maui', 'hi'], ['hawaii', 'hi']].map(([i, l]) => visit(i, l)));
await br.close(); srv.close();
console.log(`${count.ja} Japanese and ${count.hi} Hindi texts read on the app's own screens, ${swaps.ja} and ${swaps.hi} Swap lists of the day plan among them`);
if (left.size) console.log([...left].slice(0, process.argv.includes('--print') ? 999 : 60).map(([t, w]) => `${t}   ${w}`).join('\n'));
if (errs.length || left.size || count.ja < 2000 || count.hi < 2000 || swaps.ja < 60 || swaps.hi < 60) { console.log(`FAIL: ${left.size} texts in English, ${errs.length} page errors ${errs.slice(0, 3).join(' | ')}`); process.exit(1); }
console.log('PASS');
