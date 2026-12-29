/* Surf alert check. Opens index.html in a real browser with every outside request blocked and the
 * clock pinned, feeds it past National Weather Service alerts, and proves the app follows them.
 *
 *   node tests/nws/run.mjs [--base <older index.html>] [--update] [--list]
 *
 * 1. The matcher in index.html is the same text as scripts/nws_surf.inc.js (the embed card uses it too).
 * 2. Replays: the beaches each alert flags equal tests/nws/expected.json (--update rewrites it). The table also holds the
 *    alert that follows the one in force (_then) and the one that starts within 24 hours (_due), with their times in the
 *    app's words. The other suites hold the pages, the partner cards and the link previews to it.
 * 3. While an alert covers a beach, gate() says Surf Too High and nothing on the page suggests it.
 * 4. Nothing reads less cautious than with no alert, or than the older index.html given by --base.
 * 5. A failed, malformed or old check says so on the page and keeps an alert that has not ended.
 * 6. An alert that starts or ends while the page is open changes the page on time.
 * 7. Within 24 hours before an alert starts, nothing about the beach reads green or calm, and the card says when it starts.
 *    A card under an alert names the one that follows. No time is ever "12 AM", which reads as either night.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const arg = (n) => process.argv.includes(n);
const baseFile = arg('--base') ? process.argv[process.argv.indexOf('--base') + 1] : null;
const cases = JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/cases.json'), 'utf8'));
const T0 = Date.now(), lap = (m) => { if (arg('--time')) console.log(`[${((Date.now() - T0) / 1000).toFixed(0)} s] ${m}`); };
const expFile = path.join(root, 'tests/nws/expected.json');
const ISLANDS = ['kauai', 'oahu', 'maui', 'hawaii'];
const fails = []; let checks = 0;
const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; };

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const block = /NWS SURF MATCH start[^\n]*\n([\s\S]*?)\/\* NWS SURF MATCH end/.exec(html);
ok(block && block[1] === fs.readFileSync(path.join(root, 'scripts/nws_surf.inc.js'), 'utf8'), 'index.html and scripts/nws_surf.inc.js carry different matchers');

const srv = await new Promise((res) => {
  const s = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/api/wx') { r.writeHead(502, { 'content-type': 'application/json' }); return r.end('{}'); }
    if (p === '/') p = '/index.html';
    const f = p === '/base.html' ? baseFile : path.join(root, p);
    if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    const x = path.extname(f);
    r.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' }[x] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  }).listen(0, () => res(s));
});
const host = `http://127.0.0.1:${srv.address().port}`;
const br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

// The weather a page sees. Calm by default, which is the dangerous case: the model says go.
const setFeed = (surf) => {
  const load = async () => {
    LIVE = { wind: 6, wd: 70, cloud: 30, uv: 7, rain: 0, rain72: 0, surf: surf == null ? 99 : surf, surf_unknown: surf == null, swell_dir: 320, period: 12, sw_h: null, sw_t: null, sw_d: null, ww_h: null, ww_t: null, ww_d: null, tide: 1.2, tt: 'rising', tide_live: true };
    const t0 = Date.now() - 36e6;
    FORECAST = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ date: new Date(t0 + i * 864e5).toISOString().slice(0, 10), label: i ? 'D' + i : 'Today', dayName: 'D' + i, shortDate: '', tempMax: 80, tempMin: 70, es: surf == null ? 99 : surf, surf_unknown: surf == null, swell_dir: 320, period: 12, wind: 6, cloud: 30, precip: 0, precip_chance: 0, uv: 7, weatherCode: 0, brown: false }));
    window._liveFetchedAt = new Date();
  };
  if (typeof fetchLiveFeed === 'function') fetchLiveFeed = load;
  // steward.html and p/demo.html wrap fetchLive itself, so replace the wrapper and keep its alert check.
  else if (typeof nwsFetch === 'function') fetchLive = async () => { await Promise.all([load(), nwsFetch()]); };
  else fetchLive = load;   // an older page has no alerts
};
// start: hand the page over as soon as it has the answer to the requests of its own start, without asking a second time.
async function open(island, now, { file = 'index.html', surf = 0.8, qs = '', store = {}, tick = false, start = false, feed } = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage(); page.errs = [];
  if (tick) await page.clock.install({ time: new Date(now) }); else await page.clock.setFixedTime(new Date(now));
  await page.route('**/*', (r) => r.request().url().startsWith(host) ? r.continue() : r.abort());
  if (feed) await page.route(/\/api\/wx\?k=alerts/, (r) => { const [status, body] = feed(); return r.fulfill({ status, body, contentType: 'application/json' }); });
  await page.addInitScript(([i, s]) => { try { localStorage.setItem('os_island', i); for (const k in s) localStorage.setItem(k, s[k]); } catch (e) {} }, [island, store]);
  page.on('pageerror', (e) => page.errs.push(e.message));
  await page.goto(`${host}/${file}?island=${island}${qs}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof getCond === 'function' && typeof B !== 'undefined' && B.length > 0 && typeof scored === 'object' && Object.keys(scored).length > 0, null, { timeout: 30000, polling: 100 });
  if (start) { await page.waitForFunction(() => !NWS.busy && (NWS.at || NWS.failed), null, { timeout: 30000, polling: 50 }); return page; }
  await page.evaluate(setFeed, surf);
  await page.evaluate(async () => { if (typeof nwsFetch === 'function') { while (NWS.busy) await NWS.busy; } await fetchLive(); await rescore(); updateFreshnessIndicator(); });
  return page;
}
const verdicts = (page) => page.evaluate(() => Object.fromEntries(B.map((b) => { const r = scored[b.id]; return [b.id, { s: r.status, w: !!b.warning_only, kid: !!r.kid, top: r.top, nws: r._c.nws ? r._c.nws.ev : '', reason: r.reason || '', flag: typeof nwsFor === 'function' && !!nwsFor(b) }]; })));
const at = (c, features = c.features) => JSON.stringify({ at: new Date(c.now).toISOString(), features });
const RANK = { green: 0, yellow: 1, hidden: 2, warning: 2 };
function noCalmer(name, a, z) {     // z must be at least as cautious as a
  for (const id in a) {
    const p = a[id], q = z[id];
    ok(q && RANK[q.s] >= RANK[p.s], `${name} ${id}: ${p.s} became ${q && q.s}`);
    ok(!(q.kid && !p.kid) && q.top.every((t) => p.top.includes(t)), `${name} ${id}: gained a suggestion`);
  }
}

// What the page must never say about a beach while an alert covers it.
const PRAISE = /calm conditions|conditions are calm|calmer today|look good|good now|marginal for|comfortable|use caution today|family friendly|\b99(\.0)?\s?(ft|<)|\d ?ft surf|surf \d/i;
async function surfaces(page, tag) {
  const s0 = Date.now(); const r = await page.evaluate(async (src) => {
    const bad = new RegExp(src, 'i'), out = [], cov = B.filter((b) => nwsFor(b)), $ = (s) => document.querySelector(s);
    const ids = new Set(cov.map((b) => b.id));
    for (const b of cov) {
      openSheet(b.id);
      const t = [...document.querySelectorAll('#sc .bc-verdict,#sc .bc-tiles,#sc .pc-chips,#sc .best-time,#sc .wx-bar,#sc .vis-section,#sc .hero,#sc .nws-note')].map((e) => e.textContent).join(' ') + ' ' + (_QA_ANS || []).slice(1, b.warning_only ? 1 : 4).join(' ').replace(/The tag describes[^.]*\./, '');
      const m = bad.exec(t); if (m) out.push(`card ${b.id}: "${m[0]}"`);
      if (!/National Weather Service High Surf (Advisory|Warning) is in effect/.test($('#sc').textContent)) out.push(`card ${b.id}: alert not named`);
      if (document.querySelector('#sc .ib-hero.green,#sc .bc-verdict.green,#sc .bc-verdict.amber')) out.push(`card ${b.id}: green or amber on the card`);
      const s = savedVerdict({ kind: 'beach', id: b.id, item: b }); if (s.status === 'green' || s.status === 'yellow') out.push(`saved ${b.id}: ${s.status}`);
      const p = mkrs[b.id], h = p && p.options && p.options.icon && p.options.icon.options.html; if (h && /#16a34a/i.test(h) && !b.warning_only) out.push(`pin ${b.id}: green`);
    }
    closeSheet();
    for (const g of OUTLOOK_REGIONS) {
      for (const b of bestBeachesForRegion(g.r)) if (ids.has(b.b.id)) out.push(`best beaches ${g.key}: ${b.b.id}`);
      const n = nwsArea(g.r, Date.now()); if (n && g.r && regionStatus(g.r) === 'good') out.push(`shore ${g.key}: good`);
      if (n) { window._outlookRegion = g.key; openOutlookSheet('surf'); if (!$('#sc').textContent.includes(n.ev)) out.push(`outlook ${g.key}: alert not named`); if (/\b99\b/.test($('#sc').textContent)) out.push(`outlook ${g.key}: 99`); closeSheet(); }
      if (n && g.r && !/Advisory|Warning/.test((document.querySelector('#shore-' + g.key + ' .shore-v') || {}).textContent || 'Advisory')) out.push(`chip ${g.key}: no alert`);
    }
    const areas = [...new Set(B.map((b) => b.r))];
    for (const a of areas) for (let d = 0; d < 7; d++) {
      _planArea = a; _planDay = d; openPlanSheet();   // planSetDay() is defined twice in the page, so set the day here
      const w = _nwsDay(d), n = nwsArea(a, w[0], w[1]);
      (_planSlots || []).forEach((s) => { if (s.kind === 'beach' && nwsFor(s.ref, w[0], w[1]) || s.ref && /^(walk|act)$/.test(s.kind) && _planShoreNws(s.ref)) out.push(`plan ${a} day ${d}: ${s.ref.id}`); });
      if (_planDay !== d) out.push('plan day did not change');
      const t = $('#sc').textContent; if (n && /looks calm/.test(t)) out.push(`plan ${a} day ${d}: looks calm`); if (/\b99(\.0)? ft/.test(t)) out.push(`plan ${a} day ${d}: 99 ft`);
      const why = $('#sc .plan-why'), soon = d ? null : nwsAreaAhead(a), says = soon && why.textContent.includes(`${soon.ev} starts ${nwsWhen(soon.from)}`);
      if (!n && !says && /High Surf (Advisory|Warning)/.test(why.textContent)) out.push(`plan ${a} day ${d}: alert past its end`);
      if (!n && soon && (!says || why.classList.contains('good'))) out.push(`plan ${a} today: an alert is on the way, and it says "${why.textContent}"`);
    }
    closeSheet();
    return { out, n: cov.length, sug: cov.filter((b) => ['green', 'yellow'].includes(scored[b.id].status) || scored[b.id].top.length).length };
  }, PRAISE.source);
  lap(`${tag} screens ${Date.now() - s0} ms`); checks += r.n; r.out.forEach((x) => fails.push(`${tag} ${x}`));
  return r;
}

// A beach where none is in force and one starts within 24 hours. Its numbers still show, nothing about it reads green or calm,
// and the card says when. Then every card under an alert that another one follows.
async function coming(page, tag) {
  const r = await page.evaluate(() => {
    const out = [], $ = (s) => document.querySelector(s), words = (h) => h.replace(/<[^>]+>/g, ''), go = /calm|look good|good now|flat surf/i;
    const due = B.filter((b) => !nwsFor(b) && nwsAhead(b)), then = B.filter((b) => nwsFor(b) && nwsNext(NWS.list, nwsFor(b), _nwsB(b)));
    for (const b of due) {
      const n = nwsAhead(b), starts = `${n.ev} starts ${nwsWhen(n.from)}`, r = scored[b.id];
      if (r.status === 'green' || r.kid) out.push(`${b.id}: ${r.kid ? 'offered for kids' : 'green'}`);
      if (mkIcon(b, r).options.html.toLowerCase().includes(OS_PIN_COL.good.toLowerCase())) out.push(`pin ${b.id}: green`);
      openSheet(b.id);
      const t = [...document.querySelectorAll('#sc .bc-verdict,#sc .bc-tiles,#sc .pc-chips,#sc .best-time,#sc .wx-bar,#sc .vis-section,#sc .hero,#sc .nws-note')].map((e) => e.textContent).join(' ') + ' ' + (b.warning_only || b.park_closed ? '' : words((_QA_ANS || []).slice(0, 4).join(' '))), m = go.exec(t);
      if (m) out.push(`card ${b.id}: "${t.slice(Math.max(0, m.index - 40), m.index + 40)}"`);
      if (!$('#sc').textContent.includes(starts)) out.push(`card ${b.id}: does not say ${starts}`);
      if ($('#sc .bc-verdict.green') || [...document.querySelectorAll('#sc .ib-hero.green')].some((e) => /swim|snorkel|surf|tide/i.test(e.textContent))) out.push(`card ${b.id}: green on the card`);
      const s = savedVerdict({ kind: 'beach', id: b.id, item: b }); if (s && s.status === 'green') out.push(`saved ${b.id}: green`);
      if (!b.warning_only && !b.park_closed) { const s = words(shBeachMessage(b.id)); if (/calm/i.test(s) || !s.includes(starts)) out.push(`message ${b.id}: ${s}`); }
    }
    for (const b of then) {
      const a = nwsFor(b), x = nwsNext(NWS.list, a, _nwsB(b)), one = x.ev === a.ev; openSheet(b.id); const t = $('#sc').textContent;
      if (!t.includes(`${a.ev} is in effect until ${nwsWhen(one ? x.to : a.to, 1)}.`) || (!one && !t.includes(`A ${x.ev} follows until ${nwsWhen(x.to, 1)}.`))) out.push(`card ${b.id}: does not say that a ${x.ev} follows the ${a.ev}`);
      if (/\b12 AM\b/.test(t)) out.push(`card ${b.id}: a time reads "12 AM"`);
    }
    closeSheet();
    for (const g of OUTLOOK_REGIONS) {
      const n = nwsAreaAhead(g.r), next = then.some((b) => !g.r || b.r === g.r);
      if (next) { window._outlookRegion = g.key; openOutlookSheet('surf'); if (!/A High Surf (Advisory|Warning) follows until /.test($('#sc').textContent)) out.push(`outlook ${g.key}: does not name the alert that follows`); closeSheet(); }
      if (!n) continue;
      if (g.r && regionStatus(g.r) === 'good') out.push(`shore ${g.key}: good before an alert`);
      for (const x of bestBeachesForRegion(g.r)) if (x.st === 'green' && nwsAhead(x.b)) out.push(`best beaches ${g.key}: ${x.b.id} reads calmer`);
      window._outlookRegion = g.key; openOutlookSheet('surf'); if (!$('#sc').textContent.includes(nwsWhen(n.from))) out.push(`outlook ${g.key}: does not say when the alert starts`); closeSheet();
    }
    return { out, due: due.length, then: then.length };
  });
  checks += r.due + r.then; r.out.forEach((x) => fails.push(`${tag} ${x}`));
  return r;
}

// Jobs run side by side, a few at a time, each in its own page.
async function pool(jobs, n = 6) { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); }
const got = {}, sum = {}, ahead = {}; let suggested = 0, covered = 0; const before = [0, 0];
for (const c of cases) { got[c.name] = {}; sum[c.name] = [0, 0]; ahead[c.name] = [0, 0]; for (const i of ISLANDS) got[c.name][i] = {}; }
await pool(cases.flatMap((c) => ISLANDS.map((isl) => async () => {
  // One page per alert and island. The weather and the alert answer change underneath it.
  let list = [];
  const page = await open(isl, c.now, { feed: () => [200, at(c, list)] });
  const view = async (p, surf) => { await p.evaluate(setFeed, surf); await p.evaluate(async () => { await fetchLive(); await rescore(); }); return verdicts(p); };
  const clear = {}; for (const surf of [0.8, 3]) clear[surf] = await view(page, surf);
  if (baseFile) {
    const old = await open(isl, c.now, { file: 'base.html' });
    for (const surf of [0.8, 3]) { const b = await view(old, surf);
      for (const id in b) ok(b[id].s === clear[surf][id].s && b[id].kid === clear[surf][id].kid && b[id].top.join() === clear[surf][id].top.join(), `${c.name} ${isl} ${id}: verdict with no alert differs from the older page (${b[id].s} ${b[id].top}, now ${clear[surf][id].s} ${clear[surf][id].top})`); }
    // What the older page says during this alert: beaches the alert covers that it still suggests.
    const b = await view(old, 0.8), cov = await page.evaluate((fs) => { const l = nwsRead({ features: fs }), n = Date.now(); return B.filter((x) => nwsFind(l, _nwsB(x), n)).map((x) => x.id); }, c.features);
    before[0] += cov.filter((id) => b[id] && ['green', 'yellow'].includes(b[id].s) && b[id].top.some((t) => t === 'swim' || t === 'snorkel')).length; before[1] += cov.length;
    await old.context().close();
  }
  list = c.features;
  for (const surf of [3, null, 0.8]) {
    const v = await view(page, surf);
    if (surf != null) noCalmer(`${c.name} ${isl} surf ${surf}`, clear[surf], v);
    for (const id in v) if (v[id].flag) ok(v[id].w || (v[id].s === 'hidden' && v[id].reason === 'Surf Too High' && !v[id].top.length && !v[id].kid), `${c.name} ${isl} ${id}: covered but ${v[id].s} ${v[id].reason}`);
    if (surf === 0.8) {
      const f = Object.keys(v).filter((id) => v[id].flag).sort(); sum[c.name][0] += f.length; sum[c.name][1] += Object.keys(v).length;
      got[c.name][isl] = Object.fromEntries(f.map((id) => [id, v[id].nws || 'x'])); got[c.name][isl]._not = Object.keys(v).filter((id) => !v[id].flag).sort();
      Object.assign(got[c.name][isl], await page.evaluate(() => {
        const _then = {}, _due = {};
        for (const b of [...B].sort((x, y) => x.id < y.id ? -1 : 1)) {
          const a = nwsFor(b), x = a && nwsNext(NWS.list, a, _nwsB(b)), n = nwsAhead(b, a);
          if (x) _then[b.id] = `${x.ev} until ${nwsWhen(x.to, 1)}`; if (n) _due[b.id] = `${n.ev} from ${nwsWhen(n.from)}`;
        }
        return { _then, _due };
      }));
      const r = await surfaces(page, `${c.name} ${isl}`); suggested += r.sug; covered += r.n;
      const s = await coming(page, `${c.name} ${isl}`); ahead[c.name][0] += s.due; ahead[c.name][1] += s.then;
    }
  }
  ok(!page.errs.length, `${c.name} ${isl}: page error ${page.errs[0]}`);
  await page.context().close();
})));
for (const c of cases) {
  console.log(`${c.name.padEnd(16)} ${String(sum[c.name][0]).padStart(3)} of ${sum[c.name][1]} beaches flagged  ${c.about}${ahead[c.name][0] ? `, ${ahead[c.name][0]} more within 24 hours` : ''}${ahead[c.name][1] ? `, ${ahead[c.name][1]} with one that follows` : ''}`);
  if (arg('--list')) for (const i of ISLANDS) { const { _not, _then, _due, ...f } = got[c.name][i]; console.log(`   ${i} flagged: ${Object.keys(f).join(' ') || 'none'}\n   ${i} not flagged: ${_not.join(' ') || 'none'}`); }
}
ok(ahead.not_started[0] > 0 && ahead.follows[0] > 0 && ahead.follows[1] > 0, `no alert to come and none that follows, so those checks prove nothing: ${JSON.stringify(ahead)}`);
ok(!ahead.all_clear[0] && !ahead.ended[0] && !ahead.cancelled[0], 'an alert to come on a day with none');
lap('replays');
if (arg('--update')) fs.writeFileSync(expFile, JSON.stringify(got, null, 1) + '\n');
else { const want = JSON.parse(fs.readFileSync(expFile, 'utf8')); for (const n in got) for (const i of ISLANDS) ok(JSON.stringify(want[n] && want[n][i]) === JSON.stringify(got[n][i]), `${n} ${i}: flagged beaches changed (run with --update if meant)`); }

lap('expected');
// Failures. Each one must be said on the page, and never read as "no alert".
const adv = cases.find((c) => c.name === 'dec23_advisory');
const bad = { 'server error': () => [502, '{"error":"upstream"}'], 'malformed JSON': () => [200, '{"at": "2026-12-'], 'wrong shape': () => [200, '{"at":"2026-12-24T01:30:00Z","features":[{"x":1}]}'], 'copy 2 hours old': () => [200, JSON.stringify({ at: new Date(Date.parse(adv.now) - 72e5).toISOString(), features: [] })] };
const barOf = (p) => p.evaluate(() => { const b = document.getElementById('nws-bar'); return b.hidden ? '' : b.textContent; });
await pool(Object.entries(bad).map(([k, feed]) => async () => {
  let p = await open('kauai', adv.now, { feed }), b = await barOf(p);
  ok(/could not be checked/.test(b) && /weather\.gov\/hfo/.test(b), `${k}: no line saying advisories could not be checked`);
  ok(await p.evaluate(() => { openSheet('poipu'); return /could not be checked/.test(document.getElementById('sc').textContent); }), `${k}: beach card is silent`);
  const calm = await p.evaluate(() => B.filter((b) => { openSheet(b.id); return document.querySelector('#sc .bc-verdict.green') || /look good|conditions are calm/i.test(_QA_ANS.join(' ')) || (savedVerdict({ kind: 'beach', id: b.id, item: b }) || {}).status === 'green'; }).map((b) => b.id));
  const green = await p.evaluate(() => { const o = []; B.forEach((b) => { if (mkIcon(b, scored[b.id]).options.html.toLowerCase().includes(OS_PIN_COL.good.toLowerCase())) o.push(b.id); }); OUTLOOK_REGIONS.forEach((g) => { if (g.r && regionStatus(g.r) === 'good') o.push(g.key); }); _planDay = 0; openPlanSheet(); if (document.querySelector('#sc .plan-vb.good,#sc .plan-why.good')) o.push('plan'); return o; });
  ok(!green.length, `${k}: still green: ${green}`);
  ok(!calm.length, `${k}: still reads calm at ${calm}`);
  ok(Object.values(await verdicts(p)).some((v) => v.s !== 'hidden'), `${k}: the rest of the app stopped working`);
  ok(!p.errs.length, `${k}: page error ${p.errs[0]}`); await p.context().close();
  const { nwsRead } = new Function(block[1] + ';return {nwsRead}')();
  const old = JSON.stringify({ at: Date.parse(adv.now) - 36e5, list: nwsRead({ features: adv.features }) });
  p = await open('kauai', adv.now, { feed, store: { os_nws_v1: old } });
  const v = await verdicts(p); ok(v.anini.reason === 'Surf Too High' && /could not be checked/.test(await barOf(p)), `${k}: a known alert that has not ended was dropped`);
  await p.context().close();
  p = await open('kauai', '2026-12-25T06:00:00-10:00', { feed, store: { os_nws_v1: old } });
  ok(!(await verdicts(p)).anini.flag && /could not be checked/.test(await barOf(p)), `${k}: an ended alert stayed up`); await p.context().close();
  console.log(`failed check     ${k}: line shown, known alert kept, ended alert dropped`);
}));
// The same failure with the newest list of our server in the error (alerts() in netlify/functions/wx.mjs, last_alerts.mjs beside this file).
// The alerts on it are named, a phone that has never seen one included, with the hour of that list. The check still counts as failed.
const hst = (t) => new Date(t).toLocaleString('en-US', { timeZone: 'Pacific/Honolulu', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(',', '').replace(/:00/, '').replace(/\s/g, ' ');
const held = (now, minutes, features = adv.features) => () => [502, JSON.stringify({ error: 'upstream', last: { at: new Date(Date.parse(now) - minutes * 6e4).toISOString(), features } })];
const kept = (now, minutes, features) => ({ os_nws_v1: JSON.stringify({ at: Date.parse(now) - minutes * 6e4, list: features.map((f) => ({ ev: f.properties.event, warn: false, zones: f.properties.geocode.UGC, from: Date.parse(f.properties.onset), to: Date.parse(f.properties.ends), end: true, tx: 'NORTH FACING SHORES OF KAUAI' })), floods: [] }) });
await pool(['index.html', 'steward.html', 'p/demo.html'].flatMap((file) => [
  async () => {                                             // a first visit, two hours and ten minutes after the last good answer
    const p = await open('kauai', adv.now, { file, feed: held(adv.now, 130) }), v = await verdicts(p), want = got.dec23_advisory.kauai, bar = await barOf(p);
    const miss = Object.keys(v).filter((id) => (v[id].nws || '') !== (want[id] && want[id].split('|')[0] || ''));
    ok(v.anini.reason === 'Surf Too High' && !miss.length, `${file}, last list: the alert is not named at ${miss}`);
    ok(bar.includes(`could not be checked. Last checked ${hst(Date.parse(adv.now) - 130 * 6e4)}.`), `${file}, last list: the bar says "${bar}"`);
    const r = await p.evaluate(() => { const txt = (id) => { openSheet(id); return document.getElementById('sc').textContent; }; return { on: txt('anini'), off: txt('poipu'), green: typeof OS_PIN_COL === 'undefined' ? [] : B.filter((b) => mkIcon(b, scored[b.id]).options.html.toLowerCase().includes(OS_PIN_COL.good.toLowerCase())).map((b) => b.id), sides: OUTLOOK_REGIONS.filter((g) => g.r && regionStatus(g.r) === 'good').map((g) => g.key) }; });
    ok(/National Weather Service High Surf Advisory is in effect/.test(r.on) && /could not be checked/.test(r.on) && /could not be checked/.test(r.off) && !/High Surf Advisory/.test(r.off), `${file}, last list: a card does not say both, or names an alert that is not for its shore`);
    const s = file === 'index.html' ? [] : Object.keys(v).filter((id) => v[id].s === 'green');   // the app keeps the call of the water in scored and holds the color back
    ok(!r.green.length && !r.sides.length && !s.length, `${file}, last list: still green: ${r.green} ${r.sides} ${s}`);
    ok(!p.errs.length, `${file}, last list: page error ${p.errs[0]}`); await p.context().close();
  },
  async () => {                                             // both requests hand it on: the early one of the app's head script and the page's own. A fresh list counts as a failed check too
    let n = 0; const f = held(adv.now, 10), p = await open('kauai', adv.now, { file, start: true, feed: () => { n++; return f(); } });
    const has = () => p.evaluate(() => [NWS.list.map((a) => a.ev).join(), NWS.failed].join(' ')), want = 'High Surf Advisory true';
    const [a, first] = [await has(), n]; await p.evaluate(async () => { NWS.list = []; NWS.at = 0; await nwsFetch(); });
    ok(a === want && first === 1, `${file}, last list: the start of the page has "${a}" after ${first} requests`);
    ok(await has() === want && n === 2, `${file}, last list: a second request has "${await has()}", ${n} requests in all`); await p.context().close();
  },
  async () => {                                             // the phone knows better, or the server does
    let p = await open('kauai', adv.now, { file, feed: held(adv.now, 130), store: kept(adv.now, 100, []) });
    ok(!(await verdicts(p)).anini.nws && /could not be checked/.test(await barOf(p)), `${file}, last list: an older list took the place of the phone's own`); await p.context().close();
    p = await open('kauai', adv.now, { file, feed: held(adv.now, 60, []), store: kept(adv.now, 100, adv.features) });
    ok(!(await verdicts(p)).anini.nws, `${file}, last list: an alert that a newer list no longer has stayed up`); await p.context().close();
    const late = '2026-12-25T06:00:00-10:00'; p = await open('kauai', late, { file, feed: held(late, 600) });
    ok(!(await verdicts(p)).anini.flag && /could not be checked/.test(await barOf(p)), `${file}, last list: an ended alert is named`); await p.context().close();
    p = await open('kauai', adv.now, { file, feed: held(adv.now, 60, [{ x: 1 }]) });
    ok(!(await verdicts(p)).anini.nws && /could not be checked/.test(await barOf(p)) && !p.errs.length, `${file}, last list: a list that cannot be read`); await p.context().close();
  },
  async () => {                                             // one without an end of its own runs a day from that list, and the feed comes back
    const tsu = [{ properties: { event: 'Tsunami Warning', status: 'Actual', messageType: 'Alert', geocode: { UGC: ['HIZ029'] } } }];
    let f = held(adv.now, 180, tsu); const p = await open('kauai', adv.now, { file, feed: () => f() });
    const to = () => p.evaluate(() => [NWS.list.map((a) => a.to), JSON.parse(localStorage.getItem('os_nws_v1')).list.map((a) => a.to), NWS.at, NWS.failed]);
    const [a, b, at0, failed] = await to(), end = Date.parse(adv.now) - 180 * 6e4 + 864e5;
    ok(failed && at0 === end - 864e5 && a.join() === String(end) && b.join() === String(end), `${file}, last list: a Tsunami Warning runs until ${a}, not ${end}`);
    ok(/Tsunami Warning/.test(await barOf(p)) && /could not be checked/.test(await barOf(p)), `${file}, last list: the bar does not name the Tsunami Warning`);
    f = () => [200, at(adv)]; await p.evaluate(async () => { await nwsFetch(); await rescore(); });
    ok(!(await barOf(p)) && (await verdicts(p)).anini.nws === 'High Surf Advisory' && !(await to())[3], `${file}: the feed is back, the bar says "${await barOf(p)}"`); await p.context().close();
  },
]));
console.log('failed check     last list of our server: its alerts named with the hour, nothing green, a newer list counts for more');
lap('failures');
// Time. The page is left open while the alert ends, then while one starts.
for (const [k, now, before, after, wait] of [['ends', '2026-12-25T04:50:00-10:00', true, false, 11], ['starts', '2026-12-23T05:50:00-10:00', false, true, 11]]) {
  const c = k === 'ends' ? adv : cases.find((x) => x.name === 'not_started');
  let t = Date.parse(now); const feed = () => [200, JSON.stringify({ at: new Date(t).toISOString(), features: c.features })];
  const p = await open('kauai', now, { tick: true, feed });
  await p.evaluate(() => openSheet('anini')); const h0 = await p.evaluate(() => history.length);
  ok((await verdicts(p)).anini.flag === before, `alert ${k}: wrong before`);
  t += wait * 6e4; await p.clock.runFor(wait * 6e4); await new Promise((r) => setTimeout(r, 400));
  const v = await verdicts(p), s = await p.evaluate(() => document.querySelector('#sc .bc-verdict').textContent);
  ok(!!v.anini.nws === after, `alert ${k}: pin did not change with the page open`);
  ok(/National Weather Service/.test(s) === after, `alert ${k}: open card did not change: ${s}`);
  ok(await p.evaluate(() => history.length) === h0, `alert ${k}: repaint added a history entry`);
  console.log(`open page        alert ${k}: pins and the open card changed by themselves`); await p.context().close();
}
// The alerts answer comes in after the weather and after the card is open.
await pool(['index.html', 'steward.html', 'p/demo.html'].map((file) => async () => {
  const p = await open('kauai', adv.now, { file, feed: () => [200, at(adv)] });
  const r = await p.evaluate(async () => {
    const card = () => { const e = document.querySelector('#sc'); return { t: e.textContent, green: !!e.querySelector('.bc-verdict.green,.stbadge.green') }; };
    closeSheet(); Object.assign(NWS, { list: null, at: 0, failed: false, sig: '' });
    const f = window.fetch; let go; window.fetch = (...a) => /k=alerts/.test(a[0]) ? new Promise((ok) => { go = () => ok(f(...a)); }) : f(...a);
    const all = fetchLive(); await new Promise((ok) => setTimeout(ok, 50)); await rescore(); openSheet('anini'); const wait = card(), h = history.length;
    const land = scored.poipu.status; go(); window.fetch = f; await all; await rescore(); return { wait, late: card(), pushed: history.length - h, land };
  });
  ok(!r.wait.green && !/calm conditions|conditions are calm|calmer today|good now|calm water|calm · [\d.]+ ft|could not be checked/i.test(r.wait.t), `${file}: card reads calm before the alerts answer`);
  ok(/National Weather Service High Surf Advisory is in effect/.test(r.late.t) && !r.late.green, `${file}: open card kept its old verdict after the alerts answer`);
  ok(r.pushed === 0, `${file}: redraw added a history entry`); ok(!p.errs.length, `${file}: page error ${p.errs[0]}`);
  console.log(`late answer      ${file}: no calm while waiting, open card changed when it landed`); await p.context().close();
}));
// The very first check fails while a card is open.
await pool(['index.html', 'steward.html', 'p/demo.html'].map((file) => async () => {
  const p = await open('kauai', adv.now, { file, feed: bad['server error'] });
  const r = await p.evaluate(async () => {
    closeSheet(); clearTimeout(NWS.retry); Object.assign(NWS, { list: null, at: 0, failed: false, sig: '' });
    const f = window.fetch; let go; window.fetch = (...a) => /k=alerts/.test(a[0]) ? new Promise((ok) => { go = () => ok(f(...a)); }) : f(...a);
    const all = fetchLive(); await new Promise((ok) => setTimeout(ok, 50)); await rescore(); openSheet('poipu'); go(); window.fetch = f; await all; await rescore();
    return document.querySelector('#sc').textContent;
  });
  ok(/could not be checked/.test(r) && !/Checking for surf|calm conditions|conditions are calm|calmer today|good now|calm water|calm · [\d.]+ ft/i.test(r), `${file}: open card did not follow a failed first check`);
  console.log(`first check bad  ${file}: open card says it could not be checked, nothing calm`); await p.context().close();
}));
lap('open page');
// The older copies: the same beaches are covered, none is suggested, none reads calm.
const COPY_PRAISE = /calmer today|calm conditions|good now|best now|flat surf|calm water|\b99(\.0)?\s?ft/i;
await pool([['steward.html', ISLANDS], ['p/demo.html', ['kauai']]].flatMap(([file, isls]) => isls.map((isl) => async () => {
  const p = await open(isl, adv.now, { file, feed: () => [200, at(adv)] });
  const r = await p.evaluate(async (src) => {
    const bad = new RegExp(src, 'i'), out = [], cov = B.filter((b) => nwsFor(b)), sc = document.getElementById('sc');
    for (const b of cov) {
      if (!b.warning_only && scored[b.id].reason !== 'Surf Too High') out.push(`${b.id}: ${scored[b.id].status}`);
      openSheet(b.id); const t = [...sc.querySelectorAll('.hero,.wx-bar,.cond-icons,.best-time,.vis-section,.nws-note')].map((e) => e.textContent).join(' ');
      const m = bad.exec(t); if (m) out.push(`card ${b.id}: "${m[0]}"`);
      if (!/National Weather Service High Surf/.test(t)) out.push(`card ${b.id}: alert not named`);
      if (sc.querySelector('.ib-hero.green')) out.push(`card ${b.id}: green chip`);
      if (['green', 'yellow'].includes(savedVerdict({ kind: 'beach', id: b.id, item: b }).status)) out.push(`saved ${b.id}`);
    }
    for (const g of OUTLOOK_REGIONS) for (const x of bestBeachesForRegion(g.r)) if (cov.includes(x.b)) out.push(`best beaches ${g.key}: ${x.b.id}`);
    if (typeof openPlanSheet === 'function') for (const a of new Set(B.map((b) => b.r))) for (let d = 0; d < 3; d++) {
      _planArea = a; _planDay = d; openPlanSheet(); const w = _nwsDay(d);
      (_planSlots || []).forEach((s) => { if (s.kind === 'beach' && nwsFor(s.ref, w[0], w[1])) out.push(`plan ${a} day ${d}: ${s.ref.id}`); });
    }
    return { out, n: cov.length, ids: cov.map((b) => b.id).sort(), all: B.map((b) => b.id) };
  }, COPY_PRAISE.source);
  const want = Object.keys(got.dec23_advisory[isl]).filter((id) => r.all.includes(id)).sort();   // the copies list fewer beaches
  ok(want.join() === r.ids.join(), `${file} ${isl}: covers ${r.ids}, the app covers ${want}`);
  r.out.forEach((x) => fails.push(`${file} ${isl} ${x}`)); ok(!p.errs.length, `${file} ${isl}: page error ${p.errs[0]}`);
  console.log(`older copy       ${file} ${isl}: ${r.n} beaches covered, ${r.out.length} problems`); await p.context().close();
  const q = await open(isl, adv.now, { file, feed: bad['server error'] });
  ok(!Object.values(await verdicts(q)).some((v) => v.s === 'green'), `${file} ${isl}: green with a failed check`);
  ok(/could not be checked/.test(await barOf(q)), `${file} ${isl}: failed check is silent`); await q.context().close();
})));
// steward.html, Plan tab, today: an alert that starts later today, or covers only a hazard listing,
// still takes the shore's number away. No green dot and no beach on a covered shore.
await pool(ISLANDS.map((isl) => async () => {
  const p = await open(isl, adv.now, { file: 'steward.html', feed: () => [200, at(adv)] });
  const r = await p.evaluate(async () => {
    const out = [], [t0, t1] = _nwsDay(0), regs = [...new Set(B.map((b) => b.r))], keep = NWS.list; let n = 0;
    const plan = (a) => { _planArea = a; _planDay = 0; openPlanSheet(); return { dot: document.querySelector('.plan-dchip .plan-dot').style.background, beach: (_planSlots || []).filter((s) => s.kind === 'beach').map((s) => s.ref.id) }; };
    const zones = (l) => [...new Set(l.map((b) => BEACH_NWS_ZONE[b.id]))];
    for (const a of regs) {
      const all = B.filter((b) => b.r === a), hz = all.filter((b) => b.warning_only);
      // Control: with no alert the shore has a number and a green dot, so a grey one below means something.
      NWS.list = []; await rescore(); const calm = plan(a);
      if (getShoreConditions(a, 0).surf_unknown || calm.dot !== 'rgb(22, 163, 74)') out.push(`${a} no alert: dot ${calm.dot}, so the cases below prove nothing`);
      for (const [k, l, from] of [['starts later', all, t0 + (t1 - t0) / 2], ['hazard listing only', hz, t0 - 36e5]]) {
        if (!l.length) continue;
        NWS.list = [{ ev: 'High Surf Advisory', warn: false, zones: zones(l), from, to: t1 + 36e5, end: true, tx: '' }];
        await rescore(); const v = plan(a), c = getShoreConditions(a, 0); n++;
        if (!nwsArea(a, t0, t1)) out.push(`${a} ${k}: the case does not cover the shore`);
        if (!c.surf_unknown || v.dot !== 'rgb(156, 163, 175)' || v.beach.length) out.push(`${a} ${k}: unknown ${c.surf_unknown}, dot ${v.dot}, beaches ${v.beach}`);
      }
    }
    NWS.list = keep; return { out, n };
  });
  ok(r.n > 0, `steward.html ${isl}: no plan alert case ran`); r.out.forEach((x) => ok(false, `steward.html ${isl} plan today ${x}`)); ok(!p.errs.length, `steward.html ${isl} plan today: page error ${p.errs[0]}`);
  console.log(`plan today       steward.html ${isl}: ${r.n} alert cases, ${r.out.length} problems`); await p.context().close();
}));
lap('older copies');
// Lobby board, and a sample day in the dashboard, which shows the sample and not today.
const feed = () => [200, at(adv)];
{ const p = await open('kauai', adv.now, { feed, qs: '&mode=screen' });
  const r = await p.evaluate(() => B.filter((b) => nwsFor(b)).length); ok(r > 0, 'lobby: no alert'); await p.context().close(); }
// Japanese and Hindi: no English alert sentence left on a flagged card.
for (const l of ['ja', 'hi']) {
  const p = await open('kauai', adv.now, { feed, qs: '&lang=' + l }); await p.evaluate(() => openSheet('anini')); await new Promise((r) => setTimeout(r, 600));
  const t = await p.evaluate(() => [...document.querySelectorAll('#sc .bc-verdict,#sc .nws-note')].map((e) => e.innerText).join(' | '));
  ok(!/National Weather|Stay out|in effect|dangerous/.test(t), `${l}: English left on the card: ${t}`); console.log(`${l}               ${t.replace(/\s+/g, ' ')}`); await p.context().close();
}
await br.close(); srv.close();
console.log(`suggested for swimming or snorkeling while covered: ${suggested} of ${covered} covered beach checks`);
if (baseFile) console.log(`the older page, same alerts, calm model reading: ${before[0]} of ${before[1]}`);
ok(suggested === 0, 'a covered beach was still suggested');
if (fails.length) { console.log([...new Set(fails)].slice(0, 60).join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks`);
