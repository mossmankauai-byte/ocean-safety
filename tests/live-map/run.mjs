/* The live map on our own pages: scripts/live_map.py writes the box, live-map.js brings the map in, and OS_PAGE in
 * index.html is the app inside it. Opens the real pages at the live site's own address, served from this folder.
 *
 *   node tests/live-map/run.mjs [--all] [--only=<text>]
 * About 20 seconds. --all opens every different view (two minutes). --only opens the views of the pages with that text
 * in their address, and nothing else.
 *
 * 1. Every page that should have the map has it, and opens it on something the app knows: a beach, shore, filter, tab
 *    or place of that island, with pins on the screen. A page about one place shows that place's pin with its name, and
 *    no other pin over it. A page that is a list shows the places of the list and no others. A closed trail says so above the map.
 * 2. Half of the browsers see it. The letter is drawn once and kept, ?lm= picks one, and with storage off the page is as
 *    it was. /hawaii-map/, the beach maps to print and the trail, activity and market pages show the map to everyone.
 * 3. The map comes after the page: not before the page has loaded, not while it is far below the screen, and on a line
 *    that saves data only when asked for. Nothing on the page moves when it arrives.
 * 4. Reading is not using. A swipe or the wheel over the map scrolls the page and nothing is counted. The first tap,
 *    click or drag counts once, and from then on the map moves under the finger.
 * 5. The counter still knows where the visit came from, and the half that sees no map is counted as such.
 * 6. Pages about all four islands: the island links change the map in place, and the reader's own island comes first.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), T0 = Date.now();
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; };
const say = (t) => console.log(`${((Date.now() - T0) / 1000).toFixed(0).padStart(3)} s  ${t}`);
const SITE = 'https://oceansafety.app', PHONE = { viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true }, DESK = { viewport: { width: 1100, height: 800 } };
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

// A page of the site as a browser gets it. Outside requests are refused, so PostHog's loader keeps a list of what would be sent.
async function visit(url, { screen = PHONE, ctx, init, arg, hold } = {}) {
  ctx ||= await br.newContext({ serviceWorkers: 'block', timezoneId: 'Pacific/Honolulu', userAgent: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36', ...screen });
  const page = await ctx.newPage(); page.errs = []; page.frames_asked = [];
  page.on('pageerror', (e) => page.errs.push(e.message));
  await page.route('**/*', async (r) => {
    const u = new URL(r.request().url()); if (u.origin !== SITE) return r.abort();
    if (u.searchParams.get('ref') === 'w-page') page.frames_asked.push(u.search);
    if (hold && u.pathname === hold.path) await hold.until;
    if (u.pathname === '/api/wx' && u.searchParams.get('k') === 'alerts') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: new Date().toISOString(), features: [] }) });
    let f = path.join(root, decodeURIComponent(u.pathname)); if (u.pathname.endsWith('/')) f = path.join(f, 'index.html');
    if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TYPE[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    window.__moved = 0; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__moved += e.value; })).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
  });
  if (init) await page.addInitScript(init, arg);
  await page.goto(SITE + url, { waitUntil: 'load' }); return page;
}
const box = (p) => p.evaluate(() => { const e = document.getElementById('live-map'), b = e.querySelector('.lm-box').getBoundingClientRect(); return { on: !e.hidden, y: b.top + scrollY, h: b.height, w: b.width, wide: document.documentElement.scrollWidth, half: localStorage.getItem('os_lm') }; });
const bring = (p) => p.evaluate(() => document.querySelector('.lm-box').scrollIntoView({ block: 'center' }));
async function app(p) {   // the app in the page's box, once its pins are drawn
  await bring(p); const el = await p.waitForSelector('.lm-box iframe', { state: 'attached', timeout: 15000 }), fr = await el.contentFrame();
  await fr.waitForFunction(() => window._mapPainted && document.querySelector('.leaflet-marker-icon'), null, { timeout: 30000, polling: 100 });
  await p.waitForSelector('.lm-on', { timeout: 15000 }); await p.waitForTimeout(700); return fr;
}
const sent = (p) => p.evaluate(() => Array.from(window.posthog || []).filter((x) => x[0] === 'capture').map((x) => [x[1], x[2] || {}]));
const live = (fr) => fr.evaluate(() => { const send = posthog._i[0][1].before_send; return Array.from(posthog).filter((x) => x[0] === 'capture' && send({ properties: { ...x[2] } })).map((x) => x[1]); });
// Pins the reader can see: inside the map, above the shore bar and the tabs.
const pins = (fr) => fr.evaluate(() => { const top = document.getElementById('map').getBoundingClientRect().top, foot = document.getElementById('tabs').getBoundingClientRect().top;
  const inside = (x) => { const b = x.getBoundingClientRect(); return b.width > 0 && b.left > 0 && b.right < innerWidth && b.top > top && b.bottom < foot; };
  return [...document.querySelectorAll('.leaflet-marker-icon')].filter((e) => { const g = e.querySelector('.mkw'); return g && e.style.display !== 'none' && inside(g.firstElementChild); }).map((e) => (e.querySelector('.mklbl') || e).textContent.trim()); });
const pool = async (jobs, n = 4) => { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const j = q.shift(); try { await j(); } catch (e) { fails.push(`${j.name || j.what || 'a case'} stopped: ${String(e.message).split('\n')[0]}`); } } })); };
const done = async (p, what) => { ok(!p.errs.length, `${what}: script errors ${p.errs.slice(0, 2)}`); await p.context().close(); };

// ── 1. every page ──
try { execFileSync('python3', ['-B', 'scripts/live_map.py', '--check'], { cwd: root, encoding: 'utf8' }); ok(true); } catch (e) { ok(false, `scripts/live_map.py --check: ${(e.stdout || '').slice(0, 600)}`); }
const pages = [...read('sitemap.xml').matchAll(/<loc>https:\/\/oceansafety\.app\/([^<]+)<\/loc>/g)].map((m) => ['.html', '/index.html', ''].map((x) => m[1].replace(/\/$/, '') + x).find((f) => fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).isFile())).filter(Boolean)
  .map((f) => ({ f, h: read(f) })).filter((p) => p.h.includes('id="live-map"')).map((p) => ({ f: p.f, shut: p.h.search(/<h2>(Closed|Partly closed|Check before you go)<\/h2>/) > p.h.indexOf('id="live-map"'), url: '/' + p.f.replace(/(index)?\.html$/, ''), q: new URLSearchParams(/data-view="([^"]+)"/.exec(p.h)[1].replace(/&amp;/g, '&')), all: / data-all/.test(p.h), n: p.h.split('id="live-map"').length - 1, css: p.h.split('id="lm-css"').length - 1 }));
ok(pages.length >= 830 && pages.every((p) => p.n === 1 && p.css === 1), `${pages.length} pages with the map, ${pages.filter((p) => p.n !== 1 || p.css !== 1).length} with the block twice or no style`);
const EVERYONE = /^(hawaii-map\/index|[\w-]+\/(beach-map|(trails|activities|markets)\/[\w-]+))\.html$/, wrong = pages.filter((p) => p.all !== EVERYONE.test(p.f));
ok(!wrong.length, `half of browsers or everyone, the wrong one on ${wrong.length} pages: ${wrong.slice(0, 5).map((p) => p.f)}`);
ok(!pages.some((p) => p.shut), `closed, and the page says so only under its map: ${pages.filter((p) => p.shut).map((p) => p.f).slice(0, 5)}`);
const KNOWS = {};
await pool(['kauai', 'maui', 'oahu', 'hawaii'].map((isl) => async () => {
  const p = await visit(`/?island=${isl}`); await p.waitForFunction(() => window._mapPainted, null, { timeout: 30000, polling: 100 });
  KNOWS[isl] = await p.evaluate(() => ({ side: ACTIVE.regions.map((r) => r.key), at: { beaches: B.map((b) => b.id), trails: HIKES.map((b) => b.id), family: ACTS.map((b) => b.id), food: FMARKETS.map((b) => b.id) }, pins: { beaches: B.map((b) => b.id), trails: HIKES.map((b) => b.id), family: ACTS.map((b) => b.id), food: FOODS.concat(FOOD_TRUCKS, DRINKS, LOCAL_CRAFTS, GROCERIES).map((b) => b.id) }, box: ACTIVE.geoBox, sub: Object.fromEntries(Object.entries(SUBTABS).map(([k, v]) => [k, v.items.map((i) => i.sub)])) })); await done(p, `the app on ${isl}`);
}));
const TAB = { trails: 'hikes', family: 'acts', food: 'shopping' };
for (const { f, q } of pages) {
  const K = KNOWS[q.get('island')]; if (!ok(K, `${f}: no island ${q.get('island')}`)) continue;
  const spot = (q.get('near') || q.get('ll') || '').split(',').map(Number);
  ok([...q.keys()].every((k) => ['island', 'at', 'near', 'll', 'side', 'show', 'tab', 'sub', 'pins'].includes(k)) && (!q.has('pins') || q.get('pins').split(',').every((id) => K.pins[q.get('tab') || 'beaches'].includes(id))) && (!q.has('at') || K.at[q.get('tab') || 'beaches'].includes(q.get('at'))) && (!q.has('side') || K.side.includes(q.get('side'))) && (!q.has('show') || K.sub.beaches.includes(q.get('show'))) &&
    (!q.has('tab') || (TAB[q.get('tab')] && (!q.has('sub') || K.sub[TAB[q.get('tab')]].includes(q.get('sub'))))) && (spot.length < 2 || (spot[0] > K.box.latMin - .05 && spot[0] < K.box.latMax + .05 && spot[1] > K.box.lonMin - .05 && spot[1] < K.box.lonMax + .05)), `${f}: the app does not know this view, ${q}`);
}
say(`${pages.length} pages, each on a view the app knows`);

// The views themselves: one of every kind, or with --all every different one.
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const seen = new Set(), pick = ONLY ? pages.filter((p) => p.url.includes(ONLY)) : pages.filter((p) => { const k = process.argv.includes('--all') ? String(p.q) : [...p.q.keys()].join() + (p.q.get('tab') || ''); return !seen.has(k) && seen.add(k); });
const HAZARD = ONLY ? [] : pages.filter((p) => ['/oahu/today/hanauma_bay', '/big-island/beaches/kau-beaches', '/kauai/near/grand-hyatt-kauai'].includes(p.url));
await pool([...new Set([...pick, ...HAZARD])].map((v) => Object.assign(async () => {
  // Not by ?lm=a: the island landing pages hand any address with a question mark on to the app.
  const p = await visit(v.url, { init: () => { if (window.parent === window) localStorage.setItem('os_lm', 'a'); } }), fr = await app(p), see = await pins(fr);
  ok(see.length, `${v.url}: no pin on the screen, ${v.q}`);
  if (v.q.has('at')) {
    // A closed trail says so behind its name. A market inside a shopping village is behind the village's own pin.
    const name = await fr.evaluate(([id, tab]) => { const r = ({ trails: HIKES, family: ACTS, food: FMARKETS }[tab] || B).find((b) => b.id === id), v = tab === 'food' && _venueCovers(r.venue, 'farmers') && VENUES.find((x) => x.id === r.venue); return v ? v.n || v.name : r.n; }, [v.q.get('at'), v.q.get('tab')]);
    const own = see.find((x) => x === name || x === `${name} (closed)`); ok(own, `${v.url}: ${name} is not on the map, only ${see}`);
    ok(await fr.evaluate((n) => [...document.querySelectorAll('.leaflet-marker-icon:not(.mk-nolbl) .mklbl')].some((e) => e.textContent.trim() === n && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden'), own || name), `${v.url}: the pin for ${name} has no name on it`);
    ok(!await fr.evaluate((n) => { const all = [...document.querySelectorAll('.leaflet-marker-icon')].filter((e) => e.querySelector('.mklbl') && e.style.display !== 'none'), mine = all.find((e) => e.querySelector('.mklbl').textContent.trim() === n), at = mine && mine.querySelector('.mklbl').getBoundingClientRect();
      return all.filter((e) => mine && e !== mine && +e.style.zIndex >= +mine.style.zIndex).some((e) => { const b = e.querySelector('.mkw').firstElementChild.getBoundingClientRect(); return b.width && b.left < at.right && b.right > at.left && b.top < at.bottom && b.bottom > at.top; }); }, own || name), `${v.url}: another pin lies over the name ${name}`);
  }
  ok(await fr.evaluate(() => { const [back, ...rest] = ['os-zone-back', 'layersBtn', 'cultureToggle'].map((id) => document.getElementById(id)).filter(Boolean).map((e) => e.getBoundingClientRect()); return !document.getElementById('os-zone-back') || rest.every((b) => !b.width || !back.width || b.left >= back.right || b.right <= back.left || b.top >= back.bottom || b.bottom <= back.top); }), `${v.url}: the button back to the island covers the map buttons`);
  if (v.q.has('near')) ok(await fr.evaluate(() => { const h = document.querySelector('.os-here'); return h && h.textContent.length > 2; }), `${v.url}: the place is not marked`);
  if (v.q.has('pins')) {   // a list: its places and no others, each inside the part of the map that nothing covers, and a tap on a filter ends it
    const tab = v.q.get('tab') || 'beaches', want = v.q.get('pins').split(',').sort().join(), of = `Object.values({ beaches: mkrs, trails: hikeMkrs, family: actMkrs, food: foodMkrs }.${tab})`, keys = of.replace('values', 'keys');
    const got = await fr.evaluate(`${keys}.sort().join()`); ok(got === want, `${v.url}: the page lists ${want}, its map holds ${got}`);
    const out = await fr.evaluate(`(() => { const s = map.getSize(), foot = document.getElementById('tabs').getBoundingClientRect().top - map.getContainer().getBoundingClientRect().top; return ${of}.map((m) => map.latLngToContainerPoint(m.getLatLng())).filter((c) => c.x < 0 || c.x > s.x || c.y < 0 || c.y > foot).length; })()`);
    ok(!out, `${v.url}: ${out} places of the list are off the map`);
    if (!ONLY || v.q.get('pins').includes('ft_')) {
      const id = v.q.get('pins').split(',').find((x) => x.startsWith('ft_')) || v.q.get('pins').split(',')[0];
      ok(await fr.evaluate(([id, tab]) => { ({ beaches: openSheet, trails: openHikeSheet, family: openActSheet, food: openFoodSheet })[tab](id); const on = document.getElementById('sheet').classList.contains('on'); closeSheet(); return on; }, [id, tab]), `${v.url}: no card opens for ${id}`);
    }
    await fr.evaluate(() => document.querySelector('#subtabs .subtab').click()); ok(await fr.evaluate(`${keys}.sort().join()`) !== want, `${v.url}: a tap on a filter leaves the list on the map`);
  }
  if (v.q.has('show')) ok(await fr.evaluate((s) => { const a = document.querySelector('#subtabs .subtab.on, #subtabs .subtab.active'); return document.getElementById('subtabs').offsetHeight > 20 && a && a.dataset.sub === s; }, v.q.get('show')), `${v.url}: the filter is not shown as picked`);
  if (v.url.endsWith('grand-hyatt-kauai')) ok(see.includes('Poipu'), `a hazard only beach covers Poʻipū near the Hyatt: ${see}`);
  await done(p, v.url);
}, { what: v.url })), 8);
say(`${new Set([...pick, ...HAZARD]).size} views opened, each with its pins in sight`);

if (!ONLY) await pool([
  async function halves() {   // ── 2 ──
    for (const [draw, want] of [[.2, 'a'], [.8, 'b']]) {
      let p = await visit('/today/hanalei', { init: (r) => { Math.random = () => r; }, arg: draw }), b = await box(p);
      ok(b.half === want && b.on === (want === 'a'), `drew ${draw}: half ${b.half}, map ${b.on}`);
      const ev = await sent(p); ok(ev.filter((e) => e[0] === 'page_map').length === 1 && ev.find((e) => e[0] === 'page_map')[1].half === want && ev.find((e) => e[0] === 'page_map')[1].kind === 'beach', `half ${want} is counted as ${JSON.stringify(ev)}`);
      const q = await visit('/guide/kauai-in-january', { ctx: p.context(), init: (r) => { Math.random = () => r; }, arg: 1 - draw }); ok((await box(q)).on === (want === 'a'), `half ${want} is not kept on the next page`);
      if (want === 'b') { await q.waitForTimeout(1500); ok(!q.frames_asked.length && !p.frames_asked.length, 'the half without the map still downloads it'); }
      await done(p, `half ${want}`);
    }
    let p = await visit('/today/hanalei?lm=b'); ok(!(await box(p)).on, '?lm=b shows the map'); await done(p, '?lm=b');
    p = await visit('/today/hanalei', { init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('off'); } }); } });
    ok(await p.evaluate(() => document.getElementById('live-map').hidden), 'storage off: the map is shown, and would be drawn again on every page'); await p.context().close();
    p = await visit('/hawaii-map/?lm=b'); ok((await box(p)).on, '/hawaii-map/ hides its map'); ok((await sent(p)).some((e) => e[0] === 'page_map' && e[1].half === 'all'), '/hawaii-map/ counts as a half'); await done(p, '/hawaii-map/');
  },
  async function after() {   // ── 3 ──
    let go; const hold = { path: '/convert.js', until: new Promise((r) => { go = r; }) };
    const ctx = await br.newContext({ serviceWorkers: 'block', ...PHONE }), slow = visit('/today/hanalei?lm=a', { ctx, hold });
    await new Promise((r) => setTimeout(r, 1500)); const early = ctx.pages()[0]; ok(!early.frames_asked.length, 'the map is asked for before the page has loaded'); go();
    let p = await slow, was = await box(p); ok(was.h === 440 && was.w === 390 && was.wide === 390, `the box is ${was.w} by ${was.h} on a page ${was.wide} wide`);
    await app(p); const is = await box(p), moved = await p.evaluate(() => window.__moved);
    ok(is.y === was.y && is.h === was.h && moved < .01, `the page moved when the map came in: ${was.y} to ${is.y}, shift ${moved}`); await done(p, 'a slow page');
    p = await visit('/maui/today/?lm=a', { screen: { viewport: { width: 390, height: 300 }, isMobile: true, hasTouch: true }, init: () => { if (window.parent === window) addEventListener('DOMContentLoaded', () => { document.querySelector('h1').style.marginTop = '2500px'; }); } });
    await p.waitForTimeout(1800); ok(!p.frames_asked.length, 'the map is asked for while it is far below the screen'); await app(p); ok(p.frames_asked.length === 1, `asked for ${p.frames_asked.length} times`); await done(p, 'far below');
    p = await visit('/today/hanalei?lm=a', { init: () => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }) });
    await bring(p); await p.waitForTimeout(1800); ok(!p.frames_asked.length, 'Save Data: the map downloads by itself'); await p.tap('.lm-go'); await app(p); ok(p.url().endsWith('/today/hanalei?lm=a'), 'Save Data: the link left the page'); await done(p, 'Save Data');
  },
  async function phone() {   // ── 4 and 5, a finger ──
    const p = await visit('/today/poipu?lm=a'), fr = await app(p), cdp = await p.context().newCDPSession(p);
    const state = () => fr.evaluate(() => ({ c: map.getCenter().toString(), z: map.getZoom(), used: !!window.OS_USED })), y = () => p.evaluate(() => scrollY), b = await p.evaluate(() => { const r = document.querySelector('.lm-box').getBoundingClientRect(); return { x: r.left + 200, y: r.top + 150 }; });
    const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: b.x, y }] });
    const swipe = async (dy) => { await touch('touchStart', b.y); for (let i = 1; i <= 10; i++) { await touch('touchMove', b.y + dy * i / 10); await p.waitForTimeout(16); } await p.waitForTimeout(120); await touch('touchEnd'); };
    const s0 = await state(), y0 = await y(); await swipe(-140); await p.waitForTimeout(300);
    ok(await y() > y0 + 90 && (await state()).c === s0.c, `a swipe over an unused map: page ${y0} to ${await y()}, map ${s0.c === (await state()).c ? 'still' : 'moved'}`);
    ok(!(await state()).used && !(await live(fr)).length && !(await sent(p)).some((e) => e[0] === 'page_map_used'), 'a swipe over the map counts as using it');
    ok(!(await fr.evaluate(() => Array.from(posthog).some((x) => x[0] === 'register'))), 'the map writes over where the visit came from');
    await swipe(140); await p.waitForTimeout(300);
    const pin = await fr.evaluate(() => { const e = mkrs.poipu._icon.querySelector('.mkw').getBoundingClientRect(); return { x: e.left + e.width / 2, y: e.top + e.height / 2 }; }), f = await p.evaluate(() => { const r = document.querySelector('.lm-box iframe').getBoundingClientRect(); return { x: r.left, y: r.top }; });
    await p.touchscreen.tap(f.x + pin.x, f.y + pin.y); await fr.waitForSelector('#sheet.on', { timeout: 8000 });
    await p.touchscreen.tap(f.x + 200, f.y + 300); await p.waitForTimeout(300);
    const used = (await sent(p)).filter((e) => e[0] === 'page_map_used'); ok(used.length === 1 && used[0][1].how === 'map' && used[0][1].half === 'a' && used[0][1].kind === 'beach', `two taps count as ${JSON.stringify(used)}`);
    ok((await live(fr)).includes('$pageview') && await fr.evaluate(() => posthog._i[0][1].before_send({ properties: {} }).properties.embed_ref === 'w-page'), 'after a tap the visit is not counted as one on our own pages');
    await fr.evaluate(() => closeSheet()); await p.waitForTimeout(500); const s1 = await state(), y1 = await y(); await swipe(-120); await p.waitForTimeout(500);
    ok((await state()).c !== s1.c && Math.abs(await y() - y1) < 5, `after a tap a swipe moves the ${(await state()).c === s1.c ? 'page' : 'map and the page'}`); await done(p, 'a phone');
  },
  async function mouse() {   // ── 4, a mouse ──
    const p = await visit('/oahu/today/waikiki?lm=a', { screen: DESK }), fr = await app(p), at = await p.evaluate(() => { const r = document.querySelector('.lm-box').getBoundingClientRect(); return { x: r.left + 300, y: r.top + 170 }; });
    const z = () => fr.evaluate(() => map.getZoom()), y0 = await p.evaluate(() => scrollY), z0 = await z(); await p.mouse.move(at.x, at.y); await p.mouse.wheel(0, 200); await p.waitForTimeout(500);
    ok(await p.evaluate(() => scrollY) > y0 + 100 && await z() === z0, 'the wheel zooms a map nobody has used'); await p.evaluate((y) => scrollTo(0, y), y0); await p.waitForTimeout(200);
    await p.mouse.down(); await p.mouse.move(at.x + 60, at.y + 20, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300);
    ok((await sent(p)).filter((e) => e[0] === 'page_map_used').length === 1, 'a drag with the mouse is not counted once');
    const link = await fr.evaluate(() => { openSheet('waikiki'); const u = shLink('beach', 'waikiki', 'copy'); const a = document.createElement('a'); a.href = '/oahu/today/waikiki'; a.textContent = 'x'; document.body.appendChild(a); a.addEventListener('click', (e) => { setTimeout(() => { window.__t = a.target; }, 0); e.preventDefault(); }); a.click(); return u; });
    ok(!/ref=/.test(link), `a shared link says where the map was: ${link}`); await p.waitForTimeout(50); ok(await fr.evaluate(() => window.__t) === '_top', 'a page of ours opens inside the small map'); await done(p, 'a mouse');
  },
  async function islands() {   // ── 6 ──
    const p = await visit('/hawaii/tide-times?lm=a', { init: () => { if (window.parent === window) localStorage.setItem('os_island', 'maui'); } }); let fr = await app(p);
    const on = () => p.evaluate(() => [document.querySelector('.lm-isl [aria-current]').textContent, document.querySelector('.lm-full').getAttribute('href')].join());
    ok(await on() === 'Maui,/?island=maui' && await fr.evaluate(() => ACTIVE.meta ? ACTIVE.meta.id : new URLSearchParams(location.search).get('island')) === 'maui', `the reader's own island is not first: ${await on()}`);
    ok(!(await sent(p)).some((e) => e[0] === 'page_map_used'), 'the first island counts as a tap');
    await p.tap('.lm-isl a:has-text("Hawaiʻi Island")'); await p.waitForTimeout(400); fr = await app(p);
    ok(await on() === 'Hawaiʻi Island,/?island=hawaii' && await fr.evaluate(() => new URLSearchParams(location.search).get('island')) === 'hawaii', `after a tap on Hawaiʻi Island: ${await on()}`);
    const u = (await sent(p)).filter((e) => e[0] === 'page_map_used'); ok(u.length === 1 && u[0][1].how === 'island', `an island tap counts as ${JSON.stringify(u)}`); ok(p.url().includes('/hawaii/tide-times'), 'an island tap left the page'); await done(p, 'island links');
  },
]);
if (!ONLY) say('halves, loading, counting, touch, mouse and island links');
await br.close();
if (fails.length) { console.log(`FAIL: ${fails.length} of ${checks} checks\n - ${fails.slice(0, 25).join('\n - ')}`); process.exit(1); }
console.log(`PASS: ${checks} checks`);
