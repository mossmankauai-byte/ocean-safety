#!/usr/bin/env node
// Local test for the link preview edge function (netlify/edge-functions/share-preview.js).
// No network: the beach pages it reads are mocked, the app page is the real index.html.
// Run from the repo root:  node tests/share-preview/run.mjs
//
// It fails when a preview could mislead or the function could hurt the app page:
// a reading shown that was not read today in Hawaii, a title that does not lead with the
// date and time, an NWS alert pushed behind the numbers, the word "safe" as a verdict,
// a dash character, text from the link echoed into the page, any byte of the app page
// changed outside the preview tags, or a slow or failing lookup holding the page back.
// It also fails when the daily job's dated sentence changes shape, because the preview
// reads that sentence (scripts/prerender_conditions.py, desc_lead).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SITE = 'https://oceansafety.app';
const NOW = new Date('2026-12-22T00:30:00Z');   // 2:30 PM on Dec 21 in Hawaii

const failures = [];
let checks = 0;
function check(ok, where, msg) { checks++; if (!ok) failures.push(`${where}: ${msg}`); }

const { default: handler, previewFor, parseLead, hawaiiToday, rewrite, rewriteHead, cleanLink, config } =
  await import(path.join(ROOT, 'netlify/edge-functions/share-preview.js'));

// ── mocked beach and place pages ──
const page = (title, desc, image) => `<!DOCTYPE html><html><head><title>${title}</title>
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:image" content="${image}"></head><body></body></html>`;
const TAIL = 'Open for swimming today? Live waves, wind, known hazards and lifeguard hours. Readings, not a safety verdict.';
const PAGES = {
  '/today/hanalei': page('Hanalei Bay Today: Live Surf and Swim Conditions, Kauaʻi', `Dec 21: waves near 7.7 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, `${SITE}/og/beaches/kauai/hanalei.jpg`),
  '/today/kee': page('Keʻe Beach Today: Live Surf and Swim Conditions, Kauaʻi', `Dec 21: waves near 12.4 ft, wind 18 mph, NWS High Surf Warning, Small Craft Advisory (read 5:02 AM HST). ${TAIL}`, `${SITE}/og/beaches/kauai/kee.jpg`),
  '/today/poipu': page('Poʻipū Beach Park Today: Live Surf and Swim Conditions, Kauaʻi', `Dec 20: waves near 1.9 ft, wind 7 mph, no NWS surf alert (read 5:04 AM HST). ${TAIL}`, `${SITE}/og/beaches/kauai/poipu.jpg`),
  '/today/anini': page('ʻAnini Beach Today: Live Surf and Swim Conditions, Kauaʻi', `Dec 21: waves near 0.8 ft, wind 6 mph (read 5:02 AM HST). ${TAIL}`, ''),
  '/today/lydgate': page('Lydgate Beach Park Today: Live Surf and Swim Conditions, Kauaʻi', TAIL, `${SITE}/og/beaches/kauai/lydgate.jpg`),
  '/oahu/today/hanauma_bay': page('Hanauma Bay Today: Live Surf and Swim Conditions, Oʻahu', `Dec 21 (Mon, closed today): waves near 1.2 ft, wind 8 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, `${SITE}/og/beaches/oahu/hanauma_bay.jpg`),
  '/maui/today/kapalua': page('Kapalua Bay Today: Live Surf and Swim Conditions, Maui', `Dec 21: waves near 2.1 ft, wind 11 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, `${SITE}/og/beaches/maui/kapalua.jpg`),
  '/big-island/today/hapuna': page('Hāpuna Beach Today: Live Surf and Swim Conditions, Hawaiʻi Island', `Dec 21: waves near 1.8 ft, wind 5 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, `${SITE}/og/beaches/big-island/hapuna.jpg`),
  '/kauai/trails/sleeping-giant': page('Sleeping Giant Trail', 'Length, climb, parking and a trail map.', `${SITE}/icons/og-image.png`),
};
let asked = [];
let feed = 'up';   // up | down | slow
globalThis.fetch = async (url) => {
  const p = new URL(url).pathname;
  asked.push(p);
  if (feed === 'down') throw new Error('page fetch failed');
  if (feed === 'slow') await new Promise((r) => setTimeout(r, 1700));
  return PAGES[p] ? new Response(PAGES[p], { status: 200, headers: { 'content-type': 'text/html' } }) : new Response('Not found', { status: 404 });
};
const pv = (link, now = NOW) => { asked = []; return previewFor(new URL(SITE + link), SITE, now); };

// ── the date in Hawaii ──
check(hawaiiToday(new Date('2026-12-22T05:00:00Z')) === 'Dec 21', 'date', '7 PM on Dec 21 in Hawaii must read Dec 21');
check(hawaiiToday(new Date('2026-12-22T10:30:00Z')) === 'Dec 22', 'date', '12:30 AM on Dec 22 in Hawaii must read Dec 22');
check(hawaiiToday(new Date('2027-01-05T20:00:00Z')) === 'Jan 5', 'date', 'a one digit day is written without a zero, as the beach pages write it');

// ── the dated sentence ──
const L1 = parseLead('Dec 21: waves near 7.7 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST). More text.');
check(L1 && L1.date === 'Dec 21' && L1.time === '12:15 PM HST' && L1.readings === 'waves near 7.7 ft, wind 9 mph' && L1.alert === '' && L1.open === '', 'lead', 'plain sentence not read');
const L2 = parseLead('Dec 21: waves near 12.4 ft, wind 18 mph, NWS High Surf Warning, Small Craft Advisory (read 5:02 AM HST). More.');
check(L2 && L2.alert === 'NWS High Surf Warning, Small Craft Advisory', 'lead', 'NWS alert not read');
const L3 = parseLead('Dec 21 (Wed, open today, entry 6:45 a.m. to 1:30 p.m.): waves near 1.2 ft, wind 8 mph, no NWS surf alert (read 12:15 PM HST). ');
check(L3 && L3.open === 'open today, entry 6:45 a.m. to 1:30 p.m.', 'lead', 'open days note not read');
check(parseLead('Dec 21: waves near 0.8 ft, wind 6 mph (read 5:02 AM HST). ') !== null, 'lead', 'sentence written while the alerts feed was down not read');
for (const bad of ['', 'Open for swimming today?', 'Dec 21: calm and lovely (read 5 AM HST).', 'Dec 21: waves near 2 ft, wind 5 mph, no NWS surf alert.', null])
  check(parseLead(bad) === null, 'lead', `"${bad}" must not be read as a dated sentence`);

// ── what a preview says ──
const say = [];
const fresh = await pv('/?island=kauai&beach=hanalei&via=copy');
say.push(fresh);
check(fresh && fresh.title === 'Hanalei Bay, Dec 21, 12:15 PM HST: waves near 7.7 ft, wind 9 mph', 'fresh', `title was "${fresh && fresh.title}"`);
check(fresh && fresh.image === `${SITE}/og/beaches/kauai/hanalei.jpg`, 'fresh', 'picture is not the beach page picture');
check(fresh && /Conditions change/.test(fresh.desc) && /not a safety verdict/.test(fresh.desc) && /read 12:15 PM HST/.test(fresh.desc), 'fresh', 'description lost the read time or the caution');
check(asked.length === 1 && asked[0] === '/today/hanalei', 'fresh', `read ${asked.join(', ')}`);

const alert = await pv('/?island=kauai&beach=kee');
say.push(alert);
check(alert && alert.title === 'Keʻe Beach, Dec 21, 5:02 AM HST: NWS High Surf Warning, Small Craft Advisory, waves near 12.4 ft, wind 18 mph', 'alert', `title was "${alert && alert.title}"`);
check(alert && alert.title.indexOf('NWS') < alert.title.indexOf('waves'), 'alert', 'the NWS alert must come before the numbers');

const shut = await pv('/?island=oahu&beach=hanauma_bay');
say.push(shut);
check(shut && shut.title === 'Hanauma Bay, Dec 21, 12:15 PM HST: closed today, waves near 1.2 ft, wind 8 mph', 'closed', `title was "${shut && shut.title}"`);

// A link sent with the app's ready message already has the live call and numbers in its text.
// The preview must not put a second, different reading under it.
for (const via of ['msg', 'wa', 'line']) {
  const withText = await pv('/?island=kauai&beach=hanalei&via=' + via);
  say.push(withText);
  check(withText && withText.title === "Hanalei Bay, Kauaʻi: open for today's live surf and wind reading", 'with message', `via=${via}: title was "${withText && withText.title}"`);
  check(withText && !/\d/.test(withText.title) && !/\d/.test(withText.desc), 'with message', `via=${via}: a number sits in the preview`);
  check(withText && withText.image === `${SITE}/og/beaches/kauai/hanalei.jpg`, 'with message', `via=${via}: the place picture must stay`);
}
const alertText = await pv('/?island=kauai&beach=kee&via=msg');
say.push(alertText);
check(alertText && alertText.title === 'Keʻe Beach, Kauaʻi, Dec 21: NWS High Surf Warning, Small Craft Advisory', 'with message', `alert title was "${alertText && alertText.title}"`);
check(alertText && !/waves near|\d ft\b|\bmph\b|\d/.test(alertText.title.replace('Dec 21', '') + alertText.desc), 'with message', 'the alert must come without the numbers');
const shutText = await pv('/?island=oahu&beach=hanauma_bay&via=line');
say.push(shutText);
check(shutText && shutText.title === 'Hanauma Bay, Oʻahu, Dec 21: closed today', 'with message', `closed title was "${shutText && shutText.title}"`);
const staleAlert = await pv('/?island=kauai&beach=kee&via=msg', new Date('2026-12-22T10:30:00Z'));
check(staleAlert && !/NWS|\d/.test(staleAlert.title), 'with message', "yesterday's alert must drop out too");
for (const via of ['copy', '', 'qr', 'MSG']) {
  const alone = await pv('/?island=kauai&beach=hanalei' + (via ? '&via=' + via : ''));
  check(alone && alone.title === 'Hanalei Bay, Dec 21, 12:15 PM HST: waves near 7.7 ft, wind 9 mph', 'alone', `via=${via || 'none'}: a link on its own must keep the dated reading, was "${alone && alone.title}"`);
}

const stale = await pv('/?island=kauai&beach=poipu');
say.push(stale);
check(stale && !/\d/.test(stale.title) && !/\d/.test(stale.desc), 'stale', `yesterday's reading shown: "${stale && stale.title}"`);
check(stale && /live/.test(stale.title), 'stale', 'title must say the link opens the live reading');
const tomorrow = await pv('/?island=kauai&beach=hanalei', new Date('2026-12-22T10:30:00Z'));
check(tomorrow && !/\d/.test(tomorrow.title), 'stale', 'a Dec 21 reading must drop out once it is Dec 22 in Hawaii');

const undated = await pv('/?island=kauai&beach=lydgate');
say.push(undated);
check(undated && !/\d/.test(undated.title), 'undated', 'a page with no dated sentence must give no numbers');
const noPic = await pv('/?island=kauai&beach=anini');
check(noPic && noPic.image === `${SITE}/og/beaches/kauai/anini.jpg` && /waves near 0\.8 ft/.test(noPic.title), 'no picture', 'falls back to the picture for that beach');

// ── which page is read ──
await pv('/maui?beach=kapalua');
check(asked.join() === '/maui/today/kapalua', 'island', `island in the path: read ${asked.join(', ')}`);
await pv('/go/hawaii?beach=hapuna');
check(asked.join() === '/big-island/today/hapuna', 'island', `/go/ path: read ${asked.join(', ')}`);
const found = await pv('/?beach=hapuna');
check(found && /^Hāpuna Beach, Dec 21/.test(found.title) && asked.join() === '/today/hapuna,/maui/today/hapuna,/oahu/today/hapuna,/big-island/today/hapuna', 'island', `no island in the link: read ${asked.join(', ')}`);
check(await pv('/?island=maui&beach=hanalei') === null, 'island', 'a beach that is not on the island named must give no preview');
check(await pv('/?island=kauai&beach=nope') === null, 'unknown', 'unknown beach must give no preview');
for (const bad of ['../../etc/passwd', 'a/b', 'x'.repeat(81), '<script>', 'hanalei%00']) {
  const r = await pv('/?island=kauai&beach=' + encodeURIComponent(bad));
  check(r === null && asked.length === 0, 'bad id', `"${bad.slice(0, 20)}" must be refused before any page is read`);
}
const trail = await pv('/?island=kauai&hike=sleeping_giant');
say.push(trail);
check(trail && trail.title === 'Sleeping Giant Trail, Kauaʻi' && asked.join() === '/kauai/trails/sleeping-giant', 'place', `trail preview was "${trail && trail.title}" from ${asked.join(', ')}`);

// ── house rules on every line a preview can say ──
for (const p of say.filter(Boolean)) for (const s of [p.title, p.desc]) {
  check(!/[\u2013\u2014]/.test(s), 'words', `dash in "${s}"`);
  check(!/\bsafe\b/i.test(s.replace(/Ocean Safe/g, '')), 'words', `"safe" used as a verdict in "${s}"`);
  check(!/\b(drowning|rescue)s?\b/i.test(s), 'words', `drowning or rescue wording in "${s}"`);
}

// ── the app page ──
const app = fs.readFileSync(path.join(ROOT, 'index.html'));
const appText = app.toString('utf8');
const TAGS = ['og:title', 'twitter:title', 'og:description', 'twitter:description', 'og:image', 'twitter:image', 'og:url'];
for (const t of TAGS) {
  const at = app.indexOf(`="${t}" content="`);
  check(at > 0 && at < 12000, 'app page', `${t} must sit in the first 12 KB of index.html (found at ${at}), or the preview cannot reach it`);
}
const tags = { 'og:title': 'A "quoted" <title> & more $1 $&', 'twitter:title': 'T', 'og:description': 'D', 'twitter:description': 'D', 'og:image': `${SITE}/og/beaches/kauai/hanalei.jpg`, 'twitter:image': `${SITE}/og/beaches/kauai/hanalei.jpg`, 'og:url': `${SITE}/?island=kauai&beach=hanalei` };
const want = Buffer.from(rewrite(appText, tags), 'utf8');
check(want.includes('content="A &quot;quoted&quot; &lt;title&gt; &amp; more $1 $&amp;"'), 'rewrite', 'a value must be escaped and written as given');
check(want.includes(`content="${SITE}/?island=kauai&amp;beach=hanalei"`), 'rewrite', 'og:url must be escaped');
// Pieces of n bytes across the head, where the function has to stitch them, then big pieces.
const streamOf = (buf, n) => new ReadableStream({ start(c) { for (let i = 0; i < buf.length; i += (i < 40000 ? n : 65536)) c.enqueue(new Uint8Array(buf.subarray(i, i + (i < 40000 ? n : 65536)))); c.close(); } });
const readAll = async (stream) => { const parts = []; for await (const c of stream) parts.push(Buffer.from(c)); return Buffer.concat(parts); };
for (const n of [1, 7, 1000, 16383, 16384, 16385, 65536, app.length]) {
  const out = await rewriteHead(streamOf(app, n), tags);
  const got = await readAll(out.body);
  check(got.equals(want), 'stream', `page fed in pieces of ${n} bytes came out different (${got.length} bytes, expected ${want.length})`);
  check(out.grew === want.length - app.length, 'stream', `pieces of ${n} bytes: grew says ${out.grew}, the page grew by ${want.length - app.length}`);
}
const small = Buffer.from('<html><head><meta property="og:title" content="x"></head><body>é</body></html>');
check((await readAll((await rewriteHead(streamOf(small, 5), { 'og:title': 'y' })).body)).toString() === small.toString().replace('"x"', '"y"'), 'stream', 'a page shorter than the head window came out wrong');
check((await readAll((await rewriteHead(streamOf(Buffer.alloc(0), 5), tags)).body)).length === 0, 'stream', 'an empty page must stay empty');
check((await rewriteHead(streamOf(small, 5), { 'og:title': '' })).grew === 0, 'stream', 'nothing to write must change no bytes');
// A two byte letter lying across the end of the head window must come out whole.
const startTag = '<html><head><meta property="og:title" content="x">';
const split = Buffer.from(startTag + 'a'.repeat(16383 - startTag.length) + 'é'.repeat(50) + '</head></html>');
check((await readAll((await rewriteHead(streamOf(split, 4096), { 'og:title': 'y' })).body)).equals(Buffer.from(split.toString().replace('"x"', '"y"'))), 'stream', 'a letter was split at the end of the head window');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const cutAt = want.indexOf('</head>');
check(cutAt > 0 && sha(want.subarray(cutAt)) === sha(app.subarray(app.indexOf('</head>'))), 'app page', 'everything from </head> on must be byte for byte the same');

// ── the function as Netlify calls it ──
const originHeaders = { 'content-type': 'text/html; charset=UTF-8', 'content-length': String(app.length), etag: '"abc"', 'accept-ranges': 'bytes', 'cache-control': 'public,max-age=0,must-revalidate', 'x-content-type-options': 'nosniff' };
let nexts = 0, nextArgs = [];
const ctx = (body = app, headers = originHeaders, status = 200) => ({ next: async (...args) => { nexts++; nextArgs = args; return new Response(body, { status, headers }); } });
const call = async (link, c = ctx(), method = 'GET', headers = {}) => { nexts = 0; nextArgs = []; asked = []; return handler(new Request(SITE + link, { method, headers }), c); };

check(await call('/') === undefined && nexts === 0 && asked.length === 0, 'handler', 'a plain app link must pass straight through');
check(await call('/?island=maui&show=snorkel&via=msg') === undefined && nexts === 0, 'handler', 'a link with no place must pass straight through');
check(await call('/?island=kauai&beach=hanalei', ctx(), 'POST') === undefined && nexts === 0, 'handler', 'only GET is handled');

// The function reads the clock itself, so this page is dated today, whenever the test runs.
const TODAY = hawaiiToday();
PAGES['/today/hanalei'] = page('Hanalei Bay Today: Live Surf and Swim Conditions, Kauaʻi', `${TODAY}: waves near 7.7 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, `${SITE}/og/beaches/kauai/hanalei.jpg`);
feed = 'up';
const ok = await call('/?island=kauai&beach=hanalei&utm_source=x');
const okText = ok ? await ok.text() : '';
check(ok && ok.status === 200 && nexts === 1, 'handler', 'a shared beach link must answer 200 from one read of the app page');
check(nextArgs.length === 0, 'handler', 'with no byte range the app page must be asked for exactly as Netlify documents it, with no arguments');
check(okText.includes(`<meta property="og:title" content="Hanalei Bay, ${TODAY}, 12:15 PM HST: waves near 7.7 ft, wind 9 mph">`), 'handler', 'og:title not rewritten');
check(okText.includes(`<meta property="og:image" content="${SITE}/og/beaches/kauai/hanalei.jpg">`), 'handler', 'og:image not rewritten');
check(okText.includes(`<meta property="og:url" content="${SITE}/?island=kauai&amp;beach=hanalei">`), 'handler', 'og:url must be the place link with nothing else from the address');
const sentWith = await call('/?island=kauai&beach=hanalei&via=wa');
const sentWithText = sentWith ? await sentWith.text() : '';
check(sentWithText.includes(`<meta property="og:title" content="Hanalei Bay, Kauaʻi: open for today's live surf and wind reading">`) && sentWithText.includes(`<meta property="og:url" content="${SITE}/?island=kauai&amp;beach=hanalei">`), 'handler', 'a link sent with the ready message must name the place only, and og:url must drop the via counter');
check(okText.includes('<link rel="canonical" href="https://oceansafety.app/">'), 'handler', 'the canonical link must stay as it was');
check(ok && !ok.headers.has('content-length') && !ok.headers.has('etag'), 'handler', 'content-length and etag describe the old bytes and must go');
check(ok && !ok.headers.has('accept-ranges') && !ok.headers.has('content-range'), 'handler', 'a rewritten page must not offer byte ranges');
check(ok && ok.headers.get('cache-control') === originHeaders['cache-control'] && ok.headers.get('x-content-type-options') === 'nosniff', 'handler', 'other headers must be kept');
check(Buffer.byteLength(okText) > app.length - 2000 && okText.endsWith(appText.slice(-200)), 'handler', 'the whole app page must come through');

const same = async (res, why) => { const t = res ? Buffer.from(await res.arrayBuffer()) : null; check(t && t.equals(app), 'handler', why); };
await same(await call('/?island=kauai&beach=nope'), 'an unknown beach must serve the app page unchanged');
feed = 'down';
await same(await call('/?island=kauai&beach=hanalei'), 'a failed lookup must serve the app page unchanged');
feed = 'slow';
const t0 = Date.now();
await same(await call('/?island=kauai&beach=hanalei'), 'a slow lookup must serve the app page unchanged');
check(Date.now() - t0 < 1500, 'handler', `a slow lookup held the page for ${Date.now() - t0} ms`);
feed = 'up';
const json = await call('/?island=kauai&beach=hanalei', ctx(Buffer.from('{}'), { 'content-type': 'application/json' }));
check(json && await json.text() === '{}', 'handler', 'a reply that is not HTML must pass through unchanged');
const gone = await call('/?island=kauai&beach=hanalei', ctx(Buffer.from('<html>missing</html>'), { 'content-type': 'text/html' }, 404));
check(gone && gone.status === 404 && await gone.text() === '<html>missing</html>', 'handler', 'a reply that is not 200 must pass through unchanged');
check(await handler(new Request(SITE + '/?island=kauai&beach=hanalei'), { next: async () => { throw new Error('origin down'); } }) === undefined, 'handler', 'an error must fall through to the untouched page');

// ── the link a preview points back to ──
const link = (q) => cleanLink(new URL(SITE + q));
check(link('/?island=kauai&beach=hanalei&via=wa') === `${SITE}/?island=kauai&beach=hanalei`, 'clean link', 'the via counter must go: ' + link('/?island=kauai&beach=hanalei&via=wa'));
check(link('/?via=line&lang=ja&beach=waikiki&island=oahu&ref=hotel-x&utm_source=a&fbclid=b') === `${SITE}/?island=oahu&beach=waikiki&lang=ja&ref=hotel-x`, 'clean link', 'language and partner tag stay, counters and strangers go: ' + link('/?via=line&lang=ja&beach=waikiki&island=oahu&ref=hotel-x&utm_source=a&fbclid=b'));
check(link('/maui?hike=waihee_ridge&beach=') === `${SITE}/maui?hike=waihee_ridge`, 'clean link', 'the path stays and an empty place is skipped: ' + link('/maui?hike=waihee_ridge&beach='));
check(link('/?island=kauai&beach=hanalei&food=x') === `${SITE}/?island=kauai&beach=hanalei`, 'clean link', 'only the place the preview is about is kept');
check(link('/?island=ka"uai&beach=hanalei&lang=<b>&ref=a b') === `${SITE}/?beach=hanalei`, 'clean link', 'values with odd characters must be dropped: ' + link('/?island=ka"uai&beach=hanalei&lang=<b>&ref=a b'));

// ── byte ranges, which Facebook's crawler sends ──
const ranged = await call('/?island=kauai&beach=hanalei&via=copy', ctx(), 'GET', { range: 'bytes=0-524287', 'if-range': '"abc"', 'user-agent': 'facebookexternalhit/1.1', 'accept-language': 'ja' });
const sent = nextArgs[0];
check(nextArgs.length === 1 && sent instanceof Request, 'range', 'a ranged request must hand Netlify a request of its own');
check(sent && !sent.headers.has('range') && !sent.headers.has('if-range'), 'range', 'the byte range must not reach the app page');
check(sent && sent.url === SITE + '/?island=kauai&beach=hanalei&via=copy' && sent.method === 'GET' && sent.headers.get('user-agent') === 'facebookexternalhit/1.1' && sent.headers.get('accept-language') === 'ja', 'range', 'everything else about the request must stay');
const rangedText = ranged ? await ranged.text() : '';
check(ranged && ranged.status === 200 && rangedText === okText, 'range', 'a ranged request must get the same whole rewritten page');
// If a range comes back anyway, one from byte 0 is rewritten and its Content-Range corrected.
const END = 524287, headOf = app.subarray(0, END + 1);
const partHeaders = Object.assign({}, originHeaders, { 'content-length': String(headOf.length), 'content-range': `bytes 0-${END}/${app.length}` });
const part = await call('/?island=kauai&beach=hanalei', ctx(headOf, partHeaders, 206), 'GET', { range: `bytes=0-${END}` });
const partBody = part ? Buffer.from(await part.arrayBuffer()) : Buffer.alloc(0);
const grewBy = partBody.length - headOf.length;
check(part && part.status === 206 && partBody.toString().includes(`content="Hanalei Bay, ${TODAY}, 12:15 PM HST: waves near 7.7 ft, wind 9 mph"`), 'range', 'a 206 from byte 0 must be rewritten and stay a 206');
check(grewBy !== 0 && part.headers.get('content-range') === `bytes 0-${END + grewBy}/${app.length + grewBy}`, 'range', `Content-Range must match the bytes sent: ${part && part.headers.get('content-range')} for ${partBody.length} bytes`);
check(partBody.subarray(partBody.length - 4096).equals(headOf.subarray(headOf.length - 4096)) && !part.headers.has('content-length') && !part.headers.has('accept-ranges'), 'range', 'the rest of the range must come through untouched, with no stale length');
const tailHeaders = Object.assign({}, originHeaders, { 'content-range': `bytes 524288-${app.length - 1}/${app.length}` });
const tailPart = await call('/?island=kauai&beach=hanalei', ctx(app.subarray(524288), tailHeaders, 206), 'GET', { range: 'bytes=524288-' });
check(tailPart && tailPart.status === 206 && tailPart.headers.get('content-range') === tailHeaders['content-range'] && Buffer.from(await tailPart.arrayBuffer()).equals(app.subarray(524288)), 'range', 'a range that does not start at byte 0 must pass through unchanged');

// ── how it is wired ──
check(Array.isArray(config.path) && config.path.includes('/') && config.path.every((p) => p.startsWith('/')), 'config', 'paths must start with / and include the app root');
check(config.onError === 'bypass', 'config', 'an error in the function must never take the app page down');

// ── the daily job and the preview must agree on the dated sentence ──
let dated = 0, undatedPages = 0;
for (const dir of ['today', 'maui/today', 'oahu/today', 'big-island/today']) {
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (!f.endsWith('.html') || f === 'index.html') continue;
    const m = fs.readFileSync(path.join(ROOT, dir, f), 'utf8').match(/<meta property="og:description" content="([^"]*)"/);
    if (!m || !/^[A-Z][a-z]{2} \d{1,2}[ :(]/.test(m[1])) { undatedPages++; continue; }
    dated++;
    check(parseLead(m[1].replace(/&amp;/g, '&')) !== null, `${dir}/${f}`, `dated sentence has a shape the preview cannot read: "${m[1].slice(0, 90)}"`);
  }
}
check(dated >= 100, 'beach pages', `only ${dated} beach pages carry a dated sentence`);

// ── these files follow the dash rule too ──
for (const f of ['netlify/edge-functions/share-preview.js', 'tests/share-preview/run.mjs']) {
  const t = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\\u20\d\d/g, '');
  const m = /[\u2013\u2014]/.exec(t);
  check(!m, f, `em or en dash near "${m ? t.slice(Math.max(0, m.index - 30), m.index + 20) : ''}"`);
}

if (failures.length) {
  console.error(`FAIL: ${failures.length} of ${checks} checks`);
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log(`PASS: ${checks} checks. ${dated} beach pages with a dated sentence read, ${undatedPages} without one skipped, no network.`);
