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
import handler, { owns, queries, refOf, shape } from '../../netlify/functions/tour-report.mjs';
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
  { links: { thanks: 30, review: null, before: 10, guide: 42, opened: 12 }, prev: { thanks: null, review: null, before: null, guide: null, opened: null }, beaches: [['A', 10]], places: [] }, 'small numbers stay out');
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
const init = (row, fail) => ({ fn: ([r, f]) => { window.__db = r; window.__fail = f; try { localStorage.setItem('os_pw_asked_u1', '1'); } catch (e) {} }, arg: [row, fail] });
for (const from of ['portal-shop/dashboard.html', 'portal-shop/products.html', 'portal/dashboard.html']) {
  const { page, ctx } = await open('/' + from, null, init(mine)); await page.waitForURL('**/tour.html').catch(() => ok(false, from + ' keeps a tour company')); await ctx.close();
}
{ const { page, ctx } = await open('/portal-shop/tour.html', null, init({ ...mine, segment: 'retail' })); await page.waitForURL('**/dashboard.html').catch(() => ok(false, 'a shop stays on the tour page'));
  await page.waitForFunction(() => /Blue Boat/.test(document.getElementById('hi').textContent)); ok(await page.isVisible('#invCard'), 'a shop keeps its inventory');
  same(await page.$$eval('.nav a', (l) => l.map((a) => a.textContent)), ['Dashboard', 'Sales', 'Products', 'Inventory', 'Promotions', 'Assets', 'Tour', 'Sign out'], 'the tabs of a shop'); await ctx.close(); }
// Home: three things to set up, each ticked once it is there. The tour page asks for a password and nothing else.
{ const { page, ctx } = await open('/portal-shop/tour.html', { width: 390, height: 844 }, init(mine)); await page.waitForSelector('#sPhone');
  const on = () => page.$$eval('#hSetup .fl-row', (l) => l.map((x) => x.classList.contains('ok'))), had = await on(); ok(/map of Oʻahu/.test(await page.textContent('#hIsl')), 'the island of the guests is named');
  same(await page.$$eval('.nav a', (l) => l.map((a) => a.textContent)), ['Home', 'After tour', 'Before tour', 'Rentals', 'Report'], 'the tabs of a tour company'); ok(await page.evaluate(() => { const n = document.querySelector('.nav'), b = document.querySelector('.bar').getBoundingClientRect().bottom; return Math.abs(n.getBoundingClientRect().top - b) < 1 && n.offsetHeight < 60 && document.documentElement.scrollWidth <= innerWidth && document.getElementById('shopName').textContent === 'Blue Boat Tours'; }), 'on a phone the tabs are one row under the name');
  await page.click('#sPhone'); await page.fill('#askV', '(808) 555-0100'); await page.click('#askS'); await page.waitForFunction(() => document.querySelector('#sPhone.ok') && !document.querySelector('dialog'));
  await page.click('#sGoogle'); await page.fill('#askV', 'https://evil.example/r'); await page.click('#askS'); ok(/not a Google review link/.test(await page.textContent('#askM')), 'a bad link in the window'); await page.fill('#askV', G); await page.click('#askS'); await page.waitForFunction(() => document.querySelector('#sGoogle.ok') && !document.querySelector('dialog'));
  await page.click('#sSend'); await page.click('[data-copy=bMail]'); await page.click('.nav a[data-part=home]'); await page.waitForSelector('#sPhone'); same([had, await on(), !!(await page.$('.fl-prog'))], [[false, false, false], [true, true, true], false], 'the setup ends');
  await page.click('#gShow'); await page.waitForFunction(() => /^data:image/.test(document.getElementById('shQr').src)); await shot(page, 'home-code'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog')); await ctx.close(); }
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
  await page.waitForSelector('#sPhone'); ok(await page.isHidden('#out'), 'nobody is signed in to the sample');
  await page.evaluate(() => { const d = QRCode.toDataURL; window.__codes = []; QRCode.toDataURL = function (l) { __codes.push(l); return d.apply(this, arguments); }; });
  await page.click('#gShow'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog'));
  for (const k of ['home', 'after', 'before', 'rentals', 'report']) {
    await page.click(`.nav a[data-part=${k}]`); await page.waitForFunction((x) => location.hash === '#' + x, k); ok(await page.isVisible('#trSample'), k + ': the sample says so');
    same(await page.$$eval('#tour input,#tour textarea', (l) => l.map((x) => x.value).filter((v) => /your-tours|oceansafety\.app|localhost/.test(v))), [], k + ': a link of the sample to copy');
  }
  const codes = await page.evaluate(() => __codes); ok(codes.length === 4 && codes.every((l) => /island=oahu/.test(l) && /for=Blue%20Reef/.test(l)), 'every code of the sample has the name: ' + codes);
  await page.click('.nav a[data-part=home]');
  await page.waitForFunction(() => window.OCEANSAFE_DEMO); await page.waitForSelector('#sPhone'); await shot(page, 'home-' + n); await page.click('.nav a[data-part=after]'); await page.waitForSelector('#rSave'); await page.click('#rSave'); ok(/demo/.test(await page.textContent('#rMsg')), n + ': the demo saves nothing');
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), n + ': the page is too wide'); await shot(page, 'demo-' + n);
  await page.click('.nav a[data-part=report]'); await page.waitForSelector('text=Sample numbers'); await shot(page, 'report-' + n); await ctx.close();
}
await br.close(); srv.close();
if (fails.length) { console.error(fails.map((f) => 'FAIL ' + f).join('\n')); console.error(`${fails.length} of ${checks} checks failed`); process.exit(1); }
console.log(`thanks: ${checks} checks ok`);
