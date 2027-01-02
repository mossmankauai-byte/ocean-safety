/* Settings and the first time setup of a tour company on its Store dashboard (assets/store-setup.js).
 * Nothing leaves the machine: the store's database, Square, Stripe and the website reader are played by this file.
 *
 *   node tests/setup/run.mjs [--shots=DIR]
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
const TYPE = { '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
// A small database that keeps what is written, so that a second run over the same items can be tried. It lives in the page's session storage.
const FAKE = `(()=>{const K='__db',get=()=>JSON.parse(sessionStorage.getItem(K)||JSON.stringify(window.__seed||{})),put=(d)=>sessionStorage.setItem(K,JSON.stringify(d));window.__get=get;window.__put=put;
window.supabase={createClient:()=>({rpc:async()=>({}),auth:{getSession:async()=>({data:{session:{access_token:'tok',user:{id:'u1'}}}})},from:(t)=>{let op='select',v=null;const w=[];let one=false;
 const run=()=>{const d=get();d[t]=d[t]||[];const hit=(x)=>w.every(([k,y])=>!(k in x)||x[k]===y);let out;
  if(window.__fail===t+'.'+op)return{data:null,error:{code:'x'}};
  if(op==='insert'){out=[].concat(v).map((x,i)=>({id:'n'+(d[t].length+i),...x}));d[t].push(...out)}else if(op==='update'){out=d[t].filter(hit);out.forEach((x)=>Object.assign(x,v))}else out=d[t].filter(hit);
  put(d);return{data:one?out[0]||null:out,error:null}};
 const q=new Proxy({},{get:(_,k)=>k==='then'?(r,e)=>Promise.resolve(run()).then(r,e):(...a)=>{if(k==='update'||k==='insert'){op=k;v=a[0]}if(k==='eq')w.push(a);if(k==='single'||k==='maybeSingle')one=true;return q}});return q}})}})();`;
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); if (/^\/portal.*html$/.test(p)) b = b.toString().replace(/<script src="https:\/\/cdn\.jsdelivr[^>]*>/, '<script src="/fake-store.js">');
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(b);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch();
const CO = { id: 'p1', owner: 'u1', name: 'Blue Boat', slug: 'blue-boat', segment: 'tours', island: 'maui', status: 'live', phone: '', website: null, address: null };
async function open(url, { co = {}, products = [], phone, flags = {} } = {}) {
  const ctx = await br.newContext({ ...(phone ? pw.devices['iPhone 13'] : { viewport: { width: 1180, height: 900 } }), serviceWorkers: 'block' }), page = await ctx.newPage(); const answer = {};
  page.on('pageerror', (e) => ok(false, `${url}: page error ${e.message}`));
  await ctx.route('**/*', async (r) => {
    const q = r.request(), u = q.url(), name = (/\/functions\/v1\/([\w-]+)/.exec(u) || [])[1] || (u.includes('/api/store-import') ? 'import' : '');
    if (u.endsWith('/fake-store.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    if (name) { const body = JSON.parse(q.postData() || '{}'); const a = answer[name]; return r.fulfill(a ? await a(body, page) : { status: 500, json: { error: 'x' } }); }
    if (u.includes('/rpc/')) return r.fulfill({ json: [] });
    if (/^https:\/\/(square|stripe)\.example\//.test(u)) return r.fulfill({ contentType: 'text/html', body: 'there' });
    return u.startsWith(host) ? r.continue() : r.abort();
  });
  await page.addInitScript(([seed, f]) => { window.__seed = seed; try { for (const k in f) if (!localStorage.getItem(k)) localStorage.setItem(k, f[k]); } catch (e) {} }, [{ partners: [{ ...CO, ...co }], products }, { os_pw_asked_u1: '1', disclaimerAccepted: '1', ...flags }]);
  await page.goto(host + url, { waitUntil: 'domcontentloaded' }); return { page, ctx, answer };
}
const shot = async (page, n) => { if (shots) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(shots, n + '.png') }); } };
const says = (page, sel, re, m) => page.waitForFunction(([s, r]) => { const e = document.querySelector(s); return e && new RegExp(r).test(e.textContent); }, [sel, re.source], { timeout: 6000 }).then(() => ok(true), async () => ok(false, `${m}: "${await page.textContent(sel).catch(() => 'nothing')}"`));
const gone = (page) => page.waitForFunction(() => !document.querySelector('dialog'));
const SETUP = 'os_tour_setup_p1', db = (page) => page.evaluate(() => __get());

async function words() {
  const { page, ctx } = await open('/portal-demo/tour.html'); await page.waitForSelector('#sSetup');
  const g = await page.evaluate(() => { const s = osSetupPart({ id: 'x' }, { esc: String, ISLAND: {}, flag: { get() {}, set() {} } }), L = ['Snorkel set \u2014 Daily', 'Surfboard (half day)', 'Kayak 2 hour', 'Kayak, 3 days', 'Bike: weekly', 'Fins 24 hrs', 'Sunscreen 3 oz', 'Sunset sail, 2 hours', 'Boat tour snorkel rental, 1 day', 'Full Day', 'Holiday shirt', 'Day pack', 'Cooler 0 days'];
    return [L.map((x) => { const y = s.guess(x); return [y.name, y.len]; }), s.titled('Kayak, 1 day', 'sale'), s.titled('Hat \u2014 Blue', 'sale'), s.titled('Kayak', '4 hours')]; });
  same(g, [[['Snorkel set', '1 day'], ['Surfboard', '4 hours'], ['Kayak', '2 hours'], ['Kayak', '3 days'], ['Bike', '1 week'], ['Fins', '24 hours'], ['Sunscreen 3 oz', ''], ['Sunset sail', ''], ['Boat tour snorkel rental', '1 day'], ['Full Day', ''], ['Holiday shirt', ''], ['Day pack', ''], ['Cooler 0 days', '']], 'Kayak (1 day)', 'Hat, Blue', 'Kayak, 4 hours'], 'what an item is taken for');
  await ctx.close();
}
async function demo() {
  const { page, ctx } = await open('/tourdemo'.replace('/tourdemo', '/portal-demo/tour.html')); await page.waitForSelector('#sSetup'); await page.waitForTimeout(700); ok(!(await page.$('dialog')), 'the sample opens no window by itself'); await shot(page, 'home-setup-row');
  await page.click('#sSetup button, button#sSetup').catch(() => ok(false, 'the row on Home has no button')); await page.waitForSelector('#suName'); await shot(page, 'setup-1');
  await page.fill('#suPhone', '555'); await page.click('#suSave'); await says(page, '#suMsg', /area code/, 'half a number'); await page.fill('#suPhone', '(808) 555-0100'); await page.click('#suSave'); await page.waitForSelector('#suSq'); await shot(page, 'setup-2');
  await page.click('#suSq'); await page.waitForSelector('#suISq'); await says(page, '#suW', /Connected on this sample only/, 'the sample says so'); await shot(page, 'setup-3'); await page.click('#suISq'); await page.waitForSelector('#suShow');
  same(await page.$$eval('.su-it select', (l) => l.map((x) => x.value)), ['4 hours', '1 day', '1 day', '', ''], 'the guesses'); await page.selectOption('.su-it >> nth=3 >> select', 'sale'); await shot(page, 'setup-items'); await page.click('#suShow'); await says(page, '#suIMsg', /4 items are in your guide/, 'brought over');
  await page.click('#suNext'); await says(page, '#suW', /Square connected[^]*4 items brought over/, 'the end'); await shot(page, 'setup-done'); await page.click('#suEnd'); await gone(page); ok(!(await page.$('#sSetup')), 'a finished setup asks no more');
  await page.click('.nav a[data-part=rentals]'); await page.waitForSelector('#rtGear .fl-row'); const gear = await page.$$eval('#rtGear .fl-row', (l) => l.map((x) => x.textContent)); ok(gear.some((x) => /Snorkel set4 hours/.test(x)) && gear.some((x) => /Reef safe sunscreen, 3 ozFor sale/.test(x)) && !gear.some((x) => /Parasail/.test(x)), 'the gear: ' + gear); await shot(page, 'rentals-after');
  const app = await ctx.newPage(); await app.setViewportSize({ width: 390, height: 844 }); await app.goto(host + '/?ref=your-tours&island=maui&rentals=1'); await app.waitForSelector('.rn-it'); ok(/For sale/.test(await app.textContent('#rn')), 'for sale in the guide'); await app.click('.rn-it >> text=sunscreen'); ok(/Ask if they have it/.test(await app.textContent('#rn')) && !(await app.$('#rnD')), 'a thing for sale has no pickup day'); await shot(app, 'guide-for-sale'); await ctx.close();
}
async function first() {
  { const { page, ctx } = await open('/portal-shop/tour.html', { co: { phone: '(808) 555-0100' } }); await page.waitForSelector('dialog #suName'); ok(true); await page.click('dialog .fl-head button'); await gone(page); ok(await page.$('#sSetup'), 'closed, it waits on Home');
    await page.reload(); await page.waitForSelector('#sSetup'); await page.waitForTimeout(600); ok(!(await page.$('dialog')), 'it opens by itself once'); await ctx.close(); }
  { const { page, ctx } = await open('/portal-shop/tour.html', { flags: { os_pw_asked_u1: '' } }); await page.waitForSelector('#osPwSkip'); ok(!(await page.$('dialog')), 'the password is asked alone'); await page.click('#osPwSkip'); await page.waitForSelector('dialog #suName'); ok(true); await ctx.close(); }
  for (const [co, q, m] of [[{ square_merchant_id: 'M' }, '', 'Square is connected'], [{}, '?embed=1', 'inside another page']]) { const { page, ctx } = await open('/portal-shop/tour.html' + q, { co }); await page.waitForSelector('#ccKpis'); await page.waitForTimeout(600); ok(!(await page.$('dialog')), 'no window: ' + m); await ctx.close(); }
  // The business info is written as it was typed, and a failed save says so.
  const { page, ctx } = await open('/portal-shop/tour.html#settings', { flags: { [SETUP]: '1' } }); await page.waitForSelector('#suInfo #suName'); await shot(page, 'settings-empty');
  await page.fill('#suPhone', '808 555 0100'); await page.fill('#suWeb', 'not a site'); await page.click('#suSave'); await says(page, '#suMsg', /website/, 'a bad website');
  await page.fill('#suWeb', 'blueboat.com'); await page.fill('#suAddr', 'Slip 4'); await page.selectOption('#suIsl', 'oahu'); ok(await page.isVisible('#suIslH'), 'printed codes keep the old island');
  await page.evaluate(() => { window.__fail = 'partners.update'; }); await page.click('#suSave'); await says(page, '#suMsg', /did not save/, 'a save that failed'); await page.evaluate(() => { window.__fail = ''; }); await page.click('#suSave'); await says(page, '#suMsg', /^Saved/, 'saved');
  const r = (await db(page)).partners[0]; same([r.phone, r.website, r.address, r.island], ['808 555 0100', 'https://blueboat.com/', 'Slip 4', 'oahu'], 'the row'); ok(/Clover has to approve us/.test(await page.textContent('#suPay')), 'Clover is not promised'); await ctx.close();
}
const SQ = [['v1', 'Snorkel Set \u2014 Daily', 1500], ['v2', 'Kayak, 3 days', 9900], ['v3', 'Dry bag', 2800], ['v4', 'Sunset sail', 9000]];
// What catalog-sync does: new items hidden, known ones get their title and price again.
const sync = (list) => async (_, page) => { await page.evaluate((l) => { const d = __get(); for (const [v, title, price_cents] of l) { const x = d.products.find((y) => y.square_variation_id === v); if (x) Object.assign(x, { title, price_cents }); else d.products.push({ id: 'i' + v, partner_id: 'p1', mode: 'storefront', square_variation_id: v, title, price_cents, active: false }); } __put(d); }, list); return { json: { ok: true } }; };
async function square() {
  const { page, ctx, answer } = await open('/portal-shop/tour.html', { co: { phone: '(808) 555-0100' } }); await page.waitForSelector('dialog #suName'); await page.click('#suNext');
  await page.click('#suSq'); await says(page, '#suPMsg', /could not be opened/, 'Square that does not open'); answer['square-connect-start'] = () => ({ json: { url: 'https://square.example/go' } }); await page.click('#suSq'); await page.waitForURL('https://square.example/go');
  // Square's answer lands on the shop's page first, which sends a tour company on.
  await page.goto(host + '/portal-shop/dashboard.html?square=denied'); await page.waitForURL(/tour\.html/); await says(page, 'dialog', /turned down/, 'a request turned down'); ok(!/square=/.test(page.url()), 'the address is clean again');
  await page.click('#suSq'); await page.waitForURL('https://square.example/go'); await page.goto(host + '/portal-shop/config.js'); await page.evaluate(() => { const d = JSON.parse(sessionStorage.__db); d.partners[0].square_merchant_id = 'M'; sessionStorage.__db = JSON.stringify(d); });
  await page.goto(host + '/portal/dashboard.html?square=connected'); await says(page, 'dialog', /Square is connected\.[^]*From Square/, 'it goes on with the items');
  await page.click('#suISq'); await says(page, '#suIMsg', /did not answer/, 'a failed read'); answer['catalog-sync'] = sync(SQ); await page.click('#suISq'); await page.waitForSelector('#suShow'); same((await db(page)).products.filter((x) => x.active).length, 0, 'nothing shows before the button');
  same(await page.$$eval('.su-it select', (l) => l.map((x) => x.value)), ['1 day', '3 days', '', ''], 'guesses from Square'); await page.selectOption('.su-it >> nth=2 >> select', 'sale'); await page.click('#suShow'); await says(page, '#suIMsg', /3 items are in/, 'three shown');
  const at = async () => (await db(page)).products.map((x) => [x.title, x.price_cents, x.active]); same(await at(), [['Snorkel Set, 1 day', 1500, true], ['Kayak, 3 days', 9900, true], ['Dry bag', 2800, true], ['Sunset sail', 9000, false]], 'the products');
  // Again, with a new price there and a new item: the lengths chosen here stay.
  answer['catalog-sync'] = sync([['v1', SQ[0][1], 1800], ...SQ.slice(1), ['v5', 'Fins \u2014 Daily', 800]]); await page.click('#suISq'); await page.waitForSelector('#suShow'); same(await page.$$eval('.su-it>span', (l) => l.map((x) => x.firstChild.textContent)), ['Sunset sail', 'Fins \u2014 Daily'], 'the second time only what is not shown yet'); same((await at())[0], ['Snorkel Set, 1 day', 1800, true], 'the length stays, the price follows Square'); await ctx.close();
}
async function stripe() {
  const { page, ctx, answer } = await open('/portal-shop/tour.html#settings', { flags: { [SETUP]: '1' } }); answer['connect-onboard'] = () => ({ json: { url: 'https://stripe.example/go' } }); await page.click('#suSt'); await page.waitForURL('https://stripe.example/go');
  await page.goto(host + '/portal-shop/config.js'); await page.evaluate(() => { const d = JSON.parse(sessionStorage.__db); d.partners[0].stripe_account_id = 'a'; sessionStorage.__db = JSON.stringify(d); });
  answer['connect-status'] = () => ({ json: { connected: false } }); await page.goto(host + '/portal-shop/dashboard.html'); await says(page, '#suPMsg', /not finished yet/, 'half way through Stripe'); same(await page.textContent('#suSt'), 'Finish', 'it can be finished');
  await page.click('#suSt'); await page.waitForURL('https://stripe.example/go'); answer['connect-status'] = () => ({ json: { connected: true } }); await page.goto(host + '/portal-shop/dashboard.html'); await says(page, '#suPMsg', /Stripe is connected/, 'Stripe done'); await ctx.close();
}
async function files() {
  const { page, ctx, answer } = await open('/portal-shop/tour.html#settings', { flags: { [SETUP]: '1' }, products: [{ id: 'a', partner_id: 'p1', mode: 'storefront', title: 'Kayak, 1 day', price_cents: 6000, active: true }] }); await page.waitForSelector('#suIFile');
  const csv = (t, name = 'items.csv') => page.setInputFiles('#suIFile', { name, mimeType: 'text/csv', buffer: Buffer.from(t) });
  await csv('x', 'items.xlsx'); await says(page, '#suIMsg', /save it as CSV/, 'a spreadsheet'); await csv('Name,Price\nKayak daily,65\nSnorkel set 4 hours,12\n<b>Hat</b>,20\nGift card,50\n'); await page.waitForSelector('#suShow'); ok(/1 item is here already/.test(await page.textContent('#suIOut')), 'what is here stays');
  const before = (await db(page)).products.length; await page.selectOption('.su-it >> nth=1 >> select', '4 hours'); await page.evaluate(() => { window.__fail = 'products.insert'; }); await page.click('#suShow'); await says(page, '#suIMsg', /did not save/, 'a failed insert'); same((await db(page)).products.length, before, 'nothing half saved'); await page.evaluate(() => { window.__fail = ''; });
  await csv('Name,Price\nKayak daily,65\nSnorkel set 4 hours,12\nHat,20\n', 'again.csv'); await page.waitForSelector('#suShow'); await page.selectOption('#suAll', 'sale'); await page.selectOption('.su-it >> nth=0 >> select', '4 hours'); await page.click('#suShow'); await says(page, '#suIMsg', /2 items are in/, 'from a file');
  same((await db(page)).products.map((x) => [x.title, x.price_cents, x.category]), [['Kayak, 1 day', 6000, undefined], ['Snorkel set, 4 hours', 1200, 'rental'], ['Hat', 2000, null]], 'the rows');
  answer.import = (b) => (b.do === 'find' ? { json: { ok: true, platform: 'shopify', host: 'blueboat.com', currency: 'USD' } } : { json: { ok: true, more: false, items: [{ key: 's1', title: 'Umbrella per day', type: '', choices: [{ key: 's1a', name: '', cents: 1500 }] }] } });
  await page.fill('#suIUrl', 'blueboat.com'); await page.click('#suIGo'); await page.waitForSelector('#suShow').catch(async () => ok(false, 'a website: ' + await page.textContent('#suIMsg'))); await ctx.close();
}
async function small() { const { page, ctx } = await open('/portal-demo/tour.html?setup=1', { phone: true }); await page.waitForSelector('dialog #suName'); await shot(page, 'phone-setup'); await page.click('#suNext'); await shot(page, 'phone-payments'); await page.click('#suNext'); await page.click('#suISq'); await page.waitForSelector('#suISq:has-text("Bring over")'); await page.click('#suISq'); await page.waitForSelector('#suShow'); await page.locator('#suShow').scrollIntoViewIfNeeded(); await shot(page, 'phone-items');
  ok(await page.evaluate(() => { const d = document.querySelector('dialog'); return d.scrollWidth <= d.clientWidth + 1; }), 'the setup fits a phone'); await page.click('dialog .fl-head button'); await gone(page); await page.click('.nav a[data-part=settings]'); await page.waitForSelector('#suPay .su-row'); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Settings fits a phone'); await shot(page, 'phone-settings'); await ctx.close(); }
if (shots) fs.mkdirSync(shots, { recursive: true });
await Promise.all([words, demo, first, square, stripe, files, small].map((f) => f().catch((e) => ok(false, `${f.name}: ${e.message.split('\n').slice(0, 3).join(' ')}`))));
if (shots) { const { page, ctx } = await open('/portal-demo/tour.html#settings'); await page.waitForSelector('#suPay .su-row'); await page.waitForTimeout(600); await page.screenshot({ path: path.join(shots, 'settings.png'), fullPage: true }); await ctx.close(); }
await br.close(); srv.close();
console.log(fails.length ? 'FAILED\n' + fails.join('\n') : `setup: ${checks} checks ok`); process.exit(fails.length ? 1 : 0);
