// Opens oceansafety.app/login with the real supabase-js and made up sign in servers: every kind of business has to land on its own Dashboard.
// node tests/login/run.mjs [--shots=DIR]      needs Playwright. Where the CDN is out of reach, $SUPABASE_JS names
// dist/umd/supabase.js of the npm package (15 seconds).
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = new URL('../../', import.meta.url).pathname, SB = 'https://arndnljtmjfsnzcpcuen.supabase.co', SHOTS = (process.argv.find((a) => a.startsWith('--shots=')) || '').slice(8);
let bad = 0, count = 0;
const is = (name, got, want = true) => { count++; const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) { bad++; console.log(`FAIL ${name}\n  got  ${a}\n  want ${b}`); } };
const PAGE = '/portal-shop/login.html', KEY = 'os_console_session', AUTH = 'sb-arndnljtmjfsnzcpcuen-auth-token';

const redirects = readFileSync(ROOT + '_redirects', 'utf8'), dash = readFileSync(ROOT + 'dashboard.html', 'utf8');
is('/login leads here', /^\/login\s+\/portal-shop\/login\.html\s+302$/m.test(redirects));
const csps = ['.html', ''].map((x) => readFileSync(ROOT + '_headers', 'utf8').split(`/portal-shop/login${x}\n`)[1].match(/Content-Security-Policy: (.*)/)[1]);
is('both addresses have the same rules', csps[0], csps[1]);
const HOME = eval('(' + readFileSync(ROOT + PAGE, 'utf8').match(/const HOME = (\{.*?\});/)[1] + ')');
const SEG = eval('(' + dash.match(/OS_ROUTE_SEG = (\{[\s\S]*?\});/)[1] + ')');
is('each segment opens the Dashboard made for it', Object.entries(HOME).filter(([s, to]) => SEG[to.slice(1)] !== (s === 'rental' ? 'pm' : s)), []);
is('every Dashboard has a segment that opens it', Object.keys(SEG).filter((r) => !Object.values(HOME).includes('/' + r)), []);

const server = createServer((q, r) => {
  let p = new URL(q.url, 'http://x').pathname;
  if (SEG[p.slice(1)]) p = '/dashboard.html';
  if (p.startsWith('/d/')) p = '/d.html';
  const f = join(ROOT, p);
  if (!existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' }[extname(f)] || 'application/octet-stream', ...(p === PAGE && { 'content-security-policy': csps[0] }) });
  r.end(process.env.SUPABASE_JS && p.endsWith('.html') ? readFileSync(f, 'utf8').replace(/ integrity="[^"]*"/, '') : readFileSync(f));
}).listen(0);
const AT = `http://localhost:${server.address().port}`;

const ID = '11111111-1111-4111-8111-111111111111', now = Math.floor(Date.now() / 1000), TOKEN = 'ab'.repeat(16), email = 'owner@your-business.test';
const jwt = ['{"alg":"HS256","typ":"JWT"}', JSON.stringify({ sub: ID, exp: now + 3600, email, role: 'authenticated' }), 'sig'].map((x) => Buffer.from(x).toString('base64url')).join('.');
const user = { id: ID, aud: 'authenticated', email, user_metadata: {}, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const auth = { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user };
const biz = (segment, slug = 'your-' + segment, token = TOKEN) => ({ id: slug, owner: ID, name: 'Your ' + segment, slug, segment, status: 'live', store_mode: 'storefront', dashboard_token: token });
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

const browser = await chromium.launch();
// dashPw: the Dashboard's own password works. shopPw: the store's does. rows: the businesses on that email.
async function open({ path = PAGE, rows = [], dashPw = false, shopPw = false, locked = false, signedIn = false, have = false, size = { width: 390, height: 844 } } = {}) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block' }), page = await ctx.newPage(), log = { errors: [], otp: null, acts: [], out: 0 };
  page.on('pageerror', (e) => { if (page.url().includes('login')) log.errors.push(e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && page.url().includes('login') && /Content Security|violates/i.test(m.text())) log.errors.push(m.text()); });
  const pub = (p) => ({ slug: p.slug, name: p.name, segment: p.segment, island: 'kauai', paid: false });
  await ctx.route((u) => !u.href.startsWith(AT), (r) => r.abort());
  if (process.env.SUPABASE_JS) await ctx.route('https://cdn.jsdelivr.net/**', (r) => r.fulfill({ body: readFileSync(process.env.SUPABASE_JS), contentType: 'text/javascript', headers: cors }));
  else await ctx.route('https://cdn.jsdelivr.net/**', (r) => r.continue());
  await ctx.route(SB + '/**', async (r) => {
    const q = r.request(), u = new URL(q.url()), out = (b, status = 200) => r.fulfill({ status, body: JSON.stringify(b), contentType: 'application/json', headers: cors });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (u.pathname === '/functions/v1/partner-auth') {
      const b = q.postDataJSON(); log.acts.push(b.action);
      if (b.action === 'login') return locked ? out({ error: 'Too many attempts. Try again in a few minutes.' }, 429) : dashPw && b.password === 'right' ? out({ ok: true, session: 's.' + rows[0].slug, partner: pub(rows[0]) }) : out({ error: 'no' }, 401);
      const p = rows.find((x) => (b.action === 'token' ? x.dashboard_token === b.token : 's.' + x.slug === b.session));
      return p ? out({ ok: true, session: 's.' + p.slug, partner: pub(p) }) : out({ error: 'Signed out.' }, 401);
    }
    if (u.pathname === '/auth/v1/token') return shopPw && q.postDataJSON().password === 'right' ? out(auth) : out({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
    if (u.pathname === '/auth/v1/otp') { log.otp = [q.postDataJSON().email, u.searchParams.get('redirect_to')]; return out({}); }
    if (u.pathname === '/auth/v1/user') return out(user);
    if (u.pathname === '/auth/v1/logout') { log.out++; return r.fulfill({ status: 204, headers: cors }); }
    if (u.pathname === '/rest/v1/partners') return out(rows);
    return out([]);
  });
  if (signedIn || have) { await page.goto(AT + '/portal-shop/portal.css'); await page.evaluate(([k, v]) => localStorage.setItem(k, v), signedIn ? [AUTH, JSON.stringify(auth)] : [KEY, JSON.stringify({ session: have, partner: {} })]); }
  await page.goto(AT + path);
  const at = (re) => page.waitForURL(re, { timeout: 6000, waitUntil: 'commit' }).then(() => true, () => page.url());
  const type = async (pw = 'right') => { await page.waitForSelector('#form:not(.hide)'); await page.fill('#email', email); await page.fill('#pw', pw); await page.click('#signin'); };
  const msg = (re) => page.waitForFunction((s) => { const m = document.getElementById('msg'); return !m.classList.contains('hide') && new RegExp(s).test(m.textContent); }, re.source, { timeout: 6000 }).then(() => true, () => page.textContent('#msg'));
  return { page, log, at, type, msg, close: () => ctx.close(), shot: (n) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png` }) };
}
const HASH = `${PAGE}#access_token=${jwt}&refresh_token=r&expires_in=3600&expires_at=${now + 3600}&token_type=bearer&type=magiclink`;
let t;

// ---- with a password, every segment, on either of the two sign ins
await Promise.all(Object.entries(HOME).flatMap(([seg, to]) => [{ dashPw: true }, { shopPw: true }].map(async (o) => {
  const t = await open({ rows: [biz(seg)], ...o }); await t.type();
  is(`${seg}, ${Object.keys(o)[0]}`, await t.at(new RegExp(`${to}\\?ref=your-${seg}$`)));
  is(`${seg}: no error`, t.log.errors, []); await t.close();
})));
t = await open({ rows: [biz('hotel')], dashPw: true }); await t.page.waitForSelector('#form:not(.hide)'); await t.shot('login');
await t.type(); await t.at(/hotel/); await t.page.waitForFunction(() => window.OS_AUTH && document.getElementById('osAcct'), null, { timeout: 15000 });
is('the Dashboard is open', await t.page.evaluate(() => [document.documentElement.classList.contains('os-locked'), window.OS_SLUG, document.getElementById('osAcct').textContent]), [false, 'your-hotel', 'Sign out']);
await t.page.click('#osAcct'); is('signing out says so', await t.msg(/You are signed out/));
is('and forgets the session', await t.page.evaluate((k) => localStorage.getItem(k), KEY), null);
await t.page.reload(); is('it stays signed out', await t.page.waitForSelector('#form:not(.hide)').then(() => true)); await t.close();

t = await open({ rows: [biz('retail')], shopPw: true }); await t.type(); is('a store', await t.at(/portal-shop\/dashboard\.html$/)); await t.close();
t = await open({ rows: [biz('town_ad')], shopPw: true }); await t.type(); is('a town ad', await t.at(new RegExp('/d/' + TOKEN))); await t.close();
t = await open({ rows: [biz('retail')], dashPw: true }); await t.type(); is('a store with the other password', await t.msg(/use the sign in link once/)); await t.close();
t = await open({ rows: [biz('hotel')] }); await t.type('wrong'); is('a wrong password', await t.msg(/not right/)); is('the password is gone from the box', await t.page.inputValue('#pw'), ''); await t.close();
t = await open({ locked: true }); await t.type('wrong'); is('too many tries', await t.msg(/Too many attempts/)); await t.close();

// ---- with the link in the mail
t = await open({ rows: [biz('cars')] }); await t.page.waitForSelector('#form:not(.hide)'); await t.page.click('#send'); is('asks for the email', await t.msg(/Enter your email first/));
await t.page.fill('#email', email); await t.page.click('#send'); is('says where the link went', await t.msg(/Check owner@/)); is('the link comes back here', t.log.otp, [email, AT + PAGE]); await t.shot('login-link'); await t.close();
t = await open({ path: HASH, rows: [biz('cars')] }); is('the link opens the Dashboard', await t.at(/fleet\?ref=your-cars$/));
is('which offers a password', await t.page.waitForSelector('#ospwIn', { timeout: 15000 }).then(() => true, () => false)); await t.close();
t = await open({ path: PAGE + '#error=access_denied&error_code=otp_expired&access_token=' }); is('a link that has run out', await t.msg(/run out/)); await t.close();
t = await open({ path: HASH, rows: [] }); is('an email we do not know', await t.msg(/has no business on OceanSafe/)); is('is signed out again', await t.page.evaluate((k) => localStorage.getItem(k), AUTH), null); await t.close();
t = await open({ path: HASH, rows: [biz('hotel', 'one', 'a1'.repeat(16)), biz('rental', 'two', 'b2'.repeat(16))] });
await t.page.waitForSelector('#pick button'); is('two businesses', await t.page.locator('#pick button').allTextContents(), ['Your hotel', 'Your rental']); await t.shot('login-pick');
await t.page.click('#pick button:nth-child(2)'); is('opens the one that was picked', await t.at(/rental\?ref=two$/)); await t.close();

// ---- already signed in
t = await open({ have: 's.your-hotel', rows: [biz('hotel')] }); is('goes straight in', await t.at(/hotel\?ref=your-hotel$/)); await t.close();
t = await open({ have: 's.made-up', rows: [biz('hotel')] }); is('not with a session we never gave', await t.page.waitForSelector('#form:not(.hide)').then(() => true)); await t.close();
t = await open({ signedIn: true, rows: [biz('timeshare')] }); is('from the store', await t.at(/timeshare\?ref=your-timeshare$/)); await t.close();

// ---- the sample Dashboard
for (const width of [390, 1200]) {
  t = await open({ path: '/hotel', size: { width, height: 800 } });
  is('the sample opens without a login and shows one', await t.page.evaluate(() => [document.documentElement.classList.contains('os-locked'), document.getElementById('osAcct').textContent, document.getElementById('osAcct').getBoundingClientRect().right <= innerWidth]), [false, 'Sign in', true]);
  await t.page.waitForTimeout(SHOTS ? 1500 : 0); await t.shot('dashboard-' + width); await t.close();
}
await browser.close(); server.close();
console.log(bad ? `${bad} of ${count} checks failed` : `All ${count} checks passed`);
process.exit(bad ? 1 : 0);
