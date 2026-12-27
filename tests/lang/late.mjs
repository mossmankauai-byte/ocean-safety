/* A script at the end of the page that arrives after the dictionary still runs.
 *
 *   node tests/lang/late.mjs [--root <checkout>]
 *
 * The app's last script (the sunscreen check of a beach card, #rs-scanner-js) comes after the
 * script that loads the dictionary. On a slow connection the dictionary can land while the end
 * of the page is still on its way. The translation layer then walks every text node the page
 * holds so far, and the text of that script is one of them. Until Dec 27 2026 it looked that
 * text up like any other: in Japanese a pattern matched it, the text was written back on one
 * line, its first // comment took the rest, and no beach card had a sunscreen check.
 *
 * This serves the page in two parts. The first ends where the text of the last script ends, the
 * second (its closing tag and the rest) is held back until the dictionary has been sent. Then
 * the script has to run, in each language that has a dictionary.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT || 'playwright');
const at = process.argv.indexOf('--root');
const root = at > 0 ? path.resolve(process.argv[at + 1]) : path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const fails = []; let checks = 0;
const ok = (c, m) => { checks++; if (!c) fails.push(m); console.log(`${c ? 'ok  ' : 'FAIL'}  ${m}`); return c; };

const doc = fs.readFileSync(path.join(root, 'index.html'));
const open = doc.indexOf('<script id="rs-scanner-js">');
const cut = open < 0 ? -1 : doc.indexOf('</script>', open);
if (!ok(cut > 0, 'the page ends with the sunscreen check script (#rs-scanner-js)')) process.exit(1);
ok(doc.subarray(cut).length < 200, `nothing but the closing tags comes after it (${doc.subarray(cut).length} bytes)`);

// One visit at a time: sent[lang] resolves when that dictionary has gone out whole.
let dict = null;
const server = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (p.startsWith('/api/')) { r.writeHead(502, { 'content-type': 'application/json' }); return r.end('{}'); }
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' });
  if (p === '/') {
    r.write(doc.subarray(0, cut));
    // The rest waits for the dictionary, and then a little longer, so the layer has made its first pass.
    return void dict.sent.then(() => setTimeout(() => r.end(doc.subarray(cut)), 400));
  }
  if (/^\/data\/i18n-[a-z]+\.js$/.test(p)) return r.end(fs.readFileSync(f), () => dict.done());
  fs.createReadStream(f).pipe(r);
});
await new Promise((res) => server.listen(0, '127.0.0.1', res));
const APP = `http://127.0.0.1:${server.address().port}`;
const br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

for (const lang of ['ja', 'hi']) {
  dict = {}; dict.sent = new Promise((res) => { dict.done = res; });
  const ctx = await br.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.route('**/*', (r) => r.request().url().startsWith(APP) ? r.continue() : r.abort());
  await page.goto(`${APP}/?island=kauai&lang=${lang}`, { waitUntil: 'load', timeout: 60000 });
  const got = await page.evaluate(() => ({
    order: !!(window.I18N && window.I18N[window.ACTIVE_LANG]),
    script: typeof window.rsSheetHtml,
    text: (document.getElementById('rs-scanner-js').textContent.match(/\n/g) || []).length,
    words: window._i18nText ? window._i18nText('Stay out of the water today') : null,
  }));
  ok(got.order && got.words, `${lang}: the dictionary was in before the end of the page arrived, and it translates (${got.words})`);
  ok(got.script === 'function', `${lang}: the last script ran (rsSheetHtml is ${got.script})`);
  ok(got.text > 50, `${lang}: its text still has its lines (${got.text} line breaks)`);
  ok(!errs.length, `${lang}: no script error${errs.length ? ': ' + errs[0] : ''}`);
  await ctx.close();
}
await br.close(); server.close();
console.log(fails.length ? `FAIL: ${fails.length} failed of ${checks} checks` : `PASS: ${checks} checks`);
process.exit(fails.length ? 1 : 0);
