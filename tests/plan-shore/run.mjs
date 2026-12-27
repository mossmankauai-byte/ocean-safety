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
let shoreUp = true;
globalThis.fetch = async (url) => {
  const u = new URL(url), many = (u.searchParams.get('latitude') || '').split(',');
  if (u.host === 'api.open-meteo.com') return Response.json({ current: {}, daily: {} });
  if (u.host !== 'marine-api.open-meteo.com') return Response.json({});
  if (many.length === 1) return Response.json(marine(5, 70));
  if (!shoreUp) return new Response('down', { status: 500 });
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
// 3. The records, the partner cards and the Dashboard carry the same rule.
{
  const read = (f) => fs.readFileSync(new URL(f, ROOT), 'utf8');
  const sf = [...read('data/hawaii.js').matchAll(/"id": "(\w+)",(?:(?!"id":)[\s\S])*?"swell_facing": (\d+)/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepEqual(sf, ['richardson:10', 'carlsmith:10', 'leleiwi:10', 'onekahakaha:10']);
  const BEND = vm.runInNewContext(`(${/const BEND=(\{.*\});/.exec(read('index.html'))[1]})`);
  assert.equal(/const BEND=.*/.exec(read('steward.html'))[0], /const BEND=.*/.exec(read('index.html'))[0], 'steward has the same numbers');
  const dash = vm.runInNewContext(`(${/var BEND = (\{.*\});/.exec(read('dashboard.html'))[1]})`);
  for (const k of Object.keys(dash)) assert.equal(dash[k], BEND[k], `dashboard ${k}`);
  assert.deepEqual([...read('dashboard.html').matchAll(/(\w+):\{f:\d+[^}]*bend:1/g)].map((m) => m[1]).sort(), ['kekaha', 'polihale']);
  // The hourly bands carry the wave period, so they read the same as the Dashboard's current reading.
  {
    const d = read('dashboard.html'), fn = (n) => grab(d, new RegExp(`\\n  function ${n}\\((?:[^\\n]*\\}(?=\\n)|[\\s\\S]*?\\n  \\})`));
    const c = vm.createContext({ pad: (v) => String(v).padStart(2, '0'), WIND_ADD: 4 });
    vm.runInContext([/ {2}var SURF_FACTOR[^\n]*/, / {2}var REEF = [^\n]*/, / {2}var BEND = [^\n]*/].map((re) => grab(d, re)).join('\n')
      + ['cosOn', 'u01', 'swellFloor', 'proj', 'hCal', 'reefFactor', 'eff', 'hoursOn', 'hourR'].map(fn).join('\n'), c);
    const T = Array.from({ length: 24 }, (_, h) => `2026-12-25T${String(h).padStart(2, '0')}:00`), k = (v) => fill(24, v);
    const wx1 = { w: { hourly: { time: T, temperature_2m: k(75) } }, s: { hourly: { time: T, wave_height: k(10), wave_direction: k(340), wave_period: k(14) } } };
    const x = c.hoursOn(wx1, '2026-12-25')[8], b = { f: 225, bend: 1 };
    assert.ok(Math.abs(c.eff(c.hourR({}, x), b) - 11.2 * 0.6) < 1e-9, 'hourly reads the bend');
    assert.ok(Math.abs(c.eff(c.hourR({}, x), { f: 225 }) - 11.2 * 0.3) < 1e-9, 'and only where it applies');
  }
  for (const f of ['embed/badge.js', 'embed/multi.js']) {
    const e = read(f), recs = [...e.matchAll(/"(\w+)":\[("[^\]]*?)\]/g)].map((m) => [m[1], JSON.parse(`[${m[2]}]`)]);
    assert.deepEqual(recs.filter((r) => r[1][9]).map((r) => r[0]).sort(), ['kekaha', 'maili', 'makaha', 'nanakuli', 'polihale', 'yokohama_bay'], f);
    assert.deepEqual(recs.filter((r) => r[1][10] === 10).map((r) => r[0]).sort(), ['carlsmith', 'leleiwi', 'onekahakaha', 'richardson'], f);
  }
}
console.log('plan-shore: all checks passed');
