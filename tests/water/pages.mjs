/* The State's water advisories (brown water, bacteria, sewage) on our pages. Opens the real pages in a browser with every outside request
 * faked and the clock pinned, on made up days of the State's list. About 40 seconds.
 *
 *   node tests/water/pages.mjs                 Run it with no other browser suite going.
 *   node tests/water/pages.mjs --only=/ja/     The search pages whose address fits
 *
 * 1. scripts/state_water.inc.js says what the card in the app says and closes a beach when the app does (_stateAdvNotice and waterStop in
 *    index.html), for every beach on every day. The scripts built from it are up to date.
 * 2. A beach page names each advisory of its beach in the app's words, red when it closes the beach, and in one dated line in the box at
 *    the top. Nothing beside it reads calm, and a beach that is closed by one is never the one suggested. A river that runs high is said.
 * 3. The message of its Text your group button names the advisory, in place of the beach's own line when the beach is closed by it. While the
 *    State's list cannot be read it holds the dated line that stands in the page, and once the list is read without it that line is gone.
 *    Under a tsunami warning the message has nothing of it.
 * 4. The pages people land on from search: a page about one beach, in Japanese and Hindi too, says what the card in the app says in that
 *    language. A page that links to beaches names the ones with an advisory of their own and no other, a page about a whole island names
 *    all of them there, and where they cannot be named they are counted. One for the whole island is on the pages about its sea and on
 *    those that link to its beaches. Food, markets and trails say nothing and do not ask for the list. It stands after every weather
 *    alert, and is left out under a tsunami alert.
 * 5. The four pages /hawaii/brown-water-advisory-<island> give every place on the State's list, ours or not, with its day, and so do
 *    the four on closed beaches, /hawaii/beach-closures-<island>.
 * 6. None open, a list that did not come, one more than three hours old: nothing is added, what the daily job wrote stays, no beach is
 *    suggested. That none is open is only said dated and where search cannot quote it.
 * 7. An advisory that is posted or lifted while the page is open changes it within 15 minutes. The last answer is shown again at once.
 * 8. The list is asked for at our own address only.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dohFor, dohStop, dohSays, dohLine, DOH_WORDS } from '../../scripts/water_now.mjs';
import { ISLES, HUB, NAME, slug, flat, quiet, sitePages } from '../nws/site.mjs';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(import.meta.dirname, '../..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; };
const only = new RegExp((process.argv.find((a) => a.startsWith('--only=')) || '--only=').slice(7)), part = String(only) !== '/(?:)/';
const T0 = Date.now(), lap = (m) => { if (process.argv.includes('--time')) console.log(`[${((Date.now() - T0) / 1000).toFixed(0)} s] ${m}`); };
const pool = async (jobs, n = 4) => { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); };
for (const f of ['water_now', 'page_alert', 'calm_now']) try { execFileSync('node', [`scripts/${f}.mjs`, '--check'], { cwd: root }); ok(true); } catch (e) { ok(false, String(e.stdout)); }
const { pages, all } = sitePages(root, ok), at = Object.fromEntries(pages.map((p) => [p.u, p]));
const BEACHES = JSON.parse(read('netlify/functions/data/beaches.json')).beaches, on = (isl) => BEACHES.filter((b) => b.island === isl);

// ── The days. 10 AM in Hawaiʻi on December 27, 2026 ─────────────────────────
const NOW = Date.parse('2026-12-27T20:00:00Z'), SEEN = NOW - 20 * 6e4, POSTED = ['2026-12-27', '2026-10-09', '2025-12-30', null], PLACE = ['Hanamaʻulu Beach', 'Mill Pier & "Ramp"', "Gillin's Beach", ''];
const adv = (type, place, posted, ...beaches) => ({ type, place, posted, wide: !beaches.length, beaches }), none = Object.fromEntries(ISLES.map((k) => [k, []]));
// Every third beach under one of its own, some under two kinds, some under two of one kind.
const mixed = (isl) => on(isl).flatMap((b, i) => i % 3 ? [] : [adv(['brown', 'bacteria', 'sewage'][i / 3 % 3], PLACE[i / 3 % 4], POSTED[(i / 3 + 1) % 4], b.id),
  ...(i % 4 ? [] : [adv('brown', PLACE[0], POSTED[1], b.id)]), ...(i % 5 ? [] : [adv('brown', PLACE[2], POSTED[0], b.id)])]);
const LISTS = {
  mixed: Object.fromEntries(ISLES.map((k) => [k, mixed(k)])),
  wide: { kauai: [adv('brown', '', '2026-12-26'), adv('bacteria', 'Hanalei Pavilion', '2026-12-24', 'hanalei'), adv('brown', 'Poʻipū', '2026-12-20', 'poipu')], maui: [adv('sewage', '', '2026-12-27')], oahu: [adv('brown', '', '2026-12-26')], hawaii: [] },
  none,
};
// A name with markup in it: our server takes that out, and a page prints it as text all the same.
const MARKUP = 'Port <b id=x>Allen</b>', MORE = [{ type: 'brown', place: 'Waimea Bay Landing', posted: '2026-10-09' }, { type: 'sewage', place: MARKUP, posted: null }];
const rivers = (day, isl) => day === 'none' ? {} : Object.fromEntries(on(isl).filter((b) => b.stream_mouth).map((b, i) => [b.id, { name: 'Wailua River, north fork', high: day === 'mixed' && i % 2 === 0, now: 9, avg: 9, cfs: 5, t: '' }]));
const answer = (day, isl, seen = SEEN) => ({ at: new Date(seen).toISOString(), island: isl, rivers: rivers(day, isl), adv: LISTS[day][isl], more: day === 'mixed' ? MORE : [], tests: {} });
const four = (day, seen = SEEN) => ({ at: new Date(seen).toISOString(), adv: LISTS[day] });
const TSUNAMI = JSON.parse(read('tests/nws/big.json'))[0], SURF = JSON.parse(read('tests/nws/cases.json')).find((c) => c.name === 'follows');

const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch({ args: ['--blink-settings=imagesEnabled=false', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) });

// ── 1. What the app says of every beach ─────────────────────────────────────
const APP = {}, REAL = {}, CALLED = {}, IN = { ja: {}, hi: {} };          // APP: day, "island b:id" -> {says: [[sentences]], stop, river}. REAL: an activity or a trail that is a beach -> that beach
await pool(ISLES.map((isl) => async () => {
  const ctx = await br.newContext({ serviceWorkers: 'block', timezoneId: 'Pacific/Honolulu' }), page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  await page.route('**/*', (r) => (r.request().url().startsWith(host) && !/\/api\//.test(r.request().url()) ? r.continue() : r.abort()));
  await page.addInitScript((i) => { try { localStorage.setItem('os_island', i); } catch (e) {} }, isl);
  await page.goto(`${host}/?island=${isl}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof _stateAdvNotice === 'function' && typeof B !== 'undefined' && B.length > 0 && ACTIVE, null, { timeout: 30000, polling: 100 });
  for (const day of Object.keys(LISTS)) {
    const got = await page.evaluate((d) => {
      WATER.d = d; const out = {};
      for (const b of B) {
        const c = { water: waterFor(b) }, e = document.createElement('div'), s = waterStop(b, c); e.innerHTML = _stateAdvNotice(b, c);
        const v = document.createElement('div'); v.innerHTML = _riverLine(c);
        out['b:' + b.id.replace(/_/g, '-')] = { name: b.name, says: [...e.querySelectorAll('.w-adv')].map((x) => [...x.querySelectorAll('b, span > span')].map((y) => y.textContent.trim())), stop: s ? s.type : '', river: [...v.children].map((y) => y.textContent) };
      }
      const places = [...HIKES.map((x) => ['t:', x]), ...ACTS.map((x) => ['a:', x])].map(([t, x]) => [t + x.id.replace(/_/g, '-'), x.name, x.beach_id ? 'b:' + x.beach_id.replace(/_/g, '-') : '']);
      return { out, places };
    }, answer(day, isl));
    for (const [k, v] of Object.entries(got.out)) (APP[day] ||= {})[`${isl} ${k}`] = v;
    // The names without what stands in brackets, except where two would read the same.
    const names = [...Object.entries(got.out).map(([k, v]) => [k, v.name]), ...got.places.filter((x) => !x[2])], bare = (s) => s.replace(/\s*\([^)]*\)/g, '').trim();
    for (const [k, n] of names) CALLED[`${isl} ${k}`] = names.filter(([, m]) => bare(m) === bare(n)).length > 1 ? n : bare(n);
    for (const [k, , b] of got.places) if (b) REAL[`${isl} ${k}`] = `${isl} ${b}`;
  }
  await ctx.close();
}));
for (const [day, A] of Object.entries(APP)) for (const [k, v] of Object.entries(A)) {
  const [isl, id] = k.split(' b:'), b = BEACHES.find((x) => x.island === isl && slug(x.id) === id), l = dohFor(LISTS[day][isl], b.id), stop = dohStop(l, b.stream_mouth);
  ok(JSON.stringify(v.says) === JSON.stringify(l.map((a) => [DOH_WORDS[a.type][0] + '.', ...dohSays(a, NOW)])), `${day} ${k}: the app says ${JSON.stringify(v.says)}, state_water.inc.js ${JSON.stringify(l.map((a) => dohSays(a, NOW)))}`);
  ok((stop ? stop.type : '') === v.stop, `${day} ${k}: the app stops for "${v.stop}", state_water.inc.js for "${stop && stop.type}"`);
}
ok(Object.keys(APP.mixed).length === 154 && Object.values(APP.mixed).filter((v) => v.says.length > 1).length > 10 && Object.values(APP.wide).some((v) => v.says.length && !v.stop), 'the made up days hold too little');
// The same sentences in the app's Japanese and Hindi.
const SENTENCES = [...new Set(Object.values(APP).flatMap((A) => Object.values(A).flatMap((v) => v.says.flat())).concat('Hawaiʻi Department of Health ↗', 'Stay out of the water until the State lifts this advisory.'))];
await pool(['ja', 'hi'].map((lang) => async () => {
  const ctx = await br.newContext({ serviceWorkers: 'block' }), page = await ctx.newPage();
  await page.route('**/*', (r) => (r.request().url().startsWith(host) && !/\/api\//.test(r.request().url()) ? r.continue() : r.abort()));
  await page.goto(`${host}/?island=kauai&lang=${lang}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window._i18nText && _i18nText('State brown water advisory.'), null, { timeout: 30000, polling: 50 });
  const l = await page.evaluate((l) => l.map((s) => _i18nText(s)), SENTENCES);
  SENTENCES.forEach((s, i) => { ok(l[i] && !/[A-Za-z]{3,}/.test(l[i].replace(/Hanamaʻulu Beach|Mill Pier & "Ramp"|Gillin's Beach|Hanalei Pavilion|Poʻipū/, '')), `${lang}: "${s}" reads "${l[i]}"`); IN[lang][s] = l[i]; });
  await ctx.close();
}));
lap('the app read');

// ── 2. The beach pages ──────────────────────────────────────────────────────
const { default: SPOTS } = await import(path.join(root, 'netlify/functions/data/beach_surf.mjs')); // every beach with a surf number
const outside = new Set(), JSONS = { contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }, OS = 'https://os.test';
const SCRIPTS = Object.fromEntries(['/live-map.js', '/convert.js', '/assets/page-alert.js', '/assets/page-alert-ja.js', '/assets/page-alert-hi.js', '/assets/water-now.js'].map((f) => [f, read(f.slice(1))]));
const beachPages = ISLES.flatMap((isl) => on(isl).map((b) => { const u = HUB[isl] + b.id; return { isl, id: b.id, stream: b.stream_mouth, u, k: `${isl} b:${slug(b.id)}`, html: quiet(read(u.slice(1) + '.html')) }; }));
// s: what the servers answer. water(q): the answer to /api/water, null for one that does not come. swap: pages with another text than the file.
async function tab(water, { nws = { at: new Date(NOW - 6e4).toISOString(), features: [] }, now = NOW, tick = false, keep = false } = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block' }), page = await ctx.newPage(), s = { water, nws, asked: [], swap: {} }; page.errs = [];
  if (tick) await page.clock.install({ time: new Date(now) }); else await page.clock.setFixedTime(new Date(now));
  if (!keep) await page.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
  page.on('pageerror', (e) => page.errs.push(e.message));
  await page.route('**/*', (r) => {
    const q = r.request(), u = new URL(q.url());
    if (u.pathname === '/api/wx' && u.searchParams.get('k') === 'surf') return r.fulfill({ ...JSONS, body: JSON.stringify({ time: new Date(now - 36e6).toISOString().slice(0, 16), b: Object.fromEntries(Object.keys(SPOTS[u.searchParams.get('island')]).map((id) => [id, [0.8, 0.9, 2.4, 8]])) }) });
    if (u.hostname === 'api.open-meteo.com') return r.fulfill({ ...JSONS, body: JSON.stringify({ current: { temperature_2m: 79, precipitation: 0, wind_speed_10m: 6, uv_index: 3 } }) });
    if (u.origin !== OS) { if (/doh\.hawaii|usgs|weather\.gov/.test(u.host)) outside.add(u.href); return r.abort(); }
    if (u.pathname === '/api/water') { s.asked.push(u.search); const j = s.water(u.searchParams); return j ? r.fulfill({ ...JSONS, body: JSON.stringify(j) }) : r.fulfill({ status: 503, body: '' }); }
    if (u.pathname === '/api/wx') return r.fulfill({ ...JSONS, body: JSON.stringify(s.nws) });
    if (SCRIPTS[u.pathname]) return r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: SCRIPTS[u.pathname] });
    const p = s.swap[u.pathname] || (all.find((x) => x.u === u.pathname) || {}).html;
    return p && q.resourceType() === 'document' && q.frame() === page.mainFrame() ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: p }) : r.abort();
  });
  return { page, s, close: () => ctx.close() };
}
const feed = (day, seen) => (q) => (q.get('k') === 'adv' ? four(day, seen) : answer(day, q.get('island'), seen));
// All the pages of one check load as frames of one document, each with the parts that matter here.
const lite = (h) => '<!doctype html><meta charset="utf-8"><style>.alt{display:block}</style>' + ['<div class="tldr" id="tldr"[^]*?<!--/tldr-->', '<div class="cond">[^]*?<p class="cond-disclaimer">', '<a class="alt"[^]*?</a>', '<script>\\s*\\(function\\(\\)\\{\\s*var B=[^]*?</script>'].map((r) => (new RegExp(r).exec(h) || [''])[0]).join('\n');
const KEPT = '<p id="water-line" style="font-weight:600">State brown water advisory, posted October 9 and still open on December 26, 2026 (official: X).</p>';
const LOOK = (d) => {
  const t = (q) => (d.querySelector(q) || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim(), w = d.getElementById('water-line'), a = d.querySelector('a.alt');
  return { box: [...d.querySelectorAll('#nws-today > *')].map((x) => ({ red: x.classList.contains('bad') || /\bbad\b/.test(x.className), t: x.textContent.replace(/\s+/g, ' ').trim(), html: x.innerHTML })), line: w && w.style.display !== 'none' ? w.textContent.replace(/\s+/g, ' ').trim() : '', marks: w ? w.querySelectorAll('b').length : 0,
    body: t('#cond-body'), good: !!d.querySelector('.cond .good'), out: d.getElementById('nws-today').getAttribute('data-out'), alt: a ? a.style.display !== 'none' : null, surf: d.documentElement.getAttribute('data-surf') };
};
// line: what the line in the box at the top looks like once the State's list was read, there or gone. '' for a list that never comes.
async function frames(water, line, fn, dress = (h) => h) {
  const t = await tab(water), p = t.page;
  await p.addInitScript(() => { Storage.prototype.getItem = () => null; });
  await p.route(OS + '/frames', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: beachPages.map((x) => `<iframe name="${x.k}" src="/lite${x.u}"></iframe>`).join('') }));
  await p.route(OS + '/lite/**', (r) => { const u = new URL(r.request().url()).pathname.slice(5); return r.fulfill({ contentType: 'text/html; charset=utf-8', body: dress(lite(beachPages.find((x) => x.u === u).html)) }); });
  await p.goto(OS + '/frames', { waitUntil: 'load' });
  await p.waitForFunction((line) => [...document.querySelectorAll('iframe')].every((f) => {
    const d = f.contentDocument, s = d && d.querySelector('#nws-today'), w = d && d.getElementById('water-line');
    return s && d.querySelector('.cond .metrics') && !/Checking for surf/.test(s.textContent) && (!line || w && (line === 'there' || w.style.display === 'none'));
  }), line, { timeout: 45000, polling: 100 }).catch(() => fails.push('a beach page never came to an end'));
  for (let i = 0; i < 200 && t.s.asked.length < beachPages.length; i++) await p.waitForTimeout(50);
  await p.waitForTimeout(300);
  const got = await p.evaluate((src) => { const f = new Function('return (' + src + ')')(); return Object.fromEntries([...document.querySelectorAll('iframe')].map((x) => [x.name, f(x.contentDocument)])); }, LOOK.toString());
  ok(t.s.asked.every((q) => /^\?island=(kauai|maui|oahu|hawaii)$/.test(q)), `a beach page asked for ${t.s.asked.find((q) => !/^\?island=/.test(q))}`);
  for (const x of beachPages) fn(x, got[x.k], `${x.u}`);
  ok(!p.errs.length, `page error: ${p.errs[0]}`); await t.close();
}
const altOf = (x) => { const m = /<a class="alt"[^>]*href="\/today\/(\w+)"/.exec(x.html); return m && `kauai b:${slug(m[1])}`; }, noswim = (x) => /"category": ?"noswim"/.test(x.html);
// What a page says of small surf when nothing closes the beach: green only where the app names no dangers for any day.
const SMALL = /surf is small right now/, plain = (x, r) => x.id === 'kahului_harbor' ? /We give no surf for a harbor/.test(r.body) && !r.good : (/"nws": ?\{[^}]*"hz": ?true/.test(x.html) ? /dangers named on this page are there on any day/.test(r.body) && !r.good : SMALL.test(r.body) && r.good);
const seen = { box: 0, red: 0, amber: 0, river: 0, alt: 0, own: 0, lang: 0, names: 0, count: 0, wide: 0, quiet: 0, silent: 0 };
await pool([
  ...['mixed', 'wide'].map((day) => () => frames(feed(day), 'there', (x, r, w) => {
    const v = APP[day][x.k], l = dohFor(LISTS[day][x.isl], x.id), river = v.river.length > 0; w = `${w} ${day}`;
    const mine = r.box.filter((b) => /^State /.test(b.t)), run = r.box.filter((b) => /^Runoff/.test(b.t));
    ok(JSON.stringify(mine.map((b) => b.t)) === JSON.stringify(v.says.map((s) => (s[0] + s.slice(1).join(' ') + ' Hawaiʻi Department of Health.').replace(/\s+/g, ' '))), `${w}: the app says ${JSON.stringify(v.says)}, the page ${JSON.stringify(mine.map((b) => b.t))}`);
    mine.forEach((b, i) => { seen.box++; seen[b.red ? 'red' : 'amber']++; ok(b.red === !!dohStop([l[i]], x.stream), `${w}: "${b.t}" is ${b.red ? 'red' : 'amber'}`); ok(b.html.includes('href="https://eha-cloud.doh.hawaii.gov/cwb/#!/landing"'), `${w}: ${b.html}`); });
    ok(run.length === (river ? 1 : 0) && (!river || run[0].t === v.river.join(' ')), `${w}: the app says "${v.river.join(' ')}" of the river, the page "${run.map((b) => b.t)}"`); if (river) seen.river++;
    ok(r.line === l.map((a) => `${dohLine(a, SEEN)} (official: Hawaiʻi Department of Health).`).join(' ') && !r.marks, `${w}: the line in the box reads "${r.line}"`);
    ok(r.out === (v.stop ? '1' : ''), `${w}: closed "${r.out}", in the app "${v.stop}"`); ok((r.surf === 'on') === !!v.stop, `${w}: data-surf ${r.surf}`);
    if (v.stop || river) ok(!SMALL.test(r.body) && !r.good, `${w}: reads calm: ${r.body}`);
    if ((v.stop === 'brown' || river) && !noswim(x)) ok(/Brown\s*Runoff/.test(r.body), `${w}: does not call the water brown: ${r.body}`);
    if (!v.stop && !river && !noswim(x)) ok(plain(x, r), `${w}: ${r.body}`);
    const a = altOf(x); if (a) { seen.alt++; ok(r.alt === !APP[day][a].stop, `${w}: ${a} suggested ${r.alt}, in the app "${APP[day][a].stop}"`); }
  })),
  // None open: an old line goes. Not read, or too old: it stays, and nothing beside it reads calm.
  () => frames(feed('none'), 'gone', (x, r, w) => ok(!r.box.length && !r.line && r.out === '' && r.alt !== false && (noswim(x) || plain(x, r)), `${w} none open: ${JSON.stringify(r)}`), (h) => h.replace('</p>', '</p>' + KEPT)),
  ...[['no answer', () => null], ['three hours old', feed('mixed', NOW - 181 * 6e4)], ['another island', () => ({ ...answer('mixed', 'nowhere') })], ['a list that was not read', (q) => ({ ...answer('none', q.get('island')), adv: null })]].map(([name, f]) => () => frames(f, '', (x, r, w) => {
    ok(!r.box.length && r.out === '1' && !r.alt, `${w} ${name}: ${JSON.stringify(r)}`);
    ok(/still open on December 26, 2026/.test(r.line) && !SMALL.test(r.body) && !r.good, `${w} ${name}: "${r.line}" "${r.body}"`);
  }, (h) => h.replace('</p>', '</p>' + KEPT))),
], 3);
lap('the beach pages');

// ── 3. The message of the button ────────────────────────────────────────────
const HELD = 'State brown water advisory, posted October 9 and still open on December 26, 2026 (official: X).';
await pool(['mixed', 'wide', 'none', 'no answer', 'tsunami', 'tsunami, no answer'].map((day) => async () => {
  const wave = /^tsunami/.test(day), lost = /no answer/.test(day), t = await tab(lost ? () => null : feed(wave ? 'mixed' : day), wave ? { nws: { at: new Date(NOW - 6e4).toISOString(), features: TSUNAMI.features } } : {}); await t.page.addInitScript(() => { window.sent = []; window.posthog = { __loaded: true, capture() {} }; Object.defineProperty(Navigator.prototype, 'share', { value: (d) => { window.sent.push(d); return Promise.resolve(); }, configurable: true }); });
  for (const x of beachPages.filter((y, i) => i % 11 === 0 || /^(hanalei|poipu|hanamaulu)$/.test(y.id))) {
    if (lost || day === 'none') t.s.swap[x.u] = x.html.replace(/(<div class="tldr" id="tldr"[^]*?<\/p>)/, '$1' + KEPT);
    const v = (APP[day] || APP.none)[x.k], w = `${x.u} ${day}, the message`, say = /class="cv-share"[^>]*data-say="([^"]*)"/.exec(x.html)[1].replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    await t.page.goto(OS + x.u, { waitUntil: 'load' }); await t.page.waitForFunction(() => !/Checking for surf/.test(document.querySelector('#nws-today').textContent), null, { timeout: 15000, polling: 20 }); await t.page.waitForTimeout(60);
    await t.page.click('.cv-share'); const m = await t.page.evaluate(() => window.sent.pop().text), says = v.says.map((s) => s.join(' '));
    if (wave) ok(/ Tsunami Warning is in effect\b[^.]*\. Leave the shore now\. /.test(m) && !m.includes(say) && m.length <= 420, `${w}: "${m}"`); else if (lost) ok(m.includes(HELD) && !m.includes(say), `${w}: "${m}"`); else ok(says.every((s) => m.includes(s)) && m.includes(say) === !v.stop, `${w}: "${m}", the app says ${JSON.stringify(says)} and stops for "${v.stop}"`);
    if (wave || !says.length && !lost) ok(!/State (?:brown|bacteria|sewage|water)|advisor/i.test(m), `${w}: "${m}"`);
    ok(!/undefined|null|[<>\u2012-\u2015]|\s\s/.test(m), `${w}: "${m}"`);
  }
  ok(!t.page.errs.length, `page error: ${t.page.errs[0]}`); await t.close();
}));
lap('the messages');

// ── 4. The pages people land on from search ─────────────────────────────────
const FOLDER = (k) => (k === 'hawaii' ? 'big-island' : k), LIST_OF = (k) => '/hawaii/brown-water-advisory-' + FOLDER(k), and = (l) => (l.length < 3 ? l.join(' and ') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);
const COUNT = { ja: (l) => `州の水質注意報が、当サイトのビーチのうち${l.map((o) => `${{ kauai: 'カウアイ島', maui: 'マウイ島', oahu: 'オアフ島', hawaii: 'ハワイ島' }[o.k]}で${o.m}か所中${o.n}か所`).join('、')}で発令中です。`, hi: (l) => `राज्य की पानी की गुणवत्ता की चेतावनी इन जगहों पर लागू है: ${l.map((o) => `${{ kauai: 'काउआʻई', maui: 'माउई', oahu: 'ओʻआहू', hawaii: 'हवाई द्वीप (बिग आइलैंड)' }[o.k]} के ${o.m} में से ${o.n} बीच`).join(', ')}।` };
const text = (h) => flat(h).replace(/&lt;/g, '<').replace(/&gt;/g, '>');
/** What page p says on a day of the State's list, from the app's cards and the links of the page: [{red, t, links}], and whether it asks at all. */
function wanted(p, day) {
  const A = APP[day], own = REAL[p.own] || (A[p.own] ? p.own : null), hub = /^(hub|map)$/.test(p.kind) || p.u === '/hawaii/', src = 'https://eha-cloud.doh.hawaii.gov/cwb/#!/landing', DOH = 'Hawaiʻi Department of Health', tr = (s) => (p.lang ? IN[p.lang][s] : s);
  if (own) {
    const [isl, id] = own.split(' b:'), b = BEACHES.find((x) => x.island === isl && slug(x.id) === id), l = dohFor(LISTS[day][isl], b.id);
    return { own, asks: true, box: A[own].says.map((s, i) => ({ red: !!dohStop([l[i]], b.stream_mouth), t: [...s, DOH + ' ↗'].map(tr).map((x, j) => (p.lang && !j ? x.replace(/[.。।]$/, '') : x)).join(' '), links: [src] })) };
  }
  if (/brown-water-advisory|beach-closures/.test(p.u)) return { asks: null, box: [] };          // it has the list itself, see 5
  if (p.own || p.kind === 'place' || /tab=food/.test(p.view) || /high-surf-warning-today/.test(p.u)) return { asks: false, box: [] };
  const off = (p.month && p.month !== 'december') || p.season === 'summer', sea = !off && (hub || /^(shore|season)$/.test(p.kind) || /^\/(ja|hi)\/$|^\/hi\/beaches$/.test(p.u) || p.month === 'december'
    || /beach|surf|snorkel|tide|jelly|turtle|seal|swim|wave|rip-|shark|\d-days?-on|first-time|na-pali|kalalau|haena|brown-water/.test(p.u));
  const linked = off || p.month || p.lang ? [] : [...new Set(p.links.map((k) => REAL[k] || k))].filter((k) => A[k] && p.isl.includes(k.split(' ')[0])), whole = hub && p.isl.length === 1;
  const to = whole ? Object.keys(A).filter((k) => k.startsWith(p.isl[0] + ' ')) : linked, mine = (k, t) => LISTS[day][k.split(' ')[0]].some((a) => !a.wide && (!t || a.type === t) && a.beaches.some((i) => slug(i) === k.split(' b:')[1])), box = [];
  const tail = (l, one) => (l.length > 1 ? ` From the Hawaiʻi Department of Health. ${one} on ${and(l.map((k) => NAME[k]))}.` : ` From the Hawaiʻi Department of Health. ${one} on ${NAME[l[0]]}`);
  const lines = ['brown', 'bacteria', 'sewage'].map((t) => [t, to.filter((k) => mine(k, t))]).filter(([, l]) => l.length), hit = [...new Set(lines.flatMap(([, l]) => l.map((k) => k.split(' ')[0])))];
  if (lines.length) box.push({ red: false, names: true, t: lines.map(([t, l]) => `${DOH_WORDS[t][0]} at ${l.length > 7 ? `${l.slice(0, 6).map((k) => CALLED[k]).join(', ')} and ${l.length - 6} more beaches${whole ? '' : ' on this page'}` : and(l.map((k) => CALLED[k]))}.`).join(' ') + ' Stay out of the water there until the State lifts the advisory.' + tail(hit, 'Every advisory'), links: hit.map(LIST_OF) });
  else if (p.lang ? sea : hub) {
    const n = p.isl.map((k) => { const l = Object.keys(A).filter((x) => x.startsWith(k + ' ')); return { k, m: l.length, n: l.filter((x) => mine(x)).length }; }).filter((o) => o.n);
    if (n.length) box.push(p.lang ? { red: false, count: true, t: [COUNT[p.lang](n), tr('Stay out of the water until the State lifts this advisory.'), tr(DOH + ' ↗')].join(' '), links: [src] }
      : { red: false, count: true, t: `State water advisories are open at ${and(n.map((o) => `${o.n} of our ${o.m} beaches on ${NAME[o.k]}`))}. Stay out of the water there until the State lifts them.${tail(n.map((o) => o.k), 'Which beaches')}`, links: n.map((o) => LIST_OF(o.k)) });
  }
  const by = {};
  for (const k of p.isl) if (sea || to.some((x) => x.startsWith(k + ' '))) for (const a of LISTS[day][k].filter((x) => x.wide)) (by[a.type + a.posted] ||= { a, k: [] }).k.push(k);
  for (const { a, k } of Object.values(by)) {
    const s = dohSays(a, NOW);
    box.push(p.lang ? { red: false, wide: true, t: null, has: [tr(DOH_WORDS[a.type][0] + '.').replace(/[.。।]$/, ''), ...s.map(tr), tr(DOH + ' ↗')], links: [src] }
      : { red: false, wide: true, t: `${DOH_WORDS[a.type][0]} for ${and(k.map((x) => NAME[x]))}. ${s.join(' ').replace('the whole island', k.length > 1 ? 'the whole of each island' : 'the whole island')}${tail(k, 'Every advisory')}`, links: k.map(LIST_OF) });
  }
  return { asks: sea || linked.length > 0, box, linked };
}
const BOX = () => ({ h1: document.querySelectorAll('h1').length, hidden: [...document.querySelectorAll('#page-alert')].every((x) => x.hasAttribute('data-nosnippet')), n: document.querySelectorAll('#page-alert').length,
  box: [...document.querySelectorAll('#page-alert > div')].map((x) => ({ red: !x.classList.contains('cn-wait'), html: x.innerHTML, links: [...x.querySelectorAll('a')].map((a) => a.getAttribute('href')) })), old: document.querySelectorAll('#island-summary .cn-doh, #island-summary .cn-alert').length });
async function show(t, u) {
  t.s.asked = []; await t.page.goto(OS + u, { waitUntil: 'load' }); await t.page.waitForFunction(() => { try { return !!JSON.parse(localStorage.getItem('os_nws_v1')).at; } catch (e) { return false; } }, null, { timeout: 15000, polling: 15 }).catch(() => fails.push(`${u}: the alerts never came`));
  if (t.s.asked.length) await t.page.waitForTimeout(25);
  return { ...(await t.page.evaluate(BOX)), asked: t.s.asked.slice() };
}
const squeeze = (s, lang) => (lang === 'ja' ? s.replace(/\s+/g, '') : s);          // Japanese has no space between sentences, a page has one after a bold title
const isState = (b) => b.links.some((h) => /eha-cloud\.doh|brown-water-advisory/.test(h));
function checkPage(p, day, r) {
  const w = `${p.u} ${day}`, e = wanted(p, day), got = r.box.filter(isState).map((b) => ({ ...b, t: text(b.html) }));
  ok(e.asks === null || e.asks === r.asked.length > 0, `${w}: ${r.asked.length ? 'asks for a list it has no use for' : 'does not ask for the list'}`); ok(e.asks === null || r.asked.every((q) => q === '?k=adv'), `${w}: asked for ${r.asked}`);
  ok(r.n <= 1 && r.hidden, `${w}: ${r.n} boxes, hidden from previews ${r.hidden}`);
  if (!ok(got.length === e.box.length, `${w}: expected ${JSON.stringify(e.box.map((b) => b.t || b.has))}, the page says ${JSON.stringify(got.map((b) => b.t))}`)) return;
  e.box.forEach((b, i) => {
    const g = got[i]; ok(b.has ? b.has.every((s) => g.t.includes(s)) : squeeze(g.t, p.lang) === squeeze(b.t, p.lang), `${w}: expected "${b.t || b.has}", the page says "${g.t}"`); ok(g.red === b.red, `${w}: "${g.t}" is ${g.red ? 'red' : 'amber'}`); ok(JSON.stringify(g.links) === JSON.stringify(b.links), `${w}: links ${g.links}, expected ${b.links}`);
    ok(!/undefined|NaN|\{\w\}/.test(g.html), `${w}: ${g.html}`); seen[e.own ? (p.lang ? 'lang' : 'own') : b.names ? 'names' : b.count ? 'count' : 'wide']++;
  });
  if (!e.box.length) seen[e.asks ? 'quiet' : 'silent']++;
}
for (const p of pages) if (p.own && !APP.mixed[p.own] && !REAL[p.own] && /dangerous-beaches/.test(p.u)) p.own = null;
const mine = pages.filter((p) => only.test(p.u)), every = (n, l = mine) => l.filter((_, i) => i % n === 0), talk = mine.filter((p) => wanted(p, 'mixed').asks);
const jobs = [];
const cut = (l, day, water, fn) => { for (let i = 0; i < l.length; i += 55) jobs.push([l.slice(i, i + 55), day, water, fn]); };
cut([...talk.filter((p) => !p.lang || !/^\/(ja|hi)\/(kauai|maui|oahu|big-island)\/[\w-]+$/.test(p.u)), ...every(2, talk.filter((p) => p.lang && p.own)), ...every(6, mine.filter((p) => !talk.includes(p)))], 'mixed', feed('mixed'));
cut([...new Set([...talk.filter((p) => !p.own && /^(hub|map|statewide|season|month)$/.test(p.kind) || !p.lang && p.own), ...talk.filter((p) => p.lang && !p.own), ...every(7, talk)])], 'wide', feed('wide'));
await pool(jobs.map(([l, day, water]) => async () => {
  const t = await tab(water);
  for (const p of l) { checkPage(p, day, await show(t, p.u)); if (t.page.errs.length) fails.push(`${p.u}: page error ${t.page.errs.splice(0)[0]}`); }
  await t.close();
}));
ok(part || (seen.own > 2 && seen.lang > 40 && seen.names > 150 && seen.count > 5 && seen.wide > 40 && seen.quiet > 10 && seen.silent > 30 && seen.red > 40 && seen.amber > 20 && seen.river > 10 && seen.alt > 20), `too little was seen for the checks above to prove much: ${JSON.stringify(seen)}`);
lap('the search pages');

// None open, not read, too old: no box, and what the daily job wrote on a landing page stays until the list was read.
const some = ['/kauai/', '/kauai/near/lihue', '/hawaii/', '/ja/kauai/hanamaulu', '/hi/', '/oahu/', '/kauai/beaches/east-side-kauai-beaches'].filter((u) => at[u]), DAILY = '<div class="cn-alert cn-wait"><b>State brown water advisory at Hanalei Bay.</b> <a href="/hawaii/brown-water-advisory-kauai">Every place on its list</a>.</div>';
await pool([['none', feed('none')], ['no answer', () => null], ['three hours old', feed('mixed', NOW - 181 * 6e4)], ['not read', () => ({ at: new Date(SEEN).toISOString(), adv: null })], ['mixed', feed('mixed')]].map(([name, f]) => async () => {
  const t = await tab(f);
  for (const u of ['/kauai/', '/oahu/']) t.s.swap[u] = at[u].html.replace(/(<div id="island-summary">(?:<h2>.*?<\/h2>)?)/, '$1' + DAILY);
  for (const u of some) {
    const r = await show(t, u), daily = await t.page.evaluate(() => /State brown water advisory at Hanalei Bay/.test((document.getElementById('island-summary') || { textContent: '' }).textContent));
    if (name !== 'mixed') ok(!r.box.some(isState), `${u} ${name}: says ${r.box.map((b) => text(b.html))}`);
    if (t.s.swap[u]) ok(daily === !/^(none|mixed)$/.test(name), `${u} ${name}: the box of the daily job ${daily ? 'still stands' : 'is gone'}`);
  }
  await t.close();
}));
{
  const l = [adv('brown', MARKUP, '2026-12-26', 'hanalei')], t = await tab((q) => (q.get('k') === 'adv' ? { ...four('none'), adv: { ...none, kauai: l } } : { ...answer('none', 'kauai'), adv: l, more: [] }));
  for (const u of ['/today/hanalei', '/ja/kauai/hanalei', LIST_OF('kauai')]) {
    await t.page.goto(OS + u, { waitUntil: 'load' }); await t.page.waitForFunction(() => /Port/.test((document.querySelector('#nws-today, #page-alert, #water-now') || {}).textContent), null, { timeout: 5000, polling: 20 }).catch(() => {});
    const r = await t.page.evaluate(() => ({ t: document.body.textContent, x: !!document.getElementById('x') })); ok(r.t.includes(MARKUP) && !r.x, `${u}: a name with markup in it is ${r.x ? 'read as markup' : 'not on the page'}`);
  }
  await t.close();
}
// Beside the weather: after a surf alert, and not at all under a tsunami alert.
for (const [c, tsunami] of [[TSUNAMI, true], [SURF, false]]) {
  const now = Date.parse(c.now), t = await tab((q) => ({ ...feed('mixed')(q), at: c.now }), { now, nws: { at: c.now, features: c.features } });
  for (const u of ['/kauai/', '/ja/kauai/hanalei', '/ja/kauai/anahola', '/hawaii/', '/oahu/near/haleiwa']) {
    const r = await show(t, u), i = r.box.findIndex(isState); ok(r.box.length, `${u}: no box on a day with an alert`);
    if (tsunami) ok(i < 0, `${u} under a tsunami alert: ${r.box.map((b) => text(b.html))}`); else ok(i < 0 || r.box.slice(i).every(isState), `${u}: a State advisory stands before ${text((r.box[i + 1] || { html: '' }).html)}`);
  }
  await t.close();
}

// ── 5. The four pages on brown water, and the four on closed beaches ────────
await pool([['mixed', feed('mixed')], ['wide', feed('wide')], ['none', feed('none')], ['no answer', () => null], ['three hours old', feed('mixed', NOW - 181 * 6e4)]].map(([day, f]) => async () => {
  const t = await tab(f);
  for (const [k, on] of ISLES.flatMap((i) => [[i, 'brown-water-advisory'], [i, 'beach-closures']])) {
    const u = `/hawaii/${on}-${FOLDER(k)}`, w = `${u} ${day}`, file = all.find((x) => x.u === u).html, was = /<section class="grp" id="water-now">([^]*?)<\/section><!--\/water-now-->/.exec(file)[1];
    await t.page.goto(OS + u, { waitUntil: 'load' }); await t.page.waitForTimeout(120);
    const r = await t.page.evaluate(() => { const b = document.getElementById('water-now'), c = b.cloneNode(true); c.querySelectorAll('[data-nosnippet]').forEach((x) => x.remove()); return { html: b.innerHTML, t: b.textContent.replace(/\s+/g, ' '), open: c.textContent.replace(/\s+/g, ' '), li: [...b.querySelectorAll('li')].map((x) => x.textContent), links: [...b.querySelectorAll('a')].map((a) => a.getAttribute('href')), alert: document.querySelectorAll('#page-alert').length }; });
    ok(!r.alert, `${w}: says it a second time in a box under the title`);
    if (/answer|old/.test(day)) { ok(text(r.html) === text(was), `${w}: the page changed: ${r.t.slice(0, 200)}`); continue; }
    ok(r.t.includes(', read at 9:40 AM on Sunday, December 27, 2026, Hawaiʻi time') || /when we read the list of the State Department of Health, at 9:40 AM on Sunday, December 27, 2026, Hawaiʻi time/.test(r.t), `${w}: no time it was read: ${r.t.slice(0, 200)}`);
    ok(!/No (?:water|brown water) advisory was open/.test(r.open), `${w}: search can quote that there is none: ${r.open}`); ok(day !== 'none' || /No water advisory was open on/.test(r.t), `${w}: ${r.t}`);
    const l = [...LISTS[day][k], ...(day === 'mixed' ? MORE : [])];
    for (const a of l) {
      const place = a.place || (a.wide ? 'for the whole island' : 'Place not named'), day_ = a.posted ? `, posted ${{ '2026-12-27': 'December 27', '2026-10-09': 'October 9', '2025-12-30': 'December 30, 2025', '2026-12-26': 'December 26', '2026-12-24': 'December 24', '2026-12-20': 'December 20' }[a.posted]}` : '';
      ok(r.t.includes(place + day_) || (!a.place && !a.wide && r.t.includes('at one place' + day_)), `${w}: "${place}${day_}" is not on the page: ${r.t.slice(0, 400)}`);
      for (const i of a.beaches || []) ok(r.links.includes(HUB[k] + i), `${w}: no link to ${i}`);
    }
    for (const x of r.links) ok(/^https:\/\/eha-cloud\.doh\.hawaii\.gov/.test(x) || (all.some((y) => y.u === x) && (l.some((a) => (a.beaches || []).some((i) => HUB[k] + i === x)) || rivers(day, k)[x.split('/').pop()]?.high)), `${w}: links to ${x}`);
    ok(/River gauge running high: Wailua River, north fork\./.test(r.t) === (day === 'mixed' && Object.values(rivers(day, k)).some((v) => v.high)), `${w}: the rivers: ${r.t.slice(-600)}`);
    ok(!/<b id/.test(r.html) && !/undefined|NaN|\bsafe\b|\bclean\b/.test(r.t), `${w}: ${r.t.slice(0, 300)}`);
  }
  ok(!t.page.errs.length, `page error: ${t.page.errs[0]}`); await t.close();
}));
lap('the four pages on brown water');

// ── 7. A page that stays open ───────────────────────────────────────────────
await pool([['/ja/kauai/hanalei', '#page-alert', /州の濁り水注意報/], ['/kauai/near/lihue', '#page-alert', /State brown water advisory at /], ['/hawaii/brown-water-advisory-kauai', '#water-now', /Niumalu/], ['/hawaii/beach-closures-kauai', '#water-now', /Niumalu/], ['/today/hanalei', '#nws-today', /State brown water advisory\./]].map(([u, sel, re]) => async () => {
  let clock = NOW, l = [], down = false; const t = await tab((q) => down ? null : q.get('k') === 'adv' ? { at: new Date(clock).toISOString(), adv: { ...none, kauai: l } } : { ...answer('none', 'kauai', clock), adv: l, more: l.length ? [{ type: 'brown', place: 'Niumalu', posted: '2026-12-27' }] : [] }, { tick: true, keep: true });
  const go = async (min) => { for (let i = 0; i < min * 2; i++) { clock += 3e4; t.s.nws = { at: new Date(clock).toISOString(), features: [] }; await t.page.clock.runFor(3e4); await t.page.waitForTimeout(6); } }, says = async () => re.test(await t.page.evaluate((s) => (document.querySelector(s) || { textContent: '' }).textContent, sel));
  await t.page.goto(OS + u, { waitUntil: 'load' }); await go(1); ok(!(await says()), `${u}: an advisory before there is one`);
  l = [adv('brown', 'Hanalei', '2026-12-27', 'hanalei', 'hanamaulu', 'kalapaki')]; await go(16); ok(await says(), `${u}: 16 minutes later the new advisory is not there`);
  down = true; await go(20); ok(await says(), `${u}: gone because the list could not be read`);
  if (sel === '#page-alert') { await t.page.goto(OS + u, { waitUntil: 'load' }); ok(await says(), `${u}: opened again without a connection, the last answer is not shown`); }
  down = false; l = []; await go(16); ok(!(await says()), `${u}: 16 minutes after it was lifted it still stands`);
  ok(!t.page.errs.length, `${u}: page error ${t.page.errs[0]}`); await t.close();
}));
lap('the open pages');
await br.close(); srv.close();
ok(!outside.size, `asked an outside service: ${[...outside].slice(0, 3)}`);
if (fails.length) { console.log([...new Set(fails)].slice(0, 25).join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks. ${beachPages.length} beach pages, ${jobs.reduce((n, [l]) => n + l.length, 0)} search pages opened. ${Object.entries(seen).map(([k, n]) => `${k} ${n}`).join(', ')}`);
