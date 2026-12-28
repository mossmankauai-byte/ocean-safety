/* The two older copies of the app that partners are shown: steward.html (four islands) and p/demo.html (Kauaʻi). Until December 27, 2026 their
 * Kauaʻi records had been typed in once and never read again: a park the County had closed was a stop of a day plan, five farmers markets that
 * had stopped and seven food trucks nobody lists were on the map, and 13 of 21 beaches had old lifeguard hours.
 *
 *   node tests/nws/copies.mjs        Half a minute. Every outside request is blocked and the clock is pinned.
 *
 * 1. The Kauaʻi lists and the tour rules of both copies are the map's own (scripts/build_dashboard_places.mjs --check).
 * 2. Every card of every list opens on four islands, without an error and without "undefined" for a price or an hour nobody has confirmed.
 * 3. A closed park is not on the map. The card of a trail with a closure notice opens with it, a closed one gives no way there, and none is a pick
 *    for today. A market shows every day it runs and is open by Hawaiʻi's clock.
 * 4. The day plan, on every side of four islands and for every kind of day, holds no closed trail, park or shop, and no beach that a State water
 *    advisory closes. The same goes for its Swap lists.
 * 5. A State water advisory on a beach: its card opens with the State's words, the call is to stay out, it is no kids pick, no green pin and has no
 *    good time in the water. One for a whole island closes only the beaches where a stream reaches the sea. A list that could not be read, or
 *    that is older than three hours, changes nothing. Under a tsunami warning the advisory is not named.
 * 6. The tours: with another sea off every side of the island on each of seven days, a tour reads on both copies what it reads on the map, the
 *    height of its own sea included. The same with a surf alert on the south shores alone, when the strip of days shows no surf number.
 * The alerts of the Weather Service on these copies are in run.mjs, big.mjs and flood.mjs.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; };

// 1. The records.
try { execFileSync(process.execPath, [path.join(root, 'scripts/build_dashboard_places.mjs'), '--check'], { encoding: 'utf8' }); ok(true); } catch (e) { ok(false, (e.stdout || String(e)).trim()); }

const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = await new Promise((done) => { const s = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }); s.listen(0, '127.0.0.1', () => done(s)); });
const host = `http://127.0.0.1:${server.address().port}`, browser = await pw.chromium.launch();
// Wednesday, January 6, 2027, 10 AM in Hawaiʻi. The phone is in New York, where it is 3 PM.
const NOW = '2027-01-06T20:00:00Z', big = JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/big.json'), 'utf8'))[0];
async function open(file, isl, water, now = NOW, features = [], feed = null) {
  const page = await (await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York' })).newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  await page.clock.setFixedTime(new Date(now));
  await page.route('**/*', (r) => (r.request().url().startsWith(host) ? r.continue() : r.abort()));
  await page.route(/\/api\/wx\?k=alerts/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: now, features }) }));
  await page.route(/\/api\/water/, (r) => (water ? r.fulfill({ contentType: 'application/json', body: JSON.stringify(water) }) : r.fulfill({ status: 503, body: '' })));
  // the map and steward.html ask our own feed, the rental car map asks the weather service it comes from as well
  if (feed) for (const [url, body] of [[/\/api\/wx\?k=live/, feed], [/\/\/api\.open-meteo\.com/, feed.w], [/\/\/marine-api\.open-meteo\.com/, feed.s]]) await page.route(url, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }));
  await page.addInitScript((i) => { try { localStorage.setItem('os_island', i); } catch (e) {} }, isl);
  await page.goto(`${host}/${file}?island=${isl}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof getCond === 'function' && B.length > 0 && typeof scored === 'object' && Object.keys(scored).length > 0, null, { timeout: 30000, polling: 100 });
  await page.evaluate(async () => {   // a flat day everywhere, so that a caution can only come from an advisory
    window.calm = async () => { LIVE = { wind: 6, wd: 70, cloud: 30, uv: 7, rain: 0, rain72: 0, surf: 0.8, surf_unknown: false, swell_dir: 320, period: 12, tide: 1.2, tt: 'rising', tide_live: true, temp: 78, live: true, wx_live: true }; window._liveFetchedAt = new Date(); await rescore(); };
    window.txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''); window.sc = () => document.getElementById('sc');
    await fetchLive().catch(() => {}); await calm();
  });
  return { page, errors };
}
const list = (o) => ({ at: NOW, adv: { kauai: [], maui: [], oahu: [], hawaii: [], ...o } });

// 2, 3 and 4: the cards, the closures, the markets and the plan, on a day without advisories.
const LISTS = { B: 'openSheet', CHANNELS: 'openChannelSheet', HIKES: 'openHikeSheet', ACTS: 'openActSheet', FMARKETS: 'openMarketSheet', FOODS: 'openFoodSheet', GAS_STATIONS: 'openGasSheet', LOCAL_CRAFTS: 'openCraftSheet', GROCERIES: 'openGrocerySheet', DRINKS: 'openDrinkSheet', P: 'openPoiSheet' };
const seen = { cards: 0, notices: 0, closed: 0, plans: 0, swaps: 0, also: 0 };
await Promise.all([['steward.html', 'kauai'], ['steward.html', 'maui'], ['steward.html', 'oahu'], ['steward.html', 'hawaii'], ['p/demo.html', 'kauai']].map(async ([file, isl]) => {
  const { page, errors } = await open(file, isl, list({})), at = `${file} ${isl}`;
  const cards = await page.evaluate(async (lists) => {
    const out = [], get = { B: () => B, CHANNELS: () => CHANNELS, HIKES: () => HIKES, ACTS: () => ACTS, FMARKETS: () => FMARKETS, FOODS: () => FOODS, GAS_STATIONS: () => GAS_STATIONS, LOCAL_CRAFTS: () => LOCAL_CRAFTS, GROCERIES: () => GROCERIES, DRINKS: () => DRINKS, P: () => Object.keys(P).map((id) => ({ id })) };
    for (const [n, fn] of Object.entries(lists)) for (const x of get[n]()) {
      sc().innerHTML = ''; let err = ''; try { await window[fn](x.id); } catch (e) { err = String(e); }
      out.push({ n, id: x.id, err, text: txt(sc()), status: x.status || null, shut: !!x.park_closed, first: txt(sc().querySelector('[data-status]')), way: !!sc().querySelector('.poi-cta-row a'),
        market: n === 'FMARKETS' ? { days: [...new Set(mktSlots(x).flatMap((s) => s.days))], also: (x.also || []).length, open: /Open now/.test(txt(sc())), runs: mktSlots(x).some((s) => s.days.includes(3) && 600 >= s.start_min && 600 < s.end_min) } : null });
    }
    return out;
  }, LISTS);
  for (const c of cards) {
    seen.cards++; const x = `${at} ${c.n} ${c.id}`;
    ok(!c.err && c.text.length > 40, `${x}: ${c.err || 'an empty card'}`);
    ok(!/undefined|\bNaN\b|\[object/.test(c.text), `${x}: ${(/.{0,40}(?:undefined|\bNaN\b|\[object).{0,20}/.exec(c.text) || [''])[0]}`);
    ok(!c.shut, `${x}: a closed park is on the map`);
    if (c.n === 'HIKES') {
      const head = c.status && { closed: 'Closed.', partial: 'Partly closed.', check: 'Check before you go.' }[c.status.k];
      ok(c.status ? c.first.startsWith(`${head} ${c.status.t.replace(/\s+/g, ' ')}`) : !c.first, `${x}: the notice reads "${c.first}"`);
      ok(c.way === !(c.status && c.status.k === 'closed'), `${x}: directions ${c.way ? 'to a closed trail' : 'are missing'}`);
      if (c.status) { seen.notices++; if (c.status.k === 'closed') seen.closed++; }
    }
    if (c.market) {
      const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], says = c.text.replace(/Every day/, day.join(' ')).replace(new RegExp(`(${day.join('|')}) to (${day.join('|')})`, 'g'), (m, p, q) => day.concat(day).slice(day.indexOf(p), day.indexOf(p) + (day.indexOf(q) - day.indexOf(p) + 7) % 7 + 1).join(' '));
      ok(c.market.days.every((d) => says.includes(day[d])), `${x}: does not name every day: ${c.text.slice(0, 160)}`);
      ok(c.market.open === c.market.runs, `${x}: ${c.market.open ? 'open' : 'closed'} at 10 AM on a Wednesday in Hawaiʻi`); if (c.market.also) { seen.also++; ok(/Also/.test(c.text), `${x}: leaves out its other hours`); }
    }
  }
  const best = await page.evaluate(() => { const shut = (h) => HIKES.find((x) => x.id === (h.h || h).id).status; return [null, ...new Set(HIKES.map((h) => h.r)), ...['North Shore', 'South Shore', 'East Side', 'West Side']].flatMap((r) => bestTrailsForRegion(r)).filter(shut).map((h) => h.id); });
  ok(!best.length, `${at}: a trail with a closure notice is a pick for today: ${best}`);
  if (file === 'steward.html') {
    const plans = await page.evaluate(() => {
      const out = { bad: [], plans: 0, swaps: 0 }, of = { beach: B, hike: HIKES, food: FOODS, drink: DRINKS, walk: WALKS, bike: PLAN_BIKE }, no = (x) => !x || x.status || x.park_closed || /^closed for now/i.test(x.hours || '');
      for (const a of PLAN_AREAS) for (const v of PLAN_VIBES) for (const d of [0, 1]) for (const shuffle of [false, true, true]) {
        _planArea = a.key; _planVibe = v.key; _planDay = d; _planRandom = shuffle; planRebuild(); out.plans++;
        _planSlots.forEach((s, i) => { if (s.kind === 'tour' || s.kind === 'unknown') return; if (no(s.ref)) out.bad.push(`${a.key} ${v.key}: ${s.kind} ${s.ref && s.ref.id}`);
          if (shuffle) return; planSwap(i); out.swaps++; for (const e of sc().querySelectorAll('.plan-opt')) { const m = /planApply\(\d+,'(\w+)','(.+?)'\)/.exec(e.getAttribute('onclick')); if (no((of[m[1]] || []).find((x) => x.id === m[2]))) out.bad.push(`${a.key} swap: ${m[1]} ${m[2]}`); } renderPlanDay(); });
      }
      return out;
    });
    seen.plans += plans.plans; seen.swaps += plans.swaps; ok(!plans.bad.length, `${at}: the plan offers a closed place: ${[...new Set(plans.bad)].slice(0, 6).join('; ')}`);
  }
  ok(!errors.length, `${at}: ${errors[0]}`); await page.context().close();
}));
for (const [k, n] of [['cards', 1000], ['notices', 8], ['closed', 3], ['plans', 200], ['swaps', 100], ['also', 2]]) ok(seen[k] >= n, `${k}: only ${seen[k]} seen`);

// 5. The State's water advisories.
const SAY = { brown: ['State brown water advisory', 'Stay out of the water here today. The State says brown or murky water may carry more pollution than normal.'], bacteria: ['State bacteria advisory', 'Stay out of the water here today. A State test found bacteria over the State limit.'], sewage: ['State sewage spill advisory', 'Stay out of the water until the State lifts this advisory.'] };
const WIDE = 'This covers the whole island. Stay out of water that looks brown or murky, and away from stream mouths.';
const read = (page) => page.evaluate(async () => {
  const out = {}, ints = ['swim', 'snorkel', 'walk'];
  for (const b of B.filter((x) => !x.warning_only)) {
    const c = await getCond(b), r = score(b, c, b.intents); openSheet(b.id);
    out[b.id] = { status: r.status, stream: !!b.stream, kid: !!kidOK(b, c), note: [...sc().querySelectorAll('[data-doh]')].map(txt), first: txt(sc()).slice(0, 700), call: /Stay out of the water today/.test(txt(sc())), green: !!sc().querySelector('.ib-hero.green'), best: txt({ textContent: bestTime(b, score(b, c, ints), c).replace(/<[^>]+>/g, '') }) };
  }
  if (typeof buildPlanDay === 'function') { out.plan = []; for (const a of PLAN_AREAS) for (const v of PLAN_VIBES) { _planArea = a.key; _planVibe = v.key; _planDay = 0; _planRandom = false; planRebuild(); _planSlots.forEach((s, i) => { if (s.kind !== 'beach') return; out.plan.push(s.ref.id); planSwap(i); for (const e of sc().querySelectorAll('.plan-opt')) { const m = /planApply\(\d+,'beach','(.+?)'\)/.exec(e.getAttribute('onclick')); if (m) out.plan.push(m[1]); } renderPlanDay(); }); } }
  return out;
});
const POSTED = { posted: '2027-01-02' }, DAY = 'Posted Jan 2';
const CASES = [
  ['steward.html', 'kauai', { kauai: [{ type: 'brown', place: 'Poipu Beach', beaches: ['poipu'], ...POSTED }, { type: 'bacteria', place: 'Lydgate', beaches: ['lydgate'], posted: '2026-11-30' }, { type: 'sewage', place: '', beaches: ['kalapaki'] }], maui: [{ type: 'brown', place: 'Hanalei', beaches: ['hanalei'], ...POSTED }] }],
  ['p/demo.html', 'kauai', { kauai: [{ type: 'brown', place: 'Poipu Beach', beaches: ['poipu'], ...POSTED }, { type: 'bacteria', place: 'Lydgate', beaches: ['lydgate'], posted: '2026-11-30' }] }],
  ['steward.html', 'oahu', { oahu: [{ type: 'brown', wide: true, place: 'Oʻahu', beaches: [], ...POSTED }] }],
];
for (const [file, isl, adv] of CASES) {
  const at = `${file} ${isl} advisories`, { page, errors } = await open(file, isl, list(adv)), got = await read(page), plan = got.plan; delete got.plan; let shut = 0;
  for (const [id, g] of Object.entries(got)) {
    const mine = adv[isl].filter((a) => a.wide || a.beaches.includes(id)), stop = mine.find((a) => !a.wide || a.type !== 'brown' || g.stream), x = `${at}: ${id}`;
    ok(g.note.length === mine.length, `${x} has ${g.note.length} notices, ${mine.length} are open`);
    mine.forEach((a, i) => { const [t, s] = SAY[a.type]; const want = `${t} ${a.wide ? WIDE : s}${a.posted ? ` Posted ${a.posted === '2027-01-02' ? 'Jan 2' : 'Nov 30, 2026'}${a.place ? ` for ${a.place}` : ''}.` : ''} State water advisories`; ok(g.note[i] === want, `${x} reads "${g.note[i]}", not "${want}"`); });
    if (!stop) { ok(!g.call || g.status !== 'green', `${x}: told to stay out without an advisory of its own`); continue; }
    shut++; ok(g.status !== 'green' && !g.green && !g.kid, `${x}: ${g.status}, kids pick ${g.kid}`); ok(!plan || !plan.includes(id), `${x}: is a stop of a plan`);
    ok(g.call || !/Use caution/.test(g.first.replace(/still use caution/g, '')), `${x}: the call is not to stay out: ${g.first.slice(0, 200)}`);
    ok(!/^(Best|Good)/.test(g.best) || /walk|sunset|photo/i.test(g.best), `${x}: ${g.best}`);
  }
  ok(shut >= adv[isl].length, `${at}: ${shut} beaches closed`); if (plan) ok(plan.length > 5, `${at}: only ${plan.length} beaches in the plans`);
  ok(!errors.length, `${at}: ${errors[0]}`); await page.context().close();
}
// Not read, too old, or a tsunami warning: nothing on any card, and no beach loses its green for it.
const old = { ...list({ kauai: [{ type: 'brown', place: 'Poipu Beach', beaches: ['poipu'], ...POSTED }] }), at: '2027-01-06T16:30:00Z' };
for (const file of ['steward.html', 'p/demo.html']) {
  const calm = await open(file, 'kauai', list({})), base = await read(calm.page); await calm.page.context().close();
  ok(base.poipu.status === 'green', `${file}: Poʻipū is ${base.poipu.status} on a flat day, so nothing here is tested`);
  for (const [what, water] of [['no answer', null], ['an answer from three and a half hours ago', old]]) { const t = await open(file, 'kauai', water), g = await read(t.page); ok(JSON.stringify(g) === JSON.stringify(base), `${file}, ${what}: a card is not what it is on a day without advisories`); await t.page.context().close(); }
  const t = await open(file, 'kauai', { at: big.now, adv: { kauai: [{ type: 'brown', place: 'Poipu Beach', beaches: ['poipu'], ...POSTED }] } }, big.now, big.features);
  const g = await t.page.evaluate(() => { openSheet('poipu'); return { ev: (nwsBig() || {}).ev, note: sc().querySelectorAll('[data-doh]').length }; });
  ok(g.ev && !g.note, `${file}: beside a ${g.ev} the card names a water advisory`); await t.page.context().close();
}

// 6. The tours, against the map.
{
  const SIDES = new Function('NORTH_MAUI', `return ${/const SHORE_PTS = (\{[\s\S]*?\n\});/.exec(fs.readFileSync(path.join(root, 'netlify/functions/wx.mjs'), 'utf8'))[1]}`)([]);
  const dates = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(NOW) - 36e6 + i * 864e5).toISOString().slice(0, 10)), day7 = (f) => dates.map((d, i) => f(d, i)), FT = [0.6, 2.4, 4.6, 9, 1.4, 6.4, 3.2];
  const sea = (dir, k) => ({ current: { wave_height: FT[k % 7], wave_direction: dir, wave_period: 11 }, daily: { time: dates, wave_height_max: day7((d, i) => FT[(i + k) % 7]), wave_direction_dominant: day7(() => dir), wave_period_max: day7(() => 11) } });
  const live = (isl) => {
    const one = sea(330, 3), off = Object.keys(SIDES[isl]).map((s, k) => [s, sea(/North|Central/.test(s) ? 340 : /South|Honolulu|Ka\u02bb\u016b/.test(s) ? 200 : /West|Leeward|Kona|Kohala/.test(s) ? 270 : 70, k * 2)]);
    return { w: { current: { temperature_2m: 78, relative_humidity_2m: 70, precipitation: 0, cloud_cover: 20, wind_speed_10m: 8, wind_direction_10m: 60, uv_index: 6 },
      hourly: { time: dates.flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`)), precipitation: Array(168).fill(0), precipitation_probability: Array(168).fill(10), temperature_2m: Array(168).fill(78), cloud_cover: Array(168).fill(20), wind_speed_10m: Array(168).fill(8), wind_direction_10m: Array(168).fill(60), uv_index: Array(168).fill(5), weather_code: Array(168).fill(1) },
      daily: { time: dates, temperature_2m_max: day7(() => 82), temperature_2m_min: day7(() => 70), precipitation_sum: day7((d, i) => (i === 4 ? 9 : 0)), precipitation_probability_max: day7(() => 10), wind_speed_10m_max: day7((d, i) => (i === 6 ? 25 : 9)), uv_index_max: day7(() => 8), cloud_cover_mean: day7(() => 20), weather_code: day7(() => 1), sunrise: day7((d) => `${d}T07:15`), sunset: day7((d) => `${d}T18:08`) } },
      s: one, td: null, q: null, sm: Object.fromEntries(off.map(([s, m]) => [s, m.current])), smd: Object.fromEntries(off.map(([s, m]) => [s, m.daily])) };
  };
  const south = structuredClone(JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/cases.json'), 'utf8')).find((c) => c.name === 'south_summer').features);
  for (const f of south) Object.assign(f.properties, { onset: '2027-01-06T16:00:00Z', ends: '2027-01-08T04:00:00Z' });   // today and tomorrow
  const calls = async (file, isl) => {
    const { page, errors } = await open(file, isl, list({}), NOW, [], live(isl));
    const out = await page.evaluate(async ([south, strips]) => {
      await fetchLive(); const got = {};
      for (const [k, fs] of [['no alert', []], ['an alert in the south', south], ['the alert is over', []]]) {
        NWS.list = nwsRead({ features: fs }); await rescore();
        got[k] = [0, 1, 2, 3, 4, 5, 6].map((d) => { const c = getDayConditions(d); return TOURS_LIBRARY.map((t) => { const m = matchTour(t, c); return { id: t.id, water: t.category === 'water', level: m.level, say: `${m.badge ? m.badge + ': ' : ''}${m.reason}`, es: m.es == null ? null : +m.es.toFixed(3) }; }); });
        got[k + ', surf'] = FORECAST.map((f) => (f.es >= SURF_UNAVAILABLE || f.surf_unknown ? null : +f.es.toFixed(3)));
        if (strips) { openToursSheet(); got[k + ', sheet'] = [0, 1, 2, 3, 4, 5, 6].map((d) => { selectTourDate(d); return txt(sc()); }); }
      }
      return got;
    }, [south, true]);
    ok(!errors.length, `${file} ${isl} tours: ${errors[0]}`); await page.context().close(); return out;
  };
  let own = 0, open2 = 0, calmer = 0;
  await Promise.all(['kauai', 'maui', 'oahu', 'hawaii'].map(async (isl) => {
    const [map, ...copies] = await Promise.all(['index.html', 'steward.html', ...(isl === 'kauai' ? ['p/demo.html'] : [])].map((f) => calls(f, isl)));
    // An alert that is over leaves nothing behind: the number of each day is back and every boat reads as before
    copies.concat(map).forEach((copy, n) => { const at = `${n === copies.length ? 'index.html' : ['steward.html', 'p/demo.html'][n]} ${isl}`, was = JSON.stringify(copy['no alert, surf']);
      ok(JSON.stringify(copy['the alert is over, surf']) === was && !/null/.test(was) && JSON.stringify(copy['the alert is over']) === JSON.stringify(copy['no alert']), `${at}: once the alert is over the days read ${JSON.stringify(copy['the alert is over, surf'])}, before it ${was}`); });
    for (const k of ['no alert', 'an alert in the south']) copies.concat(map).forEach((copy, n) => copy[k].forEach((l, d) => {
      const at = `${n === copies.length ? 'index.html' : ['steward.html', 'p/demo.html'][n]} ${isl}, ${k}, day ${d}`, page = copy[`${k}, sheet`][d], shown = l.filter((t) => t.level !== 'no');
      l.forEach((t, i) => { ok(JSON.stringify(t) === JSON.stringify(map[k][d][i]), `${at}: ${t.id} reads ${t.level}, "${t.say}", ${t.es} ft. On the map ${JSON.stringify(map[k][d][i])}`); if (t.es != null) { own++; if (k !== 'no alert' && d < 2) open2++; } });
      // the sheet itself: each tour on it with its reason and its height, and "Calmer" only beside less than 2 feet
      ok((page.match(/ft surf where you go/g) || []).length === shown.filter((t) => t.es != null).length, `${at}: the sheet gives ${(page.match(/ft surf where you go/g) || []).length} heights, ${shown.filter((t) => t.es != null).length} tours have one`);
      const calm = (page.match(/Calmer (today|\w{3})/g) || []).length; ok(calm <= shown.filter((t) => t.level === 'yes' && t.es != null && t.es < 2).length, `${at}: ${calm} boats read calmer`); calmer += calm;
      ok(!/undefined|\bNaN\b/.test(page), `${at}: ${(/.{30}(undefined|NaN)/.exec(page) || [''])[0]}`);
    }));
  }));
  ok(own > 200 && open2 > 6 && calmer > 5, `tours: ${own} own seas, ${open2} of them beside an alert on another shore, ${calmer} badges that say calmer, so little is tested`);
}

await browser.close(); server.close();
for (const f of fails.slice(0, 40)) console.log(f);
console.log(fails.length ? `FAIL: ${fails.length} failed of ${checks} checks` : `PASS: ${checks} checks. ${seen.cards} cards, ${seen.notices} closure notices, ${seen.plans} plans and ${seen.swaps} Swap lists on the two older copies of the app`);
process.exit(fails.length ? 1 : 0);
