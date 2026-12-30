/* Text your group check for the beach pages. Opens the real pages in a browser with every request
 * answered here and the clock pinned, on the same past alerts as tests/nws, and taps the button.
 *
 *   node tests/share/pages.mjs [--list]      --list prints the message of every beach
 *
 * 1. Every beach page carries the bar, with a line that is still on that page (build_convert.py --check).
 * 2. What each of the 154 beaches sends on a day with no alert, and under a warning: the alert the app
 *    names for that beach, its end, and stay out, with the beach's own line left out.
 * 3. An alert that starts later, one that arrives while the page is open, and a check that failed or is
 *    still waiting, on a page written with an alert and on one without. A tsunami or a storm alert on the
 *    days of tests/nws/big.json: the message says what to do and ends there. The same under a flood warning or advisory
 *    (tests/nws/flood.json). Under a flood watch, or before a flood alert starts, the beach keeps its own line.
 * 4. The counts: one share_tap for a tap, share_sent only when the menu was finished, one share_landing for
 *    a visit on a shared link, and the same mark on the rest of that visit (ph.js).
 * 5. With no share menu, the button copies the whole message.
 * 6. On small phones both buttons are on the first screen, on one line, and cover nothing at the end.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { quiet } from '../nws/site.mjs';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const by = Object.fromEntries(JSON.parse(read('tests/nws/cases.json')).map((c) => [c.name, c])), want = JSON.parse(read('tests/nws/expected.json'));
const TREES = { kauai: 'today', maui: 'maui/today', oahu: 'oahu/today', hawaii: 'big-island/today' };
const NAMES = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; };

try { execFileSync('python3', ['-B', 'scripts/build_convert.py', '--check'], { cwd: root, encoding: 'utf8' }); ok(true); }
catch (e) { ok(false, `scripts/build_convert.py --check: ${(e.stdout || '') + (e.stderr || '')}`); }

const all = Object.entries(TREES).flatMap(([isl, t]) => fs.readdirSync(path.join(root, t)).filter((f) => f.endsWith('.html')).map((f) => ({ isl, t, id: f.slice(0, -5), html: quiet(read(`${t}/${f}`)) })));
const beaches = all.filter((p) => p.html.includes('id="cond-body"')), hubs = all.filter((p) => p.id === 'index');
for (const p of [...beaches, ...hubs]) {
  const b = /<button[^>]*class="cv-share"[^>]*data-place="([^"]*)" data-say="([^"]*)"/.exec(p.html);
  if (!ok(b, `${p.t}/${p.id}: no Text your group button`)) continue;
  p.place = unesc(b[1]); p.say = unesc(b[2]); p.url = p.id === 'index' ? `/${p.t}/` : `/${p.t}/${p.id}`;
}
ok(beaches.length === 154 && hubs.length === 4, `${beaches.length} beach pages and ${hubs.length} lists, expected 154 and 4`);

const br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const answer = (c, features = c.features) => ({ status: 200, body: JSON.stringify({ at: new Date(c.now).toISOString(), features }) });
const HOST = 'https://oceansafety.app', JSONS = { contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } };
// feed: the answer of our alert server, null when it does not answer, 'wait' when it is still thinking.
// menu: 'done' and 'closed' stand in for the phone's share menu, 'none' for a browser that has none.
async function tab(now, feed, { menu = 'done', count = false, ...size } = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'], ...size }), page = await ctx.newPage(), s = { feed, html: null }; page.errs = [];
  await page.clock.setFixedTime(new Date(now));
  page.on('pageerror', (e) => page.errs.push(e.message));
  await page.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'us-assets.i.posthog.com') return r.fulfill({ contentType: 'text/javascript', body: '' });
    if (u.hostname === 'api.open-meteo.com') return r.fulfill({ ...JSONS, body: JSON.stringify({ current: { temperature_2m: 79, precipitation: 0, wind_speed_10m: 6, uv_index: 3 } }) });
    if (u.origin !== HOST) return r.abort();
    if (u.pathname === '/api/wx' && u.searchParams.get('k') === 'surf') return r.fulfill({ ...JSONS, body: JSON.stringify({ time: new Date(new Date(now) - 36e6).toISOString().slice(0, 16), b: Object.fromEntries(beaches.map((x) => [x.id, [0.8, 0.9, 2.4, 8]])) }) });
    if (u.pathname === '/api/wx') { if (s.feed === 'wait') return; return s.feed ? r.fulfill({ ...JSONS, ...s.feed }) : r.abort(); }
    // The State's list was read and is empty. The message under an advisory is in tests/water/pages.mjs.
    if (u.pathname === '/api/water') return r.fulfill({ ...JSONS, body: JSON.stringify({ at: new Date(now).toISOString(), island: u.searchParams.get('island'), adv: [] }) });
    const p = all.find((x) => x.url === u.pathname);
    if (p) return r.fulfill({ contentType: 'text/html; charset=utf-8', body: s.html || p.html });
    const f = path.join(root, u.pathname);
    return /^\/(convert|ph)\.js$|^\/assets\/brand\.css$/.test(u.pathname) && fs.existsSync(f) ? r.fulfill({ contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: fs.readFileSync(f, 'utf8') }) : r.abort();
  });
  await page.addInitScript(([menu, count]) => {
    window.sent = []; window.events = [];
    if (!count) window.posthog = { __loaded: true, capture: (e, p) => window.events.push([e, p]) };
    const share = menu === 'none' ? undefined : (d) => { window.sent.push(d); return menu === 'closed' ? Promise.reject(new DOMException('closed', 'AbortError')) : Promise.resolve(); };
    Object.defineProperty(Navigator.prototype, 'share', { value: share, configurable: true });
  }, [menu, count]);
  return { page, s, close: () => ctx.close() };
}
async function open(t, p, qs = '') {
  await t.page.goto(HOST + p.url + qs, { waitUntil: 'load' });
  if (p.id !== 'index' && t.s.feed !== 'wait') await t.page.waitForFunction(() => !/Checking for surf/.test(document.querySelector('#nws-today').textContent), null, { timeout: 15000, polling: 20 });
}
async function tap(t) {
  await t.page.evaluate(() => { window.sent = []; window.events = []; });
  await t.page.click('.cv-share');
  return t.page.evaluate(async () => { await new Promise((r) => setTimeout(r, 0)); return { ...(window.sent[0] || {}), events: window.events, n: window.sent.length }; });
}
async function pool(jobs, n = 6) { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); }
// Each tab works through its share of the pages.
async function each(list, now, feed, opt, fn) {
  const n = Math.min(6, list.length);
  await pool(Array.from({ length: n }, (_, k) => async () => {
    const t = await tab(now, feed, opt);
    for (let i = k; i < list.length; i += n) { await open(t, list[i]); fn(list[i], await tap(t)); }
    ok(!t.page.errs.length, `page error: ${t.page.errs[0]}`); await t.close();
  }), n);
}

const TAIL = 'Conditions change, so open the live reading before you go: ', OUT = 'Stay out of the water, even if it looks calm.';
const words = (p, m) => m.slice(p.place.length + 2, m.indexOf(TAIL)).trim();       // between the place and the last line
function common(p, m, x) {
  ok(m.startsWith(p.place + '. ') && p.place.endsWith(', ' + NAMES[p.isl]), `${x}: does not open with the place: ${m}`);
  ok(m.endsWith(`${TAIL}${HOST}${p.url}?via=msg`), `${x}: last line or link: ${m}`);
  ok(!/\bsafe\b|undefined|\bnull\b|\bNaN\b|\[object|[<>\u2012-\u2015]|\.\.|\s\s|\d ?(ft|mph)\b/i.test(m), `${x}: ${m}`);
  ok(m.length <= 420, `${x}: ${m.length} characters`);
}
const sizes = [];
await each(beaches, by.all_clear.now, answer(by.all_clear), {}, (p, r) => {
  const x = `no alert ${p.t}/${p.id}`; common(p, r.text, x); sizes.push(r.text.length);
  ok(words(p, r.text) === p.say, `${x}: says "${words(p, r.text)}", the button carries "${p.say}"`);
  ok(!/National Weather Service|alert|could not be checked|Earlier reading/i.test(r.text), `${x}: speaks of alerts on a clear day: ${r.text}`);
  ok(r.n === 1 && r.title === p.place && r.url === undefined, `${x}: menu opened ${r.n} times, title ${r.title}, url ${r.url}`);
  if (process.argv.includes('--list')) console.log(r.text);
});
let covered = 0;
await each(beaches, by.dec16_warning.now, answer(by.dec16_warning), {}, (p, r) => {
  const x = `warning ${p.t}/${p.id}`, ev = want.dec16_warning[p.isl][p.id] || ''; common(p, r.text, x);
  if (!ev) return ok(words(p, r.text) === p.say, `${x}: no alert here in the app, but sends ${r.text}`);
  covered++;
  ok(new RegExp(`^A National Weather Service ${ev} is in effect until \\w{3} \\w{3} \\d+, [\\d:]+ [AP]M\\. ${OUT.replace('.', '\\.')}$`).test(words(p, r.text)), `${x}: ${ev} in the app, but sends ${r.text}`);
});
ok(covered > 10 && covered < beaches.length, `the warning covers ${covered} beaches, so one side of it is not tested`);
const some = beaches.filter((p, i) => i % 8 === 0 || p.id === 'hanalei');
const later = JSON.parse(JSON.stringify(by.dec16_warning)); later.features.forEach((f) => { f.properties.onset = new Date(Date.parse(later.now) + 3 * 36e5).toISOString(); });
await each(some, later.now, answer(later), {}, (p, r) => {
  const x = `starts later ${p.t}/${p.id}`, ev = want.dec16_warning[p.isl][p.id]; common(p, r.text, x);
  ok(ev ? new RegExp(`^A National Weather Service ${ev} starts \\w{3} \\w{3} \\d+, [\\d:]+ [AP]M\\. `).test(words(p, r.text)) && words(p, r.text).endsWith(p.say) : words(p, r.text) === p.say, `${x}: ${r.text}`);
});

// A tsunami or a storm alert covers every beach of an island. The message names it, says what to do in the words of the app and
// sends nobody to look at a reading before they go. Beside a storm watch the high surf keeps its own words.
const { NWS_WORDS } = await import('../../netlify/functions/data/nws_surf.mjs');
let bigs = 0;
for (const c of JSON.parse(read('tests/nws/big.json'))) await each(some, c.now, answer(c), {}, (p, r) => {
  const x = `${c.name}, ${p.t}/${p.id}`, ev = c.big[p.isl], w = NWS_WORDS[ev], surf = /High Surf \w+ is in effect/.test(r.text), named = r.text.match(/Tsunami|Hurricane|Tropical Storm/g) || [];
  if (!ev) return ok(!named.length && r.text.includes(TAIL), `${x}: nothing there, but sends ${r.text}`);
  bigs++;
  ok(r.text.startsWith(`${p.place}. `) && r.text.includes(`A National Weather Service ${ev} is in effect`), `${x}: ${ev} is not named: ${r.text}`);
  if (/Watch$/.test(ev) && !/^Tsunami/.test(ev) && surf) return ok(words(p, r.text).endsWith(OUT), `${x}: high surf beside a storm watch: ${r.text}`);
  ok(!surf && r.text.endsWith(` ${w.call}. ${w.act} Open the live page: ${HOST}${p.url}?via=msg`), `${x}: ${r.text}`);
  ok(!r.text.includes(p.say) && !/before you go/.test(r.text) && r.text.length <= 420, `${x}: ${r.text.length} characters: ${r.text}`);
});
ok(bigs > 60, `a tsunami or a storm alert on ${bigs} messages, so those checks prove little`);

// Flood alerts go by the area on the map. Which one speaks of a beach is the rule's own answer (scripts/nws_flood.inc.js).
const rule = (now) => new Function('Date', `${read('scripts/nws_surf.inc.js')}${read('scripts/nws_flood.inc.js')}; return { NWS_FLOOD, nwsFloods, nwsFlood };`)(Object.assign(class extends Date {}, { now: () => now }));
const recs = JSON.parse(read('netlify/functions/data/beaches.json')).beaches, floods = { 'a warning or an advisory': 0, 'a watch': 0, 'one to come': 0, 'high surf too': 0 };
const byStream = beaches.filter((p, i) => i % 8 === 0 || recs.find((b) => b.island === p.isl && b.id === p.id).stream_mouth);
for (const c of JSON.parse(read('tests/nws/flood.json'))) {
  const t = Date.parse(c.now), F = rule(t), l = F.nwsFloods({ features: c.features });
  await each(byStream, c.now, answer(c), {}, (p, r) => {
    const b = recs.find((q) => q.island === p.isl && q.id === p.id), P = { isl: p.isl, lat: b.lat, lon: b.lon, km: 3, wet: b.stream_mouth }, on = F.nwsFlood(l, P, t), a = on || F.nwsFlood(l, P, t, t + 864e5), w = a && F.NWS_FLOOD[a.ev];
    const x = `${c.name}, ${p.t}/${p.id}: ${r.text}`, surf = /High Surf \w+ is in effect/.test(r.text), storm = (c.big || {})[p.isl], sent = r.text.match(/A National Weather Service (?:Flash )?Flood [^.]+\./g) || [];
    ok(sent.length === (a ? 1 : 0) && (!a || sent[0].includes(`${a.ev} ${on ? 'is in effect' : 'starts '}`)), `the flood alert: ${x}`);
    ok(!/undefined|\bnull\b|[<>\u2012-\u2015]|\.\.|\s\s/.test(r.text) && r.text.length <= 520, `${r.text.length} characters: ${x}`);
    if (storm && (!/Watch$/.test(storm) || !on)) return ok(!r.text.includes(p.say), `the beach's own line beside a ${storm}: ${x}`);
    if (on && w.rank > 0) {
      floods['a warning or an advisory']++; if (surf) floods['high surf too']++;
      return ok(r.text.endsWith(`. ${P.wet || surf ? `${OUT} ` : ''}${w.call}. ${w.act} Open the live page: ${HOST}${p.url}?via=msg`) && !r.text.includes(p.say), `what to do: ${x}`);
    }
    if (a) floods[on ? 'a watch' : 'one to come']++;
    ok(r.text.endsWith(`${surf ? OUT : p.say} ${TAIL}${HOST}${p.url}?via=msg`), `the beach's own line: ${x}`);
  });
}
for (const [k, n] of Object.entries(floods)) ok(n > (k === 'high surf too' ? 0 : 3), `${k}: on ${n} messages only`);

// The check failed or has not come back: the page falls back on what it was written with.
const hana = beaches.find((p) => p.id === 'hanalei'), UN = 'Surf advisories could not be checked just now.';
// On a day when the daily job could not read the alerts either, the box has no line about them.
const TOP = /(<strong>Today at a glance<\/strong>) \([^)]*\)([^]*?<\/p>)/, LINE = /(<p[^>]*>)(?:No )?NWS (?:surf )?alert[^(]*\(/;
const glance = (h, line) => (LINE.test(h) ? h.replace(LINE, `$1${line} (`) : h.replace(TOP, `$&<p>${line} (official).</p>`)).replace(TOP, '$1 (Wed, Dec 16, read 9:45 AM HST)$2');
const WROTE = { alert: 'NWS surf alert: High Surf Warning in effect until 6:00 AM HST Thursday, December 17', none: 'No NWS surf alert in effect for this beach at that time', big: 'NWS alert: Tsunami Warning in effect' };
const EARLIER = 'Earlier reading (Wed, Dec 16, 9:45 AM HST): High Surf Warning in effect until 6:00 AM HST Thursday, December 17. ' + OUT;
for (const [state, wrote, say] of [[null, 'alert', `${UN} ${EARLIER}`], ['wait', 'alert', EARLIER], [null, 'none', `${UN} ${hana.say}`], ['wait', 'none', hana.say],
  [null, 'big', `${UN} Earlier reading (Wed, Dec 16, 9:45 AM HST): Tsunami Warning in effect. ${OUT}`]]) {
  const t = await tab(by.dec16_warning.now, state); t.s.html = glance(hana.html, WROTE[wrote]);
  ok(t.s.html.includes(WROTE[wrote]), 'the glance box has another shape than this test expects');
  await open(t, hana); const r = await tap(t); common(hana, r.text, `${state || 'failed'} ${wrote}`);
  ok(words(hana, r.text) === say, `check ${state || 'failed'}, page written with ${wrote}: ${r.text}`);
  // The answer comes in while the page is open: the next tap carries it.
  if (state === 'wait') { t.s.feed = answer(by.dec16_warning); await open(t, hana); ok(/is in effect until/.test((await tap(t)).text), 'the alert that came in is not in the message'); }
  await t.close();
}
await each(hubs, by.dec16_warning.now, answer(by.dec16_warning), {}, (p, r) => {
  ok(r.text === `${NAMES[p.isl]} beaches today. Waves, wind and surf alerts, beach by beach: ${HOST}${p.url}?via=msg`, `list ${p.t}: ${r.text}`);
  const e = (r.events[0] || [])[1] || {}; ok(e.kind === 'list' && e.id === '' && e.island === p.isl, `list ${p.t}: counted as ${JSON.stringify(e)}`);
});

// The counts.
const KEYS = { page_tree: 'today', page_kind: 'beach', channel: 'msg', name: hana.place.replace(', Kauaʻi', ''), kind: 'beach', id: 'hanalei', island: 'kauai', lang: 'en' };
const same = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b).sort());
for (const [menu, evs] of [['done', 'share_tap,share_sent'], ['closed', 'share_tap'], ['none', 'share_tap,share_sent']]) {
  const t = await tab(by.all_clear.now, answer(by.all_clear), { menu }); await open(t, hana);
  const label = await t.page.innerText('.cv-share'), r = await tap(t);
  ok(label.trim() === (menu === 'none' ? 'Copy message' : 'Text your group'), `menu ${menu}: the button reads ${label}`);
  ok(r.events.map((e) => e[0]).join() === evs && r.events.every((e) => same(e[1], KEYS)), `menu ${menu}: counted ${JSON.stringify(r.events)}`);
  if (menu === 'none') {
    ok((await t.page.innerText('.cv-share')).trim() === 'Message copied', 'no word that the message was copied');
    const c = await t.page.evaluate(() => navigator.clipboard.readText()); common(hana, c, 'copied'); ok(words(hana, c) === hana.say, `copied: ${c}`);
  }
  await t.close();
}
{
  const t = await tab(by.all_clear.now, answer(by.all_clear)), seen = () => t.page.evaluate(() => [location.pathname + location.search + location.hash, JSON.stringify(window.events)]);
  await open(t, hana, '?ref=x&via=wa#a'); let [at, ev] = await seen();
  ok(at === '/today/hanalei?ref=x#a' && ev === JSON.stringify([['share_landing', { page_tree: 'today', page_kind: 'beach', via: 'wa', kind: 'beach', id: 'hanalei', island: 'kauai', lang: 'en' }]]), `shared visit: ${at} ${ev}`);
  await t.page.reload({ waitUntil: 'load' }); [at, ev] = await seen(); ok(ev === '[]', `a reload is counted again: ${ev}`);
  await open(t, hana, '?via=robots'); [at, ev] = await seen(); ok(at === '/today/hanalei' && ev === '[]', `an unknown tag: ${at} ${ev}`);
  await open(t, hana); [at, ev] = await seen(); ok(ev === '[]', `a plain visit is counted as shared: ${ev}`); await t.close();
}
for (const [qs, mark] of [['?via=msg', 'msg'], ['', undefined], ['?via=robots', undefined]]) {
  const t = await tab(by.all_clear.now, answer(by.all_clear), { count: true }); await open(t, hana, qs);
  const r = await t.page.evaluate(() => {
    const [, o] = window.posthog._i[0], out = (e) => o.before_send({ event: e, properties: { $current_url: 'https://oceansafety.app/today/hanalei?via=msg' } }).properties;
    return { view: out('$pageview'), queued: window.posthog.filter((x) => Array.isArray(x)).map((x) => x[1]).join() };
  });
  ok(r.view.arrived_via === mark && r.view.$current_url === 'https://oceansafety.app/today/hanalei', `ph.js ${qs || 'plain'}: ${JSON.stringify(r.view)}`);
  ok(/share_landing/.test(r.queued) === !!mark, `ph.js ${qs || 'plain'}: queued ${r.queued}`); await t.close();
}

// The bar on small phones, and beside the other links on a wide screen. The list page's own table needs 331 px.
const shown = [hana, beaches.find((p) => p.id === 'anini'), hubs.find((p) => p.isl === 'kauai')];
await pool([320, 340, 360, 375, 390, 430].flatMap((w) => shown.filter((p) => p.id !== 'index' || w >= 340).map((p) => async () => {
  const t = await tab(by.dec16_warning.now, answer(by.dec16_warning), { viewport: { width: w, height: 640 }, isMobile: true, hasTouch: true }); await open(t, p);
  const r = await t.page.evaluate(async () => {
    const box = (q) => document.querySelector(q).getBoundingClientRect(), tall = innerHeight, a = box('.cv-go'), b = box('.cv-share'), over = [...document.querySelectorAll('.cv-go,.cv-share')].some((x) => x.scrollWidth > x.clientWidth);
    scrollTo(0, document.documentElement.scrollHeight); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { a, b, over, tall, wide: document.documentElement.scrollWidth, end: box('footer').bottom, bar: box('.cv-bar').top };
  });
  const x = `${w} px ${p.t}/${p.id}`;
  ok(r.a.top > 0 && r.a.bottom <= r.tall && r.b.bottom <= r.tall && Math.abs(r.a.top - r.b.top) < 1 && r.a.height >= 44 && r.a.height < 56 && Math.abs(r.a.height - r.b.height) < 1, `${x}: buttons not side by side on the first screen ${JSON.stringify([r.a, r.b])}`);
  ok(!r.over && r.a.left >= 0 && r.b.right <= w && r.a.right <= r.b.left, `${x}: words cut or buttons touching ${JSON.stringify([r.a, r.b])}`);
  ok(r.end <= r.bar, `${x}: the bar covers the end of the page, ${r.end} below ${r.bar}`); await t.close();
})));
{
  const t = await tab(by.all_clear.now, answer(by.all_clear), { viewport: { width: 1280, height: 900 } }); await open(t, hana);
  ok(!(await t.page.isVisible('.cv-go')) && (await t.page.isVisible('.cv-share')) && (await t.page.isVisible('.cta')), 'wide screen: one map button and one share button'); await t.close();
}
await br.close();
if (fails.length) { console.log([...new Set(fails)].slice(0, 25).join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks. ${beaches.length} beaches, ${covered} under the warning, messages of ${Math.min(...sizes)} to ${Math.max(...sizes)} characters with the link.`);
