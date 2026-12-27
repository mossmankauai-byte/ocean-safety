/* One call per beach. The line at the top of a beach card is the app's one answer about getting in the water, and nothing
 * else the app says about that beach may be bolder. Opens index.html on the four islands at made up wave heights, with
 * every outside request blocked and the clock pinned.
 *
 *   node tests/nws/calls.mjs        About 40 seconds.
 *
 * 1. The call is the same whatever filter is on.
 * 2. Under a call of caution or stop no quick answer says that conditions look good, and no mark for swimming, snorkeling,
 *    surfing or tidepools is green. A card that says stay out gives no hour for the water.
 * 3. A saved beach, or a row of "Best beaches now", reads "Calmer today" only when the beach's own card is green.
 * 4. One wave height has one word on a card. Until Dec 27 2026 a card could say "Calm water" and "Rough" of the same 1.6 feet.
 * 5. In Japanese and Hindi no English is left in the call, the alert notes, the marks, the best window and the quick answers.
 *    A sentence is translated only when it stands in an element of its own.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const cases = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/cases.json'), 'utf8')).map((c) => [c.name, c]));
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; };
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

async function open(isl, c, lang) {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'Pacific/Honolulu' }), page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', (e) => page.errs.push(e.message)); await page.clock.setFixedTime(new Date(c.now));
  await page.route('**/*', (r) => r.request().url().startsWith(host) ? r.continue() : r.abort());
  await page.route(/\/api\/wx\?k=alerts/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: new Date(c.now).toISOString(), features: c.features }) }));
  await page.addInitScript((i) => { try { localStorage.setItem('os_island', i); } catch (e) {} }, isl);
  await page.goto(`${host}/?island=${isl}${lang ? '&lang=' + lang : ''}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof getCond === 'function' && typeof B !== 'undefined' && B.length > 0 && typeof scored === 'object' && Object.keys(scored).length > 0, null, { timeout: 30000, polling: 100 });
  if (lang) await page.waitForFunction(() => window._i18nText && _i18nText('Stay out of the water today'), null, { timeout: 15000, polling: 50 });
  return page;
}
const weather = (page, surf) => page.evaluate(async (surf) => {
  fetchLiveFeed = async () => { LIVE = { wind: 6, wd: 70, cloud: 30, uv: 7, rain: 0, rain72: 0, surf, surf_unknown: false, swell_dir: 320, period: 12, tide: 1.2, tt: 'rising', tide_live: true, temp: 78, live: true, wx_live: true }; window._liveFetchedAt = new Date(); };
  while (NWS.busy) await NWS.busy; await fetchLive(); await rescore();
}, surf);
async function pool(jobs, n = 4) { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); }

// 1 to 4. The marks under the picture that are about the water, by their English names.
const seen = { green: 0, amber: 0, red: 0, grey: 0, calmer: 0 };
const cards = () => {
  const out = [], n = { green: 0, amber: 0, red: 0, grey: 0, calmer: 0 }, sc = document.querySelector('#sc'), first = {}, keep = ints;
  const all = ['snorkel', 'swim', 'walk', 'photography', 'tidepools', 'sunset'], call = () => { const v = sc.querySelector('.bc-verdict'); return v ? `${v.className.split(' ')[1]}: ${v.innerText.replace(/\s+/g, ' ')}` : ''; };
  return (async () => {
    for (const [name, set] of [['no', all], ['Snorkel', ['snorkel']], ['Swim', ['swim']], ['Photography', ['photography']]]) {
      ints = set; await rescore();
      for (const b of B) {
        openSheet(b.id); const c = call();
        if (name !== 'no') { if (c !== first[b.id]) out.push(`${b.id}: with the ${name} filter the call is "${c}", with no filter "${first[b.id]}"`); continue; }
        first[b.id] = c; if (!c) continue;
        const k = c.split(':')[0], ans = _QA_ANS.join(' ').replace(/<[^>]+>/g, ''), best = (sc.querySelector('.best-time') || { textContent: '' }).textContent; n[k]++;
        if (k !== 'green') {
          const m = /[^.]*look good[^.]*/.exec(ans); if (m) out.push(`${b.id}: ${k} card, but an answer says "${m[0].trim()}"`);
          for (const e of sc.querySelectorAll('.ib-hero.green')) if (/swim|snorkel|surf|tide/i.test(e.textContent)) out.push(`${b.id}: ${k} card with a green mark for ${e.textContent.trim()}`);
        }
        if (k === 'red' && /now, until|before about/.test(best)) out.push(`${b.id}: the card says stay out and "${best}"`);
        // The weather bar, the condition chips and the big surf line, not the beach's own tip, which may speak of a calm season.
        const said = [...sc.querySelectorAll('.wx-bar,.vis-section,.outlook-conds,.outlook-cond-chip')].map((e) => e.textContent).join(' ') + (/Big surf today/.test(sc.textContent) ? ' Big surf' : ''), words = [...new Set(said.match(/(?:Flat|Small|Moderate|Big) surf|Calm water|Rough/g) || [])];
        if (words.length !== 1) out.push(`${b.id}: ${scored[b.id]._c.es.toFixed(1)} ft reads ${words.join(' and ') || 'nothing'}`);
        const s = savedVerdict({ kind: 'beach', id: b.id, item: b }); if (s && s.status === 'green' && k !== 'green' || s && s.status === 'yellow' && k === 'red') out.push(`${b.id}: ${k} card, saved as ${s.status}`);
      }
    }
    ints = keep; await rescore(); closeSheet();
    for (const g of OUTLOOK_REGIONS) {
      window._outlookRegion = g.key; openOutlookSheet('surf');
      for (const e of sc.querySelectorAll('[onclick*="openSheet("]')) if (/Calmer today/i.test(e.innerText)) { n.calmer++; const id = /openSheet\('([^']+)/.exec(e.getAttribute('onclick'))[1]; if (!first[id].startsWith('green')) out.push(`${id}: "Calmer today" in Best beaches now, its card is ${first[id]}`); }
    }
    closeSheet(); return { out, n };
  })();
};
const SURF = [0.8, 1.5, 2.5, 4, 6, 9, 14];
const ISLANDS = ['kauai', 'maui', 'oahu', 'hawaii'];
await pool(ISLANDS.map((isl) => async () => {
  const page = await open(isl, cases.all_clear);
  for (const surf of SURF) { await weather(page, surf); const r = await page.evaluate(cards); for (const k in r.n) { seen[k] += r.n[k]; checks += r.n[k]; } r.out.forEach((x) => fails.push(`${isl} ${surf} ft ${x}`)); }
  ok(!page.errs.length, `${isl}: page error ${page.errs[0]}`); await page.context().close();
}));
ok(seen.green > 20 && seen.amber > 20 && seen.red > 20 && seen.calmer > 5, `not every kind of card was seen, so the checks above prove little: ${JSON.stringify(seen)}`);
console.log(`cards            ${seen.green} green, ${seen.amber} amber, ${seen.red} red, ${seen.grey} grey at ${SURF.join(', ')} ft, ${seen.calmer} rows that say calmer`);

// 5. Every text node on its own, because that is what the translation layer works on.
const KEEP = /OceanSafe|weather\.gov\/hfo|High Surf (?:Advisory|Warning)|\b(?:AM|PM|ft|mph|mi|UV|Google|NWS|II|III)\b/g, read = { ja: 0, hi: 0 };
const texts = async () => {
  const tick = () => new Promise((r) => { const m = new MessageChannel(); m.port1.onmessage = r; requestAnimationFrame(() => requestAnimationFrame(() => m.port2.postMessage(0))); });
  const nodes = (sel) => [...document.querySelectorAll('#sc ' + sel)].flatMap((e) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, null), o = []; let n; while ((n = w.nextNode())) o.push(n.nodeValue.replace(/\s+/g, ' ').trim()); return o; });
  const out = [], names = new Set(B.flatMap((b) => [b.name, b.n]));
  for (const b of B) {
    openSheet(b.id); await tick(); const t = ['.bc-verdict', '.nws-note', '.ib-hero', '.best-time', '.qa-chip'].flatMap(nodes);
    for (const q of document.querySelectorAll('#sc .qa-chip')) { q.click(); await tick(); t.push(...nodes('.qa-ans')); }
    for (const x of new Set(t)) if (x && !names.has(x)) out.push([b.id, x]);
  }
  closeSheet(); return out;
};
await pool([['kauai', 'follows', 0.8], ['maui', 'all_clear', 2.5], ['oahu', 'not_started', 4], ['hawaii', 'all_clear', 0.8]].flatMap(([isl, name, surf]) => ['ja', 'hi'].map((lang) => async () => {
  const page = await open(isl, cases[name], lang); await weather(page, surf);
  for (const [id, t] of await page.evaluate(texts)) { read[lang]++; const en = /[A-Za-z]{3,}/.exec(t.replace(KEEP, '')); ok(!en, `${lang} ${isl} ${name} ${id}: English left, "${t.slice(0, 160)}"`); }
  ok(!page.errs.length, `${lang} ${isl}: page error ${page.errs[0]}`); await page.context().close();
})));
ok(read.ja > 500 && read.hi > 500, `too few texts read: ${JSON.stringify(read)}`);
console.log(`in translation   ${read.ja} Japanese and ${read.hi} Hindi texts read on the cards of four islands`);
await br.close(); srv.close();
if (fails.length) { console.log([...new Set(fails)].slice(0, 60).join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks`);
