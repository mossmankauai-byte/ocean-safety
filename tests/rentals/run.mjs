/* Gear to rent from a tour company: the Rentals tab of its Store dashboard and the Rent gear button in the app.
 * Nothing leaves the machine: the store's database and Square are played by this file.
 *
 *   node tests/rentals/run.mjs [--shots=DIR]
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const shots = (process.argv.find((a) => a.startsWith('--shots=')) || '').slice(8);
const fails = []; let checks = 0;
const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; }, same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);
const TYPE = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
// The store's client, played: every write lands in window.__w.
const FAKE = `window.supabase={createClient:()=>({rpc:async()=>({}),auth:{getSession:async()=>({data:{session:{access_token:'x',user:{id:'u1'}}}})},from:(t)=>{
  let out={data:JSON.parse(JSON.stringify(window.__db[t]||[]))};const w=[t];
  const q=new Proxy({},{get:(_,k)=>k==='then'?(r)=>r(out):(...v)=>{if(/^(update|insert|delete)$/.test(k)){w.push(k,v[0]);(window.__w=window.__w||[]).push(w);out=window.__fail?{error:{code:window.__fail}}:{data:[{id:'x'}]}}return q}});return q}})};`;
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; if (p.startsWith('/thanks/')) p = '/thanks.html';
  const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f);
  // Paying in the app is switched off in the shipped files (PAY_OPEN). The pay code is still tested here, on copies with the switch on.
  if (/^\/assets\/(store-)?rentals\.js$/.test(p)) { const t = b.toString(); if (!t.includes('const PAY_OPEN = false;')) throw new Error(p + ' ships with paying switched on'); b = t.replace('const PAY_OPEN = false;', 'const PAY_OPEN = true;'); }
  if (/^\/portal.*html$/.test(p)) b = b.toString().replace(/<script src="https:\/\/cdn\.jsdelivr[^>]*>/, '<script src="/fake-store.js">');
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(b);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch();
const GEAR = [{ id: 'g1', title: 'Snorkel set, 1 day', price_cents: 1500, image_url: null }, { id: 'g2', title: 'Kayak <b>, 3 days', price_cents: 9950, image_url: null }, { id: 'g3', title: 'Dry bag', price_cents: 2800, image_url: null }];
let row = null, asked = [], pay = null;
async function open(url, device, init) {
  const ctx = await br.newContext({ ...(device ? pw.devices[device] : { viewport: { width: 1180, height: 900 } }), serviceWorkers: 'block' }), page = await ctx.newPage();
  page.on('pageerror', (e) => { if (/^\/(portal|\?)/.test(url)) ok(false, `${url}: page error ${e.message}`); });
  await ctx.route('**/*', (r) => {
    const u = r.request().url();
    if (u.endsWith('/fake-store.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    if (u.includes('/rpc/get_partner_page')) return r.fulfill({ json: row ? [row] : [] });
    if (u.includes('/rpc/get_partner_products')) return r.fulfill({ json: GEAR });
    if (u.includes('/create-square-checkout')) { asked.push(JSON.parse(r.request().postData())); return r.fulfill(pay); }
    if (u.startsWith('https://square.example/')) return r.fulfill({ contentType: 'text/html', body: 'square' });
    return u.startsWith(host) ? r.continue() : r.abort();
  });
  await page.addInitScript(() => { try { localStorage.setItem('disclaimerAccepted', '1'); localStorage.setItem('os_pw_asked_u1', '1'); localStorage.setItem('os_tour_setup_p1', '1'); } catch (e) {} });
  if (init) await page.addInitScript(init.fn, init.arg);
  await page.goto(host + url, { waitUntil: 'domcontentloaded' }); return { page, ctx };
}
const shot = async (page, n) => { if (shots) { await page.waitForTimeout(600); await page.screenshot({ path: path.join(shots, n + '.png') }); } };

async function dashboard() {
  // As on Maui: guests call, so the tab speaks of no Square, no codes and no bookings.
  const { page, ctx } = await open('/portal-demo/tour.html#rentals'); await page.waitForSelector('#rtGear .fl-row');
  same(await page.$$eval('#rtGear .fl-row', (l) => l.length), 5, 'the demo gear'); same(await page.$$eval('#rtGear img.dr', (l) => l.filter((x) => x.complete && x.naturalWidth).length), 5, 'each sample has a picture that loads'); ok(!(await page.$('#rtBooks')) && !/Square|code when|book/i.test(await page.textContent('#rtIntro') + await page.textContent('#rtPay')), 'no Square and no bookings where guests call'); await shot(page, 'rentals-dashboard');
  await page.click('#rtAdd'); await page.click('#rtSave'); ok(/name/.test(await page.textContent('#rtMsg')), 'gear without a name');
  await page.fill('#rtName', 'Kayak'); await page.fill('#rtPrice', '0'); await page.click('#rtSave'); ok(/price/.test(await page.textContent('#rtMsg')), 'gear without a price');
  await page.fill('#rtPrice', '65'); await page.selectOption('#rtLen', '4 hours'); await shot(page, 'rentals-sheet'); await page.click('#rtSave'); await page.waitForFunction(() => /Kayak/.test(document.getElementById('rtGear').textContent) && !document.querySelector('dialog'));
  await page.click('#rtGear .fl-row >> nth=0'); await page.click('#gHide'); await page.waitForFunction(() => document.querySelector('#rtGear .dim') && !document.querySelector('dialog'));
  await page.click('#rtGear .fl-row >> nth=1'); await page.fill('#gPrice', '48'); await page.click('#gSave'); await page.waitForFunction(() => /\$48/.test(document.getElementById('rtGear').textContent) && !document.querySelector('dialog'));
  await page.waitForFunction(() => /^data:image/.test(document.getElementById('rtQr').src));
  // A photo of their own, and a text about a return that the company sends itself.
  await page.click('#rtGear .fl-row >> nth=1'); await page.setInputFiles('#gPhoto', path.join(root, 'sw.js')); await page.click('#gSave'); await page.waitForFunction(() => /could not be read/.test(document.getElementById('gMsg').textContent));
  await page.setInputFiles('#gPhoto', path.join(root, 'assets/stock/snorkeling.jpg')); await page.click('#gSave'); await page.waitForFunction(() => document.querySelector('#rtGear .rt-pic img[src^="data:image/jpeg"]') && !document.querySelector('dialog'));
  await page.click('#rtTx'); const words = () => page.inputValue('#txM'); ok(/Your Tour Company.*rental \(Snorkel set\) is due back by .*9:00 AM/i.test(await words()), 'a reminder: ' + await words());
  await page.click('#txGo'); ok(/area code/.test(await page.textContent('#txMsg')), 'a text without a number'); await page.fill('#txN', '(808) 555-0100'); await page.click('[data-k=late]'); ok(/was due back/.test(await words()) && await page.evaluate(() => new Date(document.getElementById('txD').value + 'T' + document.getElementById('txT').value + ':00-10:00') < Date.now()), 'a late text is about the past'); await shot(page, 'rentals-text');
  await page.evaluate(() => document.getElementById('txGo').addEventListener('click', (e) => e.preventDefault())); await page.click('#txGo'); ok(/^sms:8085550100\?&body=Aloha.*was%20due%20back/.test(await page.getAttribute('#txGo', 'href')), 'the text opens on their own phone');
  await page.click('[data-k=back]'); ok(/is back with us.*\[your link\]/.test(await words()) && !(await page.isVisible('#txDue')), 'a thank you: ' + await words()); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog'));
  // The demo app in the same browser has the new gear and the new price, and not what was hidden.
  const app = await ctx.newPage(); await app.setViewportSize({ width: 390, height: 844 }); await app.goto(host + '/?ref=your-tours&island=maui&u=rentals&rentals=1'); await app.waitForSelector('.rn-it');
  const names = await app.$$eval('.rn-it', (l) => l.map((x) => x.textContent)); ok(names.some((n) => /Kayak4 hours\$65/.test(n)) && names.some((n) => /Snorkel set1 week\$48/.test(n)), 'new gear and price in the demo app: ' + names); ok(!names.some((n) => /Snorkel set1 day/.test(n)), 'hidden gear in the demo app');
  ok(await app.$('.rn-it img[src^="data:image/jpeg"]') && await app.$('.rn-it img.dr'), 'the photo and the drawings in the app'); await shot(app, 'app-list'); await app.click('.rn-it >> nth=0'); await app.selectOption('#rnQ', '2'); ok(/Pick up .*9:00 AM.*Bring back by/s.test(await app.textContent('#rnDue')), 'the hours');
  ok(/Nothing is reserved until you call\. Say: 2 x Snorkel set for 1 week, picked up .*9:00 AM/.test(await app.textContent('#rn')), 'what to say on the phone'); await app.click('#rnTel'); ok(/nobody is called/.test(await app.textContent('#rnMsg')) && !(await app.$('#rn a[href^="tel:"]')), 'the sample dials nobody'); await shot(app, 'app-item'); await app.click('.rn-back'); await app.evaluate(() => closeSheet()); await app.waitForSelector('#rentChip'); await shot(app, 'app-map');
  await app.click('#rentChip'); ok(await app.isVisible('.rn-it'), 'the button on the map opens the list'); await ctx.close();
}
async function paid() {   // &pay=1: the demo the way it is on Kauaʻi
  const { page, ctx } = await open('/portal-demo/tour.html?pay=1#rentals'); await page.waitForSelector('#rtBook table'); same(await page.$$eval('#rtBook tr', (l) => l.length), 5, 'the demo bookings');
  await page.click('#rtBook [data-to=collected]'); same(await page.$$eval('#rtBook [data-to=returned]', (l) => l.length), 3, 'picked up turns to returned'); await shot(page, 'rentals-paid'); await page.click('#rtBook [data-kind=late]'); ok(/\(Kayak\) was due back/.test(await page.inputValue('#txM')), 'a late booking writes its own text'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog'));
  await page.goto(host + (await page.getAttribute('#rtOpen', 'href')).replace('https://oceansafety.app', '')); await page.click('.rn-it >> nth=0'); await page.selectOption('#rnQ', '2'); same(await page.textContent('#rnGo'), 'Pay $30', 'the total');
  await page.click('#rnGo'); ok(/demo/.test(await page.textContent('#rnMsg')), 'the demo charges nothing'); await ctx.close();
}
async function owner() {
  const me = (x) => ({ fn: (d) => { window.__db = d; }, arg: { partners: [{ id: 'p1', name: 'Blue Boat', slug: 'blue-boat', segment: 'tours', island: 'kauai', status: 'live', ...x }], products: GEAR.map((g) => ({ ...g, active: true })),
    orders: [{ id: 'o1', status: 'paid', pickup_code: 'HONU', rental_return_due: '2026-12-31T19:00:00Z', order_items: [{ title: 'Snorkel <i>set, 1 day', qty: 2 }] }] } });
  const { page, ctx } = await open('/portal-shop/tour.html#rentals', null, me({})); await page.waitForSelector('#rtGear .fl-row');
  same(await page.$$eval('#rtGear .fl-row span:not(.rt-pic)', (l) => l.map((x) => x.textContent)), ['Snorkel set1 day', 'Kayak <b>3 days', 'Dry bagFor sale'], 'gear without a length is for sale'); ok(await page.isVisible('#rtSq'), 'asks for Square');
  ok(/HONU.*2 x Snorkel <i>set.*Out Wed, Dec 30, 9:00 AMBack Thu, Dec 31, 9:00 AM/s.test(await page.textContent('#rtBook')), 'a booking, in Hawaiʻi time');
  const shut = () => page.waitForFunction(() => !document.querySelector('dialog'));
  await page.click('#rtBook [data-b]'); await page.waitForSelector('#rtBook [data-to=returned]'); await page.click('#rtAdd'); await page.fill('#rtName', 'Fins'); await page.fill('#rtPrice', '7.5'); await page.click('#rtSave'); await shut();
  await page.click('#rtGear .fl-row >> nth=0'); await page.fill('#gPrice', '18'); await page.click('#gSave'); await shut(); await page.click('#rtGear .fl-row >> nth=0'); await page.click('#gHide'); await shut();
  same(await page.evaluate(() => __w), [['orders', 'update', { status: 'collected' }], ['products', 'insert', { title: 'Fins, 1 day', price_cents: 750, active: true, partner_id: 'p1', mode: 'storefront', source: 'manual', category: 'rental' }], ['products', 'update', { price_cents: 1800 }], ['products', 'update', { active: false }]], 'what is written');
  await page.evaluate(() => { window.__fail = '23503'; }); await page.click('#rtGear .fl-row >> nth=0'); await page.click('#gDel'); same(await page.evaluate(() => __w.length), 4, 'one tap deletes nothing'); await page.click('#gDel'); await page.waitForFunction(() => /has bookings/.test(document.getElementById('gMsg').textContent)).catch(() => ok(false, 'gear with bookings')); await ctx.close();
  { const { page, ctx } = await open('/portal-shop/tour.html#rentals', null, me({ island: 'maui' })); await page.click('#rtTel'); await page.fill('#askV', '555'); await page.click('#askS'); ok(/area code/.test(await page.textContent('#askM')), 'half a phone number');
    await page.fill('#askV', '(808) 555-0100'); await page.click('#askS'); await page.waitForFunction(() => /Guests call \(808\) 555-0100/.test(document.getElementById('rtPay').textContent)); same(await page.evaluate(() => __w), [['partners', 'update', { phone: '(808) 555-0100' }]], 'the phone number is saved'); await ctx.close(); }
}
async function guests() {
  const co = { slug: 'blue-boat', name: 'Blue Boat', segment: 'tours', island: 'kauai', can_buy: true, phone: '(808) 555-0100' };
  row = co; pay = { status: 409, json: { error: "this shop isn't open for orders right now" } };
  { const { page, ctx } = await open('/?ref=blue-boat&island=kauai&rentals=1', 'iPhone 13'); await page.waitForSelector('.rn-it'); same(await page.$$eval('.rn-it', (l) => l.map((x) => x.textContent)), ['Snorkel set1 day$15', 'Kayak <b>3 days$99.50', 'DDry bag$28'], 'the list, markup as text, what is for sale last');
    await page.click('.rn-it'); await page.selectOption('#rnQ', '3'); await page.fill('#rnD', '2020-01-01'); await page.dispatchEvent('#rnD', 'change'); ok(await page.isDisabled('#rnGo'), 'a day in the past');
    const day = await page.getAttribute('#rnD', 'max'); await page.fill('#rnD', day); await page.dispatchEvent('#rnD', 'change'); await page.selectOption('#rnT', '14'); await page.click('#rnGo'); await page.waitForFunction(() => /Not booked: this shop/.test(document.getElementById('rnMsg').textContent));
    same(asked[0], { slug: 'blue-boat', items: [{ product_id: 'g1', qty: 3 }], fulfillment: 'pickup', rental_return_due: new Date(Date.parse(day + 'T14:00:00-10:00') + 864e5).toISOString() }, 'what Square is asked');
    pay = { json: { checkout_url: 'https://square.example/pay', pickup_code: 'HONU' } }; await page.click('#rnGo'); await page.waitForURL('https://square.example/pay'); await ctx.close(); }
  { const { page, ctx } = await open('/?ref=blue-boat&island=kauai&rentals=1', 'Pixel 7'); await page.waitForSelector('.rn-it'); await page.evaluate(() => { window.nwsHalt = () => ({ ev: 'Tsunami Warning' }); }); await page.click('.rn-it');
    ok(!(await page.$('.rn-go')) && /Tsunami Warning in force/.test(await page.textContent('#rn')), 'no gear under a tsunami warning'); await ctx.close(); }
  row = { ...co, island: 'maui' };
  { const { page, ctx } = await open('/?ref=blue-boat&island=maui&rentals=1', 'Pixel 7'); await page.waitForSelector('.rn-it'); await page.click('.rn-it'); same(await page.getAttribute('.rn-go', 'href'), 'tel:8085550100', 'on an island we do not sell on, a guest calls'); await ctx.close(); }
  row = { ...co, island: 'maui', phone: null }; { const { page, ctx } = await open('/?ref=blue-boat&island=maui&rentals=1', 'Pixel 7'); await page.waitForTimeout(2500); ok(!(await page.$('#rentChip')) && !(await page.$('.rn-it')), 'no button without a way to reserve'); await ctx.close(); }
  row = { ...co, island: 'maui' };
  // No other company's tours, before the row lands (the link says so) and after it (any other link). A hotel keeps them.
  for (const [url, r, none] of [['/?ref=blue-boat&island=maui&u=before-tour', null, true], ['/?ref=blue-boat&island=maui&nt=1&u=boat-deck', null, true], ['/?ref=blue-boat&island=maui', row, true], ['/?ref=blue-boat&island=maui', { ...row, segment: 'hotel' }, false]]) {
    row = r; const { page, ctx } = await open(url, 'Pixel 7'); await page.waitForTimeout(2500);
    const got = await page.evaluate(() => { const b = ACTIVE.data.beaches ? ACTIVE.data.beaches.find((x) => !x.warning_only) : B.find((x) => !x.warning_only); openSheet(b.id); const vi = !!document.querySelector('[data-vi-partner-id]') || !!document.querySelector('script[data-vi-script]'); closeSheet(); openToursSheet(); const sheet = !!document.querySelector('#sc [id^="tourcard-"]'); return { tab: getComputedStyle(document.querySelector('#tabs .tab[data-tab=tours]')).display === 'none', vi, sheet }; });
    same(got, none ? { tab: true, vi: false, sheet: false } : { tab: false, vi: true, sheet: true }, `other companies' tours at ${url} for ${r ? r.segment : 'a row that never lands'}`); await ctx.close(); }
  row = { ...co, island: 'maui' };
  for (const [m, r, url] of [['a hotel', { ...co, segment: 'hotel' }, '/?ref=blue-boat&island=kauai'], ['another island', co, '/?ref=blue-boat&island=maui']]) {
    row = r; const { page, ctx } = await open(url, 'Pixel 7'); await page.waitForTimeout(2500); ok(!(await page.$('#rentChip')), m + ' has no Rent gear button'); await ctx.close(); }
}
await dashboard().catch((e) => ok(false, 'dashboard: ' + e.message)); await Promise.all([owner(), paid()].map((p) => p.catch((e) => ok(false, e.message)))); await guests().catch((e) => ok(false, 'guests: ' + e.message));
await br.close(); srv.close();
if (fails.length) { console.error(fails.map((f) => 'FAIL ' + f).join('\n')); console.error(`${fails.length} of ${checks} checks failed`); process.exit(1); }
console.log(`rentals: ${checks} checks ok`);
