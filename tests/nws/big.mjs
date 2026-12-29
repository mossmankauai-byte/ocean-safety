/* Tsunami, hurricane and tropical storm alerts in the app. Opens every beach, trail and activity of the four islands, one or more
 * of every other card, the lists, the Outlook, the day plan, the tours and the messages to share on the seven made up days of
 * big.json, with every outside request blocked and the clock pinned.
 *
 *   node tests/nws/big.mjs        About half a minute.
 *
 * 1. The rule by itself: which island an alert is for, by forecast zone and by county, which of two is the stronger one, how long
 *    one counts that has no end. A test, a cancellation, a statement and a flood alert count for nothing. The server sends on what
 *    the app needs to read an alert, and nothing else.
 * 2. While an alert keeps people from the shore: the bar under the header, every card, list, sheet and message names it and says
 *    what to do. No pin is green or amber, nothing is offered for that day (no beach, trail, tour or plan), no card gives the way
 *    to the shore or counts on a lifeguard, and under a tsunami alert no card shows a tide.
 * 3. While a storm watch is out: the same notice, nothing green, no plain yes for a tour, and no plan for the two days after.
 * 4. An island without one, and a day with tests and cancellations only, reads word for word as if there were none.
 * 5. Whatever is open when an alert comes changes by itself, and is back as it was when the alert is called off.
 * 6. The lobby screen, the map framed in our own pages, and the two older copies of the app: steward.html and p/demo.html.
 * 7. A beach in the lists of Waikīkī is one of ours: the lifeguard its line gives is the one of our record, and it never says calm.
 * The words in Japanese and Hindi are read by tests/lang.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const days = JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/big.json'), 'utf8')), cases = JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/cases.json'), 'utf8'));
const ISLANDS = ['kauai', 'maui', 'oahu', 'hawaii'], fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; };

// Written by hand, so a change to the words of the rule is a change here too. The call at the top of a card.
const CALL = {
  'Tsunami Warning': 'Leave the shore now', 'Tsunami Advisory': 'Stay off the beach and out of the water', 'Tsunami Watch': 'Be ready to leave the shore',
  'Hurricane Warning': 'Stay away from the shore', 'Tropical Storm Warning': 'Stay away from the shore', 'Hurricane Watch': 'Use caution today', 'Tropical Storm Watch': 'Use caution today',
};
const WATCH = /^(Hurricane|Tropical Storm) Watch$/;
// The seven days from today on each day of big.json, read by hand from its times: x is a day on which nothing is offered. A tsunami
// alert without an end counts for a day and a storm alert for two. A storm watch leaves today open and closes the two days after.
const all = (s) => Object.fromEntries(ISLANDS.map((i) => [i, s])), OPEN = '.......';
const SHUT = [all('xx.....'), { maui: 'x......', hawaii: 'x......' }, all('xx.....'), { maui: 'xxx....', oahu: '.xx....', hawaii: 'xxx....' }, { kauai: '.xx....' }, all('xx.....'), {}];
ok(days.length === SHUT.length, `big.json has ${days.length} days, the list here ${SHUT.length}`);

// 1. The rule by itself.
const M = vm.createContext({ Date: class extends Date { static now() { return M.T; } } });
vm.runInContext(fs.readFileSync(path.join(root, 'scripts/nws_surf.inc.js'), 'utf8'), M);
// The forecast zones by the names the Weather Service gives them (api.weather.gov/zones?area=HI, Dec 27 2026), the numbers of its older map
// (002, 005, 008, 012, 019 to 021, 024, 025) and the counties. The others are Niʻihau, Molokaʻi, Lānaʻi and Kahoʻolawe.
const z = (...l) => l.map((n) => 'HIZ' + String(n).padStart(3, '0'));
const CODES = {
  kauai: z(2, 3, 4, 29, 30, 31).concat('HIC007'), oahu: z(5, 6, 7, 8, 9, 10, 11, 32, 33, 34, 35, 36).concat('HIC003'),
  maui: z(17, 18, 19, 20, 21, 22, 45, 46, 47, 48, 49, 50).concat('HIC009'), hawaii: z(23, 24, 25, 26, 27, 28, 51, 52, 53, 54).concat('HIC001'),
}, NONE = z(1, 12, 15, 16, 37, 38, 39, 40, 41, 42, 43, 44).concat('HIC005');
const one = (ev, UGC, more = {}) => ({ properties: { event: ev, status: 'Actual', messageType: 'Alert', onset: '2026-12-27T09:00:00-10:00', effective: '2026-12-27T07:00:00-10:00', expires: '2026-12-27T08:30:00-10:00', ends: null, description: '', geocode: { UGC }, ...more } });
const T0 = Date.parse('2026-12-27T08:00:00-10:00'), H = 36e5; M.T = T0;
const found = (features, isl, at = T0) => { const l = M.nwsRead({ features }), a = M.nwsFind(l, { isl }, at) || M.nwsWatch(l, { isl }, at); return a ? a.ev : ''; };
for (const code of [...Object.values(CODES).flat(), ...NONE]) for (const isl of ISLANDS) ok((found([one('Tsunami Warning', [code])], isl) !== '') === CODES[isl].includes(code), `${code} ${CODES[isl].includes(code) ? 'does not count' : 'counts'} for ${isl}`);
for (const isl of ISLANDS) for (const l of [[], ['CAZ001'], undefined]) ok(found([one('Tsunami Warning', l)], isl) === 'Tsunami Warning', `an alert with the codes ${l} does not count for ${isl}`);
const RANK = ['Tsunami Warning', 'Hurricane Warning', 'Tsunami Advisory', 'Tropical Storm Warning', 'Tsunami Watch', 'Hurricane Watch', 'Tropical Storm Watch'];
RANK.forEach((a, i) => RANK.slice(i + 1).forEach((b) => { for (const l of [[a, b], [b, a]]) ok(found(l.map((e) => one(e, ['HIC007'])), 'kauai') === a, `${b} is named before ${a}`); }));
for (const ev of RANK) {
  const w = M.NWS_WORDS[ev], end = /^Tsunami/.test(ev) ? 24 : 48, at = (h, more) => found([one(ev, ['HIC007'], more)], 'kauai', T0 + h * H);
  ok(w && w.call === CALL[ev] && w.why && w.act && !/[\u2012-\u2014]|\bsafe/i.test(w.call + w.why + w.act), `${ev}: ${JSON.stringify(w)}`);
  ok(at(0) === ev, `${ev} does not count before its onset, which can be the hour the first wave or the wind is due`);
  ok(at(end - 1) === ev && at(end + 1) === '', `${ev} without an end does not count for ${end} hours after the last answer`);
  ok(at(2, { ends: '2026-12-27T11:00:00-10:00' }) === ev && at(4, { ends: '2026-12-27T11:00:00-10:00' }) === '', `${ev} does not stop at its end`);
  for (const more of [{ status: 'Test' }, { status: 'Exercise' }, { messageType: 'Cancel' }]) ok(at(0, more) === '', `${ev} counts with ${JSON.stringify(more)}`);
}
for (const ev of ['Tsunami Information Statement', 'Hurricane Local Statement', 'Flash Flood Warning', 'Flood Advisory', 'High Wind Warning', 'constructor']) ok(found([one(ev, ['HIC007'])], 'kauai') === '', `${ev} counts`);
ok(M.nwsRead({ features: [{}] }) === null && M.nwsRead({}) === null && M.nwsRead(null) === null, 'an answer that cannot be read is taken for no alert');
for (const [i, c] of days.entries()) { M.T = Date.parse(c.now); for (const isl of ISLANDS) ok(found(c.features.filter((f) => !/^High Surf/.test(f.properties.event)), isl, M.T) === c.big[isl], `${c.name} ${isl}: big.json says "${c.big[isl]}"`); ok(Object.keys(SHUT[i]).sort().join() === ISLANDS.filter((x) => c.big[x]).sort().join(), `${c.name}: the days written here are for other islands`); }
// What the server sends on. The app reads the same alerts from it as from the full answer, and only High Surf keeps its text.
const { trimAlerts } = await import(pathToFileURL(path.join(root, 'netlify/functions/wx.mjs')).href);
for (const c of [...days, ...cases]) {
  M.T = Date.parse(c.now); const t = trimAlerts({ features: c.features }, c.now), l = (f) => JSON.stringify(M.nwsRead({ features: f }));
  ok(t && t.at === c.now && l(t.features) === l(c.features), `${c.name}: the app reads other alerts from what the server sends`);
  ok(t && t.features.every((f) => Object.keys(f.properties).length === 9 && !!f.properties.description === (/^High Surf/.test(f.properties.event) && !!c.features.find((x) => x.properties.event === f.properties.event && x.properties.description))), `${c.name}: the server sends other fields, or the text of a storm bulletin`);
}
ok(trimAlerts({ features: [one('High Wind Warning', ['HIC007']), one('Tsunami Warning', ['HIC007'])] }).features.length === 1 && trimAlerts({ features: [{}] }) === null && trimAlerts(null) === null, 'the server sends on an alert nobody reads, or takes an answer it cannot read for no alert');
console.log(`rule             ${checks} checks`);

// The pages.
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]);
  // A page of ours with the map in a frame, as scripts/live_map.py writes them.
  if (p === '/frame.html') { r.writeHead(200, { 'content-type': TYPE['.html'] }); return r.end(`<!doctype html><title>x</title><iframe id="f" src="/?ref=w-page&${q.url.split('?')[1]}" style="width:390px;height:480px"></iframe>`); }
  const f = path.join(root, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

async function open(isl, c, { file = '', qs = '', frame } = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'Pacific/Honolulu' }), page = await ctx.newPage(); page.errs = []; page.day = c;
  page.on('pageerror', (e) => page.errs.push(e.message)); await page.clock.setFixedTime(new Date(c.now));
  await page.route('**/*', (r) => r.request().url().startsWith(host) ? r.continue() : r.abort());
  await page.route(/\/api\/wx\?k=alerts/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: new Date(page.day.now).toISOString(), features: page.day.features }) }));
  await page.addInitScript((i) => { try { localStorage.setItem('os_island', i); } catch (e) {} }, isl);
  await page.goto(`${host}/${frame ? 'frame.html' : file}?island=${isl}${qs}`, { waitUntil: 'domcontentloaded' });
  page.app = frame ? await (await page.waitForSelector('#f')).contentFrame() : page;
  await page.app.waitForFunction(() => typeof getCond === 'function' && typeof B !== 'undefined' && B.length > 0 && typeof scored === 'object' && Object.keys(scored).length > 0, null, { timeout: 30000, polling: 100 });
  await page.app.evaluate(weather); return page;
}
// A flat, sunny week, which is the dangerous case: without the alert the model says go.
const weather = async () => {
  const load = async () => {
    LIVE = { wind: 6, wd: 70, cloud: 30, uv: 7, rain: 0, rain72: 0, surf: 0.8, surf_unknown: false, swell_dir: 320, period: 12, tide: 1.2, tt: 'rising', tide_live: true, temp: 78, live: true, wx_live: true }; window._liveFetchedAt = new Date();
    FORECAST = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ date: new Date(Date.now() - 36e6 + i * 864e5).toISOString().slice(0, 10), label: i ? 'D' + i : 'Today', dayName: 'D' + i, shortDate: '', tempMax: 80, tempMin: 70, es: 0.8, surf_unknown: false, swell_dir: 320, period: 12, wind: 6, cloud: 30, precip: 0, precip_chance: 0, uv: 7, weatherCode: 0, brown: false }));
  };
  // steward.html and p/demo.html wrap fetchLive itself, so replace the wrapper and keep its alert check.
  if (typeof fetchLiveFeed === 'function') fetchLiveFeed = load; else fetchLive = async () => { await Promise.all([load(), nwsFetch()]); };
  while (NWS.busy) await NWS.busy; await fetchLive(); await rescore(); if (typeof updateFreshnessIndicator === 'function') updateFreshnessIndicator();
};
// Another day on the same page: the clock moves, the last answer is forgotten, and weather and alerts are asked for again.
async function day(page, c) {
  page.day = c; await page.clock.setFixedTime(new Date(c.now));
  await page.app.evaluate(async () => { while (NWS.busy) await NWS.busy; clearTimeout(NWS.retry); NWS.list = null; NWS.at = 0; NWS.failed = false; localStorage.removeItem(NWS_KEY); await fetchLive(); await rescore(); updateFreshnessIndicator(); });
}
async function pool(jobs, n = 4) { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); }

// Everything the app shows of an island on one day. ev and call: what every surface has to say, watch: it is a storm watch, shut: the days
// on which nothing is offered. Gives back what is wrong and how much was looked at.
const look = async ({ ev, call, watch, shut }) => {
  const bad = [], n = { beach: 0, sea: 0, inland: 0, card: 0, plan: 0, tour: 0, message: 0, row: 0 }, $ = (s) => document.querySelector(s), sc = $('#sc'), txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''), shown = (e) => !!e && getComputedStyle(e).display !== 'none';
  const WAY = 'a[href*="maps.google"],a[href*="google.com/maps"]', PRAISE = /calm conditions|conditions are calm|calmer today|look good|good now|marginal for|comfortable|family friendly|flat surf|enjoy the water/i;
  // A card has to name the alert and give the call. Beside a High Surf alert a storm watch is named with what it means.
  const need = (at, t, both = true) => { if (!t.includes(ev) || (both && !t.includes(call))) bad.push(`${at}: does not say it, "${t.slice(0, 160)}"`); };
  const bar = $('#nws-bar'), words = NWS_WORDS[ev], good = OS_PIN_COL.good.toLowerCase(), amber = OS_PIN_COL.caution.toLowerCase(), last = ev.split(' ').pop();
  if (bar.hidden || !shown(bar)) bad.push('the bar under the header is hidden');
  need('bar', txt(bar), !watch); if (!txt(bar).includes(words.act)) bad.push(`bar: does not say what to do, "${txt(bar)}"`);
  if (getComputedStyle(bar).backgroundColor !== (watch ? 'rgb(254, 243, 199)' : 'rgb(254, 226, 226)')) bad.push('bar: wrong color');
  if (watch ? !txt($('#liveNowVal')) : txt($('#liveNowVal')) !== ev) bad.push(`chip on the map: "${txt($('#liveNowVal'))}"`);

  for (const b of B) {
    const r = scored[b.id], at = 'beach ' + b.id, pin = ((mkrs[b.id] && mkrs[b.id].options.icon.options.html) || '').toLowerCase(), surf = nwsFor(b); n.beach++;
    openSheet(b.id); const t = txt(sc), v = $('#sc .bc-verdict'), parts = [...sc.querySelectorAll('.bc-verdict,.bc-tiles,.pc-chips,.best-time,.wx-bar,.vis-section,.hero,.nws-note')].map(txt).join(' '), q = b.warning_only ? '' : (_QA_ANS || []).join(' ').replace(/<[^>]+>/g, '').replace(/The tag describes[^.]*\./, '');
    need(at, t, !(watch && surf)); if (!t.includes(words.act) && !(watch && surf && b.warning_only)) bad.push(`${at}: does not say what to do`);
    const m = PRAISE.exec(parts + ' ' + q); if (m) bad.push(`${at}: "${m[0]}" on the card`);
    if (r.status === 'green' || r.kid || pin.includes(good) || (v && v.classList.contains('green')) || savedVerdict({ kind: 'beach', id: b.id, item: b }).status === 'green') bad.push(`${at}: green, or offered for kids`);
    if (!!t.match(/Tours and offers nearby/) && !watch) bad.push(`${at}: offers a tour`);
    if (watch) { if (!sc.querySelector(WAY)) bad.push(`${at}: a storm watch took the directions off`); continue; }
    if (!b.warning_only && (r.status !== 'hidden' || r.reason !== ev || r.top.length)) bad.push(`${at}: ${r.status}, ${r.reason}, ${r.top}`);
    if (pin.includes(amber) || (!b.warning_only && (!v || !v.classList.contains('red') || !txt(v).includes(call)))) bad.push(`${at}: an amber pin, or another call at the top: "${txt(v)}"`);
    if (sc.querySelector(WAY)) bad.push(`${at}: gives the way there`);
    if ($('#sc .lg-badge') || /Lifeguarded|Not always guarded/.test(txt($('#sc .pc-chips'))) || [...sc.querySelectorAll('.pc-hours')].some((e) => /Lifeguard/.test(txt(e)))) bad.push(`${at}: counts on a lifeguard`);
    if (/^Tsunami/.test(ev) && !b.warning_only && !/No datatide/.test(txt($('#sc .bc-tiles')))) bad.push(`${at}: shows a tide, "${txt($('#sc .bc-tiles'))}"`);
  }
  for (const [kind, list, fn] of [['trail', HIKES, openHikeSheet], ['activity', ACTS, openActSheet]]) for (const p of list) {
    fn(p.id); const at = `${kind} ${p.id}`, sea = !!(p.sea || p.beach_id), go = $('#sc .pc-bar [data-go]'), note = txt($('#sc [data-nws-place]')); n[sea ? 'sea' : 'inland']++;
    need(at, note, !(watch && /High Surf/.test(note)));
    if (go && shown(go) !== (watch || !sea)) bad.push(`${at}: directions ${shown(go) ? 'to a place by the sea' : 'are gone'}`);
  }
  // One or more of every other card, and the two lists. A rip current is at the shore, so it has no way there either.
  const first = (l, k = 2) => (l || []).slice(0, k).map((x) => x.id), old = [window._activeTab, window._activeSub];
  for (const [kind, ids, fn] of [['food', first(FOODS), openFoodSheet], ['market', first(FMARKETS), openMarketSheet], ['gas', first(GAS_STATIONS), openGasSheet], ['grocery', first(GROCERIES), openGrocerySheet], ['shop', first(LOCAL_CRAFTS), openCraftSheet],
    ['drinks', first(DRINKS), openDrinkSheet], ['business center', first(VENUES), openVenueSheet], ['company', Object.keys(P), openPoiSheet], ['rip current', first(CHANNELS, 99), openChannelSheet]]) for (const id of ids) {
    sc.innerHTML = ''; fn(id); if (!sc.innerHTML) continue;   // a company of another island
    n.card++; need(`${kind} ${id}`, txt($('#sc [data-nws-big]')));
    if (kind === 'rip current' && shown($('#sc [data-go="shore"]')) !== watch) bad.push(`${kind} ${id}: ${watch ? 'the way there is gone' : 'gives the way there'}`);
  }
  for (const b of B.slice(0, 6)) if (!isSaved('beach', b.id)) toggleSaved('beach', b.id);
  openSavedSheet(); need('saved list', txt($('#sc [data-nws-big]'))); if (/Calmer today/.test(txt($('#savedBody'))) || (!watch && /Use caution/.test(txt($('#savedBody'))))) bad.push(`saved list: "${txt($('#savedBody')).slice(0, 200)}"`);
  window._activeTab = 'shopping'; window._activeSub = 'food'; openTownList(); need('list of shops', txt($('#sc [data-nws-big]'))); [window._activeTab, window._activeSub] = old;

  for (const g of OUTLOOK_REGIONS) {
    const at = 'outlook ' + g.key; window._outlookRegion = g.key; openOutlookSheet('surf'); const t = txt(sc); need(at, t); if (!watch && $('#outlookVid')) bad.push(`${at}: suggests a video`);
    if (bestBeachesForRegion(g.r).some((x) => !watch || x.st === 'green') || (!watch && (bestTrailsForRegion(g.r).length || /Best beaches now|Best trails now|Top tour pick/.test(t)))) bad.push(`${at}: offers something`);
    if (!g.r) continue;
    const st = regionStatus(g.r), v = txt($(`#shore-${g.key} .shore-v`)); if (watch ? st === 'good' : st !== 'poor') bad.push(`shore ${g.key}: ${st}`); if (!watch && v !== last) bad.push(`shore bar ${g.key}: "${v}"`);
  }
  if (nwsHalt() ? pickFeaturedTour(getIslandConditions()) && matchTour(pickFeaturedTour(getIslandConditions()), getIslandConditions()).level !== 'no' : false) bad.push('a tour is picked for today');

  openPlanSheet();
  for (const a of _planAreas()) for (const tours of [false, true]) for (let d = 0; d < 7; d++) {
    _planArea = a.key; _planTours = tours; _planDay = d; planRebuild(); n.plan++;
    const at = `plan ${a.key} day ${d}`, x = shut[d] === 'x', why = txt($('#sc .plan-why')), stops = (_planSlots || []).length;
    if (x ? stops || $('#sc .plan-day') || $('#sc .plan-offer') || $('#sc .plan-save') || !why.includes('We make no plan for this day while it is in effect.') || !why.includes(ev) || (!watch && !why.includes(call)) : stops < 3 || !$('#sc .plan-day') || /We make no plan/.test(why)) bad.push(`${at}: ${stops} stops, "${why.slice(0, 160)}"`);
    if (watch && !d && (/looks calm/.test(why) || $('#sc .plan-why.good'))) bad.push(`${at}: "${why}"`);
  }
  _planTours = false; _planDay = 0;
  openToursSheet(); if (!watch && _selectedDayIdx) bad.push(`the tours open on day ${_selectedDayIdx}`);
  for (let d = 0; d < 7; d++) {
    selectTourDate(d); n.tour++; const t = txt(sc), x = shut[d] === 'x', cards = sc.querySelectorAll('[id^="tourcard-"]').length;
    if (x ? cards || !/No tours are listed for this day while it is in effect\./.test(t) || !t.includes(ev) || sc.querySelector('iframe,[data-gyg-widget]') : !cards || /No tours are listed for this day/.test(t)) bad.push(`tours day ${d}: ${cards} cards, "${t.slice(0, 160)}"`);
    const yes = TOURS_LIBRARY.filter((k) => matchTour(k, getDayConditions(d)).level === 'yes'); if ((x || (watch && !d)) && yes.length) bad.push(`tours day ${d}: a plain yes for ${yes.map((k) => k.id)}`);
  }
  selectTourDate(0);

  const WET = /\d ft\b|calm|before you go/i;   // no reading, and no word that sends anyone there
  for (const b of B) if (!b.warning_only && !(watch && b.park_closed)) { openSheet(b.id); const m = shBeachMessage(b.id), at = 'message ' + b.id; n.message++; if (!m.startsWith(b.name + ', ')) bad.push(`${at}: "${m}"`); need(at, m, !watch || !nwsFor(b)); if (watch ? /\bcalm(er)?\b/i.test(m) : WET.test(m)) bad.push(`${at}: "${m}"`); }
  for (const g of OUTLOOK_REGIONS) { const m = shOutlookMessage(g), at = 'message of the ' + g.key; n.message++; need(at, m, !watch); if (watch ? /\bcalm(er)?\b/i.test(m.replace('No lifeguarded beach reads calmer right now', '')) : WET.test(m)) bad.push(`${at}: "${m}"`); }

  // The lists of Waikīkī lie over the map and its bar.
  if (ACTIVE.zones) for (const s of ACTIVE.zones[0].sections) for (const mode of ['town', 'family']) {
    openDistrictView(s); _dvSetMode(mode); _dvRender(); const rows = [...document.querySelectorAll('#dvList .dv-row')], at = `Waikīkī ${txt($('#dvName'))} ${mode}`; need(at, txt($('#dvList .nws-note')));
    _dvSet.forEach((p, i) => { if (p.cat !== 'beach') return; n.row++; const t = txt(rows[i]); if (!watch && (!t.includes(ev + ' in effect') || rows[i].querySelector('.dv-dir'))) bad.push(`${at}, ${p.n}: "${t}"${rows[i].querySelector('.dv-dir') ? ', with the way there' : ''}`); if (watch && !rows[i].querySelector('.dv-dir')) bad.push(`${at}, ${p.n}: the way there is gone`); });
  }
  if (ACTIVE.zones) closeDistrictView();
  closeSheet(); return { bad, n };
};
// The words of a day, to hold one day against another: every pin, card, list, plan, tour list and message.
const digest = () => {
  const out = {}, sc = document.querySelector('#sc'), put = (k, t) => { out[k] = String(t).replace(/\s+/g, ' ').trim(); }, bar = document.querySelector('#nws-bar');
  put('bar', bar.hidden ? '' : bar.textContent); put('chip', document.querySelector('#liveNowVal').textContent); put('shores', [...document.querySelectorAll('.shore-v')].map((e) => e.textContent).join('|') + OUTLOOK_REGIONS.map((g) => (g.r ? regionStatus(g.r) : '')).join('|'));
  for (const b of B) { openSheet(b.id); put('beach ' + b.id, sc.innerHTML); put('pin ' + b.id, mkrs[b.id] ? mkrs[b.id].options.icon.options.html.replace(/animation-delay:\d+ms/, '') : ''); if (!b.warning_only) put('message ' + b.id, shBeachMessage(b.id)); }
  for (const x of HIKES) { openHikeSheet(x.id); put('trail ' + x.id, sc.innerHTML); } for (const x of ACTS) { openActSheet(x.id); put('activity ' + x.id, sc.innerHTML); }
  openFoodSheet(FOODS[0].id); put('food', sc.innerHTML); if (CHANNELS[0]) { openChannelSheet(CHANNELS[0].id); put('rip current', sc.innerHTML); }
  for (const g of OUTLOOK_REGIONS) { window._outlookRegion = g.key; openOutlookSheet('surf'); put('outlook ' + g.key, sc.textContent); put('message of the ' + g.key, shOutlookMessage(g)); }
  openPlanSheet(); for (const a of _planAreas()) for (let d = 0; d < 7; d++) { _planArea = a.key; _planDay = d; planRebuild(); put(`plan ${a.key} ${d}`, sc.textContent); }
  openToursSheet(); for (let d = 0; d < 7; d++) { selectTourDate(d); put('tours ' + d, sc.textContent); } selectTourDate(0);
  closeSheet(); return out;
};
const sum = {}, add = (o) => { for (const k in o) sum[k] = (sum[k] || 0) + o[k]; }; let same = 0;
await pool(ISLANDS.map((isl) => async () => {
  const page = await open(isl, days[0]);
  for (const [i, c] of days.entries()) {
    await day(page, c); const ev = c.big[isl];
    if (ev) {
      const r = await page.evaluate(look, { ev, call: CALL[ev], watch: WATCH.test(ev), shut: SHUT[i][isl] }); add(r.n);
      checks += Object.values(r.n).reduce((a, b) => a + b, 0); r.bad.forEach((m) => fails.push(`${c.name}, ${isl}, ${m}`)); continue;
    }
    // 4. The same day without the alerts that go by island.
    const got = await page.evaluate(digest), surf = { ...c, features: c.features.filter((f) => /^High Surf/.test(f.properties.event)) }; await day(page, surf); const want = await page.evaluate(digest);
    for (const k in want) { same++; ok(got[k] === want[k], `${c.name}, ${isl}: ${k} is not what it is without such an alert: "${String(got[k]).slice(0, 200)}"`); }
    const all = Object.values(got).join(' '), m = /Tsunami (?:Warning|Advisory|Watch)|Hurricane W|Tropical Storm W/.exec(all); ok(!m, `${c.name}, ${isl}: "${m && all.slice(m.index - 60, m.index + 60)}"`);
  }
  ok(!page.errs.length, `${isl}: page error ${page.errs[0]}`); await page.context().close();
}));
ok(sum.beach > 500 && sum.sea > 200 && sum.inland > 500 && sum.card > 300 && sum.plan > 900 && sum.message > 400 && sum.row > 60 && same > 1500, `too little was seen for the checks above to prove much: ${JSON.stringify(sum)} ${same}`);
console.log(`under an alert   ${Object.entries(sum).map(([k, v]) => `${k} ${v}`).join(', ')}`); console.log(`without one      ${same} texts held against the same day`);

// 5. What is open when the alert comes, and when it is called off.
const quiet = { ...days[0], features: [] };
await pool([['kauai', [['a beach', () => openSheet('hanalei')], ['a trail by the sea', () => openHikeSheet(HIKES.find((h) => h.sea).id)], ['a trail inland', () => openHikeSheet(HIKES.find((h) => !h.sea && !h.beach_id).id)], ['an activity by the sea', () => openActSheet(ACTS.find((x) => x.sea || x.beach_id).id)],
  ['a restaurant', () => openFoodSheet(FOODS[0].id)], ['a business center', () => openVenueSheet(VENUES[0].id)], ['a company', () => openPoiSheet(Object.keys(P)[0])], ['a rip current', () => openChannelSheet(CHANNELS[0].id)],
  ['the saved list', () => { for (const b of B.filter((x) => !x.warning_only).slice(0, 5)) if (!isSaved('beach', b.id)) toggleSaved('beach', b.id); openSavedSheet(); }]]],
['maui', [['the plan', () => openPlanSheet()], ['the tours', () => openToursSheet(0)], ['the Outlook', () => openOutlookSheet('surf')], ['the list of shops', () => { window._activeTab = 'shopping'; window._activeSub = 'food'; openTownList(); }]]],
['oahu', [['a list of Waikīkī', () => { openDistrictView(ACTIVE.zones[0].sections[2]); _dvRender(); }]]]].flatMap(([isl, l]) => [days[0], days[3]].filter((c) => c.big[isl]).map((c) => async () => {
  const page = await open(isl, { ...quiet, now: c.now }), ev = c.big[isl];
  const read = () => page.evaluate(() => { const v = document.querySelector('#distView.on') || document.querySelector('#sc'); return { t: v.innerText.replace(/\s+/g, ' ').trim(), way: [...v.querySelectorAll('a[href*="maps.google"],a[href*="google.com/maps"],.dv-dir')].filter((e) => getComputedStyle(e).display !== 'none').length, sheet: !!document.querySelector('#distView.on,#sheet.on') }; });
  const now = async (f) => { page.day = { ...c, features: f }; await page.evaluate(async () => { await nwsRefresh(); }); };
  for (const [what, openIt] of l) {
    await now([]); await page.evaluate(openIt); const a = await read(); await now(c.features); const b = await read(); await now([]); const z = await read(), at = `${what} on ${isl}, open when a ${ev} comes`;
    ok(a.sheet && !a.t.includes(ev), `${at}: "${a.t.slice(0, 120)}" before`);
    ok(b.sheet && b.t.includes(ev) && (WATCH.test(ev) || b.t.includes(CALL[ev])), `${at}: goes on with "${b.t.slice(0, 160)}"`);
    if (what === 'the saved list') ok(/Calmer today|Use caution/i.test(a.t) && !/Calmer today|Use caution/i.test(b.t) && /Not recommended/i.test(b.t), `${at}: the rows read "${b.t.slice(-260)}"`);
    ok(z.t === a.t && z.way === a.way, `${at}: is not back as it was when the alert is called off: "${z.t.slice(0, 160)}"`);
    if (/beach|by the sea|rip current|Waikīkī/.test(what) && !WATCH.test(ev)) ok(a.way > b.way, `${at}: still gives the way there`);
    await page.evaluate(() => { if (document.querySelector('#distView.on')) closeDistrictView(); closeSheet(); });
  }
  ok(!page.errs.length, `${isl}: page error ${page.errs[0]}`); await page.context().close();
})));

// 6. The lobby screen, the framed map and the two older copies.
await pool([
  ...[['kauai', 0], ['hawaii', 3], ['oahu', 3], ['maui', 6]].flatMap(([isl, i]) => ['', 'steward.html'].map((file) => async () => {
    const c = days[i], ev = c.big[isl], page = await open(isl, c, { file, qs: '&mode=screen' }), at = `lobby screen ${file || 'index.html'} ${isl}`;
    const t = await page.waitForFunction((e) => { const s = document.querySelector('#osLobby'), t = s ? s.innerText.replace(/\s+/g, ' ') : ''; return s.querySelector('.osl-verdict') && (!e || t.includes(e)) && t; }, ev, { timeout: 20000, polling: 100 }).then((h) => h.jsonValue(), () => '');
    if (ok(t, `${at}: never names the ${ev || 'beaches'}`)) {
      if (ev && !WATCH.test(ev)) ok(t.includes(CALL[ev]) && !/Lifeguard:|\bSURF\b|Calmer today/.test(t), `${at}: "${t}"`); else ok(/Lifeguard:/.test(t) && !(ev && /Calmer today/.test(t)), `${at}: "${t}"`);
      if (!file) ok(t.startsWith(`OceanSafe · ${{ kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' }[isl]} `), `${at}: "${t.slice(0, 60)}"`);
    }
    ok(!page.errs.length, `${at}: page error ${page.errs[0]}`); await page.context().close();
  })),
  ...ISLANDS.map((isl) => async () => {
    const c = days[isl === 'oahu' ? 3 : 0], ev = c.big[isl], page = await open(isl, c, { frame: true, qs: '&tab=beaches' }), r = await page.app.evaluate(() => { const b = document.querySelector('#nws-bar'); return { page: window.OS_PAGE, t: b.textContent.replace(/\s+/g, ' '), h: b.getBoundingClientRect().height, green: B.filter((x) => mkrs[x.id] && mkrs[x.id].options.icon.options.html.toLowerCase().includes(OS_PIN_COL.good.toLowerCase())).length }; });
    ok(r.page && r.h > 20 && r.t.includes(ev) && !r.green, `framed map ${isl}: ${JSON.stringify(r)}`); ok(!page.errs.length, `framed map ${isl}: page error ${page.errs[0]}`); await page.context().close();
  }),
  ...[...ISLANDS.map((isl) => ['steward.html', isl]), ['p/demo.html', 'kauai']].map(([file, isl]) => async () => {
    const page = await open(isl, days[0], { file });
    for (const [i, c] of days.entries()) {
      await day(page, c); const ev = c.big[isl], at = `${file}, ${c.name}, ${isl}`;
      const r = await page.evaluate(({ ev, call, watch, shut }) => {
        const bad = [], sc = document.querySelector('#sc'), txt = () => sc.textContent.replace(/\s+/g, ' ').trim(), bar = document.querySelector('#nws-bar'), any = /Tsunami (?:Warning|Advisory|Watch)|Hurricane W|Tropical Storm W/; let n = 0;
        const need = (k, t) => { n++; if (ev ? !t.includes(ev) || !t.includes(call) : any.test(t)) bad.push(`${k}: "${t.slice(0, 160)}"`); };
        if (bar.hidden === !!ev || (ev && !bar.textContent.includes(ev))) bad.push(`bar: "${bar.textContent}"`);
        for (const b of B) { openSheet(b.id); need('beach ' + b.id, watch && nwsFor(b) ? ev + call : txt()); const s = scored[b.id]; if (ev && (s.status === 'green' || s.kid || (!watch && (['green', 'yellow'].includes(s.status) || sc.querySelector('a[href^="https://maps.google.com/"]'))))) bad.push(`beach ${b.id}: ${s.status}, or the way there`); if (ev && /calm conditions today|conditions are calm|calmer today|look good|good now/i.test(txt())) bad.push(`beach ${b.id}: calm on the card`); }
        for (const [k, l, fn] of [['trail', HIKES, 'openHikeSheet'], ['activity', ACTS, 'openActSheet'], ['food', FOODS.slice(0, 2), 'openFoodSheet'], ['rip current', CHANNELS, 'openChannelSheet']]) for (const x of l) { window[fn](x.id); const own = sc.querySelector('[data-nws-place]'); need(`${k} ${x.id}`, watch && own && /High Surf/.test(own.textContent) ? ev + call : txt()); if (ev && !watch && k !== 'food' && sc.querySelector('a[href^="https://maps.google.com/"]')) bad.push(`${k} ${x.id}: the way there`); }
        openOutlookSheet('surf'); need('outlook', txt()); if (ev && OUTLOOK_REGIONS.some((g) => g.r && (watch ? regionStatus(g.r) === 'good' : regionStatus(g.r) !== 'poor'))) bad.push('a shore with another color');
        openToursSheet(); for (let d = 0; d < 7; d++) { selectTourDate(d); n++; const x = shut[d] === 'x', t = txt(); if (x !== /No tours are listed for this day while it is in effect/.test(t) || (x && !t.includes(ev))) bad.push(`tours day ${d}: "${t.slice(0, 160)}"`); }
        if (typeof buildPlanDay === 'function') { openPlanSheet(); for (let d = 0; d < 7; d++) { _planDay = d; _planSlots = buildPlanDay(); renderPlanDay(); n++; const x = shut[d] === 'x', t = txt(); if (x !== /We make no plan for this day while it is in effect/.test(t) || x === !!_planSlots.length || (x && !t.includes(ev))) bad.push(`plan day ${d}: ${_planSlots.length} stops, "${t.slice(0, 200)}"`); } }
        closeSheet(); return { bad, n };
      }, { ev, call: CALL[ev], watch: WATCH.test(ev), shut: SHUT[i][isl] || OPEN });
      checks += r.n; r.bad.forEach((m) => fails.push(`${at}: ${m}`));
    }
    ok(!page.errs.length, `${file} ${isl}: page error ${page.errs[0]}`); await page.context().close();
  }),
]);

// 7. The beach rows of the Waikīkī lists, on a day without any alert.
{ const page = await open('oahu', quiet), rec = JSON.parse(fs.readFileSync(path.join(root, 'netlify/functions/data/beaches.json'), 'utf8')).beaches;
  const rows = await page.evaluate(() => ACTIVE.zones[0].sections.flatMap((s) => ['pois', 'family'].flatMap((k) => (s[k] || []).filter((p) => p.cat === 'beach').map((p) => ({ n: p.n, id: p.b, tip: p.tip, lg: (B.find((b) => b.id === p.b) || {}).lg })))));
  ok(rows.length > 10, `only ${rows.length} beaches in the lists of Waikīkī`);
  for (const p of rows) { ok(p.lg && rec.some((b) => b.id === p.id), `${p.n}: no beach of ours`); ok(/lagoon/i.test(p.n) && p.id === 'duke_kahanamoku' || p.lg === 'none' ? /^No lifeguard/.test(p.tip) : /^Lifeguards by day\./.test(p.tip), `${p.n}: "${p.tip}", our record says ${p.lg}`); ok(!/\bcalm|\bsafe|\bgentle|\bideal|good for (?:kids|little)|\bfine for/i.test(p.tip), `${p.n}: "${p.tip}"`); }
  await page.context().close(); }
await br.close(); srv.close();
if (fails.length) { console.log([...new Set(fails)].slice(0, 60).join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks`);
