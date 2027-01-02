/* The review pop up of a tour company (/thanks/<slug>), its page on the Store dashboard and its report.
 * Nothing leaves the machine: the store's database and the counting are played by this file. About 15 seconds.
 *
 *   node tests/thanks/run.mjs [--shots=DIR]
 *
 * 1. The pop up on an iPhone and an Android: name, review links, the way past them, and what each tap counts.
 * 2. No such company, a bad link in the row, a database that fails, one that never answers: a thank you and the guide each time.
 * 3. The dashboard: saves good links, refuses bad ones, the phone beside it follows, and a shop never lands there.
 * 4. The link rule reads the same in the pop up and on the dashboard, and the report keeps small numbers and strangers out.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { monthWindow } from '../../netlify/functions/os-detail.mjs';
import handler, { daysWindow, owns, queries, refOf, shape } from '../../netlify/functions/tour-report.mjs';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const shots = (process.argv.find((a) => a.startsWith('--shots=')) || '').slice(8);
const fails = []; let checks = 0;
const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; }, same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);

const G = 'https://g.page/r/CabcDEF123/review', T = 'https://www.tripadvisor.com/UserReviewEdit-g1-d2';
const ROW = { name: 'Your Tour Company', island: 'maui', logo_url: null, review_google: G, review_tripadvisor: T, thanks_note: null };
const RULE = { google: [[G, 1], ['https://search.google.com/local/writereview?placeid=ChIJ', 1], ['https://maps.app.goo.gl/abc', 1], ['https://www.google.com/maps/place/x', 1],
  ['http://g.page/r/x', 0], ['https://www.google.com/url?q=https://evil.example', 0], ['https://g.page.evil.example/r/x', 0], ['https://evil.example/https://g.page/r/x', 0],
  ['https://g.page@evil.example/x', 0], ['javascript:alert(1)//https://g.page/r/x', 0], ['https://g.page/r/"><img src=x>', 0], ['https://goo.gl/abc', 0], [T, 0]],
tripadvisor: [[T, 1], ['https://tripadvisor.com/x', 1], ['https://tripadvisor.com.evil.example/x', 0], ['https://www.nottripadvisor.com/x', 0], ['http://www.tripadvisor.com/x', 0], [G, 0]] };

// ---- 4 ----
const rules = (f) => [...fs.readFileSync(path.join(root, f), 'utf8').matchAll(/^\s*(google|tripadvisor): (\/\^https.*\/),?$/gm)].map((m) => [m[1], m[2]]);
const RT = rules('thanks.html'); same(RT.length, 2, 'both link rules found in thanks.html'); same(rules('assets/store-tours.js'), RT, 'the link rule on the dashboard');
for (const [k, src] of RT) { const re = new RegExp(src.slice(1, -1)); for (const [u, good] of RULE[k]) same(re.test(u), !!good, `${k} rule on ${u}`); }
same(fs.readFileSync(path.join(root, 'portal/tour.html'), 'utf8'), fs.readFileSync(path.join(root, 'portal-demo/tour.html'), 'utf8'), 'portal/ and portal-demo/ tour.html');

same(['koa-maui', 'w-shop', "x' OR 1", 'A', '', null].map(refOf), ['koa-maui', null, null, null, null, null], 'slugs the report takes');
const Q = queries(monthWindow('2026-12', new Date('2027-01-05T00:00:00Z')), 'koa-maui');
for (const k in Q) ok(/ref=koa-maui\(&/.test(Q[k]) && /Boardman/.test(Q[k]) && /\$device_type = 'Mobile'/.test(Q[k]) && !/undefined/.test(Q[k]), `report query ${k}`);
same(shape({ links: [[30, 9, 10, 42, 12]], prev: [], beaches: [['A', 10], ['B', 9]], places: [] }),
  { links: { thanks: 30, review: null, before: 10, guide: 42, opened: 12 }, prev: { thanks: null, review: null, before: null, guide: null, opened: null }, beaches: [['A', 10]], places: [], hours: null, codes: null, series: null }, 'small numbers stay out');
// The days of Home: today in Hawaii is the last of them. A line under a number, an hour and a code keep small numbers out too.
const NOW = new Date('2027-01-02T06:00:00Z');   // still January 1 in Hawaii
same([7, 30, 90, 8].map((n) => daysWindow(n, NOW)), [{ from: '2026-12-26', to: '2027-01-01', pFrom: '2026-12-19', pTo: '2026-12-25', step: 1 }, { from: '2026-12-03', to: '2027-01-01', pFrom: '2026-11-03', pTo: '2026-12-02', step: 3 },
  { from: '2026-10-04', to: '2027-01-01', pFrom: '2026-07-06', pTo: '2026-10-03', step: 9 }, null], 'the last 7, 30 and 90 days');
const QD = queries(daysWindow(30, NOW), 'koa-maui');
for (const k of ['hours', 'codes', 'series']) ok(/ref=koa-maui\(&/.test(QD[k]) && /Boardman/.test(QD[k]) && /\$device_type = 'Mobile'/.test(QD[k]) && !/undefined/.test(QD[k]), `report query ${k}`);
ok(!Q.series, 'a month has no line');
{ const row = (b, guide, thanks) => [b, thanks, 0, 0, guide, 0], d = shape({ links: [], prev: [], beaches: [], places: [], hours: [[7, 9], [8, 10]], codes: [['boat', 20, 9], ['van', 9, 9], ['desk', 30, 12]], series: [row(0, 10, 30), row(1, 12, 9), row(2, 11, 30)] }, 3);
  same([d.hours, d.codes, d.series.guide, d.series.thanks], [[[8, 10]], [['boat', 20, null], ['desk', 30, 12]], [10, 12, 11], null], 'small numbers in the hours, the codes and the line');
  same(shape({ links: [], prev: [], beaches: [], places: [], hours: [], codes: [], series: [row(0, 10, 30), row(2, 12, 30)] }, 3).series.guide, null, 'a step without anybody draws no line'); }
const UID = '0a0a0a0a-1111-2222-3333-444444444444', JWT = 'Bearer ' + 'a'.repeat(40);
const db = (user, rows) => async (u) => (u.includes('/auth/') ? new Response(JSON.stringify(user), { status: user.id ? 200 : 401 }) : (ok(u.endsWith(`slug=eq.koa-maui&owner=eq.${UID}`), 'asks for the owner'), new Response(JSON.stringify(rows))));
same([await owns(JWT, 'koa-maui', db({ id: UID }, [{ slug: 'koa-maui' }])), await owns(JWT, 'koa-maui', db({ id: UID }, [])), await owns(JWT, 'koa-maui', db({}, [{}])), await owns(null, 'koa-maui', db({ id: UID }, [{}]))], [true, false, false, false], 'who may read a report');
same((await handler(new Request('https://x/api/tour-report?ref=koa-maui&month=2026-12'))).status, 403, 'a report without a session');

// ---- the site ----
let rpc = async () => [ROW];
const TYPE = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/json' };
// The store's client, played: one signed in owner whose row lives in window.__db.
const FAKE = `window.supabase={createClient:()=>({rpc:async()=>({}),auth:{getSession:async()=>({data:{session:{access_token:'x',user:{id:'u1'}}}})},from:(t)=>{
  let out={data:t==='partners'?[window.__db]:[]};
  const q=new Proxy({},{get:(_,k)=>k==='then'?(r)=>r(out):(v)=>{if(k==='update'){(window.__saved=window.__saved||[]).push(v);out=window.__fail?{error:{code:'23514'}}:{data:[{id:'p1'}]}}return q}});return q}})};`;
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (process.env.GATE_READS && !/^\/(thanks\/.*|fake-store\.js)?$/.test(p)) fs.appendFileSync(process.env.GATE_READS, p + '\n'); if (p.startsWith('/thanks/')) p = '/thanks.html';
  const f = path.join(root, p);
  if (p === '/' || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(p === '/' ? 200 : 404, { 'content-type': 'text/html' }); return r.end('<p>map</p>'); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' });
  let b = fs.readFileSync(f); if (/^\/portal.*html$/.test(p)) b = b.toString().replace(/<script src="https:\/\/cdn\.jsdelivr[^>]*>/, '<script src="/fake-store.js">');
  r.end(b);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch();
async function open(url, device, init) {
  const ctx = await br.newContext({ ...(typeof device === 'string' ? pw.devices[device] : { viewport: device || { width: 1180, height: 900 } }), serviceWorkers: 'block' });
  const page = await ctx.newPage(); page.on('pageerror', (e) => ok(false, `${url}: page error ${e.message}`));
  await ctx.route('**/*', async (r) => {
    const u = r.request().url();
    if (u.includes('/rpc/get_thanks_page')) { const a = await rpc(JSON.parse(r.request().postData()).p_slug); return a === 'down' ? r.abort().catch(() => {}) : a === 'error' ? r.fulfill({ status: 500, body: '{}' }) : a === 'hang' ? undefined : r.fulfill({ json: a, headers: { 'access-control-allow-origin': '*' } }); }
    if (u.endsWith('/ph.js')) return r.fulfill({ contentType: 'text/javascript', body: 'window.__ev=[];window.posthog={capture:(n,p)=>__ev.push([n,p])}' });
    if (u.endsWith('/fake-store.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    if (/g\.page|tripadvisor|google/.test(u) && !u.startsWith(host)) return r.fulfill({ contentType: 'text/html', body: 'review page' });
    return u.startsWith(host) ? r.continue() : r.abort();
  });
  if (init) await page.addInitScript(init.fn, init.arg);
  await page.goto(host + url, { waitUntil: 'domcontentloaded' });
  return { page, ctx };
}
const read = (page) => page.evaluate(() => ({ h: document.getElementById('t').textContent, ask: document.getElementById('ask').textContent, links: [...document.querySelectorAll('#reviews a')].map((a) => [a.textContent, a.href]), app: document.getElementById('app').getAttribute('href'),
  img: document.querySelectorAll('main img').length, wide: document.documentElement.scrollWidth > innerWidth, fold: document.getElementById('app').getBoundingClientRect().bottom <= innerHeight }));
const ready = (page) => page.waitForFunction(() => !document.documentElement.className, null, { timeout: 8000 });
const shot = async (page, n) => { if (shots) { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: path.join(shots, n + '.png') }); } };

// ---- 1 ----
for (const d of ['iPhone 13', 'iPhone SE', 'Pixel 7', 'Galaxy S9+']) {
  const { page, ctx } = await open('/thanks/your-company', d); await ready(page);
  const a = await read(page);
  same([a.h, a.links, a.app, a.wide, a.fold], ['Mahalo for coming out with Your Tour Company', [['Leave a review on Google', G], ['Or on Tripadvisor', T]], '/?ref=your-company&island=maui&u=after-tour', false, true], `the pop up on ${d}`);
  ok(!/star|happy|gift|discount/i.test(await page.textContent('main')), `${d}: no stars and no reward`);
  await shot(page, 'thanks-' + d.replace(/\W+/g, '-').toLowerCase());
  await page.waitForFunction(() => window.posthog);
  const [tab] = await Promise.all([ctx.waitForEvent('page'), page.tap('#reviews a')]); await tab.waitForURL(G);
  same(await page.evaluate(() => __ev), [['review_tap', { site: 'google' }]], `${d}: a tap on the review link is counted`);
  await page.tap('#app'); await page.waitForURL(host + a.app); await ctx.close();
}
// ---- 2 ----
const NONE = 'We hope you had a great day on the water.';
for (const [m, answer, app] of [['no such company', [], '/?u=after-tour'], ['the database fails', 'error', '/?ref=x-co&u=after-tour'], ['no signal', 'down', '/?ref=x-co&u=after-tour'], ['no answer', 'hang', '/?ref=x-co&u=after-tour'],
  ['bad links in the row', [{ ...ROW, review_google: 'https://www.google.com/url?q=https://evil.example', review_tripadvisor: 'javascript:alert(1)' }], '/?ref=x-co&island=maui&u=after-tour']]) {
  rpc = async () => answer;
  const { page, ctx } = await open('/thanks/x-co', 'Pixel 7'); await ready(page).catch(() => ok(false, m + ': still waiting')); const a = await read(page);
  same([a.links, a.app, a.ask], [[], app, NONE], m); await page.tap('#app'); await page.waitForURL(host + app); await ctx.close();
}
rpc = async () => [{ ...ROW, name: '<img src=x>', thanks_note: '<b>Thanks</b>', review_tripadvisor: null }];
{ const { page, ctx } = await open('/thanks/x-co', 'Pixel 7'); await ready(page); const a = await read(page); same([a.img, a.links.length, a.h], [1, 1, 'Mahalo for coming out with <img src=x>'], 'markup in a name stays text'); await ctx.close(); }
rpc = async () => { ok(false, 'the demo or a preview asked the database'); return []; };
{ const { page, ctx } = await open('/thanks/your-tours', 'Pixel 7'); await ready(page); same((await read(page)).links.length, 1, 'the demo pop up'); await ctx.close(); }
// The sample with a company's own name: letters, digits and spaces alone, and the name goes along to the guide.
{ const { page, ctx } = await open('/thanks/your-tours?island=maui&for=Blue%20Reef%3Cb%3E%20808-555', 'Pixel 7'); await ready(page);
  same(await page.locator('#t').textContent(), 'Mahalo for coming out with Blue Reefb 808555', 'the sample with a name');
  same(/[?&]for=Blue%20Reefb%20808555$/.test(await page.locator('#app').getAttribute('href')), true, 'the name goes on to the guide'); await ctx.close(); }

// ---- 3 ----
const mine = { id: 'p1', name: 'Blue Boat Tours', slug: 'blue-boat', segment: 'tours', island: 'oahu', status: 'live', free_until: null };
const init = (row, fail) => ({ fn: ([r, f]) => { window.__db = r; window.__fail = f; try { localStorage.setItem('os_pw_asked_u1', '1'); localStorage.setItem('os_tour_setup_' + (r.id || (r.partners && r.partners[0] && r.partners[0].id)), '1'); } catch (e) {} }, arg: [row, fail] });
for (const from of ['portal-shop/dashboard.html', 'portal-shop/products.html', 'portal/dashboard.html']) {
  const { page, ctx } = await open('/' + from, null, init(mine)); await page.waitForURL('**/tour.html').catch(() => ok(false, from + ' keeps a tour company')); await ctx.close();
}
{ const { page, ctx } = await open('/portal-shop/tour.html', null, init({ ...mine, segment: 'retail' })); await page.waitForURL('**/dashboard.html').catch(() => ok(false, 'a shop stays on the tour page'));
  await page.waitForFunction(() => /Blue Boat/.test(document.getElementById('hi').textContent)); ok(await page.isVisible('#invCard'), 'a shop keeps its inventory');
  same(await page.$$eval('.nav a', (l) => l.map((a) => a.textContent)), ['Dashboard', 'Sales', 'Products', 'Inventory', 'Promotions', 'Assets', 'Tour', 'Sign out'], 'the tabs of a shop'); await ctx.close(); }
// Home, laid out as /concierge: each thing that needs the owner is a row that goes away once it is done, and the numbers are the report's.
const TABS = ['Home', 'Guest activity', 'After tour', 'Before tour', 'Rentals', 'QR codes', 'Settings'], LINKS = (o) => ({ thanks: 30, review: 12, before: null, guide: 40, opened: 25, ...o });
const ANSWER = { ok: true, links: LINKS(), prev: LINKS({ guide: 80, review: 10 }), beaches: [['<b>Nāpili</b>', 20]], places: [['Kapalua Coastal Trail', 11]], hours: [[16, 12]], codes: [['boat-deck', 20, 12], ['before-tour', 11, null]], series: { guide: [10, 12, 11], review: null, before: null } };
const LIVE = { w: { current: { temperature_2m: 72.3, precipitation: 0, cloud_cover: 14, wind_speed_10m: 16.4, wind_direction_10m: 350, uv_index: 3 } }, s: { current: { wave_height: 5.2, wave_period: 9 } } };
const ALERT = (event, UGC) => ({ properties: { event, status: 'Actual', onset: new Date(Date.now() - 36e5).toISOString(), ends: new Date(Date.now() + 36e6).toISOString(), description: '', geocode: { UGC } } });
// feed.alerts, feed.live and feed.report: what the three addresses of Home answer. Nothing there means that it fails.
const serve = async (page, feed) => { const asked = [];
  await page.route('**/api/**', (r) => { const u = new URL(r.request().url()); asked.push(u.pathname + u.search);
    const a = u.pathname.endsWith('tour-report') ? feed.report : u.searchParams.get('k') === 'alerts' ? feed.alerts && { at: new Date().toISOString(), features: feed.alerts } : u.searchParams.get('k') === 'live' ? feed.live : null;
    return a ? r.fulfill({ json: a }) : r.fulfill({ status: 502, json: {} }); }); return asked; };
const text = (page, id) => page.evaluate((x) => document.getElementById(x).innerText.replace(/\s+/g, ' '), id);
{ const { page, ctx } = await open('/portal-shop/tour.html#before', { width: 390, height: 844 }, init(mine)); const asked = await serve(page, { report: ANSWER, alerts: [], live: LIVE }); await page.click('.nav a[data-part=home]'); await page.waitForSelector('#ccSeen .cc-bar');
  const rows = () => page.$$eval('#hSetup .cc-go', (l) => l.map((x) => x.id)), had = await rows(); ok(/Map of Oʻahu/.test(await text(page, 'hIsl')), 'the island of the guests is named');
  same(await page.$$eval('.nav a', (l) => l.map((a) => a.textContent)), TABS, 'the tabs of a tour company'); ok(await page.evaluate(() => { const n = document.querySelector('.nav'), b = document.querySelector('.bar').getBoundingClientRect().bottom; return Math.abs(n.getBoundingClientRect().top - b) < 1 && n.offsetHeight < 60 && document.documentElement.scrollWidth <= innerWidth && document.getElementById('shopName').textContent === 'Blue Boat Tours'; }), 'on a phone the tabs are one row under the name');
  const K = await text(page, 'ccKpis'); ok(/opened your guide 40 Down 50% vs prior 30 days/.test(K) && /review link 12 Up 20%/.test(K) && /Most opened place <b>Nāpili<\/b> 80% of guests/.test(K) && /before the tour Under 10/.test(K), 'the four numbers: ' + K);
  same(await page.$$eval('#ccKpis svg', (l) => l.length), 1, 'a line only where every step has 10 people');
  ok(/Waves 5 ft 9s period, off Waikīkī Wind 16 mph from the N Rain/.test(await text(page, 'ccWx')), 'the conditions: ' + await text(page, 'ccWx'));
  await page.click('#sPhone'); await page.fill('#askV', '(808) 555-0100'); await page.click('#askS'); await page.waitForFunction(() => !document.querySelector('#sPhone') && !document.querySelector('dialog'));
  await page.click('#sGoogle'); await page.fill('#askV', 'https://evil.example/r'); await page.click('#askS'); ok(/not a Google review link/.test(await page.textContent('#askM')), 'a bad link in the window'); await page.fill('#askV', G); await page.click('#askS'); await page.waitForFunction(() => !document.querySelector('#sGoogle') && !document.querySelector('dialog'));
  await page.click('#sSend'); await page.click('[data-copy=bMail]'); ok(await page.isHidden('#per'), 'no days to pick where nothing is counted'); await page.click('.nav a[data-part=home]'); await page.waitForSelector('#sDown'); same([had, await rows()], [['sSetup', 'sPhone', 'sGoogle', 'sSend', 'sDown'], ['sSetup', 'sDown']], 'what needs the owner');
  same([await page.getAttribute('#hMap', 'src'), await page.getAttribute('#hMapO', 'href')].map((u) => /[?&]nt=1(&|$)/.test(u)), [true, true], 'the guide on Home offers no other company tours'); same(asked.filter((u) => /tour-report/.test(u)), ['/api/tour-report?days=30&ref=blue-boat'], 'the numbers are asked once');
  await page.click('#per [data-d="7"]'); await page.waitForFunction(() => /Last 7 days, updated/.test(document.getElementById('ccUpd').textContent)); ok(asked.includes('/api/tour-report?days=7&ref=blue-boat'), '7 days');
  await page.click('#gShow'); await page.waitForFunction(() => /^data:image/.test(document.getElementById('shQr').src)); await shot(page, 'home-code'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog'));
  // Guest activity: the same days, or a month.
  await page.click('.nav a[data-part=report]'); await page.waitForSelector('#mBody .cc-hr'); ok(/4 PM 12/.test(await text(page, 'mBody')), 'the hours'); await page.selectOption('#mPick', { index: 2 }); await page.waitForFunction(() => /the month before/.test(document.getElementById('mBody').textContent)); ok(asked.some((u) => /month=20\d\d-\d\d&ref=blue-boat$/.test(u)), 'a month');
  // QR codes: a name makes a link with its tag, once. The chart knows the name.
  await page.click('.nav a[data-part=codes]'); await page.evaluate(() => { const d = QRCode.toDataURL; window.__codes = []; QRCode.toDataURL = function (l) { __codes.push(l); return d.apply(this, arguments); }; });
  await page.fill('#qName', 'Boat deck'); await page.click('#qAdd'); await page.waitForSelector('#qI3[src^=data]'); same((await page.evaluate(() => __codes)).pop(), 'https://oceansafety.app/?ref=blue-boat&island=oahu&nt=1&u=boat-deck', 'the link of a named code');
  await page.fill('#qName', ' boat  DECK'); await page.click('#qAdd'); ok(/already/.test(await page.textContent('#qMsg')), 'a name twice'); await page.fill('#qName', '!!'); await page.click('#qAdd'); ok(/letters or numbers/.test(await page.textContent('#qMsg')), 'a name without letters');
  await page.click('.nav a[data-part=home]'); await page.click('.nav a[data-part=codes]'); await page.waitForSelector('#qChart .cc-bar'); ok(/Boat deck 60% 12 of 20 guests opened a place. Before the tour Under 10 of 11/.test(await text(page, 'qChart')), 'the chart of the codes: ' + await text(page, 'qChart'));
  await page.click('#qList .rm'); same(await page.$$eval('#qList .cc-code b', (l) => l.map((x) => x.textContent)), ['After the tour', 'Before the tour', 'Rental gear'], 'a code is taken out'); await ctx.close(); }
// An alert stands where the wave height would be, and a check or a count that failed says so.
for (const [m, feed, want, not] of [['a surf alert', { alerts: [ALERT('High Surf Warning', ['HIZ006', 'HIZ007', 'HIZ009'])], live: LIVE }, /Surf alert High Surf Warning on some shores.*is in effect until/, /5 ft/], ['a surf alert on another island', { alerts: [ALERT('High Surf Warning', ['HIZ029'])], live: LIVE }, /Waves 5 ft/, /Warning/],
  ['a tsunami', { alerts: [ALERT('Tsunami Warning', ['HIZ006'])], live: LIVE }, /Alert Tsunami Warning for the whole island.*Leave the shore now/, /5 ft/], ['nothing answers', {}, /Surf alerts could not be checked.*Conditions are unavailable/, /ft/]]) {
  const { page, ctx } = await open('/portal-shop/tour.html#before', null, init(mine)); await serve(page, feed); await page.click('.nav a[data-part=home]'); await page.waitForFunction((r) => new RegExp(r).test((document.getElementById('ccWx') || { innerText: '' }).innerText.replace(/\s+/g, ' ')), want.source, { timeout: 5000 }).catch(() => {});
  const w = await text(page, 'ccWx'); ok(want.test(w) && !not.test(w), `${m}: ${w}`); if (!feed.report) ok(/could not be loaded/.test(await text(page, 'ccKpis')), m + ': numbers that failed'); await ctx.close(); }
// Take the tour: every stop finds what it points at, and it ends on Home.
for (const size of [null, { width: 390, height: 844 }]) { const { page, ctx } = await open('/portal-demo/tour.html', size); await page.waitForSelector('#sSend'); await page.click('#tourBtn'); let n = 0;
  for (;;) { await page.waitForTimeout(450); const s = await page.evaluate(() => { const c = document.querySelector('.to-card'), r = c.getBoundingClientRect(), h = document.querySelector('.to-hi'), b = h.getBoundingClientRect(), last = c.querySelector('.go').textContent === 'Done'; return { t: c.querySelector('h2').textContent, last, seen: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, off: h.classList.contains('off'), lit: b.height > 30, over: !h.classList.contains('off') && b.bottom > r.top && b.top < r.bottom && b.right > r.left && b.left < r.right }; });
    ok(s.seen && (n && !s.last ? !s.off && s.lit : s.off) && !s.over, `Take the tour, ${s.t}: ${JSON.stringify(s)}`); if (n === 2) await shot(page, 'tour-' + (size ? 'phone' : 'desktop')); n++; await page.click('.to-card .go'); if (s.last) break; }
  same([n, await page.$('.to-card'), await page.evaluate(() => location.hash)], [11, null, '#home'], 'the tour ends'); await ctx.close(); }
{ const { page, ctx } = await open('/portal-shop/tour.html#after', null, init(mine)); await page.waitForSelector('#rSave');
  const phone = page.frameLocator('#aFrame'), msg = () => page.textContent('#rMsg');
  same(await page.inputValue('#aLink'), 'https://oceansafety.app/thanks/blue-boat', 'the link'); await page.waitForFunction(() => /^data:image\/png/.test(document.getElementById('aQr').src) && document.getElementById('aDl').href === document.getElementById('aQr').src);
  if (shots) fs.writeFileSync(path.join(shots, 'qr.png'), Buffer.from((await page.getAttribute('#aQr', 'src')).split(',')[1], 'base64'));
  await phone.locator('text=Mahalo for coming out with Blue Boat Tours').waitFor();
  await page.fill('#rGoogle', 'https://evil.example/r'); await page.click('#rSave'); ok(/Google review link/.test(await page.textContent('#eGoogle')) && /Nothing was saved/.test(await msg()), 'a bad link is named'); same(await page.evaluate(() => window.__saved || []), [], 'a bad link is not sent');
  same(await phone.locator('#reviews a').count(), 0, 'a bad link is not on the phone');
  await page.fill('#rGoogle', G); await page.fill('#rTrip', T); await page.fill('#rNote', 'Thanks for sailing with us.'); await phone.locator('text=Or on Tripadvisor').waitFor(); ok(/Thanks for sailing/.test(await phone.locator('#ask').textContent()), 'the phone follows');
  await page.click('#rSave'); await page.waitForFunction(() => /Saved/.test(document.getElementById('rMsg').textContent)); same(await page.evaluate(() => window.__saved), [{ review_google: G, review_tripadvisor: T, thanks_note: 'Thanks for sailing with us.' }], 'what is saved'); await shot(page, 'dashboard-after');
  await page.evaluate(() => { window.__fail = 1; }); await page.click('#rSave'); await page.waitForFunction(() => /not accepted/.test(document.getElementById('rMsg').textContent)).catch(() => ok(false, 'a refusal by the database reads as saved'));
  await page.click('.nav a[data-part=before]'); same(await page.inputValue('#bLink'), 'https://oceansafety.app/?ref=blue-boat&island=oahu&u=before-tour&tab=family', 'the link before the tour');
  ok((await page.inputValue('#bMail')).includes('guide to Oʻahu') && (await page.inputValue('#bText')).includes('u=before-tour'), 'the messages'); await shot(page, 'dashboard-before');
  await page.route('**/api/tour-report**', (r) => r.fulfill({ status: 403, json: { ok: false } })); await page.click('.nav a[data-part=report]'); await page.waitForSelector('text=could not be loaded'); await ctx.close(); }
for (const [n, size] of [['desktop', null], ['phone', { width: 390, height: 844 }]]) {
  const { page, ctx } = await open('/portal-demo/tour.html?for=Blue+Reef&island=oahu', size);
  // The sample goes to companies: it says so on every tab, holds no link that works once it is pasted, and its codes carry the name on.
  await page.waitForSelector('#sSend'); ok(await page.isHidden('#out'), 'nobody is signed in to the sample');
  await page.evaluate(() => { const d = QRCode.toDataURL; window.__codes = []; QRCode.toDataURL = function (l) { __codes.push(l); return d.apply(this, arguments); }; });
  await page.click('#gShow'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog'));
  for (const k of ['home', 'report', 'after', 'before', 'rentals', 'codes']) {
    await page.click(`.nav a[data-part=${k}]`); await page.waitForFunction((x) => document.querySelector('.nav a.on').dataset.part === x, k);   // the address changes before the tab is drawn
    ok(await page.isVisible('#trSample'), k + ': the sample says so');
    same(await page.$$eval('#tour input,#tour textarea', (l) => l.map((x) => x.value).filter((v) => /your-tours|oceansafety\.app|localhost/.test(v))), [], k + ': a link of the sample to copy');
  }
  const codes = await page.evaluate(() => __codes); ok(codes.length === 8 && codes.every((l) => /island=oahu/.test(l) && /for=Blue%20Reef/.test(l)), 'every code of the sample has the name: ' + codes);
  await page.click('.nav a[data-part=home]');
  await page.waitForFunction(() => window.OCEANSAFE_DEMO); await page.waitForSelector('#ccSeen .cc-bar'); ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), n + ': Home is too wide'); await shot(page, 'home-' + n); await page.click('.nav a[data-part=after]'); await page.waitForSelector('#rSave'); await page.click('#rSave'); ok(/demo/.test(await page.textContent('#rMsg')), n + ': the demo saves nothing');
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), n + ': the page is too wide'); await shot(page, 'demo-' + n);
  await page.click('.nav a[data-part=report]'); await page.waitForSelector('text=Sample numbers'); await shot(page, 'report-' + n); await ctx.close();
}
await br.close(); srv.close();
if (fails.length) { console.error(fails.map((f) => 'FAIL ' + f).join('\n')); console.error(`${fails.length} of ${checks} checks failed`); process.exit(1); }
console.log(`thanks: ${checks} checks ok`);
