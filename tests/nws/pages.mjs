/* The alert on the pages people land on from search: trails, activities, markets, lists, food, towns, guides, the statewide pages and
 * the beach pages in Japanese and Hindi. Opens the real pages in a browser with every outside request faked and the clock pinned,
 * on the days the other alert tests share (cases.json, big.json, flood.json, two_shores.mjs). About a minute and a half.
 *
 *   node tests/nws/pages.mjs                     Run it with no other browser suite going.
 *   node tests/nws/pages.mjs --only=/trails/     The pages whose address fits, on every day, for work on one kind
 *
 * 1. The scripts in assets/ are up to date. Every page of the sitemap with the live map and no alert line of its own loads the
 *    English one, every Japanese and Hindi page the one of its language.
 * 2. The page of one trail, activity or beach says what the card of that place says in the app on that day, sentence by sentence
 *    and in its own language, and nothing when the card says nothing.
 * 3. A page that links to places in its text names the ones under an alert and no other, and counts those it does not name. The
 *    links are read from the page here a second time, and what covers a beach comes from expected.json.
 * 4. A page about the sea that names no place under an alert in force counts the beaches of its islands. A page about food, a
 *    market, an inland place or another month says nothing about surf.
 * 5. On the days of big.json every page of an island under a tsunami or a storm alert says that first, in the rule's words, and
 *    nothing about surf. The pages of the other islands do not hear of it.
 * 6. On the days of flood.json a Flash Flood Warning in force stands on every page of its island, with the places of the page it covers.
 *    Any other flood alert is on the page of a place it speaks of and, by name, on a page that links to such places. A flood warning
 *    comes before high surf, an advisory or a watch after it, and both after a storm alert.
 * 7. One box, right under the title, kept out of search previews. No page ever says that there is no alert, and a check that fails
 *    or is malformed changes nothing.
 * 8. /hawaii/high-surf-warning-today lists each beach under an alert once, under its island, with a link to its page, in the browser
 *    and in what the daily job writes into it.
 * 9. An alert that starts, ends or arrives while the page is open changes it on time. The last answer is shown again without a
 *    connection, until the alert ends.
 * 10. Alerts are asked for at our own address only.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { make, lead } from '../../scripts/page_alert.mjs';
import { two } from './two_shores.mjs';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const cases = JSON.parse(read('tests/nws/cases.json')), big = JSON.parse(read('tests/nws/big.json')), flood = JSON.parse(read('tests/nws/flood.json')), want = JSON.parse(read('tests/nws/expected.json')), by = Object.fromEntries(cases.map((c) => [c.name, c]));
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; };
const only = new RegExp((process.argv.find((a) => a.startsWith('--only=')) || '--only=').slice(7)), part = String(only) !== '/(?:)/';
const T0 = Date.now(), lap = (m) => { if (process.argv.includes('--time')) console.log(`[${((Date.now() - T0) / 1000).toFixed(0)} s] ${m}`); };
const ISLES = ['kauai', 'maui', 'oahu', 'hawaii'], DIR = { kauai: 'kauai', maui: 'maui', oahu: 'oahu', 'big-island': 'hawaii' }, HUB = { kauai: '/today/', maui: '/maui/today/', oahu: '/oahu/today/', hawaii: '/big-island/today/' };
const NAME = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' }, SURF = '/hawaii/high-surf-warning-today';
const slug = (id) => id.replace(/_/g, '-'), flat = (s) => s.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

// ── The pages, and what each is about, read from the page itself ────────────
try { execFileSync('node', ['scripts/page_alert.mjs', '--check'], { cwd: root }); } catch (e) { ok(false, String(e.stdout)); }
const file = (u) => [u + '.html', u.replace(/\/$/, '') + '/index.html', u].find((f) => fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).isFile());
const all = read('sitemap.xml').match(/<loc>[^<]+/g).map((x) => x.slice(5).replace('https://oceansafety.app', '') || '/').filter((u) => u !== '/' && file(u)).map((u) => ({ u, html: read(file(u)) }));
const pages = [];
for (const p of all) {
  const lang = (/^\/(ja|hi)(?:\/|$)/.exec(p.u) || [])[1] || '', map = /<section class="lm" id="live-map" data-view="([^"]*)" data-kind="([^"]*)"/.exec(p.html), own = /id="calm-now"|data-kind="beach"/.test(p.html);
  if (lang) { ok(p.html.split(`<script src="/assets/page-alert-${lang}.js" defer></script>`).length === 2, `${p.u}: does not load the alert script of its language once`); pages.push({ ...p, lang, kind: '', view: '' }); continue; }
  if (/page-alert/.test(p.html)) ok(false, `${p.u}: names the alert script, which live-map.js brings in`);
  if (map && !own) { ok(p.html.includes('<script src="/live-map.js" defer></script>'), `${p.u}: has the live map without its script`); pages.push({ ...p, lang, kind: map[2], view: map[1].replace(/&amp;/g, '&') }); }
}
ok(pages.length > 1050 && pages.filter((p) => p.lang === 'ja').length > 160 && pages.filter((p) => p.lang === 'hi').length > 150, `${pages.length} pages found, expected more than 1050`);
const key = (dir, t, id) => { const isl = DIR[dir]; return isl && `${isl} ${t}:${slug(id)}`; };
// The place an address of ours stands for, on its own page or as a card of the app.
function place(href) {
  const u = new URL(href.replace(/&amp;/g, '&'), 'https://oceansafety.app/'), p = u.pathname.replace(/\.html$/, ''); let m;
  if (u.host !== 'oceansafety.app') return null;
  if ((m = /^\/(?:(maui|oahu|big-island)\/)?today\/([\w-]+)$/.exec(p))) return key(m[1] || 'kauai', 'b', m[2]);
  if ((m = /^\/(?:ja|hi)\/(kauai|maui|oahu|big-island)\/([\w-]+)$/.exec(p))) return key(m[1], 'b', m[2]);
  if ((m = /^\/(kauai|maui|oahu|big-island)\/(trail|activitie)s\/([\w-]+)$/.exec(p))) return key(m[1], m[2][0], m[3]);
  for (const [q, t] of [['beach', 'b'], ['hike', 't'], ['act', 'a']]) if (p === '/' && u.searchParams.get(q)) return `${u.searchParams.get('island')} ${t}:${slug(u.searchParams.get(q))}`;
  return null;
}
// The text of a page: without the menus, the map and the rows of links around it, each cut to its own end.
function inner(h) {
  const open = /<(?:(script|header|nav|footer)\b|([a-z]+) (?=[^>]*(?:id="island-summary"|class="(?:lm|cta|crosslinks)[" ])))/;
  for (let m; (m = open.exec(h));) {
    const tag = new RegExp(`<(/?)${m[1] || m[2]}\\b[^>]*>`, 'g'); let n = 0, e; tag.lastIndex = m.index;
    do { e = tag.exec(h); n += !e ? -n : e[1] ? -1 : 1; } while (n);
    h = h.slice(0, m.index) + (e ? h.slice(tag.lastIndex) : '');
  }
  return h;
}
for (const p of pages) {
  const dir = (/^\/(?:(?:ja|hi)\/)?(kauai|maui|oahu|big-island)(?:\/|$)/.exec(p.u) || /^\/hawaii\/(?!.*-vs-).*-(kauai|maui|oahu|big-island)$/.exec(p.u) || [])[1];
  p.isl = dir ? [DIR[dir]] : /^(statewide|map)$/.test(p.kind) || p.u === '/seasons/' || p.lang ? ISLES : [(/island=(\w+)/.exec(p.view) || [])[1]];
  p.own = place(p.u);
  const text = inner(p.html.slice(p.html.indexOf('<div class="wrap"')));
  p.links = [...new Set([...text.matchAll(/<a\b[^>]*?href="([^"#]+)/g)].map((m) => place(m[1])).filter(Boolean))];
  p.month = (/-in-(january|february|march|april|may|june|july|august|september|october|november|december)$/.exec(p.u) || [])[1];
  p.season = (/-in-(winter|summer)$/.exec(p.u) || [])[1];
}

// ── What the app says of every beach, trail and activity on a day ───────────
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch({ args: ['--blink-settings=imagesEnabled=false', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) });
const pool = async (jobs, n = 4) => { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); };
const APP = {};          // language, day -> "island b:id" -> {note, on, due, line of its shores}
const DAYS = [...cases.map((c) => ({ ...c, id: c.name })), ...big.map((c, i) => ({ ...c, id: `big ${i + 1}` })), ...flood.map((c, i) => ({ ...c, id: `flood ${i + 1}` })), ...[two('Advisory', 'Warning'), two('Warning', 'Advisory')].map((c) => ({ ...c, id: c.name }))], LANG_DAYS = ['follows', 'dec16_warning', 'not_started', 'split_shores', 'big 1', 'big 5', 'flood 1', 'flood 3', 'flood 4'];
await pool(['', 'ja', 'hi'].flatMap((lang) => ISLES.map((isl) => async () => {
  const ctx = await br.newContext({ serviceWorkers: 'block', timezoneId: 'Pacific/Honolulu' }), page = await ctx.newPage(), days = lang ? DAYS.filter((d) => LANG_DAYS.includes(d.id)) : DAYS; let d = days[0];
  await page.clock.setFixedTime(new Date(d.now));
  await page.route('**/*', (r) => (r.request().url().startsWith(host) ? r.continue() : r.abort()));
  await page.route(/\/api\/wx\?k=alerts/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: new Date(d.now).toISOString(), features: d.features }) }));
  await page.addInitScript((i) => { try { localStorage.setItem('os_island', i); } catch (e) {} }, isl);
  await page.goto(`${host}/?island=${isl}${lang ? '&lang=' + lang : ''}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof nwsPlaceNote === 'function' && typeof B !== 'undefined' && B.length > 0 && ACTIVE, null, { timeout: 30000, polling: 100 });
  if (lang) await page.waitForFunction(() => window._i18nText && _i18nText('This place is close to the water.'), null, { timeout: 15000, polling: 50 });
  for (d of days) {
    await page.clock.setFixedTime(new Date(d.now));
    const got = await page.evaluate(async (lang) => {
      while (NWS.busy) await NWS.busy; clearTimeout(NWS.retry); NWS.list = null; NWS.at = 0; NWS.failed = false; localStorage.removeItem(NWS_KEY); await nwsFetch();
      const out = {}, keep = WATER.d; WATER.d = null;
      // The note as sentences: its heading, each span, in the language of the app. wet: those of its flood alert, else all the others.
      const say = (h, wet = false) => {
        const e = document.createElement('div'); e.innerHTML = h; const l = [...e.querySelectorAll('b, span')].filter((x) => { const n = x.closest('.nws-note'); return !n || /Flood/.test(n.querySelector('b').textContent) === wet; });
        return l.map((x) => { const s = x.textContent.replace(/\s+/g, ' ').trim(); return lang ? _i18nText(s) || s : s; });
      };
      const wet = (x) => { const a = nwsFloodFor(x) || nwsFloodFor(x, Date.now(), Date.now() + NWS_AHEAD); return { ev: a ? a.ev : '', red: !!a && nwsFloodRank(a) > 1 }; };
      for (const b of B) out['b:' + b.id.replace(/_/g, '-')] = { note: say(nwsNote(b)), flood: say(nwsFloodNote('beach', b), true), wet: wet(b), on: !!nwsFor(b), name: b.name };
      for (const [t, kind, l] of [['t', 'hike', HIKES], ['a', 'act', ACTS]]) for (const x of l) {
        const p = nwsPlace(x), h = nwsPlaceNote(kind, x), b = x.beach_id && B.find((y) => y.id === x.beach_id);
        out[`${t}:${x.id.replace(/_/g, '-')}`] = { note: say(h), flood: say(h, true), wet: wet(b || x), on: !!(p && p.a), name: x.name, beach: x.beach_id ? 'b:' + x.beach_id.replace(/_/g, '-') : '' };
      }
      const g = nwsBig(); if (g) out.big = { note: say(nwsBigNote(g)), on: !!nwsHalt() };          // the notice every card of the island has under a tsunami or a storm alert
      const f = nwsFloodArea(null); if (f && f.ev === 'Flash Flood Warning') out.flash = { note: say(nwsFloodAreaNote(null), true), part: f.area.length > 0 };          // in force on the island
      WATER.d = keep; return out;
    }, lang);
    for (const [k, v] of Object.entries(got)) (APP[`${lang} ${d.id}`] ||= {})[`${isl} ${k}`] = v;
  }
  await ctx.close();
})));
for (const p of pages) if (!APP[' follows'][p.own]) p.own = null;          // /today/dangerous-beaches is no beach
lap('the app read');

// ── The pages on those days ─────────────────────────────────────────────────
const JS = Object.fromEntries(['/live-map.js', '/assets/page-alert.js', '/assets/page-alert-ja.js', '/assets/page-alert-hi.js'].map((f) => [f, read(f)])), at = Object.fromEntries(pages.map((p) => [p.u, p])), outside = new Set();
const feedOf = (d, age = 0) => JSON.stringify({ at: new Date(Date.parse(d.now) - age).toISOString(), features: d.features });
// The answer on an island's landing page is written by the daily job, here with an alert that is long over.
const old = (h) => h.replace(/(<div id="island-summary">(?:<h2>.*?<\/h2>)?)/, '$1<div class="cn-alert"><b>High Surf Warning until 6 PM HST Friday, December 18.</b></div>');
async function tab(d, { keep = false, tick = false, readings = false } = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block' }), page = await ctx.newPage(), s = { day: d, feed: feedOf(d) }; page.errs = [];
  if (tick) await page.clock.install({ time: new Date(d.now) }); else await page.clock.setFixedTime(new Date(d.now));
  if (!keep) await page.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
  page.on('pageerror', (e) => page.errs.push(e.message));
  await page.route('**/*', (r) => {
    const q = r.request(), u = new URL(q.url());
    if (u.host !== 'os.test') { if (!/fonts\.g|posthog/.test(u.host)) outside.add(u.href); return r.abort(); }
    // A beach page and a page with the calm list ask us for their readings too. Here they get none.
    if (readings && u.pathname === '/api/wx' && /^\?k=beaches&island=\w+$/.test(u.search)) return r.abort();
    if (u.pathname === '/api/wx') { ok(u.search === '?k=alerts', `asked for ${u.href}`); return s.feed ? r.fulfill({ contentType: 'application/json', body: s.feed }) : r.abort(); }
    if (JS[u.pathname]) return r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: JS[u.pathname] });
    if (q.resourceType() === 'document' && q.frame() === page.mainFrame() && at[u.pathname]) return r.fulfill({ contentType: 'text/html; charset=utf-8', body: old(at[u.pathname].html) });
    return r.abort();
  });
  // The clock goes on by `min` minutes, the last six in steps of three seconds: the answer to a check that falls due there comes in
  // before the check gives up on it.
  const go = async (min) => { if (min > 6) await page.clock.runFor((min - 6) * 6e4); for (let i = 0; i < 120; i++) { await page.clock.runFor(3000); await page.waitForTimeout(12); } };
  return { page, s, go, close: () => ctx.close() };
}
const LOOK = () => {
  const b = document.querySelectorAll('#page-alert'), n = document.getElementById('alerts-now'), h1 = document.querySelector('h1');
  return { n: b.length, under: !b[0] || (b[0].previousElementSibling === h1 ? !(b[0].nextElementSibling || h1).matches('.sub') : b[0].previousElementSibling.matches('.sub') && b[0].previousElementSibling.previousElementSibling === h1), hidden: !b[0] || b[0].hasAttribute('data-nosnippet'),
    box: b[0] ? [...b[0].children].map((x) => ({ red: !x.classList.contains('cn-wait'), html: x.innerHTML, css: getComputedStyle(x).borderLeftStyle })) : [], now: n ? n.innerHTML : '', old: document.querySelectorAll('#island-summary .cn-alert').length };
};
let mute = 0;            // pages whose alerts never came: after five of them the script is broken, and the rest is not waited for
async function show(t, u, d = t.s.day) {
  await t.page.goto('https://os.test' + u, { waitUntil: 'domcontentloaded' });
  await t.page.waitForFunction((x) => { try { return JSON.parse(localStorage.getItem('os_nws_v1')).at === x; } catch (e) { return false; } }, Date.parse(d.now), { timeout: mute > 5 ? 800 : 15000, polling: 15 }).catch(() => { mute++; fails.push(`${u} ${d.id}: the alerts never came`); });
  return t.page.evaluate(LOOK);
}

const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const EV = /^(High Surf (?:Advisory|Warning)) (?:until \w+ \w+ \d+, \d+(?::\d+)? [AP]M|from \w+ \w+ \d+, \d+(?::\d+)? [AP]M)/, seen = { own: 0, names: 0, count: 0, none: 0, big: 0, due: 0, lang: 0, flood: 0, floodLang: 0, flash: 0, flashNames: 0, floodNames: 0 };
const shown = {};        // the name a box prints -> the place, per island, from the app's own records
for (const [k, v] of Object.entries(APP[' follows'])) { const isl = k.split(' ')[0], s = v.name.replace(/\s*\([^)]*\)/g, '').replace(/\s+[\u2012-\u2014]\s+.*/, '').trim(); ((shown[isl] ||= {})[s] ||= []).push(k); shown[isl][v.name] ||= [k]; }
const real = (k, A) => { const v = A[k]; return v && v.beach ? `${k.split(' ')[0]} ${v.beach}` : k; };          // an activity that is a beach stands for it
/** The places a list in a sentence names, and how many more it counts. */
function places(names, p, w) {
  const more = / and (\d+) more (?:beaches|places) on this page$/.exec(names), whole = Object.keys(Object.assign({}, ...p.isl.map((i) => shown[i]))).sort((x, y) => y.length - x.length), got = [];
  for (let rest = more ? names.slice(0, more.index) : names, q; rest; rest = rest.slice(q.length).replace(/^(?:, | and )/, '')) {
    q = whole.find((z) => rest.startsWith(z) && /^(?:, | and |$)/.test(rest.slice(z.length))); if (!ok(q, `${w}: "${rest}" starts with no place of ours`)) break; got.push(q);
  }
  return [got, more ? +more[1] : 0];
}
const FFW = 'Flash Flood Warning', isFlood = (x) => /^(?:(?:Flash )?Flood |鉄砲水|洪水|अचानक बाढ़|बाढ़)/.test(x), MORE = /weather\.gov\/hfo|The latest from the Weather Service:|気象局の最新情報：|मौसम सेवा की ताज़ा जानकारी:/g;
/** The flood boxes of a page (l) beside what the app says on the cards of its places. to: the places it sends people to. */
function floods(p, l, w, A, EN, to) {
  const left = new Set(l), take = (f) => { const b = [...left].find(f); left.delete(b); return b; }, all = (b, s) => s.every((x) => b.t.includes(x)), text = l.map((b) => b.t).join(' | '), mine = p.own ? A[p.own] : null;
  /** Holds a list of names to the places of the page that fit. */
  const same = (names, set) => { const [got, more] = places(names, p, w), wrong = got.filter((q) => !set.some((k) => p.isl.some((i) => (shown[i][q] || []).includes(k)))); ok(!wrong.length && got.length + more === new Set(set.map((k) => EN[k].name)).size, `${w}: "${names}", on the page are ${set.map((k) => EN[k].name)}`); };
  if (mine && mine.flood.length) {
    seen[p.lang ? 'floodLang' : 'flood']++; const b = take((x) => all(x, mine.flood));
    if (ok(b, `${w}: the app says "${mine.flood.join(' ')}", the page "${text}"`)) { let rest = b.t; for (const s of mine.flood) rest = rest.replace(s, ''); ok(!rest.replace(MORE, '').replace(/[.\s]/g, ''), `${w}: says more than the app: "${rest}"`); ok(b.red === mine.wet.red, `${w}: ${b.red ? 'red' : 'amber'}, in the app it is not`); }
  }
  for (const i of p.isl) {
    const f = EN[i + ' flash']; if (!f || (mine && mine.wet.ev === FFW)) continue;
    seen.flash++; const b = take((x) => all(x, A[i + ' flash'].note.filter((s) => s !== 'It covers part of this island.')) && (p.lang || x.t.startsWith(`${FFW} for ${f.part ? 'part of ' : ''}${NAME[i]}. Keep away from streams.`))); if (!ok(b && b.red, `${w}: the ${FFW} on ${NAME[i]} is missing or not red: "${text}"`) || p.lang) continue;
    const set = to.filter((k) => k.startsWith(i + ' ') && EN[k].wet.ev === FFW), m = / On this page it covers, or comes close to, (.*?)\. A flash flood/.exec(b.t); if (ok(!!m === !!set.length, `${w}: ${set.length} places of the page in the area, it says "${b.t}"`) && m) { seen.flashNames++; same(m[1], set); }
  }
  const rest = p.lang ? [] : to.filter((k) => EN[k].wet.ev && EN[k].wet.ev !== FFW);
  for (const red of [true, false]) {
    const set = rest.filter((k) => EN[k].wet.red === red); if (!set.length) continue;
    seen.floodNames++; const b = take((x) => x.red === red); if (!ok(b, `${w}: ${set.map((k) => EN[k].name)} are under a flood alert, the page says "${text}"`)) continue;
    const lines = b.html.split('<br>').map(flat); ok(new Set(set.map((k) => EN[k].flood[2])).size === lines.length, `${w}: ${lines.length} lines for ${set.map((k) => EN[k].flood.slice(0, 3).join(' '))}`);
    for (const x of lines) {
      const m = /^(.*?) ((?:until|from) [^.]*? [AP]M )?at (or near )?(.*?)(, which lies? by a stream)?\. (?=Turn|Stay|Do not|Keep|Be|If)/.exec(x); if (!ok(m, `${w}: no places in "${x}"`)) continue;
      const own = set.filter((k) => EN[k].wet.ev === m[1] && (!m[2] || EN[k].flood[2].includes(m[2].replace('from ', 'starts ').trim()))); ok(own.length && !!m[5] === (m[1] === 'Flood Watch'), `${w}: "${x.slice(0, 200)}"`); same(m[4], own);
    }
  }
  ok(!left.size, `${w}: a flood box nothing on the page asks for: ${[...left].map((b) => b.t)}`);
}
function check(p, d, r) {
  const w = `${p.u} ${d.id}`, A = APP[`${p.lang} ${d.id}`], EN = APP[` ${d.id}`], text = r.box.map((b) => flat(b.html)), month = +new Date(Date.parse(d.now) - 36e6).getUTCMonth();
  ok(r.n === (r.box.length ? 1 : 0) || (r.n === 1 && !r.box.length), `${w}: ${r.n} boxes`); ok(r.under, `${w}: the box is not right under the title`); ok(r.hidden, `${w}: the box can be quoted in search`); ok(!r.old, `${w}: the alert that was written into the island answer still stands`);
  ok(r.box.every((b) => b.css === 'solid'), `${w}: the box has no style`); ok(!text.some((x) => /\bno (?:high )?(?:surf|nws|alert|advisor|warning)/i.test(x)), `${w}: says that there is none: ${text}`); ok(!text.some((x) => /undefined|NaN|\{\w\}|12 AM/.test(x)), `${w}: ${text}`);
  if (p.lang) for (const x of r.box) { const left = flat(x.html).replace(/weather\.gov\/hfo|tsunami\.coast\.noaa\.gov|\((?:[A-Z]\w+ )+\w+\)|\d+(?::\d+)? [AP]M|\bmph\b/g, '').match(/[A-Za-z]{3,}/g); ok(!left, `${w}: English left: ${left}`); }
  const wet = r.box.map((b) => ({ ...b, t: flat(b.html) })).filter((b) => isFlood(b.t)), off = (p.month && p.month !== MONTHS[month]) || (p.season === 'winter' && month > 3 && month < 9) || (p.season === 'summer' && (month < 3 || month > 9));
  const linked = [...new Set(p.links.map((k) => real(k, EN)))].filter((k) => EN[k] && p.isl.includes(k.split(' ')[0]));
  floods(p, wet, w, A, EN, p.own || p.month || off || p.u === SURF || p.kind === 'place' || /tab=food/.test(p.view) ? [] : linked);
  if (p.u === SURF) { ok(wet.length === r.box.length, `${w}: has the box of the other pages as well`); return; }
  // Tsunami and storm alerts, in the words of the notice every card of the island has.
  const card = (i, a = A) => (a[i + ' big'] || { note: [] }).note, halt = p.isl.filter((i) => EN[i + ' big'] && EN[i + ' big'].on), watch = p.isl.filter((i) => EN[i + ' big'] && !EN[i + ' big'].on);
  const said = text.filter((x) => !isFlood(x) && (p.lang ? /津波|ハリケーン|熱帯暴風雨|सुनामी|हरिकेन|तूफ़ान/.test(x) && !/^(?:高波|ऊँची लहर)/.test(x) : /^(?:Tsunami|Hurricane|Tropical Storm)/.test(x)));
  ok(!!said.length === !!(halt.length + watch.length), `${w}: ${said.length ? 'speaks of a tsunami or storm alert that is not there' : 'does not name the alert of ' + halt.concat(watch)}: ${text}`);
  for (const i of halt.concat(watch)) {
    seen.big++; const c = card(i);
    ok(said.some((x) => x.includes(c[1].replace(/[.。।]$/, '')) && c.every((s) => x.includes(s))), `${w}: not what the card says, "${c.join(' ')}": ${said}`);
    if (!p.lang) ok(said.some((x) => new RegExp(`^${c[0]} for [^.]*${NAME[i]}`).test(x)), `${w}: does not say that it is for ${NAME[i]}: ${said}`);
    if (halt.includes(i)) ok(r.box.length && r.box[0].red, `${w}: the alert is not red`);
  }
  if (p.isl.length === 1) ok(said.length <= 1, `${w}: ${said.length} boxes for one island: ${said}`);
  if (!p.lang) for (const i of ISLES.filter((x) => !halt.concat(watch).includes(x))) ok(!said.some((x) => x.split('.')[0].includes(NAME[i])), `${w}: names ${NAME[i]}, which has no such alert`);
  const open = p.isl.filter((i) => !halt.includes(i)), surf = r.box.filter((b) => !said.includes(flat(b.html)) && !isFlood(flat(b.html))), line = surf.map((b) => flat(b.html));
  const row = r.box.map((b) => { const x = flat(b.html); return said.includes(x) ? 'B' : !isFlood(x) ? 'S' : b.red ? 'R' : 'A'; }).join(''); ok(/^(?:B+S*R*A*|R*S*A*)$/.test(row), `${w}: the boxes stand as ${row} (B storm, S surf, R flood warning, A flood advisory or watch)`);
  // The page of one place.
  if (p.own && A[p.own]) {
    const c = A[p.own], note = watch.length ? c.note.filter((s) => !card(watch[0]).includes(s)) : c.note, has = open.length && note.length;
    if (!has) { seen.none++; ok(!line.length, `${w}: the card in the app says nothing, the page "${line}"`); return; }
    seen[p.lang ? 'lang' : 'own']++;
    if (!ok(line.length === 1, `${w}: the app says "${note.join(' ')}", the page ${line.length ? line : 'nothing'}`)) return;
    let rest = line[0]; for (const s of note) { ok(rest.includes(s), `${w}: "${s}" of the app is missing: ${line[0]}`); rest = rest.replace(s, ''); }
    ok(!rest.replace(/weather\.gov\/hfo/, '').replace(/The latest from the Weather Service:|気象局の最新情報：|मौसम सेवा की ताज़ा जानकारी:/, '').replace(/[.\s]/g, ''), `${w}: says more than the app: "${rest}"`);
    ok(surf[0].red === c.on, `${w}: ${surf[0].red ? 'red' : 'amber'}, in the app ${c.on ? 'red' : 'amber'}`); return;
  }
  if (p.own || p.kind === 'place' || /tab=food/.test(p.view)) { seen.none++; ok(!line.length, `${w}: a place away from the sea, a restaurant list or a market says "${line}"`); return; }
  if (off) { seen.none++; ok(!line.length, `${w}: another time of the year, and it says "${line}"`); return; }
  // How many beaches of each island are under one, from the app.
  const n = (i, due) => Object.entries(EN).filter(([k, v]) => k.startsWith(i + ' b:') && (due ? !v.on && /^High Surf .* starts |starts \w+ \w+ \d/.test(v.note.join(' ')) : v.on)).length, m = (i) => Object.keys(EN).filter((k) => k.startsWith(i + ' b:')).length;
  const on = open.filter((i) => n(i)), due = on.length ? [] : open.filter((i) => n(i, true)), counts = line.filter((x) => (p.lang ? /か所中|में से/.test(x) : / of our \d+ beaches on /.test(x)));
  for (const x of counts) {
    seen.count++; const l = on.length ? on : due;
    if (!p.lang) { ok(l.every((i) => x.includes(`${n(i, !on.length)} of our ${m(i)} beaches on ${NAME[i]}`)) && (x.match(/ of our \d+ beaches on /g) || []).length === l.length, `${w}: "${x}", the app has ${l.map((i) => `${NAME[i]} ${n(i, !on.length)}/${m(i)}`)}`); ok(x.startsWith('High surf alerts ' + (on.length ? 'are in effect' : 'start within 24 hours')), `${w}: "${x}"`); }
    else ok(l.every((i) => new RegExp(p.lang === 'ja' ? `${m(i)}か所中${n(i, !on.length)}か所` : `${m(i)} में से ${n(i, !on.length)} बीच`).test(x)), `${w}: "${x}", the app has ${l.map((i) => `${NAME[i]} ${n(i, !on.length)}/${m(i)}`)}`);
  }
  if (p.lang) { ok(line.length <= 1, `${w}: ${line.length} lines about surf`); if (/^\/(ja|hi)\/?$|beaches$|snorkel|first-time/.test(p.u)) ok(!!line.length === !!(on.length + due.length), `${w}: a page about the beaches says "${line}" with ${on.length + due.length} islands under an alert`); return; }
  // The places the page links to: every one under an alert is named or counted, and no other.
  const far = linked.filter((k) => !halt.includes(k.split(' ')[0])), label = (k) => EN[k].name;
  const under = p.month ? [] : far.filter((k) => EN[k].on), later = p.month ? [] : far.filter((k) => !EN[k].on && /High Surf \w+ starts/.test(EN[k].note.join(' '))), named = surf.filter((b) => !counts.includes(flat(b.html)));
  for (const [set, red] of [[under, true], [later, false]]) {
    const b = named.filter((x) => x.red === red); if (!ok(b.length === (set.length ? 1 : 0), `${w}: ${set.length} places ${red ? 'under an alert' : 'with one to come'} (${set.map(label)}), ${b.length} boxes: ${line}`) || !b.length) continue;
    seen[red ? 'names' : 'due']++; const got = []; let more = 0;
    for (const g of b[0].html.split(/<br>/)) {
      const x = flat(g), e = EV.exec(x), l = / at (.*?)\. |(?<= at )(.*)\.$/.exec(x.replace(/^.*?<\/b>/, '')); if (!ok(e, `${w}: no alert with its time in "${x}"`)) continue;
      const [names, extra] = places(x.slice(x.indexOf(' at ') + 4).split(/\.(?: Stay| Surf|$)/)[0], p, w); more += extra;
      for (const q of names) {
        got.push(q); const k = set.find((z) => p.isl.some((i) => (shown[i][q] || []).includes(z))); ok(k && EN[k].note.join(' ').includes(e[1]), `${w}: "${q}" stands under "${e[0]}", the app says ${k ? EN[k].note.slice(0, 3) : 'nothing of it'}`);
      }
    }
    ok(new Set(got).size + more === new Set(set.map(label)).size, `${w}: ${new Set(got).size} named and ${more} more, ${new Set(set.map(label)).size} on the page: ${set.map(label)}`);
    if (red) ok(/Stay out of the water(?: and well back from the shore)? there, even if it looks calm\./.test(flat(b[0].html)) && b[0].html.includes(`href="${SURF}"`) && /well back/.test(flat(b[0].html)) === set.some((k) => !/ b:/.test(k)), `${w}: ${flat(b[0].html)}`);
  }
  const sea = /^(hub|map|shore|season)$/.test(p.kind) || p.month || /beach|surf|snorkel|tide|jelly|turtle|seal|haena|na-pali|kalalau|days?-on|first-time|brown-water/.test(p.u) || p.u === '/hawaii/';
  ok(counts.length === (sea && !under.length && (on.length || (due.length && !later.length)) ? 1 : 0), `${w}: ${counts.length} counts, ${under.length} places under an alert, ${on.length} islands with one, ${line}`);
  if (!line.length) seen.none++;
}

// Every page on the day with the most in it, then a sample of each kind on all the others.
const pick = (l, n) => l.filter((_, i) => i % Math.max(1, Math.floor(l.length / n)) === 0).slice(0, n), kinds = [...new Set(pages.map((p) => p.lang + p.kind))];
const watchlist = ['/kauai/trails/kalalau-2mi', '/kauai/trails/mahaulepu-trail', '/kauai/activities/spouting-horn', '/oahu/trails/kaena-point-north', '/oahu/activities/kaena-point-trail', '/maui/trails/kapalua-coastal', '/kauai/near/hanalei', '/oahu/near/haleiwa', '/hawaii/lifeguarded-beaches', '/hawaii/', '/hawaii-map/', '/seasons/', '/seasons/oahu-beaches-in-winter', '/seasons/kauai-beaches-in-summer', '/guide/kauai-in-december', '/maui/guide/maui-in-july', '/today/dangerous-beaches', '/kauai/', '/ja/', '/hi/beaches', '/ja/oahu/pokai_bay', '/hi/kauai/anini', SURF];
const jobs = DAYS.flatMap((d) => {
  const full = d.id === 'follows', l = full ? pages : [...new Set([...watchlist.map((u) => at[u]).filter(Boolean), ...pages.filter((p) => p.own && (!p.lang && /High Surf/.test(APP[` ${d.id}`][p.own].note.join(' ')) || APP[` ${d.id}`][p.own].flood.length)), ...kinds.flatMap((k) => pick(pages.filter((p) => p.lang + p.kind === k), 3))])];
  const mine = l.filter((p) => only.test(p.u) && (!p.lang || LANG_DAYS.includes(d.id))), out = []; for (let i = 0; i < mine.length; i += 60) out.push([d, mine.slice(i, i + 60)]); return out;
});
for (const u of watchlist) ok(at[u], `${u} is not among the pages`);
let opened = 0;
await pool(jobs.map(([d, l]) => async () => {
  const t = await tab(d);
  for (const p of l) {
    const r = await show(t, p.u); opened++; check(p, d, r);
    if (p.u === SURF) statewide(d, r.now, true);
    if (t.page.errs.length) fails.push(`${p.u}: page error ${t.page.errs.splice(0)[0]}`);
  }
  await t.close();
}));
ok(part || seen.own > 40 && seen.names > 150 && seen.count > 100 && seen.none > 400 && seen.big > 150 && seen.due > 40 && seen.lang > 80 && seen.flood > 60 && seen.floodLang > 50 && seen.flash > 100 && seen.flashNames > 10 && seen.floodNames > 20, `too little was seen for the checks above to prove much: ${JSON.stringify(seen)}`);
lap(`${opened} pages opened`);

// ── The statewide page ──────────────────────────────────────────────────────
function statewide(d, html, live) {
  const w = `${SURF} ${d.id}${live ? '' : ', as the daily job writes it'}`, EN = APP[` ${d.id}`], part = html.split('<h3>'), got = {};
  for (const s of part.slice(1)) { const isl = ISLES.find((i) => s.startsWith(NAME[i] + '</h3>')); ok(isl && !got[isl], `${w}: a part for "${s.slice(0, 20)}"`); got[isl] = s; }
  for (const i of ISLES) {
    const halt = EN[Object.keys(EN).find((k) => k.startsWith(i + ' b:'))], b = Object.entries(EN).filter(([k]) => k.startsWith(i + ' b:')), stop = halt.on && !/^High Surf/.test(halt.note[0]);
    const need = stop ? [] : b.filter(([, v]) => v.on || v.note.some((s) => /High Surf \w+ starts/.test(s))).map(([k]) => HUB[i] + k.split('b:')[1].replace(/-/g, '_')).sort();
    const links = [...(got[i] || '').matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]).sort();
    ok(JSON.stringify(links) === JSON.stringify(need), `${w}: ${NAME[i]} has ${links.length} beaches, the app ${need.length}: ${links.filter((x) => !need.includes(x)).concat(need.filter((x) => !links.includes(x)))}`);
    if (live) for (const l of links) ok(file(l), `${w}: ${l} is no page`);
    // Each box: its color, and the alert it names, is the one of its beaches.
    for (const g of (got[i] || '').split('<div class="cn-alert').slice(1)) { const red = !g.startsWith(' cn-wait'), x = flat('<' + g).replace(/^[^>]*>/, ''), e = EV.exec(x); ok(e && / for [\w, ]+ facing shores\. |M\. /.test(x), `${w}: "${x.slice(0, 120)}"`);
      for (const [, l] of g.matchAll(/href="\/[^"]*\/([\w-]+)"/g)) { const v = EN[`${i} b:${slug(l)}`]; ok(v && v.on === red && e && v.note.join(' ').includes(e[1]), `${w}: ${l} under "${e && e[0]}", the app says ${v && v.note.slice(0, 2)}`); } }
  }
  const bare = html.replace(/<p[^>]*data-nosnippet\b[^>]*>.*?<\/p>/g, ''), any = Object.entries(EN).some(([k, v]) => !k.endsWith(' flash') && (v.on || v.note.length));
  ok(!/\bNo high|\bNone\b/i.test(flat(bare)), `${w}: says that there is none where search can quote it: ${flat(bare).slice(0, 300)}`); ok(!any === / beaches when this was read/.test(flat(html)), `${w}: ${any ? 'there is an alert' : 'there is none'}, and it says "${flat(html).slice(0, 200)}"`);
  ok(/read,? at \d+:\d\d [AP]M on \w+day, \w+ \d+, \d{4}, Hawaiʻi time/.test(flat(html)), `${w}: no time it was read`);
  if (/tsunami|storm|hurricane/i.test(flat(html))) ok(live ? /Leave the shore now|Stay away from the shore|Use caution today|Stay off the beach|Be ready to leave/.test(html) : /When this was read, at [^<]* was in effect for/.test(html), `${w}: ${flat(html).slice(0, 300)}`);
}
const P = make(''), LEAD = /^\w{3} \d+: NWS High Surf .* \(read \d+:\d\d [AP]M HST\)\. $/;
for (const d of DAYS) {
  const now = Date.parse(d.now), al = P.nwsRead({ features: d.features }).filter((a) => a.to > now), l = lead(P, al, now), EN = APP[` ${d.id}`];
  statewide(d, P.alertsNow(al, now, now, false), false);
  const surf = ISLES.filter((i) => Object.entries(EN).some(([k, v]) => k.startsWith(i + ' b:') && /High Surf/.test(v.note.join(' ')) && !(v.on && !/^High Surf/.test(v.note[0]))));
  ok(surf.length ? LEAD.test(l) && ISLES.every((i) => l.includes(NAME[i]) === surf.includes(i)) && !/tsunami|storm|hurricane/i.test(l) : l === '', `${d.id}: the start of the search description is "${l}", the app has surf alerts on ${surf}`);
}
const told = P.nwsRead({ features: by.follows.features }), f0 = Date.parse(by.follows.now);
ok(lead(P, told, f0) === 'Dec 27: NWS High Surf Advisory until Sun Dec 27, 11:59 PM, then a High Surf Warning until Mon Dec 28, 11:59 PM on Kauaʻi, Maui and Oʻahu; High Surf Advisory until Mon Dec 28, 11:59 PM on Hawaiʻi Island (read 8:00 AM HST). ', `the start of the search description of Dec 27: ${lead(P, told, f0)}`);
ok(/<h3>Kauaʻi<\/h3><div class="cn-alert"><b>High Surf Advisory until Sun Dec 27, 11:59 PM, then a High Surf Warning until Mon Dec 28, 11:59 PM for north facing shores\.<\/b> 12 of our 32 beaches there: /.test(P.alertsNow(told, f0, f0, false)), 'the answer of Dec 27 for Kauaʻi is not the one read by hand');

// ── The pages with an alert line of their own ───────────────────────────────
{
  const t = await tab(by.follows, { readings: true }); let asked = '';
  for (const u of ['/today/hanalei', '/maui/today/honolua_bay', '/today/', '/kauai/beaches/kauai-snorkel-conditions-today']) {
    const p = all.find((x) => x.u === u); at[u] = p; t.page.on('request', (r) => { if (/page-alert/.test(r.url())) asked = r.url(); });
    ok(/live-map\.js/.test(p.html) || /calm-now/.test(p.html), `${u}: not the page it was`); await t.page.goto('https://os.test' + u, { waitUntil: 'load' }); ok(!asked && !(await t.page.evaluate(LOOK)).n, `${u} has its own alert line and loads ${asked}`);
  }
  await t.close();
}

// ── A check that fails, and a page that stays open ──────────────────────────
const F = by.follows, KAL = '/kauai/trails/kalalau-2mi';
await Promise.all([async () => {
  const t = await tab(F);
  for (const [name, feed] of [['failed', null], ['malformed', '{"at":"x"}'], ['empty', '{}'], ['old', feedOf(F, 50 * 6e4)]]) for (const u of [KAL, '/kauai/near/hanalei', '/ja/kauai/hanalei', '/kauai/', SURF]) {
    t.s.feed = feed; const came = (ev) => t.page.waitForEvent(ev, { predicate: (r) => r.url().includes('/api/wx'), timeout: 5000 }).then(() => true, () => false), w = came('requestfinished'), x = came('requestfailed');
    await t.page.goto('https://os.test' + u, { waitUntil: 'load' }); ok(await Promise.race([w, x]), `${u}: it never asked for the alerts`); await t.page.waitForTimeout(60); const r = await t.page.evaluate(LOOK), was = /<section class="grp" id="alerts-now">([\s\S]*?)<\/section>/.exec(at[u].html);
    ok(!r.box.length, `${u}: after a ${name} check it says "${r.box.map((b) => flat(b.html))}"`); if (was) ok(flat(r.now) === flat(was[1]), `${u}: a ${name} check changed the answer`);
  }
  ok(!t.page.errs.length, `page error after a failed check: ${t.page.errs[0]}`); await t.close();
}, async () => { // kept on the phone: the last answer again without a connection, and gone when the alert is over
  const t = await tab(F, { keep: true }); await show(t, KAL); t.s.feed = null;
  const again = async (now, u) => { await t.page.clock.setFixedTime(new Date(now)); await t.page.goto('https://os.test' + u, { waitUntil: 'load' }); await t.page.waitForTimeout(60); return (await t.page.evaluate(LOOK)).box.map((b) => flat(b.html)).join(' '); };
  ok(/High Surf Advisory is in effect until Sun Dec 27, 11:59 PM/.test(await again('2026-12-27T20:00:00-10:00', KAL)), 'without a connection the last answer is not shown again'); ok(/^High Surf Warning\./.test(await again('2026-12-28T09:00:00-10:00', KAL)), 'the Warning that follows is not shown the next morning');
  ok(/High Surf Warning/.test(await again('2026-12-28T09:00:00-10:00', '/kauai/near/hanalei')), 'another page does not know the last answer'); ok(!(await again('2026-12-29T09:00:00-10:00', KAL)), 'an alert that is over is still shown'); await t.close();
}, async () => { // open while the hours go by
  const start = { ...by.not_started, id: 'not_started', now: '2026-12-22T17:02:30-10:00' }, t = await tab(start, { tick: true }), box = async () => (await t.page.evaluate(LOOK)).box.map((b) => (b.red ? 'red ' : 'amber ') + flat(b.html)).join(' ');
  await show(t, KAL, start); await t.page.waitForTimeout(80); ok(/^amber High Surf Advisory\. A National Weather Service High Surf Advisory starts Wed Dec 23, 6 AM\./.test(await box()), `before it starts: ${await box()}`);
  // The checks fall at 2 and 7 minutes past, the start of the alert between two of them.
  t.s.feed = null; await t.go(777); ok(/^amber/.test(await box()), `half a minute before it starts: ${await box()}`); await t.page.clock.runFor(45e3); ok(/^red/.test(await box()), `the page is late: a few seconds after the start it says ${await box()}`);
  t.s.feed = JSON.stringify({ at: '2026-12-23T16:05:00Z', features: start.features }); await t.go(6); ok(/^red High Surf Advisory\. A National Weather Service High Surf Advisory is in effect/.test(await box()), `after it started: ${await box()}`);
  t.s.feed = JSON.stringify({ at: '2026-12-23T16:10:00Z', features: [] }); await t.go(6); ok(!(await box()), `called off, and the page still says ${await box()}`);
  t.s.feed = JSON.stringify({ at: '2026-12-23T16:16:00Z', features: start.features }); await t.go(6); ok(/^red High Surf Advisory/.test(await box()), `issued while the page was open, and it says "${await box()}"`); ok(!t.page.errs.length, `page error: ${t.page.errs[0]}`); await t.close();
}, async () => { // a flash flood warning: kept on the phone for the next page as well, and gone from an open page the minute it ends
  const W = { ...flood[0], id: 'flood 1' }, t = await tab(W, { tick: true, keep: true }), box = async () => (await t.page.evaluate(LOOK)).box.map((b) => (b.red ? 'red ' : 'amber ') + flat(b.html)).join(' ');
  await show(t, '/kauai/near/hanalei', W); ok(/^red Flash Flood Warning for part of Kauaʻi\./.test(await box()), `under a flash flood warning: ${await box()}`);
  t.s.feed = null; await t.page.goto('https://os.test' + KAL, { waitUntil: 'load' }); await t.page.waitForTimeout(60); const own = /^red Flash Flood Warning\. Keep away from streams\. A National Weather Service Flash Flood Warning is in effect until Tue Jan 12, 12:15 PM\./;
  ok(own.test(await box()), `without a connection the next page says: ${await box()}`); await t.go(134); ok(own.test(await box()), `a minute before its end: ${await box()}`);
  await t.page.clock.runFor(9e4); ok(!(await box()), `it is over, and the page still says ${await box()}`); ok(!t.page.errs.length, `page error: ${t.page.errs[0]}`); await t.close();
}].map((f) => f()));
ok(!outside.size, `asked elsewhere: ${[...outside].slice(0, 5)}`);

await br.close(); srv.close();
console.log(`pages            ${pages.length} with the alert script, ${opened} openings on ${DAYS.length} days\nseen             ${seen.own + seen.lang} pages of one place under an alert (${seen.lang} in Japanese or Hindi), ${seen.names} with names, ${seen.due} with one to come, ${seen.count} counts, ${seen.big} tsunami or storm boxes, ${seen.none} without a surf line\nfloods           ${seen.flood + seen.floodLang} pages of one place under a flood alert (${seen.floodLang} in Japanese or Hindi), ${seen.flash} flash flood boxes for an island, ${seen.flashNames} of them with names, ${seen.floodNames} pages that name places under another one`);
console.log(fails.length ? `\nFAIL ${fails.length} of ${checks} checks\n${[...new Set(fails)].slice(0, 30).map((f) => '  ' + f.slice(0, 700)).join('\n')}` : `\nPASS ${checks} checks`);
process.exit(fails.length ? 1 : 0);
