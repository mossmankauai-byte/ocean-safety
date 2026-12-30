/* The Hawaiian night sky of the Culture layer (culture/sky.js), on a phone, with every outside request blocked.
 *
 *   node tests/sky/run.mjs            About 15 seconds. --shots=DIR also saves pictures of each view.
 *
 * 1. The texts: every star and line exists, has its sources and holds no long dash.
 * 2. Stars, sun, moon and planets stand where Astropy puts them (truth.json), and the houses of the star compass
 *    where the Polynesian Voyaging Society's table has them.
 * 3. Tapping a star, a line and a name opens its card, and every card can be built.
 * 4. The camera view: made up motion of a phone, Android and iPhone, points at the star it is held up to. Lining up by the
 *    moon, by the shadow and by a star takes a wrong compass out.
 *    The big play button works from the first moment, and the place is given up on after 8 seconds. On a computer, and on a
 *    phone that keeps its sensors to itself, play runs the night from dusk to dawn.
 * 5. The sun: near it the picture and the names go away, no arrow and no line up lead toward it, and no text sends anyone there.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), shots = (process.argv.find((a) => a.startsWith('--shots=')) || '').slice(8);
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; }, near = (a, b, d, m) => ok(Math.abs(((a - b + 540) % 360) - 180) <= d, `${m}: ${a}, not ${b}`);
const N = JSON.parse(fs.readFileSync(root + '/culture/sky/names.json')), S = JSON.parse(fs.readFileSync(root + '/culture/sky/stars.json')), T = JSON.parse(fs.readFileSync(root + '/tests/sky/truth.json'));

// 1. The texts
const ids = new Set(S.stars.map((s) => String(s[0]))), lineKeys = N.lines.map((l) => l.k);
for (const f of ['culture/sky.js', 'culture/sky.css', 'culture/sky/names.json']) ok(!/[\u2012-\u2015]/.test(fs.readFileSync(`${root}/${f}`, 'utf8')), `${f} holds a long dash`);
for (const [h, s] of Object.entries(N.stars)) { ok(ids.has(h), `star ${h} is not in stars.json`); ok(s.west && s.text, `star ${h} has no text`); ok(!s.line || lineKeys.includes(s.line), `star ${h}: line ${s.line}`); for (const k of s.src || ['pvs']) ok(N.sources[k], `star ${h}: source ${k}`); }
for (const f of N.figures) { ok(f.seg ? f.seg.flat().every((h) => ids.has(String(h))) : S.lines[f.k], `figure ${f.k}: a star is missing`); if (!f.same) { ok(f.text && f.src && f.src.every((k) => N.sources[k]), `figure ${f.k}: text or source`); } ok(!f.line || lineKeys.includes(f.line), `figure ${f.k}: line`); }
ok(N.moon.nights.length === 30, 'the month has 30 nights');

const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, () => res(s)); });
const host = `http://localhost:${srv.address().port}`, br = await pw.chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1, hasTouch: true, isMobile: true, timezoneId: 'Pacific/Honolulu', permissions: ['camera', 'geolocation', 'accelerometer', 'gyroscope', 'magnetometer'], geolocation: { latitude: 22.0541, longitude: -159.5 } }), page = await ctx.newPage();
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.route('**/*', (r) => r.request().url().startsWith(host) ? r.continue() : r.abort());
await page.route(/\/api\/wx\?k=alerts/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: new Date().toISOString(), features: [] }) }));
const shot = async (n) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.waitForTimeout(250); await page.screenshot({ path: `${shots}/${n}.png` }); } };
const NIGHT = Date.parse('2026-12-31T07:00:00Z'), DAY = Date.parse('2026-12-30T20:00:00Z');   // 9 PM and 10 AM in Hawaiʻi
const at = (t) => page.evaluate((t) => { window._skyClock = t; window._skyTest.st.shift = 0; window._skyTest.compute(); window._skyTest.draw(); }, t);

await page.addInitScript((t) => { window._skyClock = t; localStorage.setItem('os_island', 'kauai'); localStorage.setItem('kbg_welcomed', '1'); }, NIGHT);
await page.goto(`${host}/?island=kauai&theme=culture`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#cultureRibbon .cr-tile', { timeout: 30000 });
const rib = await page.evaluate(() => { const b = [...document.querySelectorAll('#cultureRibbon .cr-tile')], q = b.map((e) => e.getBoundingClientRect()); return { n: b.length, last: b[b.length - 1].textContent, right: Math.max(...q.map((r) => r.right)), w: innerWidth }; });
ok(rib.n === 3 && rib.last === 'Night sky' && rib.right < rib.w - 60, `the tiles: ${JSON.stringify(rib)}`);
await page.waitForTimeout(1500); await shot('0-tile');
await page.evaluate(() => window._cultureSky()); await page.waitForSelector('#skyView canvas');
// The place is asked for on opening, kept coarse, and the play button opens with it
await page.waitForSelector('.sk-play [data-act="cam"]:not([data-finding])', { timeout: 5000 }); await page.waitForTimeout(400);
const pl = await page.evaluate(() => [window._skyTest.st.place, JSON.parse(localStorage.getItem('os_sky_place'))]);
ok(pl[0] && Math.abs(pl[0].lat - 22.0541) < 1e-6, `the place of the phone: ${JSON.stringify(pl)}`); ok(pl[1] && pl[1].lat === 22.1 && pl[1].lon === -159.5, `what is kept is a tenth of a degree: ${JSON.stringify(pl[1])}`);
ok(/Your place is set/.test(await page.textContent('.sk-play')) && /Never look at the sun/.test(await page.textContent('.sk-play')) && /cliff edges/.test(await page.textContent('.sk-play')), 'the play panel says that the place is set, and the safety words');
const art = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /culture\/sky\/.*webp/.test(n)).map((n) => n.replace(/.*\/|\?.*/g, ''))); ok(['milky.webp', 'ridge-night.webp'].every((a) => art.includes(a)) && !art.includes('ridge-day.webp'), `the paintings of the night: ${art}`);
await shot('1-play');
// A refusal, and no answer at all: the middle of the island, and play still opens
for (const [kind, wait] of [['refused', 3000], ['silent', 11000]]) {
  await page.evaluate((k) => { window._skyClose(); localStorage.removeItem('os_sky_place'); window._geo = navigator.geolocation.getCurrentPosition; Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { configurable: true, value: (y, n) => { if (k === 'refused') setTimeout(() => n({ code: 1 }), 50); } }); return window._cultureSky(); }, kind);
  ok(await page.locator('.sk-play [data-act="cam"][data-finding]').count() === 1 && /Finding your place/.test(await page.textContent('.sk-play')), `${kind}: play says that it is looking for the place`); if (kind === 'silent') await shot('1-finding');
  await page.waitForSelector('.sk-play [data-act="cam"]:not([data-finding])', { timeout: wait }); ok(/middle of Kaua/.test(await page.textContent('.sk-play')), `${kind}: it says the middle of the island`);
}
// A place of an hour ago is used without asking again
ok(await page.evaluate(async () => { window._skyClose(); let asked = 0; Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { configurable: true, value: () => { asked++; } }); localStorage.setItem('os_sky_place', JSON.stringify({ lat: 22.1, lon: -159.5, t: Date.now() - 36e5 })); await window._cultureSky(); return !asked && !window._skyTest.st.finding && window._skyTest.st.place.lat === 22.1; }), 'a place of an hour ago is used');
for (const w of [320, 390]) { await page.setViewportSize({ width: w, height: w === 320 ? 568 : 844 }); await page.waitForTimeout(150); const o = await page.evaluate(() => { const b = document.querySelector('.sk-play').getBoundingClientRect(), t = document.querySelector('.sk-say').getBoundingClientRect(); return [b.left, b.right, b.top - t.bottom, b.bottom, innerHeight]; }); ok(o[0] >= 0 && o[1] <= w && o[2] >= 0 && o[3] <= o[4], `the play panel fits ${w} wide: ${o}`); if (w === 320) await shot('1-play-small'); }
await page.setViewportSize({ width: 390, height: 844 });
await page.click('[data-act="look"]'); ok(!(await page.locator('.sk-play').count()) && await page.isVisible('[data-act="tonight"], [data-act="now"]'), 'Look around the map takes the panel away');
await shot('1-night');

// 2. Where things are
for (const [t, d] of T.at) { await at(Date.parse(t)); for (const [k, [az, alt]] of Object.entries(d)) {
  const g = await page.evaluate((k) => { const X = window._skyTest, s = X.compute(), v = k[0] === 's' && k[1] === ':' ? X.star(k.slice(2)).v : k === 'sun' || k === 'moon' ? s[k].v : s.planets[k[0].toUpperCase() + k.slice(1)].v; return [X.azOf(v), X.altOf(v)]; }, k);
  // The app adds what the air bends for the sun, the moon and planets: up to half a degree at the horizon.
  const c = Math.max(.05, Math.cos(alt * Math.PI / 180)); near(g[0], az, .35 / c, `${k} at ${t}, bearing`); ok(Math.abs(g[1] - alt) < (k.includes(':') ? .25 : alt < 0 ? 1.2 : .45), `${k} at ${t}, height: ${g[1]}, not ${alt}`);
} }
await at(NIGHT);
for (const [h, want] of Object.entries(T.houses)) { const g = await page.evaluate((h) => { const X = window._skyTest; return X.houseOf(X.names().stars[h].dec || X.rises(h).dec); }, h); ok(g.startsWith(want + ' '), `house of ${N.stars[h].west}: ${g}, not ${want}`); }
for (const [az, want] of [[0, 'ʻĀkau'], [90, 'Hikina'], [101.25, 'Lā Malanai'], [258.75, 'Lā Kona'], [281.25, 'Lā Hoʻolua'], [348.75, 'Haka Hoʻolua']]) { const g = await page.evaluate((a) => window._skyTest.house(a), az); ok(g === want, `house at ${az}: ${g}, not ${want}`); }
for (const [d, want] of [['2026-07-30T06:00:00Z', 'Māhealani'], ['2026-11-25T06:00:00Z', 'Hoku'], ['2026-07-14T06:00:00Z', 'Muku'], ['2026-07-22T06:00:00Z', 'ʻOle Kū Lua'], ['2026-11-18T06:00:00Z', 'ʻOle Kū Lua']]) { await at(Date.parse(d)); const g = await page.evaluate(() => window._skyTest.night()); ok(g.replace(/[ʻ ]/g, '').toLowerCase() === want.replace(/[ʻ ]/g, '').toLowerCase(), `the night of ${d}: ${g}, not ${want} as on Bishop Museum's calendar`); }
await at(NIGHT);

// 3. Tapping
const cards = await page.evaluate(() => { const X = window._skyTest, n = X.names(), bad = [], all = [...Object.keys(n.stars).map((h) => 's:' + h), ...X.figs().filter((f) => !f.same).map((f) => 'f:' + f.k), ...n.lines.map((l) => 'l:' + l.k), ...Object.keys(n.planets).map((p) => 'p:' + p), 'moon', 'sun', 'milky', ...Object.keys(n.west).map((h) => 's:' + h)];
  for (const id of all) { try { const h = X.card(id); if (/undefined|null|NaN|Invalid|\[object/.test(h)) bad.push(id + ' ' + h.match(/.{30}(undefined|null|NaN|Invalid|\[object).{20}/)); } catch (e) { bad.push(id + ' ' + e.message); } } return { n: all.length, bad, all }; });
// The sections behind the first lines, and what they promise
const SC = JSON.parse(fs.readFileSync(root + '/culture/sky/science.json')); const near2 = new Set(cards.all); for (const o of [...Object.values(N.stars), ...Object.values(N.west), ...N.figures, N.milkyway]) for (const id of o.near || []) ok(near2.has(id), `a card points to ${id}, which has none`);
for (const [h, o] of Object.entries(N.stars)) ok(o.find && o.star && o.ly && o.near.length && SC[h], `star ${h} lacks a section`);
for (const h of Object.keys(S.west)) ok(N.west[h], `star ${h} has only a western name and no card text`);
for (const [h, o] of Object.entries(N.west)) { ok(S.west[h] && o.name && o.star && o.find && o.near.length && SC[h] && o.src.every((k) => N.sources[k]), `the western star ${h} lacks a section`); ok(!N.stars[h], `${h} stands in both lists`); }
for (const l of N.lines) ok(l.story && l.star && l.find, `line ${l.k} lacks a section`);
for (const o of [...Object.values(N.stars), ...N.figures]) if (o.chant) ok(o.chant.length === 2 && /^Lewa /.test(o.chant[0]) && o.src.includes('kum'), `a line of the Kumulipo: ${o.chant}`);
for (const h of Object.keys(N.stars)) ok(!N.stars[h].hw || N.stars[h].story, `star ${h} has no story`);
for (const f of N.figures) if (!f.same) ok(f.star && f.story, `figure ${f.k} lacks a section`);
const sir = await page.evaluate(() => window._skyTest.card('s:32349')); for (const w of [/Sirius · 8.6 light years/, /left it in 2018/, /highest around February 2\d, 5\d° up in the south/, /<b>22 suns<\/b>/, /<b>White<\/b>/, /hotter than the sun/, /The brightest star of the night/, /The story.*Other names.*Its star line.*What it is.*How to find it.*Best time to see it.*For navigators.*On the star compass.*latitude of Tahiti/s]) ok(w.test(sir), `the card of Sirius lacks ${w}`);
for (const [id, w] of [['s:69673', /latitude of Hawaiʻi Island/], ['s:80763', /cooler than the sun/], ['f:hook', /30 times as far away/], ['p:Jupiter', /light minutes away now/], ['s:26311', /1,200 to 2,000 light years.*of light/s], ['s:81266', /Wandering from House to House/], ['s:24436', /Lewa Puanakau/], ['s:71860', /Uridim.*sixth of the nine marks/s], ['l:lupe', /Andromeda/], ['moon', /2\d\d,000<\/b><span>miles away now/]]) ok(w.test(await page.evaluate((i) => window._skyTest.card(i), id)), `${id} lacks ${w}`);
// Tabs, the way into a neighbor from the picture, and the close button in reach after a scroll
await page.evaluate(() => window._skyTest.pick('s:32349')); await page.click('[data-tab="science"]'); ok(await page.evaluate(() => [...document.querySelectorAll('.sk-pane')].filter((p) => !p.hidden).map((p) => p.dataset.pane).join() === 'science'), 'a tab shows its own part alone'); await shot('2-star-science');
await page.evaluate(() => { document.querySelector('.sk-sheet').scrollTop = 400; }); ok(await page.evaluate(() => { const q = document.querySelector('.sk-sheet .sk-x').getBoundingClientRect(); return !!document.elementFromPoint(q.x + 22, q.y + 22).closest('.sk-x'); }), 'the close button is covered after a scroll');
await page.evaluate(() => { document.querySelector('.sk-sheet').scrollTop = 0; }); await page.click('button.sk-tag'); ok(await page.evaluate(() => window._skyTest.st.sel !== 's:32349' && window._skyTest.st.tab === 'science'), 'a name on the picture opens its card'); await page.click('.sk-sheet .sk-x');
// The distance stands under the name, and both stay on their side of the star while the sky is dragged
const kept = await page.evaluate(async () => { const X = window._skyTest, T = CanvasRenderingContext2D.prototype, f = T.fillText, seen = []; let now; T.fillText = function (t, x, y) { now[t] = [x, y]; return f.call(this, t, x, y); }; X.st.az = 120; X.st.alt = 40; X.st.fov = 80; const put = () => { now = {}; X.draw(); const p = X.put(X.view(), X.star(32349).v), n = now['ʻAʻā'], d = now['8.6 light years']; seen.push(n && d ? [n[0] - p[0], n[1] - p[1], d[0] - n[0], d[1] - n[1]].map(Math.round).join() : 'gone'); }; for (let i = 0; i < 24; i++) { X.st.az += .8; put(); } T.fillText = f; return [...new Set(seen)]; });
ok(kept.length <= 3 && !kept.includes('gone'), `the distance leaves its star while the sky moves: ${kept.join(' | ')}`);
ok(/almost straight overhead/.test(await page.evaluate(() => window._skyTest.card('s:69673'))) && /same place in the north/.test(await page.evaluate(() => window._skyTest.card('s:11767'))), 'Arcturus overhead, Polaris every night');
// Stars that our texts say go down together, at the latitude they give: within 6 minutes
const S1 = Object.fromEntries(S.stars.map((q) => [q[0], q])), down = (h, lat) => { const d = S1[h][2] * Math.PI / 180, p = lat * Math.PI / 180; return S1[h][1] + Math.acos((Math.sin(-.57 * Math.PI / 180) - Math.sin(p) * Math.sin(d)) / Math.cos(p) / Math.cos(d)) * 180 / Math.PI; };
for (const [a, b, lat] of [[32349, 37826, -17.5], [24436, 21421, 21], [27989, 33579, 21]]) ok(Math.abs(((down(a, lat) - down(b, lat) + 540) % 360) - 180) * 4 < 6, `${a} and ${b} go down together at ${lat}`);
ok(!cards.bad.length, `cards: ${cards.bad.join('; ')}`); checks += cards.n;
await page.evaluate(() => { const X = window._skyTest, v = X.star('32349').v; X.st.az = X.azOf(v); X.st.alt = 40; X.st.fov = 60; X.draw(); });
const p = await page.evaluate(() => { const X = window._skyTest; return X.put(X.view(), X.star('32349').v); });
await page.touchscreen.tap(p[0], p[1]); ok(/ʻAʻā/.test(await page.textContent('.sk-sheet h2')), 'a tap on Sirius opens ʻAʻā'); await shot('2-star');
await page.click('.sk-sheet .sk-x'); await page.click('[data-line="iwikuamoo"], [data-line]'); ok(await page.isVisible('.sk-sheet h2'), 'a line opens its card'); await shot('3-line');
await page.keyboard.press('Escape'); ok(!(await page.isVisible('.sk-sheet')), 'Escape closes the card'); await page.click('[data-act="names"]'); ok(await page.locator('.sk-chip').count() > 50, 'the list of all names'); await shot('4-names'); await page.keyboard.press('Escape');
const over = await page.evaluate(() => [...document.querySelectorAll('#skyView button, #skyView input, #skyView output')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).length); ok(!over, `${over} buttons run off the screen`);

// 4. The camera. Angles for a phone held upright, its camera at a bearing and a height, as the Device Orientation spec has them.
await page.click('[data-act="cam"]');
await page.waitForFunction(() => window._skyTest.st.mode === 'camera', null, { timeout: 5000 }); await page.waitForTimeout(700);
for (const w of [320, 390]) { await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(100); const o = await page.evaluate(() => [...document.querySelectorAll('.sk-foot-bar button')].map((b) => [b.textContent, b.getBoundingClientRect().right, b.scrollWidth - b.clientWidth])); ok(o.map((b) => b[0]).join() === 'Looks off?,Moon,Names,Map' && o.every((b) => b[1] <= w - 8 && b[2] <= 1), `the buttons under the camera, ${w} wide: ${JSON.stringify(o)}`); }
/** hold: points the camera at az, alt. drift: how far off the steady sensor's own zero is. compass: how wrong the compass is. */
const hold = (az, alt, o = {}) => page.evaluate(([az, alt, o]) => {
  const beta = 90 + alt, al = (360 - az) % 360, rel = ((al + (o.drift || 0)) % 360 + 360) % 360, mag = ((al + 9.25 + (o.compass || 0)) % 360 + 360) % 360;
  for (let i = 0; i < (o.n || 1); i++) {
    const e = new Event('deviceorientation'); Object.assign(e, { alpha: rel, beta, gamma: 0 }); dispatchEvent(e);
    if (!o.ios) { const a = new Event('deviceorientationabsolute'); Object.assign(a, { alpha: mag, beta, gamma: 0, absolute: true }); dispatchEvent(a); }
  }
  window._skyTest.draw(); const X = window._skyTest, b = X.axes(); return b && [X.azOf(b.f), X.altOf(b.f)];
}, [az, alt, o]);
await page.evaluate(() => { window._skyTest.cam.off = null; });
let g = await hold(120, 22, { drift: 77, n: 200 }); near(g[0], 120, .3, 'Android, bearing'); near(g[1], 22, .3, 'Android, height');
const mid = await page.evaluate(() => { const X = window._skyTest, w = X.view(), q = X.put(w, X.star('32349').v); return [q[0] - innerWidth / 2, q[1] - innerHeight / 2]; });
ok(Math.hypot(...mid) < 20, `a phone held up to Sirius shows it in the middle: ${mid}`); await shot('6-camera-night');
// The compass can speak before the steady sensor does
g = await page.evaluate(() => { const X = window._skyTest, c = X.cam; c.steady = c.alone = false; c.off = c.rel = null; X.draw(); const send = (t, alpha) => { const e = new Event(t); Object.assign(e, { alpha, beta: 120, gamma: 0 }); dispatchEvent(e); };
  send('deviceorientationabsolute', 249.25); let b = X.axes(); const a = X.azOf(b.f); for (let i = 0; i < 9; i++) { send('deviceorientation', 11); send('deviceorientationabsolute', 249.25); } b = X.axes(); return [a, X.azOf(b.f), X.altOf(b.f)]; });
near(g[0], 120, .3, 'Android, compass alone'); near(g[1], 120, .3, 'Android, compass first'); near(g[2], 30, .3, 'Android, compass first, height');
await at(DAY); g = await page.evaluate(() => { const X = window._skyTest; X.cam.off = null; X.draw(); return [X.st.hits.length, getComputedStyle(document.querySelector('#skyView video')).opacity]; }); ok(g[0] === 0 && g[1] === '0', `without a compass no names and by day no picture: ${g}`);
await at(NIGHT);
// A wrong compass, taken out by a star, a planet or the moon
for (const [t, k, id] of [[NIGHT, 'star', 's:32349'], [DAY, 'moon', 'moon'], [DAY, 'shadow', '']]) {
  await at(t); await page.evaluate(() => { const c = window._skyTest.cam; c.frozen = false; c.off = null; c.dAz = c.dAlt = 0; });
  const v = await page.evaluate((k) => { const X = window._skyTest, s = X.compute(), d = k === 'star' ? X.star('32349').v : k === 'moon' ? s.moon.v : s.sun.v.map((x) => -x); return [X.azOf(d), X.altOf(d)]; }, k);
  await hold(v[0], v[1] - 2, { drift: 40, compass: 25, n: 200 });
  const opts = await page.evaluate(() => window._skyTest.targets()); ok(opts.some((o) => o.k === k && o.ok), `${k} can be used: ${JSON.stringify(opts)}`);
  await page.click('[data-act="lineup"]'); if (k !== 'star') await shot(k === 'moon' ? '7-line-up-day' : '7b'); 
  if (k === 'star') await page.evaluate(() => { const b = document.querySelector('[data-target="star"]'); b.dataset.tid = 's:32349'; });
  await page.click(`[data-target="${k}"]`); await shot(`8-aim-${k}`); await page.click('[data-act="lined"]');
  g = await page.evaluate(() => { const X = window._skyTest, b = X.axes(); return [X.azOf(b.f), X.altOf(b.f)]; }); near(g[0], v[0], .3, `lined up by the ${k}, bearing`); near(g[1], v[1], .3, `lined up by the ${k}, height`);
  g = await hold(v[0] + 60, 30, { drift: 40, compass: -10, n: 20 }); near(g[0], v[0] + 60, 1.5, `after the ${k}, turned by 60 degrees`);
  await page.click('[data-act="lineup"]'); await page.click(`[data-target="${k}"]`); await hold(v[0] + 60, v[1] + 30 > 70 ? v[1] - 30 : v[1] + 30, { drift: 40 }); await page.click('[data-act="lined"]'); ok(await page.isVisible('[data-act="lined"]'), `${k}: a miss by 30 degrees is refused`); await page.click('[data-act="noaim"]');
}
await at(DAY); await hold(246, 40, { drift: 40 }); await shot('9-camera-day');
// The Moon button: the way to it when it is up, the hour when it is not, and never close to the sun
await page.click('[data-act="moon"]'); ok(await page.evaluate(() => window._skyTest.cam.find === 'moon') && /the moon\./.test(await page.textContent('.sk-say')), 'Moon leads to the moon'); await page.click('[data-act="moon"]'); ok(await page.evaluate(() => !window._skyTest.cam.find), 'and a second tap stops that');
await at(Date.parse('2027-01-06T20:00:00Z')); await page.click('[data-act="moon"]'); ok(await page.evaluate(() => !window._skyTest.cam.find) && /too close to the sun/.test(await page.textContent('.sk-note')), 'Moon leads nowhere near the sun');
await at(Date.parse('2026-12-30T05:00:00Z')); await page.click('[data-act="moon"]'); ok(await page.evaluate(() => !window._skyTest.cam.find) && /comes up at \d/.test(await page.textContent('.sk-note')), `Moon says when it comes up: ${await page.textContent('.sk-note')}`); await at(DAY);

// 5. The sun
const sun = await page.evaluate(() => { const s = window._skyTest.compute().sun; return [s.az, s.alt]; });
await page.evaluate(() => { const c = window._skyTest.cam; c.frozen = false; c.off = null; c.dAz = c.dAlt = 0; }); await hold(sun[0], sun[1], { n: 5 });
ok(await page.evaluate(() => document.getElementById('skyView').classList.contains('sun-guard') && getComputedStyle(document.querySelector('#skyView video')).opacity === '0' && !window._skyTest.st.hits.length), 'near the sun the picture and the names are gone'); ok(/Turn away/.test(await page.textContent('.sk-say')), 'and it says to turn away'); await shot('10-sun');
await hold(sun[0], sun[1] + 50, { n: 5 }); ok(!(await page.evaluate(() => document.getElementById('skyView').classList.contains('sun-guard'))), 'and they come back 50 degrees away from it');
ok(await page.evaluate(() => window._skyTest.targets().every((t) => t.k !== 'sun')), 'the sun itself is never a target');
// Moon close to the sun: not offered
await at(Date.parse('2027-01-06T20:00:00Z')); ok(await page.evaluate(() => { const m = window._skyTest.targets().find((t) => t.k === 'moon'); return !m.ok; }), 'a moon close to the sun is not offered');

// iPhone: the heading counts while the phone lies flat, then the phone is lifted.
await at(NIGHT); g = await page.evaluate(() => { const X = window._skyTest, c = X.cam; c.frozen = false; c.off = null; c.alone = false; c.dAz = c.dAlt = 0;
  const go = (alpha, beta, h) => { const e = new Event('deviceorientation'); Object.assign(e, { alpha, beta, gamma: 0, webkitCompassHeading: h, webkitCompassAccuracy: 10 }); dispatchEvent(e); };
  for (let i = 0; i < 100; i++) go(200, 5, 80 - 9.25);   // flat, its top edge at 80 degrees true, its own zero anywhere
  go(200, 90 + 45, 999); const b = X.axes(); return [X.azOf(b.f), X.altOf(b.f)]; });
near(g[0], 80, .5, 'iPhone, bearing'); near(g[1], 45, .5, 'iPhone, height');
await page.click('[data-act="map"]'); ok(await page.evaluate(() => !window._skyTest.cam.stream && !document.querySelector('#skyView video').srcObject), 'leaving the camera view turns the camera off');
await page.evaluate(() => { window.nwsHalt = () => true; window._skyClose(); }); await page.evaluate(() => window._cultureSky()); ok(!(await page.locator('[data-act="cam"]').count()), 'under a tsunami or hurricane alert nobody is sent outside');
// No sensors: play still does something. A phone that says no, then a computer.
await page.evaluate(() => { window.nwsHalt = () => false; window._skyClose(); DeviceOrientationEvent.requestPermission = () => Promise.resolve('denied'); }); await page.evaluate(() => window._cultureSky()); await page.click('.sk-go'); await page.waitForSelector('.sk-sheet [data-act="night"]'); await page.click('.sk-sheet [data-act="night"]'); await page.waitForTimeout(600); ok(await page.evaluate(() => window._skyTest.st.shift > .1 && window._skyTest.st.mode === 'map'), 'without motion play runs the night'); await page.click('.ic'); const h0 = await page.evaluate(() => window._skyTest.st.shift); await page.waitForTimeout(300); ok(h0 === await page.evaluate(() => window._skyTest.st.shift), 'and pauses');
const c2 = await br.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 760 }, deviceScaleFactor: shots ? 2 : 1, timezoneId: 'Pacific/Honolulu', permissions: ['geolocation'], geolocation: { latitude: 22, longitude: -159.5 } }), pc = await c2.newPage(); pc.on('pageerror', (e) => ok(false, `computer: page error ${e.message}`));
await pc.route('**/*', (r) => r.request().url().startsWith(host) ? r.continue() : r.abort()); await pc.route(/\/api\/wx\?k=alerts/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: new Date().toISOString(), features: [] }) }));
await pc.addInitScript((t) => { window._skyClock = t; localStorage.setItem('os_island', 'kauai'); localStorage.setItem('kbg_welcomed', '1'); }, DAY); await pc.goto(`${host}/?island=kauai&theme=culture&sky=1`, { waitUntil: 'domcontentloaded' });
await pc.waitForSelector('.sk-qr img[src^="data:"]', { timeout: 30000 }); if (shots) await pc.screenshot({ path: `${shots}/11-computer.png` }); await pc.click('.sk-go'); await pc.waitForTimeout(700); const n0 = await pc.evaluate(() => [window._skyTest.st.shift, window._skyTest.compute().sun.alt, window._skyTest.st.mode]);
ok(n0[0] > 8 && n0[1] < -8 && n0[2] === 'map', `on a computer play runs the night, from dusk: ${n0}`); if (shots) { await pc.waitForTimeout(6000); await pc.screenshot({ path: `${shots}/12-computer-night.png` }); }
await br.close(); srv.close();
console.log(fails.length ? fails.map((f) => 'FAIL ' + f).join('\n') : 'All good.', `\n${checks} checks, ${fails.length} failed`); process.exit(fails.length ? 1 : 0);
