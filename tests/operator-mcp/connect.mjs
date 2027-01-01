// Opens the page where an operator lets ChatGPT or Claude read their numbers, with the real supabase-js and a made up sign in server, and the
// Products page with a made up old store. Checks the page's own security headers on the way.
// node tests/operator-mcp/connect.mjs [--shots=DIR]      needs Playwright. Where the CDN is out of reach, $SUPABASE_JS names
// dist/umd/supabase.js of the npm package (15 seconds).
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
import { answer as storeImport } from '../../netlify/functions/store-import.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = new URL('../../', import.meta.url).pathname, SB = 'https://arndnljtmjfsnzcpcuen.supabase.co', SHOTS = (process.argv.find((a) => a.startsWith('--shots=')) || '').slice(8);
let bad = 0, count = 0;
const is = (name, got, want = true) => { count++; const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) { bad++; console.log(`FAIL ${name}\n  got  ${a}\n  want ${b}`); } };

const CSP = readFileSync(ROOT + '_headers', 'utf8').split('/portal-shop/connect.html\n')[1].match(/Content-Security-Policy: (.*)/)[1];
const server = createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname, f = join(ROOT, p);
  if (!existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json' }[extname(f)] || 'application/octet-stream', ...(p.endsWith('/connect.html') && { 'content-security-policy': CSP }) });
  // The CDN makes its own small copy of the library, so the copy from npm has another hash.
  r.end(process.env.SUPABASE_JS && p.endsWith('.html') ? readFileSync(f, 'utf8').replace(/ integrity="[^"]*"/, '') : readFileSync(f));
}).listen(0);
const AT = `http://localhost:${server.address().port}`;

const ID = '11111111-1111-4111-8111-111111111111', now = Math.floor(Date.now() / 1000);
const jwt = ['{"alg":"HS256","typ":"JWT"}', JSON.stringify({ sub: ID, exp: now + 3600, email: 'owner@your-shop.test', role: 'authenticated' }), 'sig'].map((x) => Buffer.from(x).toString('base64url')).join('.');
const user = { id: ID, aud: 'authenticated', email: 'owner@your-shop.test', user_metadata: {}, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const partner = { id: 'aaaaaaaa-0000-4000-8000-000000000001', owner: ID, name: 'Your Shop', slug: 'your-shop', status: 'live', store_mode: 'storefront', email: user.email };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };

const browser = await chromium.launch();
async function open(path, { redirect = 'https://claude.ai/api/mcp/auth_callback', already = false, rows = [partner], products = [], signedIn = false, size = { width: 390, height: 844 } } = {}) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block' }), page = await ctx.newPage(), log = { went: null, said: [], errors: [], products: [...products], photos: 0 };
  page.on('pageerror', (e) => log.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /Content Security|violates|integrity/i.test(m.text())) log.errors.push(m.text()); });
  if (signedIn) await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), ['sb-arndnljtmjfsnzcpcuen-auth-token', JSON.stringify({ access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user })]);
  await ctx.addInitScript(() => { try { for (const k of ['os_portal_import_hint_v1']) localStorage.setItem(k, '1'); } catch (_) {} });
  if (process.env.SUPABASE_JS) await ctx.route('https://cdn.jsdelivr.net/**', (r) => r.fulfill({ body: readFileSync(process.env.SUPABASE_JS), contentType: 'text/javascript', headers: cors }));
  await ctx.route(/^https:\/\/(claude\.ai|chatgpt\.com|evil\.test)\//, (r) => { log.went = r.request().url(); return r.fulfill({ body: 'back at the assistant', contentType: 'text/html' }); });
  await ctx.route(SB + '/**', async (r) => {
    const q = r.request(), u = new URL(q.url()), m = q.method(), out = (b, status = 200) => r.fulfill({ status, body: JSON.stringify(b), contentType: 'application/json', headers: cors });
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (u.pathname === '/auth/v1/token') return q.postDataJSON().password === 'right' ? out({ access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user }) : out({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
    if (u.pathname === '/auth/v1/user') return out(user);
    if (u.pathname === '/auth/v1/logout') return r.fulfill({ status: 204, headers: cors });
    if (u.pathname.endsWith('/consent')) { const a = q.postDataJSON().action; log.said.push(a); return out({ redirect_url: `${redirect}?${a === 'approve' ? 'code=x' : 'error=access_denied'}` }); }
    if (u.pathname.startsWith('/auth/v1/oauth/authorizations/')) return u.pathname.endsWith('gone-request') ? out({ msg: 'not found' }, 404) : out(already ? { redirect_url: redirect + '?code=x' } : { authorization_id: 'a', redirect_uri: redirect, client: { id: 'c', name: 'Claude' }, user: { id: ID, email: user.email }, scope: 'email' });
    if (m === 'GET' && u.pathname.startsWith('/storage/')) return r.fulfill({ body: PNG, contentType: 'image/png', headers: cors });
    if (u.pathname.startsWith('/storage/v1/object/')) { log.photos++; return out({ Key: 'x', Id: 'x' }); }
    if (u.pathname === '/rest/v1/partners') return out(rows);
    if (u.pathname === '/rest/v1/products') {
      const ids = (u.searchParams.get('id') || '').match(/[\w-]{3,}/g) || [];
      if (m === 'POST') { const add = q.postDataJSON().map((x, i) => ({ id: `id-${log.products.length + i}`, ...x })); log.products.push(...add); return out(add, 201); }
      if (m === 'PATCH') { const ch = q.postDataJSON(); log.products.forEach((p) => { if (ids.includes(p.id)) Object.assign(p, ch); }); return r.fulfill({ status: 204, headers: cors }); }
      return out(log.products);
    }
    return out([]);
  });
  await ctx.route(AT + '/api/store-import', async (r) => {
    const q = r.request(), site = { 'www.your-old-shop.com/products.json': OLD, 'www.your-old-shop.com/meta.json': { name: 'Your Old Shop', currency: 'USD' } };
    const res = await storeImport(new Request(q.url(), { method: 'POST', headers: { authorization: q.headers().authorization }, body: q.postData() }), {
      ask: async (u) => Response.json(u.includes('/user') ? { id: ID } : [{ id: partner.id }]),
      dialer: async (u) => { const p = u.hostname === 'cdn.shopify.com' ? PNG : site[u.hostname + u.pathname]; return { status: p ? 200 : 404, headers: {}, body: Buffer.isBuffer(p) ? p : Buffer.from(JSON.stringify(p || '')) }; } });
    return r.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
  });
  await page.goto(AT + path);
  return { page, log, close: () => ctx.close(), shot: (n, o) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png`, ...o }) };
}
const PNG = readFileSync(ROOT + 'icons/pwa-192.png');
const OLD = { products: [['Reef tee', 'Apparel', [['S', '28.00'], ['M', '28.00']]], ['Mineral sunscreen, 3 oz', 'Sunscreen', [['Default Title', '19.00']]], ['Dry bag, 10 L', 'Gear', [['Default Title', '26.00']]], ['Gift card', '', [['$25', '25.00']]]]
  .map(([title, product_type, v], i) => ({ id: i + 1, title, product_type, images: [{ src: `https://cdn.shopify.com/${i}.png` }], variants: v.map(([t, price], j) => ({ id: (i + 1) * 10 + j, title: t, price, available: title !== 'Dry bag, 10 L' })) })) };
const head = (p, t) => p.waitForFunction((x) => document.getElementById('head').textContent.includes(x), t, { timeout: 5000 }).then(() => true, () => p.textContent('#head'));

// ---- saying yes, on a phone, starting signed out
let t = await open('/portal-shop/connect.html?authorization_id=request-12345');
is('asks to sign in', await head(t.page, 'Sign in to connect')); await t.shot('connect-sign-in');
await t.page.fill('#email', user.email); await t.page.fill('#pw', 'wrong'); await t.page.click('#signin');
await t.page.waitForSelector('#msg.err'); is('a wrong password says so', await t.page.textContent('#msg'), 'Invalid login credentials');
await t.page.fill('#pw', 'right'); await t.page.click('#signin');
is('names the app', await head(t.page, 'Let Claude read your numbers?'));
is('names the business and where it goes', [(await t.page.textContent('#lead')).includes('Your Shop'), (await t.page.textContent('#who')).includes('claude.ai')], [true, true]); await t.shot('connect-allow');
await t.page.click('#yes'); await t.page.waitForURL(/claude\.ai/); is('goes back with a yes', [t.log.said, t.log.went], [['approve'], 'https://claude.ai/api/mcp/auth_callback?code=x']);
is('no error under the page\'s own security headers', t.log.errors, []); await t.close();

const quick = async (name, o, want, path = '/portal-shop/connect.html?authorization_id=request-12345') => { const x = await open(path, { signedIn: true, ...o }); is(name, await head(x.page, want)); is(name + ': nothing sent', [x.log.said, x.log.went], [[], null]); await x.close(); };
await quick('an app that calls itself Claude at another address', { redirect: 'https://evil.test/cb' }, 'We do not know this app');
await quick('the same when it was allowed before', { redirect: 'https://evil.test/cb', already: true }, 'We stopped this');
await quick('an address that only looks right', { redirect: 'https://claude.ai.evil.test/cb' }, 'We do not know this app');
await quick('no business', { rows: [] }, 'No business on this email');
await quick('a request that has run out', {}, 'This request has run out', '/portal-shop/connect.html?authorization_id=gone-request');
await quick('opened by hand', {}, 'Nothing to connect', '/portal-shop/connect.html');
t = await open('/portal-shop/connect.html?authorization_id=request-12345', { signedIn: true, redirect: 'https://chatgpt.com/connector/oauth/abc' });
is('ChatGPT', await head(t.page, 'Let ChatGPT read')); await t.page.click('#no'); await t.page.waitForURL(/chatgpt/); is('a no', t.log.said, ['deny']); await t.close();

// ---- bringing a store over
t = await open('/portal-shop/products.html', { signedIn: true, size: { width: 1000, height: 1000 } });
await t.page.fill('#siUrl', 'www.your-old-shop.com'); await t.shot('import-1-paste'); await t.page.click('#siGo'); await t.page.waitForSelector('#siBring');
is('finds the items', /4 new items from Your Old Shop/.test(await t.page.textContent('#siOut')));
is('needs the owner\'s word', await t.page.isDisabled('#siBring'));
await t.page.check('#siMine'); await t.shot('import-2-look', { fullPage: false }); await t.page.click('#siBring');
await t.page.waitForFunction(() => /brought in/.test(document.getElementById('siMsg').textContent));
is('all hidden, with a photo', t.log.products.map((p) => [p.title, p.active, p.stock, !!p.image_url]), [['Reef tee, S', false, null, true], ['Reef tee, M', false, null, true], ['Mineral sunscreen, 3 oz', false, null, true], ['Dry bag, 10 L', false, 0, true]]);
is('one copy of a photo that two sizes share', t.log.photos, 3); await t.shot('import-3-done');
await t.page.click('#list .msg button'); await t.page.waitForFunction(() => !document.querySelector('#list .msg button'));
is('one tap turns them on, but not the one that is sold out', t.log.products.map((p) => p.active), [true, true, true, false]); await t.shot('import-4-on');
await t.page.click('#siGo'); await t.page.waitForSelector('#siBring'); is('a second run finds nothing new', /Nothing new/.test(await t.page.textContent('#siOut')));
await t.page.setInputFiles('#siFile', { name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('What,How much\nLei,24.50') }); await t.page.waitForSelector('#siPick');
await t.page.selectOption('#siP', '1'); await t.page.click('#siPick'); await t.page.waitForSelector('#siBring'); is('a file with columns we do not know', /1 new item from x.csv/.test(await t.page.textContent('#siOut')));
is('no error on the page', t.log.errors, []); await t.close();

t = await open('/portal-demo/products.html'); await t.page.click('#siGo'); await t.page.waitForSelector('#siBring'); await t.page.check('#siMine'); await t.page.click('#siBring');
await t.page.waitForFunction(() => /Demo/.test(document.getElementById('siMsg').textContent)); is('the demo shows four rows', await t.page.locator('#list tr').count(), 5);
is('no sideways scroll on a phone', await t.page.evaluate(() => document.getElementById('siCard').scrollWidth <= document.getElementById('siCard').clientWidth)); is('no error in the demo', t.log.errors, []); await t.close();
if (SHOTS) { t = await open('/portal-shop/ask.html', { size: { width: 820, height: 1000 } }); await t.shot('ask', { fullPage: true }); await t.close(); }

await browser.close(); server.close();
console.log(bad ? `${bad} of ${count} checks failed` : `All ${count} checks passed`);
process.exit(bad ? 1 : 0);
