/* The surf behind the widget cards: node tests/nws/sea_feed.mjs
 * 1. A wave call that misses once is asked again, and the answer carries the reading.
 * 2. An answer with no sea reading is never kept for long.
 * 3. Every place a card can show has what the surf math needs, and prints a number, on both cards.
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
  for (const isl in DATA) for (const id in DATA[isl]) { const r = DATA[isl][id], v = ctx.surfFor(good[isl], { fc: r[5], rf: !!r[6], r: r[7] }); ok(Number.isFinite(v) && v > 0, `${f}: ${isl}/${id} has no surf number (${v})`); }
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS', checks, 'checks'); process.exit(fails.length ? 1 : 0);
