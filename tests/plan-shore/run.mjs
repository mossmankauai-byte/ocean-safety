#!/usr/bin/env node
// Plan tab, later days: a shore must read its own forecast for that date, and must never fall back
// to the island-wide number scaled down by facing. No network. Run: node tests/plan-shore/run.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ROOT = new URL('../../', import.meta.url);
const days = (n, from = 23) => Array.from({ length: n }, (_, i) => `2026-12-${from + i}`);
const fill = (n, v) => Array(n).fill(v);
const marine = (h, dir, time = days(7)) => ({
  current: { time: '2026-12-23T08:00', wave_height: h, wave_direction: dir },
  daily: { time, wave_height_max: fill(time.length, h), wave_direction_dominant: fill(time.length, dir), wave_period_max: fill(time.length, 14),
    swell_wave_height_max: fill(time.length, h), swell_wave_period_max: fill(time.length, 14), swell_wave_direction_dominant: fill(time.length, dir) },
});

// 1. The proxy: smd added, every old key kept, and a failed shore call gives null, not an error.
let shoreUp = true, gap = -1;
const HOURS = Array.from({ length: 24 }, (_, h) => `2026-12-23T${String(h).padStart(2, '0')}:00`);
globalThis.fetch = async (url) => {
  const u = new URL(url), many = (u.searchParams.get('latitude') || '').split(',');
  if (u.host === 'api.open-meteo.com') return Response.json({ current: {}, daily: {} });
  if (u.host !== 'marine-api.open-meteo.com') return Response.json({});
  if (many.length === 1) return Response.json(marine(5, 70));
  if (!shoreUp) return new Response('down', { status: 500 });
  // ?k=hours asks for today's hours and nothing by the day. Each point answers with its own latitude for a height, so a shore that got another one's hours shows.
  if (/&forecast_days=1(?:&|$)/.test(url)) return Response.json(many.map((la, i) => i === gap ? { current: { wave_height: null } } : { current: { wave_height: 5 }, hourly: { time: HOURS, wave_height: HOURS.map((_, h) => +la + h / 1000) } }));
  assert.match(url, /&daily=wave_height_max,wave_direction_dominant/);
  return Response.json(many.map((_, i) => marine(10 + i, 345)));
};
const { default: wx } = await import(new URL('netlify/functions/wx.mjs', ROOT));
const REGIONS = { kauai: 4, maui: 7, oahu: 5, hawaii: 5 };
for (const [isl, n] of Object.entries(REGIONS)) {
  const j = await (await wx(new Request(`https://x/api/wx?k=live&island=${isl}`))).json();
  assert.deepEqual(Object.keys(j), ['w', 's', 'td', 'q', 'sm', 'smd']);
  assert.equal(Object.keys(j.sm).length, n);
  assert.deepEqual(Object.keys(j.smd), Object.keys(j.sm));
  assert.equal(j.smd[Object.keys(j.smd)[0]].wave_height_max.length, 7);
}
shoreUp = false;
{ const j = await (await wx(new Request('https://x/api/wx?k=live&island=kauai'))).json(); assert.equal(j.sm, null); assert.equal(j.smd, null); assert.ok(j.s); }
// The hours of today off each shore, which the Dashboard reads for its day bands.
{
  const ask = async (q) => { const r = await wx(new Request(`https://x/api/wx?${q}`)); return { r, j: await r.json() }; };
  let { r, j } = await ask('k=hours&island=kauai');
  assert.equal(r.status, 200); assert.deepEqual(j.h, {}, 'the wave model down: no hours, and no error');
  const short = r.headers.get('netlify-cdn-cache-control') || r.headers.get('cache-control');
  shoreUp = true;
  for (const [isl, n] of Object.entries(REGIONS)) {
    ({ r, j } = await ask(`k=hours&island=${isl}`));
    assert.equal(Object.keys(j.h).length, n, `${isl}: hours for every shore`);
    assert.ok(Object.values(j.h).every((h) => h.time.length === 24 && h.wave_height.length === 24), `${isl}: 24 hours each`);
    assert.notEqual(r.headers.get('netlify-cdn-cache-control') || r.headers.get('cache-control'), short, 'a whole answer is kept longer than one with nothing in it');
  }
  ({ j } = await ask('k=hours&island=kauai'));
  const at0 = (s) => j.h[s].wave_height[0];
  assert.ok(at0('North Shore') > at0('East Side') && at0('East Side') > at0('South Shore'), 'each shore has the hours of its own point');
  gap = 1; ({ r, j } = await ask('k=hours&island=kauai')); gap = -1;
  assert.equal(Object.keys(j.h).length, 3, 'a shore without a reading is left out, the others stay');
  assert.equal(r.headers.get('netlify-cdn-cache-control') || r.headers.get('cache-control'), short, 'and that answer is not kept long');
  for (const q of ['k=hours', 'k=hours&island=lanai', 'k=hours&island=constructor', 'k=hours&island=kauai&x=1']) assert.equal((await ask(q)).r.status, 400, `${q} is refused`);
}

// 2. The pages: run their real functions on a north swell day.
const grab = (src, re) => { const m = re.exec(src); assert.ok(m, `not found: ${re}`); return m[0]; };
for (const page of ['index.html', 'steward.html']) {
  const src = fs.readFileSync(new URL(page, ROOT), 'utf8');
  const code = [/const FEED_CAL = \{[\s\S]*?\n\};/, /const EXPOSURE_FLOOR[^\n]*/, /const BEND=[^\n]*/, /function shoreShowsTop[^\n]*/, ...(page === 'steward.html' ? [/function shoreReadsNorthSwell[^\n]*/] : [/\nfunction hstNow\([\s\S]*?\n\}/]), /function proj\([^\n]*/, /function hCal\([^\n]*/, /const REEF=[^\n]*/,
    ...['swellFloor', 'reefFactor', 'eff', 'effShore', 'shoreDay', '_nwsDay', 'nwsArea', 'nwsAreaAhead', 'getDayConditions', 'getShoreConditions'].map((f) => new RegExp(`\\nfunction ${f}\\([\\s\\S]*?\\n\\}`))].map((re) => grab(src, re)).join('\n');
  const B = [{ id: 'n1', r: 'North Shore', facing: 330 }, { id: 'n2', r: 'North Shore', facing: 0 }, { id: 's1', r: 'South Shore', facing: 180 },
    { id: 'k1', r: 'Kaʻū', facing: 120, warning_only: true }];
  const alerts = {}, ahead = {};   // beach id: alert, standing in for the National Weather Service match. ahead: one that starts within 24 hours
  const ctx = vm.createContext({ B, FORECAST: null, nwsFor: (b) => alerts[b.id] || null, nwsAhead: (b) => ahead[b.id] || null, NWS: { list: [] }, _nwsB: (b) => b, nwsNext: () => null, SURF_UNAVAILABLE: 99, surfDataStale: () => false,
    getRegionConditions: () => ({ es: 7.4, brown: false }), getIslandConditions: () => ({ es: 5 }) });
  vm.runInContext(code, ctx);
  const smd = { 'North Shore': marine(11, 345).daily, 'South Shore': marine(5.5, 60).daily, 'Kaʻū': marine(6, 70).daily };
  // The island point: 5.7 ft trades from 70 degrees, the case that read 1.4 ft on the North Shore.
  const set = (m, extra = {}) => { ctx.FORECAST = days(7).map((date) => ({ date, es: 6.4, swell_dir: 70, brown: false, shores: ctx.shoreDay(m, date), ...extra })); };
  const es = (r, i) => ctx.getShoreConditions(r, i).es;

  set(smd);
  assert.equal(es('North Shore', 0), 7.4, 'today stays the live reading');
  for (let i = 1; i < 7; i++) {
    assert.ok(es('North Shore', i) > 11 && es('North Shore', i) <= 11 * 1.12, `${page} north day ${i}: ${es('North Shore', i)}`);
    // The app reads a sheltered shore as sheltered. Steward showed the island number, so it may only rise.
    if (page === 'index.html') assert.ok(es('South Shore', i) < 3, `south stays sheltered: ${es('South Shore', i)}`);
    else assert.equal(es('South Shore', i), 6.4, 'steward never drops under the island number');
    assert.ok(es('Kaʻū', i) >= 6.4, 'a shore with only hazard beaches never drops under the island number');
  }
  // Old cached response, timed out shore call, and a shore missing from the block: unscaled.
  for (const m of [undefined, null, { 'South Shore': smd['South Shore'] }]) { set(m); assert.equal(es('North Shore', 3), 6.4, `${page} fallback is the unscaled island number`); }
  // Matched by date, not position: a block that starts a day late has nothing for day 0 and 1.
  set({ 'North Shore': marine(11, 345, days(5, 25)).daily });
  assert.equal(es('North Shore', 1), 6.4); assert.ok(es('North Shore', 2) > 11);
  // A null in one day drops only that day. A null direction is not read as north.
  const gap = structuredClone(smd); gap['North Shore'].wave_height_max[2] = null; gap['North Shore'].wave_direction_dominant[4] = null;
  set(gap); assert.equal(es('North Shore', 2), 6.4); assert.ok(es('North Shore', 3) > 11); assert.equal(es('North Shore', 4), 6.4);
  // Larger of the two: a small shore reading cannot pull a beach under the island point.
  set({ 'North Shore': marine(0.5, 345).daily }); assert.ok(es('North Shore', 1) >= 6.4 * 0.3 - 1e-9);
  // Island surf unknown stays unknown.
  set(smd, { es: 99, surf_unknown: true }); assert.equal(ctx.getShoreConditions('North Shore', 1).surf_unknown, true);
  // No forecast at all: later days keep the island reading.
  ctx.FORECAST = null; if (page === 'steward.html') assert.equal(es('North Shore', 3), 5);
  // A surf alert is never lost to the shore number.
  set(smd); alerts.k1 = { ev: 'High Surf Warning', warn: true, to: 0, end: true };
  if (page === 'index.html') {
    assert.equal(ctx.getShoreConditions('Kaʻū', 2).nws.ev, 'High Surf Warning', 'the later day carries its shore alert');
    assert.equal(ctx.getShoreConditions('North Shore', 2).nws, null, 'and not one from another shore');
    ahead.n1 = { ev: 'High Surf Advisory', warn: false, from: 1 };
    assert.equal(ctx.getDayConditions(0).nws_soon.ev, 'High Surf Advisory', 'today counts an alert that starts within 24 hours');
    assert.equal(ctx.getDayConditions(1).nws_soon, null, 'a later day does not');
    delete ahead.n1;
  } else {
    const c = ctx.getShoreConditions('Kaʻū', 0);
    assert.ok(c.surf_unknown && c.es === 99, 'today: an alert on only a hazard listing takes the number away');
    // Steward lists the Kauai shores on every island: one with no beaches keeps the island read, any day.
    for (const i of [0, 3]) assert.equal(es('West Side', i), 6.4);
    set(smd, { es: 99, surf_unknown: true });
    for (const i of [0, 3]) assert.equal(ctx.getShoreConditions('West Side', i).surf_unknown, true, 'and its alert');
  }
  // North swell on west shores and on Hilo (weather-validation/west-hilo-rule-2026-12).
  const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, `${page} ${m}: ${a} is not ${b}`);
  const kek = { id: 'kek', r: 'West Side', facing: 225 }, pol = { id: 'pol', r: 'West Side', facing: 270, warning_only: true };
  const sea = (d, T) => ({ surf: 10, swell_dir: d, period: T, sw_h: null, sw_d: null });
  const at = (b, d, T) => ctx.effShore(sea(d, T), b);
  near(at(kek, 340, 14), 6, 'long north swell bends on at 0.60');
  near(at(kek, 340, 10.5), 4.5, 'half way at 10.5 seconds');
  near(at(kek, 340, 9), 3, 'short period keeps the 0.30 floor');
  near(at(kek, 340, null), 3, 'no period keeps the 0.30 floor');
  near(at(kek, 5, 14), 4.5, 'half way at 140 degrees off');
  near(at(kek, 45, 14), 3, 'gone at 180 degrees off');
  near(at(kek, 90, 14), 3, 'an east swell does not bend on');
  near(at(kek, 225, 14), 10, 'head on is unchanged');
  for (const no of [{ reef: true }, { morph: 'lagoon' }, { facing: 200 }, { r: 'South Shore' }, { r: 'Kona' }]) {
    const b = { ...kek, ...no }; near(at(b, 340, 14), at(b, 340, 9), `not covered: ${JSON.stringify(no)}`);
  }
  const hilo = { id: 'h', r: 'Hilo/Puna', facing: 75, reef: true };
  near(at({ ...hilo, swell_facing: 10 }, 10, 14), 4, 'Hilo reads a north swell head on, reef damped');
  near(at({ ...hilo, swell_facing: 10 }, 75, 14), at(hilo, 75, 14), 'and keeps its east swell reading');
  // A reef keeps short waves out, and lets a long swell through that comes straight in (seo-research/ideas/lifeguard-surf in the project's files).
  const reef = { id: 'rf', r: 'North Shore', facing: 325, reef: true }, swell = (b, h, d, T) => ctx.effShore({ surf: 0, swell_dir: d, period: T, sw_h: h / 1.12, sw_d: d, sw_t: T }, b);
  for (const [want, b, h, d, T, m] of [[8, {}, 8, 325, 10, 'a long swell straight in reads in full'], [8, {}, 8, 325, 16, 'and never more than that'], [3.2, {}, 8, 325, 7, 'short waves lose 60 percent'], [5.6, {}, 8, 325, 8.5, 'half way at 8.5 seconds'],
    [1.4, {}, 2, 325, 12, 'half way at 2 feet'], [0.4, {}, 1, 325, 16, 'a small long swell stays small'], [3.2, {}, 8, 325, null, 'no period keeps the cut'], [4, {}, 8, 25, 12, 'from 60 degrees off the height that comes in counts'],
    [8 * 0.3 * 0.4, {}, 8, 145, 16, 'a swell from behind keeps the cut'], [3.2, { reef_barrier: true }, 8, 325, 16, 'behind a barrier reef the cut stays'], [8, { reef: false }, 8, 325, 6, 'no reef, no cut'],
    [5.6, { r: 'South Shore', facing: 180 }, 8, 180, 11, 'a south swell on a south facing reef keeps its own ramp'], [3.2, { r: 'South Shore', facing: 180, reef_barrier: true }, 8, 180, 8, 'from 8 seconds on']])
    near(swell({ ...reef, ...b }, h, d, T), want, m);
  // The shore shows its most exposed beach, a hazard listing included, on later days and today.
  B.push(kek, pol);
  const west = marine(10, 340).daily; set({ 'West Side': west });
  const D = { surf: 6.4, swell_dir: 70, period: null, shores: ctx.FORECAST[2].shores };
  assert.ok(ctx.effShore(D, pol) > 0);
  if (page === 'index.html') near(es('West Side', 2), Math.max(ctx.effShore(D, pol), ctx.effShore(D, kek)), 'later day shows the top beach');
  vm.runInContext(grab(src, /\nfunction getRegionConditions\([\s\S]*?\n\}/), Object.assign(ctx, { LIVE: null, SNAP: {}, SURF_UNAVAILABLE: 99,
    scored: { kek: { _c: { es: 3, es_model: 3 } }, pol: { _c: { es: 7, es_model: 7 } }, n1: { _c: { es: 4, es_model: 4 } }, n2: { _c: { es: 8, es_model: 8 } } } }));
  near(ctx.getRegionConditions('West Side').es, 7, 'today shows the top beach');
  near(ctx.getRegionConditions('North Shore').es, 6, 'other shores stay the average');
  ctx.scored.kek._c.surf_unknown = true; assert.equal(ctx.getRegionConditions('West Side').es, 99, 'unknown surf stays unknown');
  let n = 0;
  if (page === 'steward.html') {
    // The older copy counts six activities: a bigger surf number never improves the colour of a shore this rule raises.
    const acts = grab(src, /const ACTIVITY_OUTLOOKS = \[[\s\S]*?\n\];/).replace(/icon:'[^']*',/g, '');
    const code2 = [acts, grab(src, /\nfunction regionStatus\([\s\S]*?\n\}/), grab(src, /\nfunction _outlookStatus\([\s\S]*?\n\}/)].join('\n');
    let c2; const x2 = vm.createContext({ shoreReadsNorthSwell: ctx.shoreReadsNorthSwell, getRegionConditions: () => c2, nwsUn: () => false, nwsHold: (c) => !!c.nws_soon });
    vm.runInContext(code2, x2);
    const rank = { good: 0, ok: 1, poor: 2 }; let seen = new Set();
    for (const r of ['West Side', 'Leeward', 'Hilo/Puna']) for (const wind of [8, 17, 19, 23, 26]) for (const cloud of [20, 50, 70, 88, 95])
      for (const [tt, tide] of [['rising', 2], ['rising', 1], ['falling', 0.4], ['falling', 1.4]]) for (const h of [7, 12]) {
        let last = -1;
        for (let i = 0; i <= 100; i++) {
          c2 = { es: i / 10, wind, cloud, tt, tide, h, brown: false }; const now = rank[x2.regionStatus(r)]; n++;
          assert.ok(now >= last, `${page} ${r}: ${i / 10} ft reads greener than less surf (${JSON.stringify(c2)})`);
          assert.ok(now >= rank[x2._outlookStatus(c2)], 'never greener than the plain read'); last = now; seen.add(now);
        }
      }
    assert.equal(seen.size, 3, 'all three colours were reached');
  } else {
    // The app makes a shore's colour of the calls of its own beaches (st: green, yellow, red or hidden).
    const S = (...st) => st.map((s, i) => ({ id: 'b' + i, r: 'Shore', intents: ['swim'], st: s })), calm = { es: 1, brown: false };
    const status = (beaches, c = calm) => { n++; return vm.runInNewContext(`${grab(src, /\nfunction regionStatus\([\s\S]*?\n\}/)}; regionStatus('Shore')`,
      { B: beaches, C: { ceil: { swim: 3.5, walk: 6.5 } }, getRegionConditions: () => c, waterScore: (b) => ({ status: b.st }), nwsHold: (c) => !!c.nws_soon }); };
    for (const [want, ...st] of [['good', 'green'], ['good', 'green', 'yellow'], ['good', 'green', 'hidden'], ['good', 'green', 'green', 'yellow', 'red'], ['ok', 'green', 'yellow', 'yellow'], ['ok', 'yellow', 'yellow'],
      ['ok', 'yellow', 'hidden', 'hidden'], ['ok', 'green', 'hidden', 'hidden'], ['poor', 'hidden', 'hidden'], ['poor', 'red', 'hidden']]) assert.equal(status(S(...st)), want, st.join(' '));
    // A hazard listing, a closed park and a beach for surfing alone are nowhere to send a swimmer, so they turn no shore green.
    for (const not of [{ warning_only: true }, { park_closed: { by: 'County' } }, { intents: ['surf', 'walk'] }, { r: 'Other' }])
      assert.equal(status([...S('yellow'), { ...S('green')[0], ...not }]), 'ok', JSON.stringify(not));
    for (const es of [0.5, 2, 3.5]) assert.equal(status(S('green').map((b) => ({ ...b, warning_only: true })), { es }), 'ok', 'a shore with hazard beaches only is never green');
    assert.equal(status([], { es: 3.6 }), 'poor');
    // The height stands beside the color: Oʻahu's west side shows Mākaha's surf, and two calm lagoons must not turn 8 feet green.
    for (const [es, green, yellow] of [[3.5, 'good', 'ok'], [3.6, 'ok', 'ok'], [6.5, 'ok', 'ok'], [6.6, 'poor', 'poor'], [20, 'poor', 'poor']]) { assert.equal(status(S('green', 'green'), { es }), green, es + ' ft'); assert.equal(status(S('yellow'), { es }), yellow, es + ' ft'); }
    // What an agency says and what is not known come before the beaches.
    const g = S('green', 'green');
    assert.equal(status(g, { es: 1, nws: { warn: true } }), 'poor'); assert.equal(status(g, { es: 1, nws: { warn: false, all: true } }), 'poor'); assert.equal(status(g, { es: 1, nws: { warn: false } }), 'ok');
    assert.equal(status(g, { es: 1, nws_soon: { ev: 'High Surf Advisory' } }), 'ok', 'a shore before an alert is not green');
    assert.equal(status(g, { es: 1, brown: true }), 'poor'); assert.equal(status(g, { es: 99, surf_unknown: true }), 'neutral'); assert.equal(status(g, null), 'neutral');
  }
  console.log(`${page}: ok, ${n} shore colours`);
}
// 3. One sea, one number: on made up seas the partner cards read the waves of the app at every beach of the four islands, and the Dashboard
// at Kauaʻi's. The two older copies hold the app's own functions, word for word.
{
  const read = (f) => fs.readFileSync(new URL(f, ROOT), 'utf8'), app = read('index.html'), at = app.indexOf('let B=[');
  const beaches = { kauai: vm.runInNewContext(`(${app.slice(at + 6, app.indexOf('\n];', at) + 2)})`) };
  for (const k of ['maui', 'oahu', 'hawaii']) {
    const c = vm.createContext({ ISLANDS: { [k]: {} }, RULES: new Proxy({}, { get: () => () => () => false }) }); c.window = c;
    vm.runInContext(read(`data/${k}.js`), c); beaches[k] = c.ISLANDS[k].data.beaches;
  }
  const A = vm.createContext({});
  vm.runInContext([/const FEED_CAL = \{[\s\S]*?\n\};/, /const EXPOSURE_FLOOR[^\n]*/, /const BEND=[^\n]*/, /const REEF=[^\n]*/, /function proj\([^\n]*/, /function hCal\([^\n]*/,
    ...['swellFloor', 'reefFactor', 'eff', 'effShore'].map((f) => new RegExp(`\\nfunction ${f}\\([\\s\\S]*?\\n\\}`))].map((re) => grab(app, re)).join('\n'), A);
  // Whole degrees and seconds, because the app rounds them and the Dashboard does not. Every third sea has no swell of its own.
  const sea = (i, k) => {
    const r = (n) => { const x = Math.sin((i * 97 + k * 13 + n) * 12.9898) * 43758.5453; return x - Math.floor(x); }, deg = (n) => Math.floor(r(n) * 360), m = { wave_height: 0.4 + r(1) * 14, wave_direction: deg(2), wave_period: 5 + Math.floor(r(3) * 14) };
    return i % 3 ? { ...m, swell_wave_height: m.wave_height * r(4), swell_wave_direction: deg(5), swell_wave_period: 7 + Math.floor(r(6) * 12), wind_wave_height: m.wave_height * r(7), wind_wave_direction: deg(8), wind_wave_period: 6 } : m;
  };
  const n = (v) => (Number.isFinite(v) ? v : null);   // what fetchLiveFeed() makes of a reading
  const live = (m) => ({ surf: +A.hCal(m.wave_height).toFixed(1), swell_dir: m.wave_direction, period: m.wave_period, sw_h: n(m.swell_wave_height), sw_t: n(m.swell_wave_period), sw_d: n(m.swell_wave_direction), ww_h: n(m.wind_wave_height), ww_d: n(m.wind_wave_direction) });
  const feeds = Object.fromEntries(Object.entries(beaches).map(([isl, list]) => { const sides = [...new Set(list.flatMap((b) => [b.r, b.swell_side].filter(Boolean)))];
    return [isl, Array.from({ length: 60 }, (_, i) => { const px = { s: { current: sea(i, 0) }, sm: Object.fromEntries(sides.map((r, k) => [r, sea(i, k + 1)])) };
      return { px, D: { ...live(px.s.current), shores: Object.fromEntries(sides.map((r) => [r, live(px.sm[r])])) } }; })]; }));
  const all = Object.entries(beaches).flatMap(([isl, list]) => list.map((b) => [isl, b])), more = all.filter(([, b]) => b.swell_facing != null || b.swell_side);
  for (const [isl, b] of more) assert.ok(feeds[isl].some(({ D }) => A.effShore(D, b) > A.effShore(D, { ...b, swell_facing: null }) + 0.1 || (b.swell_side && Math.abs(A.effShore(D, b) - A.effShore(D, { ...b, swell_side: null })) > 0.1)), `${b.id}: no made up sea reaches its other ways in`);
  assert.ok(more.length > 40, 'the records name the other ways the water is open to swell');
  // The rule for long swell on a reef reaches every reef beach but the two behind a barrier reef or a breakwater, and only ever raises its reading.
  const cut = (b) => ({ ...b, reef_barrier: true }), reefs = all.filter(([, b]) => b.reef), raised = reefs.filter(([isl, b]) => feeds[isl].some(({ D }) => A.effShore(D, b) > A.effShore(D, cut(b)) + 0.1));
  for (const [isl, b] of reefs) for (const { D } of feeds[isl]) assert.ok(A.effShore(D, b) >= A.effShore(D, cut(b)), `${b.id}: under the cut`);
  assert.ok(reefs.length > 70, 'reef beaches'); assert.deepEqual(reefs.filter((x) => !raised.includes(x)).map(([, b]) => b.id).sort(), ['kualoa', 'pokai_bay']);
  let same = 0;
  for (const f of ['embed/badge.js', 'embed/multi.js']) {
    const e = read(f), C = vm.createContext({}), from = e.indexOf('var SC={'), end = e.indexOf('\n  }\n', e.indexOf('function surfFor(')) + 5;
    vm.runInContext(e.slice(from, end), C);
    const recs = Object.fromEntries([...e.matchAll(/"(\w+)":\[("[^\n]*?)\](?=[,}])/g)].filter((m) => !m[2].includes('],"')).map((m) => { try { return [m[1], JSON.parse(`[${m[2]}]`)]; } catch { return [m[1], null]; } }).filter((r) => r[1]));
    // Kōloa Landing has a card and no record in the app. Eleven beaches of Kauaʻi have a record and no card.
    const held = Object.values(JSON.parse(read('embed/beaches.json'))).flat().map((b) => b.id), row = (id) => { const r = recs[id]; return { fc: r[5], rf: r[6], r: r[7], bn: r[9], sf: r[10] }; };
    assert.deepEqual(held.filter((id) => !recs[id] || !all.some(([, b]) => b.id === id)), ['koloa_landing'], `${f}: beaches without a row or a record`);
    for (const [isl, b] of all.filter(([, b]) => recs[b.id])) {
      const card = row(b.id);
      if (b.harbor) { for (const { px } of feeds[isl]) assert.equal(C.surfFor(px, card), null, `${f} ${b.id}: surf for a harbor`); continue; }
      for (const { px, D } of feeds[isl]) { const x = C.surfFor(px, card), y = A.effShore(D, b); same++; assert.ok(Math.abs(x - y) < 1e-9, `${f} ${b.id}: the card reads ${x}, the app ${y}`); }
    }
    assert.deepEqual(Object.keys(recs).filter((id) => recs[id][9] && !recs[id][6]).sort(), ['kekaha', 'maili', 'makaha', 'nanakuli', 'polihale', 'yokohama_bay'], `${f}: the beaches north swell bends on to`);
  }
  // What our server gives the beach pages, the lists and the connector (/api/wx?k=surf): the app's number now and at its highest hour of today,
  // the open sea off the beach's own side and, at a beach behind a reef, the app's number for that beach without its reef. A side that did not
  // answer takes the number away, and a harbor has none.
  {
    const w = read('netlify/functions/wx.mjs'), PTS = vm.runInNewContext(/\nconst NORTH_MAUI = [^\n]*/.exec(w)[0] + /\nconst SHORE_PTS = \{[\s\S]*?\n\};/.exec(w)[0] + 'SHORE_PTS'), { surfReadings } = await import(new URL('netlify/functions/wx.mjs', ROOT)); let harbors = 0, hits = 0, reefs = 0;
    for (const [isl, list] of Object.entries(beaches)) for (let i = 0; i < 12; i++) {
      const pts = [...new Set(Object.values(PTS[isl]).map(String))], at = (k, h) => sea(i * 5 + h, k), hours = Array.from({ length: 24 }, (_, h) => h);
      // The first hour of the next day has a sea of 60 feet. It is not today.
      const row = (k) => { const seas = [...hours.map((h) => at(k, h)), { wave_height: 60, wave_direction: 0, wave_period: 20 }], keys = Object.keys(sea(1, 0));
        return { current: { time: '2026-12-29T09:15', ...at(k, 9) }, hourly: { time: seas.map((_, h) => (h < 24 ? `2026-12-29T${String(h).padStart(2, '0')}:00` : '2026-12-30T00:00')), ...Object.fromEntries(keys.map((q) => [q, seas.map((m) => m[q] ?? null)])) } }; };
      const out = surfReadings(isl, [row(0), ...pts.map((_, k) => row(k + 1))], '2026-12-29T19:20:00Z'), none = i % pts.length, gap = surfReadings(isl, [row(0), ...pts.map((_, k) => (k === none ? null : row(k + 1)))]);
      const app = (b, h) => +A.effShore({ ...live(at(0, h)), shores: Object.fromEntries(Object.entries(PTS[isl]).map(([r, p]) => [r, live(at(pts.indexOf(String(p)) + 1, h))])) }, b).toFixed(1);
      const reads = (b) => pts.indexOf(String(PTS[isl][b.swell_side || b.r])), hit = list.some((b) => !b.harbor && reads(b) === none); hits += hit;
      assert.deepEqual([out.time, out.whole, gap.whole], ['2026-12-29T09:15', true, !hit]); assert.equal(Object.keys(out.b).sort().join(), list.filter((b) => !b.harbor).map((b) => b.id).sort().join(), `${isl}: the server knows other beaches than the app`); harbors += list.filter((b) => b.harbor).length;
      for (const b of list.filter((b) => !b.harbor)) {
        const k = reads(b), [now, most, off, per, front] = out.b[b.id], top = Math.max(...hours.map((h) => app(b, h))); same++;
        assert.ok(Math.abs(now - app(b, 9)) < 0.11 && Math.abs(most - top) < 0.11, `server ${b.id}: ${now} now and ${most} at its highest, the app ${app(b, 9)} and ${top}`);
        assert.deepEqual([off, per], [+at(k + 1, 9).wave_height.toFixed(1), at(k + 1, 9).wave_period], `server ${b.id}: the open sea off its side`);
        assert.equal(out.b[b.id].length, b.reef ? 5 : 4, `server ${b.id}: the sea outside a reef`); if (b.reef) { const open = app({ ...b, reef: false, reef_barrier: false }, 9); reefs += front > now; assert.ok(Math.abs(front - open) < 0.11, `server ${b.id}: ${front} outside the reef, the app without it ${open}`); }
        assert.deepEqual(gap.b[b.id], k === none ? out.b[b.id].map(() => null) : out.b[b.id], `server ${b.id}: a side that did not answer`);
      }
    }
    assert.equal(harbors, 12, 'one harbor on twelve seas'); assert.ok(reefs > 300, `a reef that takes something: ${reefs} times`); assert.ok(hits > 40, `a side without an answer: ${hits} of 48 times a beach reads it`);
  }
  const d = read('dashboard.html'), fn = (name) => grab(d, new RegExp(`\\n  function ${name}\\((?:[^\\n]*\\}(?=\\n)|[\\s\\S]*?\\n  \\})`));
  const c = vm.createContext({ pad: (v) => String(v).padStart(2, '0'), WIND_ADD: 4, seaH: null });
  vm.runInContext([/ {2}var SURF_FACTOR[^\n]*/, / {2}var REEF = [^\n]*/, / {2}var BEND = [^\n]*/].map((re) => grab(d, re)).join('\n')
    + ['num', 'cosOn', 'u01', 'swellFloor', 'proj', 'hCal', 'reefFactor', 'eff', 'effShore', 'seaOf', 'shoresAt', 'hoursOn', 'hourR'].map(fn).join('\n'), c);
  for (const k of Object.keys(c.BEND)) assert.equal(c.BEND[k], vm.runInContext('BEND', A)[k], `dashboard ${k}`);
  const EXP = vm.runInNewContext(`(${/^ {2}var EXP = (\{.*\});$/m.exec(d)[1]})`), of = (m) => c.seaOf((k) => m[k]);
  assert.deepEqual(Object.keys(EXP).filter((id) => EXP[id].bend).sort(), ['kekaha', 'polihale']);
  for (const [id, b] of Object.entries(EXP)) for (const { px, D } of feeds.kauai) {
    const R = { ...of(px.s.current), shores: Object.fromEntries(Object.entries(px.sm).map(([r, m]) => [r, of(m)])) }, x = c.effShore(R, b), y = A.effShore(D, beaches.kauai.find((q) => q.id === id)); same++;
    assert.ok(Math.abs(x - y) < 0.06, `dashboard ${id}: ${x}, the app ${y}`);
  }
  // A boat goes by the open sea of the sides it sails, the same number on both: _tourSea in the app, tourSea on the Dashboard.
  {
    vm.runInContext('let FORECAST = null; const B = [], day = f => { FORECAST = [f]; };' + grab(app, /\nfunction _tourSea\([\s\S]*?\n\}/), A); vm.runInContext(`var window = {}, EXP = {}, TOUR_AT = ${/^ {2}var TOUR_AT = (\{.*\});$/m.exec(d)[1]};` + fn('tourSea'), c);
    const boats = Object.entries(c.TOUR_AT).filter(([, t]) => t.sea && t.sea.length); assert.ok(boats.length === 2 && boats.some(([, t]) => t.sea.some((s) => !s[3])), 'a boat along a coast that faces one way, and one out on open water');
    for (const [gid, t] of boats) for (const { px, D } of feeds.kauai) {
      const R = { ...of(px.s.current), shores: Object.fromEntries(Object.entries(px.sm).map(([r, m]) => [r, of(m)])) }, x = c.tourSea({ gid }, R); A.f = { swell_dir: D.swell_dir, period: D.period, shores: D.shores }; A.t = t;
      const y = vm.runInContext('day(f), _tourSea(t, { es: 1, day_idx: 0 })', A); same++; assert.ok(Math.abs(x - y) < 0.06, `dashboard, boat ${gid}: ${x}, the app ${y}`);
    }
  }
  // Its day bands read each hour by the same rule: the wave period comes along, and the sea off the beach's own shore for that hour. A shore
  // without hours counts as it reads now.
  {
    const T = Array.from({ length: 24 }, (_, h) => `2026-12-25T${String(h).padStart(2, '0')}:00`), k = (v) => fill(24, v);
    const wx1 = { w: { hourly: { time: T, temperature_2m: k(75) } }, s: { hourly: { time: T, wave_height: k(10), wave_direction: k(340), wave_period: k(14) } } };
    const x = c.hoursOn(wx1, '2026-12-25')[8], b = { f: 225, bend: 1, sh: 'West Side' }, near = (v, w, m) => assert.ok(Math.abs(v - w) < 1e-9, `${m}: ${v} is not ${w}`);
    near(c.effShore(c.hourR({}, x), b), 11.2 * 0.6, 'hourly reads the bend'); near(c.effShore(c.hourR({}, x), { f: 225 }), 11.2 * 0.3, 'and only where it applies');
    const R = { now: { date: '2026-12-25' }, shores: { 'West Side': of({ wave_height: 20, wave_direction: 225, wave_period: 9 }) } };
    near(c.effShore(c.hourR(R, x), b), 22.4, 'no hours: the shore counts as it reads now');
    c.seaH = { 'West Side': { time: T, wave_height: T.map((_, h) => h), wave_direction: k(225), wave_period: k(9) } };
    near(c.effShore(c.hourR(R, x), b), 8 * 1.12, 'the hour of its own shore'); near(c.effShore(c.hourR({ ...R, now: { date: '2026-12-26' } }, x), b), 22.4, 'yesterday’s hours do not count');
  }
  for (const f of ['steward.html', 'p/demo.html']) for (const kind of ['WAVE HEIGHT', 'BEACH SCORE']) {
    const held = read(f).split(`/* ${kind} COPY start */\n`)[1]?.split(`/* ${kind} COPY end */`)[0] ?? '';
    const own = held.split('\n').filter((l) => l && !app.includes(l)); same++;
    assert.ok(held.length > 2000 && own.every((l) => l.startsWith('const FEED_CAL={')), `${f}: the ${kind.toLowerCase()} differs from index.html. Run python3 scripts/sync_nws_copies.py`);
  }
  console.log(`the same waves everywhere: ok, ${same} readings compared`);
}
console.log('plan-shore: all checks passed');
