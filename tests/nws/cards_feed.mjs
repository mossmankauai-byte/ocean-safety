/* The server side of the embed cards: /api/wx?k=cards. No network, no browser.
 *
 *   node tests/nws/cards_feed.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import wx from '../../netlify/functions/wx.mjs';
import POINTS from '../../netlify/functions/data/card_points.mjs';
const list = JSON.parse(fs.readFileSync(new URL('../../embed/beaches.json', import.meta.url), 'utf8'));
let checks = 0; const ok = (c, m) => { checks++; assert.ok(c, m); };
let asked = [], mode = {};
globalThis.fetch = async (u, o) => {
  asked.push([String(u), o]);
  const kind = String(u).startsWith('https://marine-api.open-meteo.com/') ? 'm' : 'w', how = mode[kind];
  if (how === 'once' && asked.filter(([x]) => x === String(u)).length === 1) throw new Error('missed');
  if (how === 'throw') throw new Error('down');
  if (how === '500') return new Response('{}', { status: 500 });
  const lats = new URL(u).searchParams.get('latitude').split(',');
  // Each reading names its own point, so a mix up between beaches cannot pass.
  let out = lats.map((la, i) => ({ current: kind === 'm' ? { wave_height: how === 'null' ? null : +la + i } : { wind_speed_10m: +la + i, uv_index: how === 'text' ? 'high' : i } }));
  if (how === 'one') out[out.length - 1].current = kind === 'm' ? { wave_height: null } : { wind_speed_10m: null, uv_index: 2 };
  // A point that has lost its waves, as one had on Dec 27 2026. Every other point still has them.
  if (typeof how === 'object' && how) out.forEach((p, i) => { if (how.at === lats[i] + ',' + new URL(u).searchParams.get('longitude').split(',')[i]) p.current = { wave_height: null }; });
  if (how === 'short') out = out.slice(1);
  return new Response(JSON.stringify(out), { status: 200 });
};
const call = async (isl, m = {}, headers = {}) => { asked = []; mode = m; const r = await wx(new Request('https://x.test/api/wx?k=cards&island=' + isl, { headers })); return { r, j: await r.json(), edge: r.headers.get('netlify-cdn-cache-control') }; };
for (const isl of Object.keys(list)) {
  const P = POINTS[isl], { r, j, edge } = await call(isl, {}, { 'x-forwarded-for': '203.0.113.9', 'x-nf-client-connection-ip': '203.0.113.9' });
  ok(r.status === 200 && /s-maxage=1800/.test(edge) && Date.now() - Date.parse(j.at) < 5000, isl + ' answer');
  ok(r.headers.get('access-control-allow-origin') === '*' && Object.keys(j).sort().join() === 'at,b', isl + ' shape');
  ok(asked.length === 2 && !JSON.stringify(asked).includes('203.0.113.9') && asked.every(([, o]) => !o.headers), isl + ': nothing about the visitor goes out');
  ok(Object.keys(j.b).length === list[isl].length + 1, isl + ' count');
  for (const id of ['_island', ...list[isl].map((b) => b.id)]) {
    const [wi, mi] = P.b[id];
    assert.deepEqual(j.b[id], [P.w[wi][0] + wi, wi, P.m[mi][0] + mi], isl + '/' + id); checks++;
  }
  for (const m of ['throw', '500', 'short']) {
    const a = await call(isl, { m }); ok(a.r.status === 200 && /s-maxage=300$/.test(a.edge) && Object.values(a.j.b).every((x) => x[2] === null && x[0] !== null), isl + ' waves ' + m);
    const b = await call(isl, { w: m }); ok(b.r.status === 200 && /s-maxage=300$/.test(b.edge) && Object.values(b.j.b).every((x) => x[0] === null && x[1] === null && x[2] !== null), isl + ' wind ' + m);
    const c = await call(isl, { w: m, m }); ok(c.r.status === 200 && /s-maxage=300$/.test(c.edge) && c.j.b === null, isl + ' both ' + m);
  }
  const o = await call(isl, { m: 'once' }); ok(asked.length === 3 && /s-maxage=1800/.test(o.edge) && Object.values(o.j.b).every((x) => x[2] !== null), isl + ': a missed wave call is asked again');
  const n = await call(isl, { m: 'null', w: 'text' }); ok(Object.values(n.j.b).every((x) => x[1] === null && x[2] === null), isl + ' missing stays null, never zero');
  // One missing reading is enough: the answer is kept five minutes, not up to an hour.
  for (const m of [{ m: 'null' }, { m: 'one' }, { w: 'one' }, { w: 'text' }]) { const e = await call(isl, m); ok(e.r.status === 200 && /s-maxage=300$/.test(e.edge) && Object.values(e.j.b).some((x) => x.includes(null)), isl + ' kept briefly ' + JSON.stringify(m)); }
}
// A beach takes its reading from a point close by, whatever the models say today, and never from the island's overview.
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * Math.cos(a[0] * Math.PI / 180));
for (const [isl, P] of Object.entries(POINTS)) for (const [id, [wi, mi, ...pin]] of Object.entries(P.b)) for (const [what, p, i] of [['wind', P.w[wi], 0], ['waves', P.m[mi], 1]]) {
  ok(km(pin, p) <= 4.01, `${isl}/${id}: ${what} from a point ${km(pin, p).toFixed(1)} km away. Run scripts/build_card_points.mjs`);
  ok(id === '_island' || String(p) !== String(P.b._island.slice(2)), `${isl}/${id}: ${what} from the island's overview point`);
}
// When a shared point has no waves, each of its other beaches is asked for at its own pin, and only those.
let healed = 0;
for (const [isl, P] of Object.entries(POINTS)) for (const [i, p] of P.m.entries()) {
  const all = Object.keys(P.b).filter((id) => P.b[id][1] === i), others = all.filter((id) => String(P.b[id].slice(2)) !== String(p));
  const { j, edge } = await call(isl, { m: { at: p.join() } });
  ok(asked.filter(([u]) => u.includes('marine')).length === (others.length ? 2 : 1), `${isl} ${p}: calls`);
  if (others.length) assert.equal(new URL(asked.at(-1)[0]).searchParams.get('latitude'), others.map((id) => P.b[id][2]).join(), `${isl} ${p}: only the beaches that need it`);
  others.forEach((id, n) => { ok(j.b[id][2] === P.b[id][2] + n, `${isl}/${id}: its own waves`); healed++; });
  ok(j.b[all.find((id) => !others.includes(id))][2] === null && /s-maxage=300$/.test(edge), `${isl} ${p}: the point itself stays without a number`);
  for (const id of Object.keys(P.b)) if (!all.includes(id)) ok(j.b[id][2] === P.m[P.b[id][1]][0] + P.b[id][1], `${isl}/${id}: untouched`);
}
ok(healed > 60, healed + ' beaches share a point');
for (const bad of ['', 'lanai', 'constructor', '__proto__', 'maui,oahu', 'maui&zz=1', 'maui&lat=1&lon=2', 'maui&island=oahu', 'maui&']) { const { r, edge } = await call(bad); ok(r.status === 400 && edge === 'no-store' && !asked.length, 'bad request ' + bad); }
console.log(`PASS: ${checks} checks`);
