/* When the day plan keeps the day on land, its stops are on land. Until December 27, 2026 a plan could say "We kept the day on land" and
 * then name the first activity of that side of the island, which on ten of the twelve sides of Maui, Oʻahu and Hawaiʻi Island was a beach
 * under another name: Hoʻokipa at 8 feet of surf. Its Swap button did nothing. Opens index.html on the four islands on made up days, with
 * every outside request blocked and the clock pinned.
 *
 *   node tests/plan-shore/land.mjs        About 20 seconds.
 *
 * 1. A plan names a beach only as a beach, which comes with the call on its water.
 * 2. In big surf or brown water no stop is by the sea: no walk along the sand, no place and no trail with a shore of its own. After heavy
 *    rain there is no trail, but for the easy ones on the west side of Kauaʻi.
 * 3. No stop is on a shore that a surf alert covers that day.
 * 4. "Ocean conditions unavailable" stands only where the surf is not known. No place comes twice, each is open at its hour, and no trail
 *    is strenuous or has a closure notice, but for the strenuous ones on the west side of Kauaʻi. A place that shuts on the first Saturday of
 *    each month (Twin Falls) is in no plan on that day, and one whose card says "Closed New Year's Day" in none for that Friday.
 * 5. The card on top fits the stops: a coastal walk is the better call only over a walk or the bike path.
 * 6. Swap opens a list on every stop, with that stop in it, and all in it goes by these rules. A beach in it carries the call of its own
 *    card, and one whose card says to stay out is not in it. A tap on another place puts it in the plan.
 * 7. Every place to eat or drink, every activity and every trail is on a side of its island that has a plan. One whose record names a town
 *    or a district comes after the side's own places. A walk whose text names its hours has them in `hours` too, because the plan reads those.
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
const cases = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/cases.json'), 'utf8')).map((c) => [c.name, c]));
const fails = [], seen = {}; let checks = 0;
/** The alerts of a day in tests/nws/cases.json, moved to the days of this test. */
const alerts = (name) => { const by = Date.parse(cases.follows.now) - Date.parse(cases[name].now); return JSON.parse(JSON.stringify(cases[name].features).replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)/g, (s) => new Date(Date.parse(s) + by).toISOString())); };

/** Runs on the page: the surf, the rain and the alerts of a day, then every plan of the week for every side and every mood. */
const read = async (live) => {
  const now = Date.now(), bad = new Set(), n = { plans: 0, checks: 0, beaches: 0, land: 0, rough: 0, wet: 0, alert: 0, unknown: 0, none: 0, coast: 0, swaps: 0, calls: 0, town: 0, first: 0, holiday: 0, newyear: 0 };
  fetchLiveFeed = async () => {
    LIVE = { wind: 8, wd: 60, cloud: 30, uv: 7, rain: 0, rain72: 0, surf: 1, surf_unknown: false, swell_dir: 320, period: 13, tide: 1.2, tt: 'rising', tide_live: true, temp: 78, live: true, wx_live: true, precip_chance: 10, rain_state: 'off', rain_at: null, ...live }; window._liveFetchedAt = new Date();
    // A week of its own: flat, small, no beach to go in at, big, brown, not known, small.
    FORECAST = [1, 1, 4.6, 9, 1, 99, 2].map((es, i) => ({ date: new Date(now - 36e6 + i * 864e5).toISOString().slice(0, 10), label: `Day ${i}`, dayName: 'Day', shortDate: '', tempMax: 80, tempMin: 70, es, surf_unknown: es === 99, swell_dir: [320, 180, 0, 320, 0, 0, 90][i], period: 13, shores: null, wind: 8, cloud: 30, precip: i === 4 ? 40 : 0, precip_chance: 5, uv: 6, weatherCode: 1, brown: i === 4 }));
  };
  while (NWS.busy) await NWS.busy; await fetchLive(); await rescore();
  const kauai = _planIsKauai(), PART = { Morning: 'morning', 'Late morning': 'late', Lunch: 'lunch', Afternoon: 'afternoon', Evening: 'dinner' }, sc = document.getElementById('sc');
  const rule = (kind, x, when, at) => {
    n.checks++; const say = (m) => bad.add(`${at}: ${x.id} ${m}`), rough = _planDayOutlook() === 'rough', wet = !!getShoreConditions(_planArea, _planDay).brown, west = kauai && _planArea === 'West Side', [t0, t1] = _nwsDay(_planDay);
    if (kind === 'beach') { n.beaches++; if (rough) say('is a beach, on a day kept on land'); if (nwsFor(x, t0, t1)) say('is under a surf alert that day'); return; }
    if (!_planOpenFor(x, PART[when])) say(`is not open at ${when}`);
    const off = /\bclosed\b(?! until)[^.;]* first (\w+day)/i.exec(x.hours || ''), date = new Date(t0 - 36e6);   // the day of the plan in Hawaiʻi, read as UTC
    if (off && date.getUTCDate() <= 7) { n.first++; if (date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }) === off[1]) say(`is closed on the first ${off[1]} of the month`); }
    const named = /\. Closed ([^.]+)$/.exec(x.hours || ''), day = date.toISOString().slice(5, 10);   // the last sentence of the hours, read here a second way
    if (named && /new year.s day|holidays/i.test(named[1])) { n.holiday++; if (day === '01-01') say(`is closed on New Year's Day, by its own card`); }
    if (day === '01-01') n.newyear++;
    if (kind === 'food' || kind === 'drink') return;
    n.land++; if (x.beach_id || B.some((b) => b.id === x.id)) say(`is a beach, and the plan calls it ${kind}`);
    const shores = [...(x.sea || []).map(([zone, facing]) => ({ id: x.id, zone, facing })), ...B.filter((b) => b.id === _PLAN_SHORE_WALK[x.id])]; if (shores.length) n.coast++;
    if (shores.some((b) => nwsFor(b, t0, t1))) say('is on a shore under a surf alert that day');
    if (rough) { n.rough++; if (shores.length) say(`is by the sea, on a day of ${wet ? 'brown water' : 'big surf'}`); }
    if (wet) { n.wet++; if ((kind === 'hike' || x.type === 'hike') && !(west && (x.difficulty === 'easy' || at.includes('Swap')))) say('is a trail, after heavy rain'); }
    if (kind === 'hike' && (x.status || (x.difficulty === 'strenuous' && !west))) say(x.status ? 'is a closed trail' : 'is a strenuous trail');
  };
  openPlanSheet();
  for (const a of _planAreas()) for (const v of PLAN_VIBES) for (let d = 0; d < 7; d++) for (const shuffle of [false, true]) {
    _planArea = a.key; _planVibe = v.key; _planDay = d; _planRandom = shuffle; planRebuild(); n.plans++;
    const at = `${a.key}, ${v.key}, day ${d}${shuffle ? ', shuffled' : ''}`, stops = _planSlots, why = sc.querySelector('.plan-why').textContent, ids = stops.filter((s) => s.ref && s.kind !== 'food').map((s) => s.ref.id), out = _planDayOutlook();
    for (const s of stops) if (s.ref) rule(s.kind, s.ref, s.when, at); else { n.unknown++; n.checks++; if (out !== 'unknown' || !/Ocean conditions unavailable/.test(sc.textContent)) bad.add(`${at}: no stop at ${s.when}, and the surf is known`); }
    if (!shuffle) for (const s of stops) {   // a town of the side comes after the side's own places. After rain what stands under a roof comes first of all.
      const l = { food: FOODS, drink: DRINKS, act: ACTS }[s.kind]; if (!l || s.ref.r === a.key || s.kind === 'act' && getShoreConditions(a.key, d).brown) continue; n.town++;
      const own = (s.kind === 'act' ? _planActs(PART[s.when]) : _planPlaces(l, PART[s.when])).filter((x) => x.r === a.key && !stops.some((o) => o.ref === x)); if (own.length) bad.add(`${at}: ${s.ref.id} (${s.ref.r}) at ${s.when}, and ${own[0].id} is closer`);
    }
    if (new Set(ids).size !== ids.length) bad.add(`${at}: the same place twice, ${ids.join(' ')}`);
    if (stops.filter((s) => s.kind === 'food' || s.kind === 'drink').length < 3) bad.add(`${at}: fewer than three meals`);
    const ten = stops.find((s) => s.when === 'Late morning'), walk = !!ten && (ten.kind === 'walk' || ten.kind === 'bike'); if (!ten) n.none++; if (_planNws()) n.alert++;
    if (/A coastal walk is the better call/.test(why) && !walk) bad.add(`${at}: "${why}" over ${ten ? ten.ref.id : 'no stop'}`);
    if (/We kept the day on land/.test(why) && stops.some((s) => s.kind === 'beach')) bad.add(`${at}: "${why}" over ${ids.join(' ')}`);
    if (shuffle || v !== PLAN_VIBES[d % PLAN_VIBES.length]) continue;
    for (let i = 0; i < stops.length; i++) {
      const s = stops[i]; if (!s.ref || s.kind === 'tour') continue;
      planRebuild(); const row = sc.querySelectorAll('.plan-day .plan-slot')[i]; row.click(); const opts = [...sc.querySelectorAll('.plan-dd .plan-opt')], of = (e) => /planApply\(\d+,'(\w+)','([^']+)'\)/.exec(e.getAttribute('onclick')).slice(1), list = opts.map(of); n.swaps++;
      if (!list.some(([k, id]) => k === s.kind && id === s.ref.id)) { bad.add(`${at}: Swap at ${s.when} lists ${list.length} places, and not ${s.ref.id}`); continue; }
      for (const [j, [k, id]] of list.entries()) {
        const x = _savedItem(k, id), row = opts[j].textContent; rule(k, x, s.when, `${at}, Swap at ${s.when}`); if (k !== 'beach' || d) continue;
        const good = waterScore(x).status === 'green' && !nwsUn(); n.calls++;
        if (outWhy(x, scored[id]._c)) bad.add(`${at}: Swap at ${s.when} offers ${id}, and its card says to stay out`); if (/Good today/.test(row) !== good || /Okay, use caution/.test(row) === good) bad.add(`${at}: Swap at ${s.when} says "${row}" of ${id}, and its call is ${waterScore(x).status}`);
      }
      const to = opts[opts.length - 1], [k, id] = of(to); to.click(); if (_planSlots[i].kind !== k || _planSlots[i].ref.id !== id || !sc.querySelectorAll('.plan-day .plan-slot')[i].textContent.includes(_planSlots[i].ref.name)) bad.add(`${at}: a tap on ${id} in the Swap list does not put it in the plan`);
    }
  }
  // The lists a plan picks from, for every side: the side's own places first, then those of its towns.
  for (const a of _planAreas()) for (const [name, l] of Object.entries({ FOODS, DRINKS, ACTS, HIKES })) {
    _planArea = a.key; const own = _planHere(l).map((x) => x.r === a.key), town = own.indexOf(false); n.town += own.filter((o) => !o).length;
    if (town >= 0 && own.lastIndexOf(true) > town) bad.add(`${a.key}: ${name} has a place in a town before one of the side's own`);
  }
  _planRandom = false; _planDay = 0; closeSheet();
  const side = (x) => _planAreas().some((a) => { _planArea = a.key; return _planIn(x); }), lost = [...FOODS, ...DRINKS, ...ACTS, ...(kauai ? [] : HIKES)].filter((x) => !side(x)).map((x) => `${x.id} (${x.r}) is on no side of the island, so no plan has it`);
  if (kauai) for (const x of [...WALKS, ...PLAN_BIKE]) if (/\d ?[ap]m\b/i.test(x.note) && !x.hours) lost.push(`${x.id} names its hours in the text only, so a plan can offer it when it is closed`);
  return { bad: [...bad, ...lost], n };
};
const DAYS = [['a flat day', {}], ['a north swell', { surf: 9, swell_dir: 340 }], ['a south swell', { surf: 9, swell_dir: 190 }], ['an east swell', { surf: 9, swell_dir: 80 }], ['middling surf', { surf: 4.6, swell_dir: 10 }], ['heavy rain', { surf: 1.5, rain: 600, rain72: 90, rain_state: 'on' }], ['no surf reading', { surf: null, surf_unknown: true }]];
await Promise.all(['kauai', 'maui', 'oahu', 'hawaii'].map(async (isl) => {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'Pacific/Honolulu' }), page = await ctx.newPage(), c = cases.follows; let out = [];
  page.on('pageerror', (e) => fails.push(`${isl}: page error ${e.message}`)); await page.clock.setFixedTime(new Date(c.now));
  await page.route('**/*', (r) => r.request().url().startsWith(host) ? r.continue() : r.abort());
  await page.route(/\/api\/wx\?k=alerts/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: new Date(c.now).toISOString(), features: out }) }));
  await page.goto(`${host}/?island=${isl}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof B !== 'undefined' && B.length > 0 && typeof scored === 'object' && Object.keys(scored).length > 0, null, { timeout: 30000, polling: 100 });
  for (const [day, live, features] of [...DAYS.map((d) => [...d, []]), ...['follows', 'dec16_warning', 'south_summer', 'east_trades'].map((k) => [`the surf alerts of ${k}`, {}, alerts(k)])]) {
    out = features; const { bad, n } = await page.evaluate(read, live); for (const k in n) seen[k] = (seen[k] || 0) + n[k]; checks += n.checks + n.plans;
    bad.forEach((m) => fails.push(`${isl}, ${day}. ${m}`));
  }
  await ctx.close();
}));
await br.close(); srv.close();
console.log(`${seen.plans} plans: ${seen.beaches} beaches, ${seen.land} stops on land (${seen.coast} by the sea), ${seen.rough} of them on days of big surf or brown water, ${seen.wet} after heavy rain, ${seen.alert} plans under a surf alert, ${seen.unknown} stops with no surf reading, ${seen.none} plans without a stop at ten, ${seen.town} stops and places in a town of the side, ${seen.first} stops in the week of a first Saturday or Thursday off, ${seen.swaps} swaps, ${seen.calls} calls on a beach in them`);
// The plans are drawn at random: "first" came to between 18 and 29 in runs of the same code, so its least is far below that.
for (const [k, least] of Object.entries({ plans: 8000, beaches: 3000, land: 8000, coast: 500, rough: 2000, wet: 800, alert: 300, unknown: 300, none: 5, swaps: 1500, calls: 200, town: 200, first: 8, holiday: 300, newyear: 2000 })) if (!(seen[k] >= least)) fails.push(`only ${seen[k]} of "${k}" were seen, too few to prove much`);
if (fails.length) { console.log(fails.slice(0, 40).join('\n')); console.log(`FAIL: ${fails.length}, ${checks} checks`); process.exit(1); }
console.log(`PASS, ${checks} checks`);
