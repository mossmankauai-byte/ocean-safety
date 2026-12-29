/* What /api/wx?k=alerts answers while the Weather Service's feed is down: node tests/nws/last_alerts.mjs   (5 seconds, no browser, no network)
 * 1. A good answer holds the list and nothing else.
 * 2. When the feed fails, whatever way, the answer stays an error and holds the newest list that was read, with its own time, for a day.
 * 3. A copy of the function that has just started holds the list of the daily job, and scripts/last_alerts.mjs writes that file.
 * What the app, the older copies and the partner cards make of such an answer is in run.mjs, picker.mjs and cards.mjs beside this file,
 * for the Dashboard in tests/dashboard/run.mjs.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
const ROOT = new URL('../../', import.meta.url), read = (f) => fs.readFileSync(new URL(f, ROOT), 'utf8');
const WX = new URL('netlify/functions/wx.mjs', ROOT).href, { default: wx, trimAlerts } = await import(WX);
const FILE = JSON.parse(read('netlify/functions/data/last_alerts.json')), DAY = 864e5;
let checks = 0; const fails = [], ok = (c, m) => { checks++; if (!c) fails.push(m); };
const cases = JSON.parse(read('tests/nws/cases.json')).concat(JSON.parse(read('tests/nws/big.json')), JSON.parse(read('tests/nws/flood.json')));

// The clock of the function, and the feed it reads: a list of alerts, or a way to fail.
const real = Date.now; let now = real();
globalThis.Date = class extends Date { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } };
let feed; globalThis.fetch = async (u, o = {}) => { if (!/^https:\/\/api\.weather\.gov\/alerts\//.test(u)) throw new Error('asked ' + u); return feed(o); };
const good = (features) => () => new Response(JSON.stringify({ type: 'FeatureCollection', features }), { headers: { 'content-type': 'application/geo+json' } });
const BAD = {
  'a server error': () => new Response('Bad Gateway', { status: 502 }),
  'no list': () => new Response('{"title":"Unexpected Problem"}'),
  'half an answer': () => new Response('{"features": [{"properties"'),
  'no connection': () => { throw new TypeError('fetch failed'); },
  'no answer at all': (o) => new Promise((_, no) => o.signal.addEventListener('abort', () => no(new Error('aborted')))),
};
async function ask(f, handler = wx) {
  feed = f; const t = real(), r = await handler(new Request('https://x.test/api/wx?k=alerts'));
  return { status: r.status, j: await r.json(), edge: r.headers.get('netlify-cdn-cache-control'), browser: r.headers.get('cache-control'), ms: real() - t };
}
// The app's own reader, which decides what a list says.
const RULE = vm.createContext({ Date }); vm.runInContext(read('scripts/nws_surf.inc.js') + ';this.nwsRead = nwsRead;', RULE);

for (const c of cases) {
  const a = await ask(good(c.features)), at = Date.parse(a.j.at);
  ok(a.status === 200 && Object.keys(a.j).join() === 'at,features' && /s-maxage=60/.test(a.edge) && a.browser === 'no-store', `${c.name}: a good answer is ${a.status} with ${Object.keys(a.j)}`);
  ok(JSON.stringify(a.j) === JSON.stringify(trimAlerts({ features: c.features }, a.j.at)), `${c.name}: the list is not the feed's`);
  now += 31 * 6e4;                                                        // half an hour on, the feed is down
  const b = await ask(BAD['a server error']);
  ok(b.status === 502 && b.j.error === 'upstream' && JSON.stringify(b.j.last) === JSON.stringify(a.j) && Date.parse(b.j.last.at) === at, `${c.name}: the error does not hold the list read before`);
  ok(b.edge === 'no-store' && b.browser === 'no-store', `${c.name}: the error may be kept: ${b.edge}`);
}
{
  const c = cases.find((x) => x.name === 'dec23_advisory'), a = (await ask(good(c.features))).j, t0 = now;
  for (const [k, f] of Object.entries(BAD)) {
    const b = await ask(f);
    ok(b.status === 502 && JSON.stringify(b.j.last) === JSON.stringify(a), `${k}: ${b.status}, ${Object.keys(b.j)}`);
    ok(b.ms < 5600, `${k}: the answer took ${b.ms} ms, and the app gives up after 6 seconds`);
  }
  now = t0 + DAY - 6e4; ok(!!(await ask(BAD['a server error'])).j.last, 'a list of just under a day is gone');
  now = t0 + DAY; const old = await ask(BAD['a server error']);
  ok(old.status === 502 && old.j.error === 'upstream' && !('last' in old.j), 'a list more than a day old is still handed on');
  const back = await ask(good([])); ok(back.status === 200 && !back.j.features.length && !('last' in back.j), 'the feed is back, and the answer is not a plain one');
  const quiet = await ask(BAD['no list']); ok(quiet.j.last && !quiet.j.last.features.length, 'after a list without alerts the error holds an older one');
}
// A copy that has just started, on the day of the file, a day later, and once it has read a list of its own.
{
  const { default: cold } = await import(WX + '?cold'), c = cases.find((x) => x.name === 'dec16_warning'), read0 = Date.parse(FILE.at);
  ok(read0 > Date.parse('2026-12-28') && read0 <= real(), `the file was read at ${FILE.at}`);
  const list = RULE.nwsRead(FILE); ok(!!list && list.length === FILE.features.length, 'the file holds what the app does not read');
  now = read0 + 9 * 36e5; const a = await ask(BAD['a server error'], cold); ok(a.status === 502 && JSON.stringify(a.j.last) === JSON.stringify(FILE), 'a copy that has just started does not hold the list of the daily job');
  now = read0 + DAY; ok(!('last' in (await ask(BAD['a server error'], cold)).j), 'the list of the daily job is handed on after a day');
  const own = (await ask(good(c.features), cold)).j, b = await ask(BAD['a server error'], cold); ok(JSON.stringify(b.j.last) === JSON.stringify(own), 'the list just read does not take the place of the file');
}
// The writer. It gets the feed as it is, and never writes a list it could not read.
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'last-alerts-')), out = path.join(dir, 'l.json');
  const run = (input) => spawnSync(process.execPath, [new URL('scripts/last_alerts.mjs', ROOT).pathname, out], { input, encoding: 'utf8' });
  for (const c of cases.slice(0, 3)) {
    const r = run(JSON.stringify({ at: c.now, features: c.features })), l = JSON.parse(fs.readFileSync(out, 'utf8'));
    ok(r.status === 0 && JSON.stringify(l) === JSON.stringify(trimAlerts({ features: c.features }, new Date(c.now).toISOString())), `${c.name}: the file is not the list that was read`);
  }
  const was = fs.readFileSync(out, 'utf8');
  for (const [k, input] of Object.entries({ 'no time': '{"features":[]}', 'no list': '{"at":"2026-12-28T20:00:00Z"}', 'a wrong list': '{"at":"2026-12-28T20:00:00Z","features":[{"x":1}]}', 'half a list': '{"at":"2026-12' })) {
    const r = run(input); ok(r.status === 1 && fs.readFileSync(out, 'utf8') === was, `${k}: exit ${r.status}, or the file changed`);
  }
  fs.rmSync(dir, { recursive: true });
}
// The daily job puts the file into its commit, but makes no commit for it alone: it changes with every reading.
ok(/^ +git diff --staged --quiet \|\| git add .*netlify\/functions\/data\/last_alerts\.json/m.test(read('.github/workflows/daily-freshness.yml')), 'the daily job does not commit the file');
fails.forEach((f) => console.log('  ' + f));
console.log(fails.length ? `FAIL: ${fails.length} of ${checks}` : `PASS: ${checks} checks`);
process.exit(fails.length ? 1 : 0);
