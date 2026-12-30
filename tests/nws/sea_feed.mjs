/* The surf behind the widget cards: node tests/nws/sea_feed.mjs
 * 1. A wave call that misses once is asked again, and the answer carries the reading.
 * 2. An answer with no sea reading is never kept for long.
 * 3. Every place a card can show has what the surf math needs, and prints a number, on both cards. The harbor has none: its breakwaters stand between it
 *    and the open sea.
 * 4. The surf at every beach (/api/wx?k=surf) is one request for the island's own point and one off each side, now and by the hour of today in
 *    Hawaiʻi, in feet, and it is asked again when it misses. A whole answer is kept half an hour, one with a gap five minutes, none one minute.
 */
import fs from 'node:fs';
import vm from 'node:vm';
const ROOT = new URL('../../', import.meta.url), read = (f) => fs.readFileSync(new URL(f, ROOT), 'utf8');
const { default: wx } = await import(new URL('netlify/functions/wx.mjs', ROOT));
let checks = 0; const fails = [], ok = (c, m) => { checks++; if (!c) fails.push(m); };
const cur = { time: '2026-12-24T19:30', wave_height: 4.5, wave_direction: 63, wave_period: 9, swell_wave_height: 3.1, swell_wave_period: 6.5, swell_wave_direction: 82, wind_wave_height: 1.4, wind_wave_direction: 49 };
// plan(call number, 1 for the first) for the wave model: 'ok' | 'fail' | 'null' | 'hang'
async function ask(isl, plan) {
  const seen = {};
  globalThis.fetch = async (u, o = {}) => {
    const send = (b) => new Response(JSON.stringify(b));
    if (u.includes('marine-api')) {
      const n = (/latitude=([^&]*)/.exec(u)[1]).split(',').length, what = plan(seen[u] = (seen[u] || 0) + 1);
      if (what === 'fail') return new Response('busy', { status: 429 });
      if (what === 'hang') return new Promise((_, no) => o.signal.addEventListener('abort', () => no(new Error('aborted'))));
      const one = { current: what === 'null' ? { ...cur, wave_height: null } : cur };
      return send(n > 1 ? Array(n).fill(one) : one);
    }
    if (u.includes('api.open-meteo')) return send({ current: { wind_speed_10m: 8 } });
    return new Response('', { status: 500 });
  };
  const t = Date.now(), r = await wx(new Request('https://x.test/api/wx?k=live&island=' + isl));
  return { j: await r.json(), ms: Date.now() - t, edge: r.headers.get('netlify-cdn-cache-control'), calls: Math.max(...Object.values(seen)) };
}
const long = /s-maxage=600/, brief = /s-maxage=60$/;
let good;
for (const isl of ['kauai', 'maui', 'oahu', 'hawaii']) {
  let a = await ask(isl, () => 'ok'); good = { ...good, [isl]: a.j };
  ok(a.j.s.current.wave_height === 4.5 && a.j.sm && long.test(a.edge) && a.calls === 1, isl + ': a good answer is one call, kept 10 minutes');
  for (const miss of ['fail', 'null']) { a = await ask(isl, (n) => (n === 1 ? miss : 'ok')); ok(a.j.s.current.wave_height === 4.5 && a.j.sm && long.test(a.edge) && a.calls === 2, isl + ': asked again after ' + miss); }
  a = await ask(isl, () => 'fail'); ok(a.j.s === null && a.j.sm === null && brief.test(a.edge) && a.calls === 2, isl + ': no reading at all is kept one minute, two calls at most');
}
let h = await ask('kauai', (n) => (n === 1 ? 'hang' : 'ok')); ok(h.j.s.current.wave_height === 4.5 && h.ms < 4500, 'a stalled call is passed by the second, took ' + h.ms);
h = await ask('kauai', () => 'hang'); ok(h.j.s === null && brief.test(h.edge) && h.ms < 7500, 'both stalled ends inside the 8 s window, took ' + h.ms);
for (const f of ['badge', 'multi']) {
  const src = read(`embed/${f}.js`), DATA = JSON.parse(/var DATA=(\{.*\});/.exec(src)[1]);
  const ctx = {}; vm.runInNewContext(src.slice(src.indexOf('  var SC={'), src.indexOf('  // NWS SURF MATCH')) + ';this.surfFor=surfFor;', ctx);
  for (const isl in DATA) for (const id in DATA[isl]) { const r = DATA[isl][id], v = ctx.surfFor(good[isl], { fc: r[5], rf: !!r[6], r: r[7] }); ok(id === 'kahului_harbor' ? r[5] === null && v === null : Number.isFinite(v) && v > 0, `${f}: ${isl}/${id}: surf ${v}, facing ${r[5]}`); }
}
const { default: SPOTS } = await import(new URL('netlify/functions/data/beach_surf.mjs', ROOT)), OWN = '203.0.113.9';
async function surf(plan, q) {
  const urls = [], sent = []; globalThis.fetch = async (u, o = {}) => {
    urls.push(new URL(u)); sent.push(u + JSON.stringify(o.headers || {})); const what = plan(urls.length), n = urls.at(-1).searchParams.get('latitude').split(',').length; if (what === 'fail') return new Response('busy', { status: 429 });
    const day = (m) => ({ time: Array.from({ length: 24 }, (_, h) => `2026-12-24T${String(h).padStart(2, '0')}:00`), ...Object.fromEntries(Object.keys(m).filter((k) => k !== 'time').map((k) => [k, Array(24).fill(m[k])])) });
    return new Response(JSON.stringify(Array.from({ length: n }, (_, i) => { const m = what === 'gap' && i === 1 ? { ...cur, wave_height: null } : cur; return { current: m, hourly: day(m) }; })));
  };
  const r = await wx(new Request('https://x.test/api/wx' + q, { headers: { 'x-forwarded-for': OWN, 'x-nf-client-connection-ip': OWN } }));
  return { r, j: await r.json(), urls, sent: sent.join(), edge: r.headers.get('netlify-cdn-cache-control'), phone: r.headers.get('cache-control') };
}
for (const isl in SPOTS) {
  const q = '?k=surf&island=' + isl, ids = Object.keys(SPOTS[isl]), full = (x) => Object.keys(x.j.b).join() === ids.join() && ids.every((id) => x.j.b[id].length === (SPOTS[isl][id].rf ? 5 : 4) && x.j.b[id].every((v) => Number.isFinite(v) && v > 0));
  let a = await surf(() => 'ok', q); const u = a.urls[0], p = Object.fromEntries(u.searchParams), sides = new Set(ids.map((id) => SPOTS[isl][id].r)).size;
  ok(a.r.status === 200 && a.urls.length === 1 && full(a) && a.j.time === cur.time && Date.now() - Date.parse(a.j.at) < 5000 && a.edge === 'public, durable, s-maxage=1800, stale-while-revalidate=1800' && a.phone === 'public, max-age=120', `${isl}: a whole answer is one request, kept half an hour`);
  ok(u.host + u.pathname === 'marine-api.open-meteo.com/v1/marine' && p.timezone === 'Pacific/Honolulu' && p.length_unit === 'imperial' && p.forecast_days === '1' && p.latitude.split(',').length === p.longitude.split(',').length && p.latitude.split(',').length > sides, `${isl}: in feet, today in Hawaiʻi, the island's point and its sides: ${u.search}`);
  for (const k of Object.keys(cur)) if (k !== 'time') ok(p.current.split(',').includes(k) && (p.hourly.split(',').includes(k)), `${isl}: ${k} is not asked for, now and by the hour`);
  ok(!a.sent.includes(OWN), `${isl}: the visitor's address goes out`);
  a = await surf((n) => (n === 1 ? 'fail' : 'ok'), q); ok(a.urls.length === 2 && full(a), `${isl}: a missed request is sent again`);
  a = await surf(() => 'fail', q); ok(a.urls.length === 2 && a.r.status === 200 && a.j.b === null && a.edge === 'public, durable, s-maxage=60' && a.phone === 'no-store', `${isl}: no answer is no reading, kept a minute`);
  a = await surf(() => 'gap', q); const none = ids.filter((id) => a.j.b[id][0] === null); ok(none.length && none.length < ids.length && none.every((id) => a.j.b[id].every((v) => v === null)) && a.edge === 'public, durable, s-maxage=300' && a.phone === 'no-store', `${isl}: a side without waves leaves ${none.length} of ${ids.length} beaches without a reading, kept five minutes`);
}
for (const q of ['?k=surf', '?k=surf&island=', '?k=surf&island=lanai', '?k=surf&island=constructor', '?k=surf&island=__proto__', '?k=surf&island=maui&x=1', '?island=maui&k=surf', '?k=surf&island=maui,oahu']) { const a = await surf(() => 'ok', q); ok(a.r.status === 400 && !a.urls.length, `${q} is answered`); }
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS', checks, 'checks'); process.exit(fails.length ? 1 : 0);
