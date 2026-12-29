// The picture that Share sends (share-card.js). Opens every card with a Share button on four islands, taps Share and reads what the
// picture says: nothing outside its edges, the call of the message, the alert by name and then no surf height, and nothing that is
// paid, only works in the app or is wrong an hour later. Run: node tests/share/card.mjs (--only=kauai for one island).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'tests/nws', f)));
const warn = read('cases.json').find((c) => c.name === 'dec16_warning');
const calm = { name: 'calm', now: '2026-12-29T22:15:00Z', features: [] };
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1', () => res(s)); });
const APP = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch(), photo = fs.readFileSync(root + '/assets/sc-hero.jpg');
let checks = 0, cards = 0; const bad = [];

async function run(isl, day, lang, surf, beachesOnly) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } }), page = await ctx.newPage(), at = `${isl} ${day.name} ${lang} surf ${surf}`;
  page.on('pageerror', (e) => bad.push(`${at}: page error ${e.message}`));
  await page.clock.setFixedTime(new Date(day.now));
  await page.route('**/*', (r) => { const u = r.request().url();
    if (/\/api\/wx\?k=alerts/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ at: new Date(day.now).toISOString(), features: day.features }) });
    if (/\/api\//.test(u)) return r.fulfill({ status: 502, body: '{}' });
    if (u.startsWith(APP)) return r.continue();
    return /wikimedia|flickr/.test(u) ? r.fulfill({ status: 200, body: photo, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' } }) : r.abort(); });
  await page.addInitScript(() => { navigator.canShare = (d) => !!(d && d.files && d.files.length); navigator.share = async (d) => { window._sent = d; }; });
  await page.goto(`${APP}/?island=${isl}${lang === 'en' ? '' : '&lang=' + lang}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof shBeachMessage === 'function' && B.length > 0 && Object.keys(scored).length > 0, null, { timeout: 40000, polling: 100 });
  const out = await page.evaluate(async ([surf, beachesOnly]) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), res = [];
    fetchLiveFeed = async () => { LIVE = { wind: 9, wd: 70, cloud: 30, uv: 7, rain: 0, rain72: 0, surf, surf_unknown: false, swell_dir: 320, period: 12, sw_h: null, sw_t: null, sw_d: null, ww_h: null, ww_t: null, ww_d: null, tide: 1.2, tt: 'rising', h: 12, mo: 11, d: 1 }; window._liveFetchedAt = new Date(); };
    while (NWS.busy) await NWS.busy; await fetchLive(); await rescore();
    const LISTS = [['beach', B, openSheet]].concat(beachesOnly ? [] : [['hike', HIKES, openHikeSheet], ['act', ACTS, openActSheet], ['food', FOODS, openFoodSheet], ['market', FMARKETS, openMarketSheet]]);
    for (const [kind, list, open] of LISTS) for (const x of list) {
      shClose(); open(x.id); await wait(20);
      const btn = document.querySelector('#sc .pc-bar [onclick^="pcShare"]'); if (!btn) continue;
      btn.click(); const o = _shCur;
      for (let i = 0; i < 400 && !(o.file && window._shot === o) && o.pic; i++) { await wait(10); if (window.scDraw && !scDraw.seen) { const f = scDraw; window.scDraw = (m, l) => { const keep = (c) => { window._last = { said: c._said, h: c._h, m }; return c; }; return f(m, (c) => l(keep(c))).then(keep); }; scDraw.seen = 1; shPic(); } if (o.file && window._last && _last.m.id === x.id) window._shot = o; }
      const l = window._last, own = l && l.m.id === x.id, a = kind === 'beach' && nwsFor(x), s = window._shSays;
      res.push({ kind, id: x.id, pic: o.pic, own, said: own ? l.said.map((t) => [t.t, t.x, t.y, t.w, t.h]) : [], h: own ? l.h : 0, call: own ? l.m.call || '' : '', k: own ? l.m.k : '', tiles: own ? l.m.tiles.map((t) => t.v) : [], hours: own ? l.m.hours : '',
        want: kind === 'beach' && o.said ? shT(s.call.replace(/ today$/, '')) : null, alert: a ? a.ev : '', same: o.cap === o.text, shut: x.park_closed && !a && kind === 'beach' ? shT('Park closed') : '', cap: o.cap, height: kind === 'beach' && s && s.live ? (scored[x.id] && scored[x.id].c && scored[x.id].c.es || 0).toFixed(1) + ' ft' : '' });
    }
    return res;
  }, [surf, beachesOnly]);
  for (const r of out) {
    if (r.shut) { checks++; if (!r.call || !r.cap.includes(r.shut)) bad.push(`${at} ${r.id}: a closed park and the picture or the text leaves it out`); }
    cards++; const w = `${at} ${r.kind}:${r.id}`, txt = r.said.map((t) => t[0]).join(' '), ok = (c, m) => { checks++; if (!c) bad.push(`${w}: ${m}`); };
    ok(r.pic && r.own, `no picture (${r.pic ? 'not drawn' : 'message only'})`); if (!r.own) continue;
    for (const [t, x, y, wd, h] of r.said) ok(x >= 0 && x + wd <= 360.5 && y >= 0 && y + h <= r.h + .5, `"${t}" runs over the edge`);
    ok(r.h <= 900, `${r.h} high`);
    ok(!/viator|getyourguide|sponsored|commission|sunscreen check|scan |rip escape|directions|open now|closed now|\bundefined\b|\bnull\b|\bnan\b|\u2014|\u2013/i.test(txt), `says "${(/viator|getyourguide|sponsored|commission|sunscreen check|scan |rip escape|directions|open now|closed now|\bundefined\b|\bnull\b|\bnan\b|\u2014|\u2013/i.exec(txt) || [''])[0]}"`);
    ok(!/(?<!no easy, )\bsafe\b/i.test(txt), 'says safe');
    if (r.kind === 'beach') {
      ok(!r.hours, 'has the hours of another card'); if (r.want !== null) ok(r.call === r.want, `call "${r.call}", the message has "${r.want}"`);
      ok(!/\btoday\b/i.test(r.call), 'call says today');
    }
    if (r.alert) { ok(r.k === 'red', 'under an alert and not red'); ok(lang === 'en' ? r.cap.includes(r.alert) : r.same, 'the text leaves the alert out'); ok(!r.tiles.includes(r.height), 'shows a surf height under an alert'); }
  }
  await ctx.close();
}
const isles = ['kauai', 'maui', 'oahu', 'hawaii'].filter((i) => !only || i === only);
await Promise.all(isles.map(async (i) => { await run(i, calm, 'en', 1, false); await run(i, warn, 'en', 9, true); await run(i, warn, 'ja', 9, i !== 'kauai'); await run(i, warn, 'hi', 5, i !== 'kauai'); }));
await browser.close(); server.close();
if (bad.length) { console.log([...new Set(bad)].slice(0, 60).join('\n')); console.log(`FAIL: ${bad.length} of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks on ${cards} pictures`);
