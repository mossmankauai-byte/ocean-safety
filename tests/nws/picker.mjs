/* The line on the four island cards of the picker, the first thing a visitor to oceansafety.app reads. Opens index.html
 * in a real browser with every outside request faked and the clock pinned, on the same alerts as run.mjs.
 *
 *   node tests/nws/picker.mjs      About 20 seconds.
 *
 * 1. When any beach of an island is under a surf alert, its card names the strongest one and shows no surf number.
 * 2. With no alert there, the card shows the surf and the wind, and its dot is plain. No dot is ever green.
 * 3. When the alerts could not be read, or the copy is too old, no card shows a surf number. While our server hands on its last list
 *    with the error (last_alerts.mjs), the card of an island with an alert on it names that alert.
 * 4. The alert is there even when the surf and wind reading is not.
 * 5. The forecast zones the picker looks at are those of the island's beaches.
 * 6. A tsunami or a storm alert for an island stands on its card in place of the surf, on the seven made up days of big.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const cases = JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/cases.json'), 'utf8')), want = JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/expected.json'), 'utf8'));
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' }, SITE = 'https://picker.test';
const ISL = ['kauai', 'oahu', 'maui', 'hawaii'], fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); };
const br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

// alerts: the feed's list, or null when it is down. age: how old the server's copy is. reading: false when the sea reading is down.
// last: the feed is down, and the list stands in the server's error.
async function picker(now, alerts, { age = 0, reading = true, last = false } = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York' }), page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.clock.install({ time: new Date(now) });
  await page.route('**/*', (r) => {
    const u = new URL(r.request().url()), send = (o, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
    if (u.origin !== SITE) return r.abort();
    if (u.pathname === '/api/wx' && u.searchParams.get('k') === 'alerts') {
      const list = { at: new Date(Date.parse(now) - age).toISOString(), features: alerts };
      return alerts === null ? r.abort() : last ? send({ error: 'upstream', last: list }, 502) : send(list);
    }
    if (u.pathname === '/api/wx' && u.searchParams.get('k') === 'live' && reading) return send({ s: { current: { wave_height: 5.2 } }, w: { current: { wind_speed_10m: 11.4 } } });
    const f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TYPE[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await page.goto(SITE + '/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => window.openIslandGate());
  for (let i = 0; i < 40; i++) {
    await page.clock.runFor(250);
    if (await page.evaluate((all) => document.querySelectorAll('.ig-live.on').length === 4 || !all, reading || alerts !== null)) break;
  }
  const out = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.ig-live')].map((e) => { const d = e.querySelector('.ig-dot'); return [e.dataset.live, { text: e.textContent, dot: d ? getComputedStyle(d).backgroundColor.match(/\d+/g).map(Number) : null }]; })));
  ok(!errs.length, `page error ${errs[0]}`);
  await ctx.close(); return out;
}
const green = (c) => c && c[1] > c[0] + 40 && c[1] > c[2] + 40;
const strongest = (o) => { const v = Object.entries(o || {}).filter(([k]) => k[0] !== '_').map(([, x]) => x); return v.find((x) => /Warning/.test(x)) || v[0] || ''; };
const CALM = 'Surf 5 ft · Wind 11 mph', clear = cases.find((c) => c.name === 'all_clear');
const jobs = cases.map((c) => async () => {
  const got = await picker(c.now, c.features);
  for (const i of ISL) {
    const ev = strongest(want[c.name][i]), g = got[i];
    ok(g.text === (ev ? `${ev} · Wind 11 mph` : CALM), `${c.name}/${i}: "${g.text}", beaches say "${ev || 'no alert'}"`);
    ok(!green(g.dot) && (g.dot[0] > g.dot[2] + 60) === !!ev, `${c.name}/${i}: dot ${g.dot}`);
  }
});
// A storm watch gives the line to a surf alert in force: the hurricane day has a High Surf Warning on the east shores of two islands.
const big = JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/big.json'), 'utf8')), BIG = big.map((c) => c.big);
BIG[3] = { ...BIG[3], oahu: 'High Surf Warning', kauai: 'High Surf Warning' };
big.forEach((c, n) => jobs.push(async () => {
  const got = await picker(c.now, c.features);
  for (const i of ISL) ok(got[i].text === (BIG[n][i] ? `${BIG[n][i]} · Wind 11 mph` : CALM) && !green(got[i].dot) && (got[i].dot[0] > got[i].dot[2] + 60) === !!BIG[n][i], `${c.name}/${i}: "${got[i].text}", dot ${got[i].dot}`);
}));
jobs.push(async () => { const c = big[0], got = await picker(c.now, c.features, { reading: false }); for (const i of ISL) ok(got[i].text === 'Tsunami Warning', `no reading/${i}: ${got[i].text}`); });
jobs.push(async () => { const got = await picker(clear.now, null); for (const i of ISL) ok(got[i].text === 'Surf alerts not checked · Wind 11 mph' && !green(got[i].dot), `feed down/${i}: ${got[i].text}`); });
jobs.push(async () => { const got = await picker(clear.now, [], { age: 50 * 60e3 }); for (const i of ISL) ok(got[i].text === 'Surf alerts not checked · Wind 11 mph', `old copy/${i}: ${got[i].text}`); });
for (const name of ['dec16_warning', 'all_clear']) jobs.push(async () => {
  const c = cases.find((x) => x.name === name), got = await picker(c.now, c.features, { age: 130 * 60e3, last: true });
  for (const i of ISL) { const ev = strongest(want[name][i]); ok(got[i].text === `${ev || 'Surf alerts not checked'} · Wind 11 mph` && !green(got[i].dot), `last list, ${name}/${i}: "${got[i].text}", dot ${got[i].dot}`); }
});
jobs.push(async () => { const c = cases.find((x) => x.name === 'dec16_warning'), got = await picker(c.now, c.features, { reading: false }); ok(got.kauai.text === 'High Surf Warning', `no reading/kauai: ${got.kauai.text}`); });
const app = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), list = JSON.parse(fs.readFileSync(path.join(root, 'embed/beaches.json'), 'utf8'));
const zone = Object.fromEntries([.../const BEACH_NWS_ZONE=\{([^}]*)\}/.exec(app)[1].matchAll(/(\w+):'HIZ0(\d\d)'/g)].map((m) => [m[1], m[2]])), gate = /var GATE_ZONES = (\{[^}]*\});/.exec(app)[1];
for (const i of ISL) ok(gate.includes(`${i}:[${[...new Set(list[i].map((b) => zone[b.id]).filter(Boolean))].sort().map((z) => `'${z}'`).join()}]`), `${i}: GATE_ZONES is not the zones of its beaches`);
const q = jobs.slice(); await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) await q.shift()(); }));
await br.close();
fails.slice(0, 30).forEach((f) => console.log('  ' + f));
console.log(fails.length ? `FAIL: ${fails.length} of ${checks}` : `PASS: ${checks} checks`);
process.exit(fails.length ? 1 : 0);
