/* The page of the free widget (/embed/) opens ready to copy from a link in a mail: ?island=maui&beach=baldwin&for=Blue+Reef+Dive+Shop.
 * Opens the page on a phone and on a computer, with every outside request blocked. About 6 seconds.
 *
 *   node tests/embed/run.mjs
 *
 * 1. (island=any: the map asks for the island first.) With a name in the link the field holds it, the code for that island and beach stands in the box with the tag made of the name,
 *    Copy works and copies just that, the line on top says so, and the page opens at the builder. The preview keeps its own tag.
 * 2. Without a name, or with one that has no letter or number to make a tag of, the page is as it was: no code, Copy off, the reason below it.
 * 3. What stands in a link never becomes markup, on the page or in the code.
 * 4. The one beach and several beaches cards open from a link as before, and each code keeps its link to us.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; }, same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.webp': 'image/webp' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p.endsWith('/') ? p + 'index.html' : p);
  // The frame of the preview gets an empty page: what counts here is the address it asks for.
  if (p === '/' || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(p === '/' ? 200 : 404, { 'content-type': 'text/html' }); return r.end('<p>map</p>'); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const OLD = 'Choose a type, make it yours, copy the code. The preview is live.', NEW = 'This link has set it up for you. Check the preview, then press Copy the code.', LINK = '<a href="https://oceansafety.app/';

async function open(qs, wide = false) {
  const ctx = await br.newContext({ viewport: wide ? { width: 1280, height: 800 } : { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(); page.on('pageerror', (e) => ok(false, `${qs}: page error ${e.message}`)); page.on('dialog', (d) => { ok(false, `${qs}: a box came up`); d.dismiss(); });
  await page.route('**/*', (r) => r.request().url().startsWith(host) && !/\/ph\.js/.test(r.request().url()) ? r.continue() : r.abort());
  // All pages here share one clipboard, so each keeps what it copied to itself.
  await page.addInitScript(() => { window.__sent = []; window.posthog = { capture: (n, p) => window.__sent.push([n, p]) }; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__clip = t; } } }); });
  await page.goto(`${host}/embed/${qs}`, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => document.querySelector('#stage iframe') && document.querySelectorAll('#bsel option').length > 5, null, { timeout: 15000 }); await page.waitForTimeout(150);
  const at = await page.evaluate(() => { const g = (i) => document.getElementById(i), on = [...document.querySelectorAll('[role=tabpanel]')].find((x) => !x.hidden), b = on.querySelector('button[data-t]');
    return { name: g('tsel').value, tag: g('tagOut').textContent, code: g('snipApp').value, card: g('snipScript').value, multi: g('snipMulti').value, off: b.getAttribute('aria-disabled'), why: !!on.querySelector('.why') && !on.querySelector('.why').hidden, sub: g('pickSub').textContent,
      top: Math.round(g('pick').getBoundingClientRect().top), y: Math.round(scrollY), panel: on.id, frame: document.querySelector('#stage iframe').getAttribute('src'), island: g('isel').value, beach: g('bsel').value, mail: g('mailApp').getAttribute('href'), odd: document.querySelectorAll('#pick img, #pick script, #pick b b').length }; });
  return { page, ctx, at };
}
const ready = async (qs, name, tag, island, beach, wide) => {
  const { page, ctx, at } = await open(qs, wide), w = `${qs}${wide ? ' (computer)' : ''}`;
  same([at.name, at.tag, at.island, at.beach, at.panel], [name, tag, island, beach, 'add'], `${w}: name, tag, island, beach and tab`); same(at.sub, NEW, `${w}: line on top`);
  ok(at.code.includes(`src="https://oceansafety.app/?island=${island}${beach ? `&amp;beach=${beach}` : ''}&amp;ref=w-${tag}"`), `${w}: the code does not open the map on ${island} ${beach} with the tag ${tag}: ${at.code.slice(0, 180)}`);
  ok(at.code.includes(LINK), `${w}: the code has no link to us`); ok(!at.off && !at.why, `${w}: Copy is off`); ok(at.y > 0 && at.top < 160, `${w}: the page does not open at the builder (${at.top})`);
  ok(/ref=w-preview/.test(at.frame) && at.frame.includes(`island=${island}`) && !at.frame.includes(tag), `${w}: the preview asks for ${at.frame}`); ok(at.mail.startsWith('mailto:') && at.mail.includes(encodeURIComponent(`ref=w-${tag}`)), `${w}: the mail to the web person has no code`);
  await page.click('#add button[data-t]'); await page.waitForTimeout(80);
  same(await page.evaluate(() => window.__clip), at.code, `${w}: what Copy copied`); const s = await page.evaluate(() => window.__sent.filter((x) => x[0] === 'embed_copy')); same(s, [['embed_copy', { label: 'map', tag, island }]], `${w}: what was counted`);
  await ctx.close();
};
const plain = async (qs, island) => {
  const { ctx, at } = await open(qs); same([at.name, at.tag, at.code, at.off, at.why, at.sub, at.island], ['', '', '', 'true', true, OLD, island], `${qs || 'no question mark'}: the page without a name`); await ctx.close();
};

await Promise.all([
  ready('?island=maui&beach=baldwin&for=Blue+Reef+Dive+Shop', 'Blue Reef Dive Shop', 'blue-reef-dive-shop', 'maui', 'baldwin'),
  ready('?island=maui&beach=baldwin&for=Blue+Reef+Dive+Shop', 'Blue Reef Dive Shop', 'blue-reef-dive-shop', 'maui', 'baldwin', true),
  ready('?for=Catch%27a+Wave', "Catch'a Wave", 'catcha-wave', 'kauai', ''),
  ready('?island=hawaii&for=Hale%20%CA%BBOhu%20%26%20Sons', 'Hale ʻOhu & Sons', 'hale-ohu-sons', 'hawaii', ''),
  ready(`?island=oahu&for=${'Very+Long+Company+Name+'.repeat(6)}`, 'Very Long Company Name Very Long Company Name Very Long Comp', 'very-long-company-name-very', 'oahu', ''),
  ready(`?island=oahu&for=${encodeURIComponent('Waikīkī Business Improvement District')}`, 'Waikīkī Business Improvement District', 'waikiki-business-improvement', 'oahu', ''),
  ready(`?island=kauai&for=${encodeURIComponent('Kauaʻi Chamber of Commerce')}`, 'Kauaʻi Chamber of Commerce', 'kauai-chamber-of-commerce', 'kauai', ''),
  ready('?island=nowhere&for=Kihei+Surfside#add', 'Kihei Surfside', 'kihei-surfside', 'kauai', ''),
  ready(`?for=${encodeURIComponent('"><img src=x onerror=alert(1)><b>x</b>')}`, '"><img src=x onerror=alert(1)><b>x</b>', 'img-src-x-onerror-alert-1-b', 'kauai', '').then(async () => { const { at, ctx } = await open(`?for=${encodeURIComponent('"><img src=x onerror=alert(1)><b>x</b>')}`); same(at.odd, 0, 'markup from a link stands on the page'); ok(!/<img|onerror=/.test(at.code), 'markup from a link stands in the code'); await ctx.close(); }),
  (async () => { const { at, ctx } = await open('?island=any&for=Hawaii+Weather+Today'); same([at.name, at.tag, at.off, at.sub], ['Hawaii Weather Today', 'hawaii-weather-today', null, NEW], 'a link for all four islands');
    ok(at.code.includes('src="https://oceansafety.app/?ref=w-hawaii-weather-today"') && !/island=/.test(at.frame), `a link for all four islands: ${at.code.slice(0, 160)}, preview ${at.frame}`); await ctx.close(); })(),
  plain('', 'kauai'), plain('?island=oahu&beach=waikiki', 'oahu'), plain('?island=maui&for=', 'maui'), plain(`?for=${encodeURIComponent('海の家')}`, 'kauai'), plain('?for=+++', 'kauai'),
  (async () => { const { at, ctx } = await open('?kind=card&island=oahu&beach=waikiki'); same([at.panel, at.island, at.off], ['card', 'oahu', null], 'one beach card from a link'); ok(at.card.includes('data-beach="waikiki"') && at.card.includes('href="https://oceansafety.app/"'), `one beach card: ${at.card}`); await ctx.close(); })(),
  (async () => { const { at, ctx } = await open('?kind=multi&island=maui&beaches=kaanapali,napili_bay'); same([at.panel, at.island, at.off], ['multi', 'maui', null], 'several beaches card from a link'); ok(at.multi.includes('data-beaches="kaanapali,napili_bay"') && at.multi.includes('href="https://oceansafety.app/"'), `several beaches card: ${at.multi}`); await ctx.close(); })(),
]);
await br.close(); srv.close();
if (fails.length) { console.log(fails.slice(0, 20).join('\n')); console.log(`FAIL: ${fails.length} of ${checks} checks.`); process.exit(1); }
console.log(`PASS: ${checks} checks. The widget page opens ready to copy from a link with a name in it.`);
