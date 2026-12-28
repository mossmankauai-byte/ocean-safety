/* Share check. Opens index.html in a real browser with every outside request blocked and the clock
 * pinned, feeds it past National Weather Service alerts (tests/nws/cases.json) and made up flood
 * alerts (tests/nws/flood.json), and reads what each Share button would send.
 *
 *   node tests/share/run.mjs [--list]      --list prints one message of each kind
 *
 * 1. Beach and Today's Outlook messages for every beach and side, in English, Japanese and Hindi.
 *    An alert comes first and takes the surf number away. "Calm" needs green swim or snorkel
 *    scoring, and "calmer" a lifeguard as well. No message says "safe". A flood alert in force is
 *    named at a beach in its area and on that side, and where a stream reaches the sea the call is
 *    to stay out.
 * 2. The same with a failed alert check, one still waiting, an old surf reading, and none at all.
 * 3. The State's water advisories, made up: a message names each one the card of the beach names, once, with its day, and one that
 *    closes the beach says to stay out, with an old surf reading too.
 * 4. A share sheet that is open when an alert arrives or ends changes its message.
 * 5. Links. The place, the language and a partner's tag travel, a widget's tag does not. A visit
 *    from a share is marked on each of its events, once, and never inside a frame.
 * 6. Inside another site's page, real clicks on Copy message and Copy link reach the clipboard.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const list = process.argv.includes('--list'), T0 = Date.now();
const days = (f) => JSON.parse(fs.readFileSync(path.join(root, 'tests/nws', f), 'utf8'));
const cases = Object.fromEntries([...days('cases.json').map((c) => [c.name, c]), ...days('flood.json').map((c, i) => [`flood ${i + 1}`, c])]);
const ISLANDS = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
const fails = []; let checks = 0;
const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; };

const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' };
const listen = (h) => new Promise((res) => { const s = http.createServer(h).listen(0, () => res(s)); });
const app = await listen((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (p === '/api/wx') { r.writeHead(502, { 'content-type': 'application/json' }); return r.end('{}'); }
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
const APP = `http://127.0.0.1:${app.address().port}`;
const br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

// The weather a page sees: the same calm reading everywhere, which is the dangerous case, or none.
const setFeed = (surf) => {
  fetchLiveFeed = async () => {
    LIVE = { wind: 6, wd: 70, cloud: 30, uv: 7, rain: 0, rain72: 0, surf: surf == null ? 99 : surf, surf_unknown: surf == null, swell_dir: 320, period: 12, sw_h: null, sw_t: null, sw_d: null, ww_h: null, ww_t: null, ww_d: null, tide: 1.2, tt: 'rising', h: 10, temp: 78 };
    window._liveFetchedAt = surf == null ? null : new Date();
  };
};
const answer = (c, features = c.features, now = c.now) => [200, JSON.stringify({ at: new Date(now).toISOString(), features })];
async function open(island, now, { surf = 0.8, qs = '', feed, water, tick = false } = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage(); page.errs = [];
  if (tick) await page.clock.install({ time: new Date(now) }); else await page.clock.setFixedTime(new Date(now));
  await page.route('**/*', (r) => r.request().url().startsWith(APP) ? r.continue() : r.abort());
  if (feed) await page.route(/\/api\/wx\?k=alerts/, (r) => { const [status, body] = feed(); return r.fulfill({ status, body, contentType: 'application/json' }); });
  if (water) await page.route(/\/api\/water\?/, (r) => r.fulfill({ status: 200, body: JSON.stringify({ at: new Date(now).toISOString(), island, rivers: {}, tests: {}, more: [], adv: water }), contentType: 'application/json' }));
  await page.addInitScript((i) => { try { localStorage.setItem('os_island', i); } catch (e) {} }, island);
  page.on('pageerror', (e) => page.errs.push(e.message));
  await page.goto(`${APP}/?island=${island}${qs}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof shOutlookMessage === 'function' && B.length > 0 && Object.keys(scored).length > 0, null, { timeout: 30000, polling: 100 });
  await page.evaluate(setFeed, surf);
  await page.evaluate(async () => { while (NWS.busy) await NWS.busy; await fetchLive(); await rescore(); });
  return page;
}
// Every message the page can send now, beside what the app itself knows about each place.
const read = (page) => page.evaluate(() => {
  const flood = (a) => a && nwsFloodRank(a) > 0 ? a.ev : '';          // a watch is on the card and not in a message
  const beaches = B.filter((b) => !b.warning_only).map((b) => {
    openSheet(b.id); const a = nwsFor(b), c = scored[b.id]._c, k = window._shBeach.k, n = nwsAhead(b, a), x = a && nwsNext(NWS.list, a, _nwsB(b));
    return { id: b.id, name: b.name, shut: b.park_closed ? `${document.getElementById('sheet').innerText} ${_QA_ANS.join(' ')}`.replace(/<[^>]+>|\s+/g, ' ') : '', m: shBeachMessage(b.id), ev: a ? a.ev : '', due: n ? `A National Weather Service ${n.ev} starts ${nwsWhen(n.from)}. Surf can build before then.` : '', then: x ? `A ${x.ev} follows until ${nwsWhen(x.to, 1)}.` : '', k, flood: flood(nwsFloodFor(b)), stream: !!b.stream, water: score(b, c, ['snorkel', 'swim']).status === 'green', es: c.surf_unknown ? null : c.es };
  });
  closeSheet();
  const sides = OUTLOOK_REGIONS.map((g) => {
    const a = nwsArea(g.r, Date.now()), n = nwsAreaAhead(g.r), here = B.filter((b) => !b.warning_only && (!g.r || b.r === g.r));
    return { key: g.key, m: shOutlookMessage(g), ev: a ? a.ev : '', due: n ? nwsWhen(n.from) : '', then: a && a.next ? `A ${a.next.ev} follows until ${nwsWhen(a.next.to, 1)}.` : '', all: !!(a && a.all), flood: flood(nwsFloodArea(g.r)),
      calmer: here.filter((b) => !noLifeguard(b) && !nwsFor(b) && !nwsAhead(b) && score(b, scored[b.id]._c, ['snorkel', 'swim']).status === 'green').map((b) => b.name), names: here.map((b) => b.name) };
  });
  return { beaches, sides };
});
// Jobs run side by side, a few at a time, each in its own page.
async function pool(jobs, n = 6) { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); }

const SAY = {
  '': { out: 'Stay out of the water today', calm: /calm/i, un: 'Surf advisories could not be checked.', tail: 'Conditions change, so open the live reading before you go:', time: 'Hawaiʻi time' },
  ja: { out: '本日は海に入らないでください', calm: /穏やか(?!と判定されているところはありません)/, un: '高波の注意報・警報を確認できませんでした。', tail: '海況は変わります。出かける前に最新の観測値を確認してください:', time: 'ハワイ時間' },
  hi: { out: 'आज पानी में न जाएँ', calm: /शांत(?! नहीं)/, un: 'जाँची नहीं जा सकी', tail: 'हालात बदलते रहते हैं, इसलिए जाने से पहले ताज़ा रीडिंग देखें:', time: 'हवाई समय' },
};
const FLOOD = { 'Flash Flood Warning': ['鉄砲水警報', 'अचानक बाढ़ की गंभीर चेतावनी'], 'Flood Warning': ['洪水警報', 'बाढ़ की गंभीर चेतावनी'], 'Flood Advisory': ['洪水注意報', 'बाढ़ की एडवाइज़री'] };
const NO_CALMER = 'No lifeguarded beach reads calmer right now';
// What holds for every message, whatever the day is like.
function common(tag, m, w, L, names) {
  ok(m.includes(w.time) && m.endsWith(w.tail), `${tag}: no read time or no last line: ${m}`);
  ok(!/\bsafe\b|安全|सुरक्षित|\b99(\.0)?\b|undefined|null|NaN|\[object|[<>\u2012-\u2015]/i.test(m), `${tag}: ${m}`);
  if (!L) return;
  let t = m; for (const n of names) t = t.split(n).join(' ');
  t = t.replace(/High Surf (Advisory|Warning)|(Flash )?Flood (Advisory|Warning)|\b(ft|mph|AM|PM|am|pm)\b/g, ' ');
  ok(!/[A-Za-z]{3,}/.test(t), `${tag}: English left: ${/[A-Za-z][A-Za-z' ]+/.exec(t)} in ${m}`);
}
// state: '' checked, 'failed' or 'waiting' for the alert check, 'stale' for an old surf reading.
function judge(tag, r, isl, L, state = '') {
  // The flood alert a message has to name, once, or none.
  const floods = (m, ev) => ok(ev ? m.split(L ? FLOOD[ev][L === 'ja' ? 0 : 1] : `A National Weather Service ${ev} is in effect`).length === 2 : !/Flood|洪水|鉄砲水|बाढ़/.test(m), `${tag}: ${ev || 'no flood alert'} is in force here, the message says ${m}`);
  const w = SAY[L], place = ISLANDS[isl], names = [...r.beaches.map((b) => b.name), ...Object.values(ISLANDS)].sort((a, b) => b.length - a.length);
  for (const b of r.beaches) {
    const t = `${tag} ${b.id}`;
    if (state === 'stale' && !b.ev) { ok(b.m === '', `${t}: an old reading went out: ${b.m}`); continue; }
    // A closed park: its card says so, calls nothing good or calm there and claims no lifeguard. The message is the place and the link.
    if (b.shut) ok(/park (is )?closed/i.test(b.shut) && !/look good|on duty now|There is a county lifeguard|a lifeguard tower\b(?! here)|Lifeguarded/.test(b.shut) && !/calm (conditions|today)/i.test(b.shut), `${t}: the closed park's card says ${b.shut.slice(0, 900)}`);
    if (b.shut && !b.ev) { ok(b.m === '' && b.k === 'grey', `${t}: a closed park went out with ${b.k} ${b.m}`); continue; }
    if (!ok(b.m.startsWith(`${b.name}, ${place} (`), `${t}: does not open with the place: ${b.m}`)) continue;
    common(t, b.m, w, L, names); floods(b.m, b.flood); if (b.flood) seen.flood++;
    if (b.flood) ok(b.k !== 'green' && !w.calm.test(b.m) && (!b.stream || b.m.includes(`): ${w.out}`)), `${t}: ${b.flood} in force${b.stream ? ', a stream reaches the sea here' : ''}, the card is ${b.k} and the message says ${b.m}`);
    if (b.ev) {
      ok(b.m.includes(`): ${w.out}`) && !w.calm.test(b.m), `${t}: covered, but says ${b.m}`);
      if (!L) ok(b.m.includes(`A National Weather Service ${b.ev} is in effect until `), `${t}: alert or its end not named: ${b.m}`);
      if (!L) ok(b.m.includes(b.then), `${t}: the alert that follows is not named: ${b.m}`);
      ok(!/\d ?ft\b/.test(b.m), `${t}: a surf number under an alert: ${b.m}`);
      if (state === 'stale') ok(!/mph/.test(b.m), `${t}: an old wind reading went out: ${b.m}`);
    } else {
      ok(b.m.includes(`${b.es.toFixed(1)} ft`), `${t}: surf is not the card's ${b.es}: ${b.m}`);
      if (b.due) ok(b.k === 'amber' && (L || b.m.includes(b.due)), `${t}: an alert is on the way, the card is ${b.k} and the message says ${b.m}`);
      if (state || !b.water || b.due) ok(!w.calm.test(b.m), `${t}: calm with ${state || 'swim and snorkel below green'}: ${b.m}`);
      ok(b.m.includes(w.un) === (state === 'failed'), `${t}: wrong about the alert check: ${b.m}`);
      if (!state && !L && b.k === 'green') ok(b.m.includes('): Calm conditions today. '), `${t}: not the card's call: ${b.m}`);
    }
  }
  for (const s of r.sides) {
    const t = `${tag} side ${s.key}`;
    if (!L && state !== 'stale') ok(s.m.includes(s.due) && s.m.includes(s.then), `${t}: the alert to come or the one that follows is not named: ${s.m}`);
    if (state === 'stale' && !s.ev) { ok(s.m === '', `${t}: an old reading went out: ${s.m}`); continue; }
    if (!ok(s.m.startsWith(place), `${t}: does not open with the island: ${s.m}`)) continue;
    common(t, s.m, w, L, names); floods(s.m, s.flood);
    if (s.ev && !L) ok(s.m.includes(`. A National Weather Service ${s.ev} is in effect until `), `${t}: alert or its end not named: ${s.m}`);
    if (s.ev && s.key !== 'all') ok(!/\d ?ft\b/.test(s.m), `${t}: a surf number under an alert: ${s.m}`);
    const said = s.names.filter((n) => s.m.includes(n)), wrong = said.filter((n) => !s.calmer.includes(n));
    ok(!wrong.length && said.length <= 3, `${t}: named ${said}, but ${wrong} is covered, not green or has no lifeguard`);
    if (state || s.all) ok(!said.length && !w.calm.test(s.m.replace(NO_CALMER, '')), `${t}: calmer beaches with ${state || 'every beach covered'}: ${s.m}`);
    ok(s.m.includes(w.un) === (state === 'failed' && !s.ev), `${t}: wrong about the alert check: ${s.m}`);
  }
}
const inLang = async (p, L) => { if (L) await p.waitForFunction(() => window._i18nText && _i18nText('Stay out of the water today'), null, { timeout: 15000, polling: 50 }); };
const done = async (p, tag) => { ok(!p.errs.length, `${tag}: page error ${p.errs[0]}`); await p.context().close(); };
const say = (m) => console.log(m);

// 1. Every beach and side, with real alerts and with none.
const RUNS = [...['dec16_warning', 'dec23_advisory', 'south_summer', 'split_shores', 'not_started', 'follows', 'all_clear'].map((c) => [c, '']), ...['dec23_advisory', 'dec16_warning', 'follows', 'all_clear'].flatMap((c) => [[c, 'ja'], [c, 'hi']])];
// The flood days, on the islands where something is in force: a warning and an advisory, one beside high surf, one for a whole island.
const FLOODS = [['flood 1', 'kauai'], ['flood 3', 'maui'], ['flood 3', 'oahu'], ['flood 3', 'hawaii'], ['flood 4', 'maui'], ['flood 6', 'kauai']].flatMap(([c, isl]) => ['', 'ja', 'hi'].map((L) => [c, L, [isl]]));
const seen = { flood: 0 }, ahead = { due: 0, then: 0 };
await pool([...RUNS, ...FLOODS].flatMap(([name, L, on = Object.keys(ISLANDS)]) => on.map((isl) => async () => {
  const c = cases[name], tag = `${name} ${isl} ${L || 'en'}`, p = await open(isl, c.now, { qs: L && '&lang=' + L, feed: () => answer(c) });
  await inLang(p, L); const r = await read(p); judge(tag, r, isl, L);
  if (name === 'all_clear') ok(r.beaches.every((b) => !b.ev) && r.sides.some((s) => s.names.some((n) => s.m.includes(n))), `${tag}: no calmer beach named on a clear day, so the checks above prove nothing`);
  seen[`${name} ${L || 'en'}`] = (seen[`${name} ${L || 'en'}`] || 0) + r.beaches.filter((b) => b.ev).length;
  ahead.due += r.beaches.filter((b) => b.due).length; ahead.then += r.beaches.filter((b) => b.then).length;
  if (list && isl === 'kauai') say([r.beaches.find((b) => b.ev), r.beaches.find((b) => !b.ev), ...r.sides].filter(Boolean).map((x) => '   ' + x.m).join('\n'));
  // The surf is up and no alert is out: green on walking alone must not read calm in a text.
  if (name === 'all_clear' && !L) { await p.evaluate(setFeed, 6); await p.evaluate(async () => { await fetchLive(); await rescore(); }); judge(tag + ' surf 6', await read(p), isl, L); }
  await done(p, tag);
})));
for (const k in seen) if (k !== 'flood') say(`messages         ${k}: ${seen[k]} covered beaches`);
ok(seen['dec23_advisory en'] > 0 && seen['dec16_warning en'] > 0, 'no beach was covered, so the alert checks prove nothing');
ok(seen.flood > 60, `only ${seen.flood} messages from a beach with a flood alert`); say(`messages         ${seen.flood} from a beach with a flood alert`);
ok(ahead.due > 0 && ahead.then > 0, `no alert to come (${ahead.due}) or none that follows (${ahead.then}), so those checks prove nothing`);
say(`messages         ${ahead.due} before an alert starts, ${ahead.then} name the one that follows`);

// 2. The alert check failed or has not answered, and the surf reading is old or missing.
await pool(['', 'ja', 'hi'].flatMap((L) => [
  async () => {
    const c = cases.dec23_advisory, p = await open('kauai', c.now, { qs: L && '&lang=' + L, feed: () => [502, '{"error":"upstream"}'] }); await inLang(p, L);
    judge(`failed check ${L || 'en'}`, await read(p), 'kauai', L, 'failed');
    // The card was painted while the check was good, and the check failed since.
    const late = await p.evaluate(() => { const keep = { ...NWS }; Object.assign(NWS, { list: [], at: Date.now(), failed: false }); openSheet('poipu'); const a = [_shBeach.k, shBeachMessage('poipu')]; Object.assign(NWS, keep); const b = shBeachMessage('poipu'); closeSheet(); return [...a, b]; });
    ok(late[0] === 'green' && SAY[L].calm.test(late[1]) && !SAY[L].calm.test(late[2]) && late[2].includes(SAY[L].un), `check failed under an open card ${L || 'en'}: ${late}`);
    await p.evaluate(() => { clearTimeout(NWS.retry); Object.assign(NWS, { list: null, at: 0, failed: false, sig: '' }); });
    judge(`waiting ${L || 'en'}`, await read(p), 'kauai', L, 'waiting'); await done(p, 'failed check');
  },
  async () => {
    const c = cases.dec23_advisory, p = await open('oahu', c.now, { qs: L && '&lang=' + L, feed: () => answer(c) }); await inLang(p, L);
    await p.evaluate(() => { window._liveFetchedAt = new Date(Date.now() - 3 * 36e5); });
    const r = await read(p); judge(`old surf ${L || 'en'}`, r, 'oahu', L, 'stale'); ok(r.beaches.some((b) => b.ev && b.m), 'old surf: the alert did not go out'); await done(p, 'old surf');
  },
]));
{ const p = await open('kauai', cases.all_clear.now, { surf: null, feed: () => answer(cases.all_clear) });
  const r = await read(p); ok([...r.beaches, ...r.sides].every((x) => x.m === ''), 'no surf reading: a message went out with one');
  const t = await p.evaluate(() => { openSheet('poipu'); pcShare(document.querySelector('#sc button[data-name]')); const e = document.getElementById('shSheet'); return [e.querySelector('.sh-msg span').textContent, e.querySelector('.sh-note').offsetHeight]; });
  ok(t[0] === 'Poʻipū Beach Park, Kauaʻi. On the free OceanSafe map:' && t[1] === 0, `no surf reading: sheet says ${t}`); await done(p, 'no reading'); }
say('no reading       failed check, waiting check, old surf, no surf');

// 3. The State's water advisories. The words are written out here by hand: name, what is said of one for the whole island, its day.
const STATE = {
  '': { brown: 'State brown water advisory.', bacteria: 'State bacteria advisory.', sewage: 'State sewage spill advisory.', wide: 'This covers the whole island. Stay out of water that looks brown or murky, and away from stream mouths.', posted: { '2026-12-20': 'Posted Dec 20', '2025-12-30': 'Posted Dec 30, 2025' }, at: (d, x) => (x ? `${d} for ${x}.` : `${d}.`) },
  ja: { brown: '州の濁り水注意報。', bacteria: '州の細菌注意報。', sewage: '州の下水流出注意報。', wide: '島全体が対象です。', posted: { '2026-12-20': '12月20日に発表', '2025-12-30': '2025年12月30日に発表' }, at: (d, x) => (x ? `${d}（${x}）。` : `${d}。`) },
  hi: { brown: 'राज्य की ब्राउन वॉटर चेतावनी।', bacteria: 'राज्य की बैक्टीरिया चेतावनी।', sewage: 'राज्य की सीवेज रिसाव चेतावनी।', wide: 'यह पूरे द्वीप के लिए है।', posted: { '2026-12-20': '20 दिसंबर को जारी', '2025-12-30': '30 दिसंबर 2025 को जारी' }, at: (d, x) => (x ? `${d} (${x})।` : `${d}।`) },
};
const RECORDS = JSON.parse(fs.readFileSync(path.join(root, 'netlify/functions/data/beaches.json'), 'utf8')).beaches, wet = { named: 0, shut: 0, open: 0, old: 0, both: 0 };
// The dictionaries know most of the places by name.
const DICT = { window: {} }; for (const l of ['ja', 'hi']) vm.runInNewContext(fs.readFileSync(path.join(root, `data/i18n-${l}.js`), 'utf8'), DICT);
const placeIn = (L, x) => (L && x && DICT.window.I18N[L][x]) || x;
await pool(['', 'ja', 'hi'].flatMap((L) => Object.keys(ISLANDS).map((isl) => async () => {
  // Of five beaches three have one kind each, one has two kinds and one has none. On a second day brown water is out for the whole
  // island too, on a third the alerts of Dec 23 are in force. All three are the same afternoon, so one page does for them.
  const w = STATE[L], mine = RECORDS.filter((b) => b.island === isl), at = (b, type, posted) => ({ type, place: b.name, posted, wide: false, beaches: [b.id] });
  const own = mine.flatMap((b, i) => [[at(b, 'brown', '2026-12-20')], [at(b, 'bacteria', '2025-12-30')], [at(b, 'sewage', null)], [at(b, 'sewage', '2026-12-20'), at(b, 'bacteria', '2026-12-20')], []][i % 5]);
  const p = await open(isl, cases.all_clear.now, { qs: L && '&lang=' + L, feed: () => answer(cases.all_clear), water: own }); await inLang(p, L);
  ok(await p.evaluate((n) => WATER.d && WATER.d.adv.length === n, own.length), `State ${isl} ${L || 'en'}: the list did not land`);
  for (const [day, water, features, old] of [['a quiet day', own, []], ['old surf', own, [], true], ['the whole island', [...own, { type: 'brown', place: '', posted: '2026-12-20', wide: true, beaches: [] }], []], ['beside high surf', own, cases.dec23_advisory.features]]) {
    const tag = `State, ${day}, ${isl} ${L || 'en'}`;
    await p.evaluate(async ([adv, features, old]) => { await fetchLiveFeed(); WATER.d.adv = adv; NWS.list = nwsRead({ features }); if (old) window._liveFetchedAt = new Date(Date.now() - 3 * 36e5); await rescore(); }, [water, features, !!old]);
    const r = await read(p), names = [...r.beaches.map((b) => b.name), ...Object.values(ISLANDS)].sort((a, b) => b.length - a.length);
    for (const b of r.beaches) {
      const t = `${tag} ${b.id}`, on = water.filter((a) => a.beaches.includes(b.id)).concat(water.filter((a) => a.wide)).filter((a, i, l) => l.findIndex((x) => x.type === a.type) === i), shuts = on.some((a) => !a.wide || b.stream);
      if (b.shut && !b.ev) { ok(b.m === '', `${t}: a closed park went out with ${b.m}`); continue; }
      if (old && !shuts && !b.ev) { ok(b.m === '', `${t}: an old reading went out: ${b.m}`); wet.old++; continue; }
      common(t, b.m, SAY[L], L, names);
      for (const k of ['brown', 'bacteria', 'sewage']) {
        const a = on.find((x) => x.type === k), said = b.m.split(w[k].slice(0, -1)).length - 1;
        ok(said === (a ? 1 : 0), `${t}: names the ${k} advisory ${said} times: ${b.m}`); if (!a) continue;
        ok(b.m.includes(w[k] + (L === 'ja' ? '' : ' ') + (a.wide ? w.wide : a.posted ? w.at(w.posted[a.posted], placeIn(L, a.place)) : '')), `${t}: the day or the place of the ${k} advisory is not there: ${b.m}`);
        if (a.wide) ok(b.m.includes(w.at(w.posted[a.posted], '')), `${t}: the day of the advisory for the island is not there: ${b.m}`);
        wet.named++; if (b.ev) wet.both++;
      }
      if (shuts || b.ev) { wet.shut++; ok(b.m.includes(`): ${SAY[L].out}`) && !SAY[L].calm.test(b.m), `${t}: an advisory closes it, and the message says ${b.m}`); } else wet.open++;
      ok(/\d ?ft\b/.test(b.m) === (!old && !b.ev), `${t}: ${old ? 'an old' : b.ev ? 'a' : 'no'} surf number${b.ev ? ' under an alert' : ''}: ${b.m}`);
    }
    for (const s of r.sides) if (s.m) {
      common(`${tag} side ${s.key}`, s.m, SAY[L], L, names);
      let m = s.m; const said = names.filter((n) => m.includes(n) && (m = m.split(n).join(' ')) !== null), no = said.filter((n) => r.beaches.some((b) => b.name === n && water.some((a) => a.beaches.includes(b.id))));
      ok(!no.length, `${tag} side ${s.key}: names ${no} as calmer, which the State has closed`);
    }
    if (list && isl === 'kauai' && !old) say(r.beaches.filter((b) => b.m).slice(0, 5).map((b) => '   ' + b.m).join('\n'));
  }
  await done(p, `State ${isl} ${L || 'en'}`);
})));
ok(wet.named > 1000 && wet.shut > 700 && wet.open > 100 && wet.old > 40 && wet.both > 50, `too little was seen for the checks on advisories to prove much: ${JSON.stringify(wet)}`);
say(`State advisories ${wet.named} named, ${wet.both} of them beside a surf alert, ${wet.shut} beaches to stay out of`);

// 4. The share sheet is open while an alert starts, and while one ends.
await pool([['starts', '2026-12-23T05:50:00-10:00', cases.not_started], ['ends', '2026-12-25T04:50:00-10:00', cases.dec23_advisory]].map(([k, now, c]) => async () => {
  let t = Date.parse(now); const p = await open('kauai', now, { tick: true, feed: () => answer(c, c.features, t) });
  const shown = () => p.evaluate(() => document.querySelector('#shSheet.on .sh-msg').textContent);
  for (const what of ['card', 'outlook']) {
    if (what === 'card') await p.evaluate(() => { openSheet('anini'); pcShare(document.querySelector('#sc button[data-name]')); });
    else await p.evaluate(() => { shClose(); window._outlookRegion = 'north'; openOutlookSheet('surf'); shOutlook(document.querySelector('#sc .sh-ol')); });
    const on = /National Weather Service High Surf \w+ is in effect/, due = /starts Wed Dec 23, 6 AM\. Surf can build before then\./, first = await shown();
    ok(on.test(first) === (k === 'ends') && due.test(first) === (k === 'starts') && !/could not be checked/.test(first), `alert ${k}, ${what}: wrong before: ${first}`);
    t += 11 * 6e4; await p.clock.runFor(11 * 6e4); await new Promise((r) => setTimeout(r, 400));
    const then = await shown(); ok(on.test(then) === (k === 'starts') && !due.test(then), `alert ${k}, ${what}: the open share sheet still says ${then}`);
    // Back to where it began, for the Outlook sheet.
    t = Date.parse(now); await p.clock.setSystemTime(new Date(t)); await p.evaluate(async () => { closeSheet(); NWS.at = 0; await nwsFetch(); await fetchLive(); await rescore(); });
  }
  say(`open share sheet alert ${k}: the message changed by itself`); await done(p, `alert ${k}`);
}));

// 5 and 6 run on the live site's own address, served from this folder, so the counting code is on.
// PostHog itself is blocked: its loader keeps a list of what would have been sent.
const SITE = 'https://oceansafety.app';
const ready = (fr) => fr.waitForFunction(() => typeof shOpen === 'function' && typeof B !== 'undefined' && B.length > 0 && (!/[?&]beach=/.test(location.search) || document.querySelector('#sheet.on #sc button[data-name]')), null, { timeout: 30000, polling: 100 });
async function visit(url, { share = '', wait = ready } = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 760, height: 900 }, userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' });
  const page = await ctx.newPage(); page.errs = []; page.on('pageerror', (e) => page.errs.push(e.message));
  await page.route('**/*', (r) => {
    const u = new URL(r.request().url()); if (u.hostname === 'localhost') return r.continue();
    const f = path.join(root, decodeURIComponent(u.pathname), u.pathname.endsWith('/') ? 'index.html' : '');
    if (u.origin !== SITE) return r.abort();
    if (u.pathname === '/api/wx' && u.searchParams.get('k') === 'alerts') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ at: new Date().toISOString(), features: [] }) });
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ status: 200, contentType: TYPE[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  // share: how navigator.share behaves. 'yes' a phone, 'refused' a phone inside a frame that does not
  // allow it (Safari and Chrome both refuse), 'allowed' a frame that does.
  await page.addInitScript((mode) => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; };
    if (mode) navigator.share = (d) => { window.__shared = d; return mode === 'refused' ? Promise.reject(new DOMException('Permission denied', 'NotAllowedError')) : Promise.resolve(); };
    if (mode === 'allowed') document.featurePolicy.allowsFeature = (x) => x === 'web-share';
  }, share);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const fr = url.startsWith(SITE) ? page.mainFrame() : await (await page.waitForSelector('#f')).contentFrame();
  await wait(fr); return { page, fr };
}
const counted = (fr) => fr.evaluate(() => {
  const send = posthog._i[0][1].before_send;
  return { on: OSA.enabled, page: send({ properties: {} }).properties, kept: JSON.stringify(Array.from(posthog).filter((x) => x[0] === 'register')), events: Array.from(posthog).filter((x) => x[0] === 'capture' && /^share_/.test(x[1])).map((x) => ({ ev: x[1], ...send({ properties: { ...x[2] } }).properties })) };
});
const params = (u) => Object.fromEntries(new URL(u).searchParams);

await pool([
  async () => {   // a friend opens a beach that was sent on WhatsApp, then reloads
    const { page, fr } = await visit(`${SITE}/?island=kauai&beach=poipu&via=wa`); await page.waitForTimeout(600);
    let c = await counted(fr); const land = c.events.filter((e) => e.ev === 'share_landing');
    ok(c.on && c.page.arrived_via === 'wa', `shared visit: not marked: ${JSON.stringify(c.page)}`);
    ok(land.length === 1 && land[0].via === 'wa' && land[0].kind === 'beach' && land[0].id === 'poipu', `shared visit: landing ${JSON.stringify(land)}`);
    ok(!/via/.test(c.kept), `shared visit: the tag stays in the browser and would mark later visits: ${c.kept}`);
    ok(!/via=/.test(page.url()) && /beach=poipu/.test(page.url()), `shared visit: address is ${page.url()}`);
    await page.reload({ waitUntil: 'domcontentloaded' }); await ready(fr); await page.waitForTimeout(600);
    c = await counted(fr); ok(!c.events.length && !c.page.arrived_via, 'shared visit: counted again after a reload'); await done(page, 'shared visit');
  },
  async () => {   // the Outlook link, and a tag nobody sent
    let v = await visit(`${SITE}/?island=kauai&side=north&via=msg`); await v.page.waitForTimeout(600);
    let c = await counted(v.fr); ok(c.events.some((e) => e.ev === 'share_landing' && e.kind === 'outlook' && e.id === 'north'), `Outlook link: ${JSON.stringify(c.events)}`); await done(v.page, 'Outlook link');
    v = await visit(`${SITE}/?island=kauai&beach=poipu&via=other`); await v.page.waitForTimeout(400);
    c = await counted(v.fr); ok(!c.events.length && !c.page.arrived_via && !/via=/.test(v.page.url()), 'an unknown via counted as a share'); await done(v.page, 'unknown via');
  },
  async () => {   // what a link carries, from a phone, by each button
    for (const [qs, want] of [['', {}], ['&ref=w-card', {}], ['&ref=aloha-hotel', { ref: 'aloha-hotel' }], ['&lang=ja', { lang: 'ja' }]]) {
      const { page, fr } = await visit(`${SITE}/?island=kauai&beach=poipu${qs}`, { share: 'yes' }), L = want.lang || ''; await inLang(fr, L);
      const base = { island: 'kauai', beach: 'poipu', ...want }, eq = (u, via) => JSON.stringify(Object.entries(params(u)).sort()) === JSON.stringify(Object.entries({ ...base, via }).sort());
      await fr.evaluate(() => pcShare(document.querySelector('#sc button[data-name]')));
      const btn = await fr.evaluate(() => [...document.querySelectorAll('#shSheet button[data-ch]')].map((b) => b.dataset.ch));
      ok(btn.includes('line') === (L === 'ja') && btn.includes('wa') && btn.includes('msg') && btn.includes('copy'), `link ${qs}: buttons ${btn}`);
      for (const ch of btn.filter((x) => x !== 'copy')) await fr.evaluate((x) => shSend(x, document.querySelector(`#shSheet button[data-ch="${x}"]`)), ch);
      const got = await fr.evaluate(() => ({ s: window.__shared, o: window.__opened, m: document.querySelector('#shSheet .sh-msg span').textContent, open: shLink('beach', 'poipu', 'copy') }));
      const msg = got.s && got.s.text, link = msg && msg.slice(msg.lastIndexOf(' ') + 1);
      ok(msg && msg.startsWith(got.m) && !got.s.url && eq(link, 'msg'), `link ${qs}: the share menu got ${JSON.stringify(got.s)}`);
      for (const u of got.o) { const t = params(u).text, via = u.startsWith('https://wa.me/') ? 'wa' : u.startsWith('https://line.me/R/share') ? 'line' : '?'; ok(t.startsWith(got.m) && eq(t.slice(t.lastIndexOf(' ') + 1), via), `link ${qs}: ${via} got ${t}`); }
      ok(got.o.length === btn.length - 2 && eq(got.open, 'copy'), `link ${qs}: ${got.open}`);
      const c = await counted(fr), taps = c.events.filter((e) => e.ev === 'share_tap');
      ok(taps.length === btn.length - 1 && taps.every((e) => e.kind === 'beach' && e.id === 'poipu' && e.name === 'Poʻipū Beach Park' && e.island === 'kauai' && (qs === '&ref=w-card' ? e.embed_ref === 'w-card' : !e.embed_ref)), `link ${qs}: counted ${JSON.stringify(taps)}`);
      await done(page, `link ${qs}`);
    }
  },
]);
say('links            tagged once, no widget tag, counted');

// 6. Another site's page with the full map in it, from the code /embed/ gives out: as it is today, and as
// partners pasted it before it allowed the share menu (Kayak Kauaʻi and Never Off Duty, December 2026).
const maker = await visit(`${SITE}/embed/`, { wait: (f) => f.waitForSelector('#bsel option[value="poipu"]', { state: 'attached' }) });
const CODE = await maker.page.evaluate(() => {
  for (const [id, v, ev] of [['bsel', 'poipu', 'change'], ['tsel', 'Test', 'input']]) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event(ev, { bubbles: true })); }
  return document.getElementById('snipApp').value;
});
await done(maker.page, 'the /embed/ page');
ok(CODE.includes(`src="${SITE}/?island=kauai&amp;beach=poipu&amp;ref=w-test"`) && CODE.includes(' allow="web-share; clipboard-write"'), `/embed/ gives out ${CODE}`);
const framed = CODE.replace('<iframe ', '<iframe id="f" ').replace('ref=w-test"', 'ref=w-test&amp;via=wa"'), before = framed.replace(/ allow="[^"]*"/, '');
const partner = await listen((q, r) => { r.writeHead(200, { 'content-type': TYPE['.html'] }); r.end(`<!doctype html><textarea id="t" rows="3" cols="80">before</textarea>${q.url.startsWith('/before') ? before : framed}`); });
const HOST = `http://localhost:${partner.address().port}/`;
await pool([['a computer', 'before', ''], ['a phone', 'before', 'refused'], ['a computer, code of today', 'today', ''], ['a phone, share menu allowed', 'today', 'allowed']].map(([who, code, share]) => async () => {
  const { page, fr } = await visit(HOST + code, { share }), t = `in a frame, ${who}`;
  const pasted = async () => { await page.fill('#t', ''); await page.focus('#t'); await page.keyboard.press('Control+V'); return page.inputValue('#t'); };
  await page.focus('#t'); await page.keyboard.press('Control+A'); await page.keyboard.press('Control+C');   // something else is on the clipboard
  await fr.click('#sc button[data-name]');
  const m = await fr.innerText('#shSheet .sh-msg span'), label = (x) => fr.innerText(`#shSheet button[data-ch="${x}"] span`), end = (via) => `${SITE}/?island=kauai&beach=poipu&via=${via}`;
  ok(await label('msg') === (share === 'allowed' ? 'Text your group' : 'Copy message'), `${t}: the first button says ${await label('msg')}`);
  // The map code lets the frame get as short as 420 px: a phone on its side. Nothing may leave the frame.
  await page.evaluate(() => { const f = document.getElementById('f'); f.dataset.was = f.style.cssText; f.style.width = '320px'; f.style.height = '420px'; });
  const fit = await fr.evaluate(async () => {
    const s = document.querySelector('#shSheet .sh-msg span'), was = s.textContent; s.textContent = was + ' and more words'.repeat(16); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const box = [...document.querySelectorAll('#shSheet, #shSheet .sh-x, #shSheet .sh-msg, #shSheet button[data-ch]')].map((e) => e.getBoundingClientRect()), m = s.parentNode;
    const got = { top: Math.min(...box.map((b) => b.top)), left: Math.min(...box.map((b) => b.left)), over: Math.max(...box.map((b) => b.bottom)) - innerHeight, wide: Math.max(...box.map((b) => b.right)) - innerWidth, h: innerHeight, scrolls: m.scrollHeight > m.clientHeight };
    s.textContent = was; return got;
  });
  ok(fit.h === 420 && fit.top >= 0 && fit.left >= 0 && fit.over <= 0.5 && fit.wide <= 0.5 && fit.scrolls, `${t}: the share sheet does not fit a short frame: ${JSON.stringify(fit)}`);
  await page.evaluate(() => { const f = document.getElementById('f'); f.style.cssText = f.dataset.was; });
  await fr.click('#shSheet button[data-ch="msg"]'); await page.waitForTimeout(250);
  if (share === 'allowed') ok((await fr.evaluate(() => window.__shared.text)) === `${m} ${end('msg')}`, `${t}: the share menu got something else`);
  else { ok(await label('msg') === 'Message copied', `${t}: no word that it was copied`); const p = await pasted(); ok(p === `${m} ${end('msg')}`, `${t}: Copy message left "${p}" on the clipboard`); }
  await fr.click('#shSheet button[data-ch="copy"]'); await page.waitForTimeout(250);
  const p = await pasted(); ok(p === end('copy'), `${t}: Copy link left "${p}" on the clipboard`);
  const c = await counted(fr);
  ok(c.page.embedded === true && c.page.embed_ref === 'w-test' && !c.page.arrived_via && !c.events.some((e) => e.ev === 'share_landing'), `${t}: counted as ${JSON.stringify(c.page)}`);
  ok(c.events.filter((e) => e.ev === 'share_tap' && e.embed_ref === 'w-test').length === 2, `${t}: taps not counted for the site: ${JSON.stringify(c.events)}`);
  await done(page, t);
}), 1);   // one at a time: the test browser has one clipboard for all its pages
say('in a frame       Copy message and Copy link reach the clipboard');

await br.close(); app.close(); partner.close();
if (fails.length) { console.log([...new Set(fails)].slice(0, 60).join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks in ${((Date.now() - T0) / 1000).toFixed(0)} s`);
