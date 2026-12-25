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
  const code = [/const FEED_CAL = \{[\s\S]*?\n\};/, /const EXPOSURE_FLOOR[^\n]*/, /function proj\([^\n]*/, /function hCal\([^\n]*/, /const REEF=[^\n]*/,
    ...['reefFactor', 'eff', 'effShore', 'shoreDay', '_nwsDay', 'nwsArea', 'getDayConditions', 'getShoreConditions'].map((f) => new RegExp(`\\nfunction ${f}\\([\\s\\S]*?\\n\\}`))].map((re) => grab(src, re)).join('\n');
  const B = [{ id: 'n1', r: 'North Shore', facing: 330 }, { id: 'n2', r: 'North Shore', facing: 0 }, { id: 's1', r: 'South Shore', facing: 180 },
    { id: 'k1', r: 'Kaʻū', facing: 120, warning_only: true }];
  const alerts = {};   // beach id: alert, standing in for the National Weather Service match
  const ctx = vm.createContext({ B, FORECAST: null, nwsFor: (b) => alerts[b.id] || null, SURF_UNAVAILABLE: 99, surfDataStale: () => false,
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
  } else {
    const c = ctx.getShoreConditions('Kaʻū', 0);
    assert.ok(c.surf_unknown && c.es === 99, 'today: an alert on only a hazard listing takes the number away');
    // Steward lists the Kauai shores on every island: one with no beaches keeps the island read, any day.
    for (const i of [0, 3]) assert.equal(es('West Side', i), 6.4);
    set(smd, { es: 99, surf_unknown: true });
    for (const i of [0, 3]) assert.equal(ctx.getShoreConditions('West Side', i).surf_unknown, true, 'and its alert');
  }
  console.log(`${page}: ok`);
}
console.log('plan-shore: all checks passed');
