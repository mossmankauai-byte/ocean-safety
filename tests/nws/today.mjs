/* Surf alert check for the beach today pages. Opens the real pages in a browser with every outside
 * request faked and the clock pinned, on the same alerts as run.mjs. Calm sea and no State water advisory, so only the alert
 * can warn (those have their own test, tests/water/pages.mjs). About a minute.
 *
 *   node tests/nws/today.mjs        Run it with no other browser suite going.
 *
 * 1. For every case, every beach page names the alert expected.json says the app names, with its end time, the one that
 *    follows it there, and one that starts within 24 hours. No time reads "12 AM", which is taken for either night.
 * 2. Under an alert: no line on small surf, no elevated line, no surf number, no suggested beach. Without one a page says small
 *    under 2 feet, elevated under 3 and too high from there, and nothing is green where the app names dangers on any day.
 * 3. A failed, malformed or old check says so, never reads calm, and suggests nothing.
 * 4. An alert that starts, ends or arrives while the page is open changes the page on time.
 * 5. Alerts come from our own server. The sentences are the app's own words.
 * 6. On the seven made up days of big.json every page of an island under a tsunami or a storm alert says it and what to do,
 *    in the rule's words, and nothing calmer. Under a storm watch it still names the surf alert of its beach. The pages of
 *    the other islands do not hear of it.
 * 7. On the six made up days of flood.json a page names the flood alert the rule (scripts/nws_flood.inc.js) finds at its beach,
 *    now or within 24 hours, and a Flash Flood Warning elsewhere on its island. Under a warning or an advisory nothing reads
 *    calm, and where a stream reaches the sea the water is brown. The line on surf stays true.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const cases = JSON.parse(read('tests/nws/cases.json')), want = JSON.parse(read('tests/nws/expected.json')), by = Object.fromEntries(cases.map((c) => [c.name, c]));
const TREES = { kauai: 'today', maui: 'maui/today', oahu: 'oahu/today', hawaii: 'big-island/today' };
const pages = Object.entries(TREES).flatMap(([isl, t]) => fs.readdirSync(path.join(root, t)).filter((f) => f.endsWith('.html')).map((f) => ({ isl, id: f.slice(0, -5), t, html: read(`${t}/${f}`) })).filter((p) => p.html.includes('id="cond-body"')));
// The surf as our server gives it (/api/wx?k=surf): so many feet at every beach of the island, read some minutes ago, and out feet outside the reef
// at the beaches that have one.
const { default: SPOTS } = await import(path.join(root, 'netlify/functions/data/beach_surf.mjs'));
const reef = (p) => !!(SPOTS[p.isl][p.id] || {}).rf;
const surfAt = (isl, sea, now, old, out) => JSON.stringify({ time: new Date(new Date(now) - 36e6 - old * 6e4).toISOString().slice(0, 16), b: Object.fromEntries(Object.entries(SPOTS[isl]).map(([id, b]) => [id, [sea, sea, sea + 3, 8, ...(b.rf ? [out] : [])]])) });
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); };
ok(pages.length === 154, `${pages.length} beach pages, expected 154`);
const src = read('scripts/data/today_cond_script.js'), app = read('index.html');
for (const s of ['Stay out of the water, even if it looks calm.', 'Expect very strong breaking waves and powerful currents.', 'Strong breaking waves and strong currents make swimming dangerous.', 'The water inside the reef can look calm while dangerous currents run at the reef edge and in the channels.', 'Surf advisories could not be checked.', 'A National Weather Service ']) ok(src.includes(s) && app.includes(s), `not the app's words: ${s}`);

const br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const outside = new Set();
const body = (c, features = c.features, age = 0) => ({ status: 200, body: JSON.stringify({ at: new Date(Date.parse(c.now) - age).toISOString(), features }) });
// One tab per worker, pages loaded one after another in it.
async function tab(now, feed, { sea = 0.8, old = 10, out = sea, tick = false } = {}) {
  const ctx = await br.newContext({ serviceWorkers: 'block' }), page = await ctx.newPage(), s = { feed, sea }; page.errs = [];
  if (tick) await page.clock.install({ time: new Date(now) }); else await page.clock.setFixedTime(new Date(now));
  page.on('pageerror', (e) => page.errs.push(e.message));
  await page.route('**/*', (r) => {
    const u = r.request().url(), p = new URL(u).pathname, json = { contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } };
    if (u.startsWith('https://os.test/api/water?island=')) return r.fulfill({ ...json, body: JSON.stringify({ at: new Date(now).toISOString(), island: u.split('=')[1], adv: [], rivers: {}, tests: {} }) });
    if (u.startsWith('https://os.test/api/wx?k=alerts')) { const f = typeof s.feed === 'function' ? s.feed() : s.feed; return f ? r.fulfill({ ...json, ...f }) : r.abort(); }
    const q = u.startsWith('https://os.test/') && pages.find((x) => `/${x.t}/${x.id}` === p);
    if (q) return r.fulfill({ contentType: 'text/html; charset=utf-8', body: q.html });
    if (u.startsWith('https://os.test/api/wx?k=surf&island=')) return s.sea === null ? r.abort() : r.fulfill({ ...json, body: surfAt(u.split('=')[2], s.sea, now, old, out) });
    if (u.includes('api.open-meteo.com')) return r.fulfill({ ...json, body: JSON.stringify({ current: { temperature_2m: 79, precipitation: 0, wind_speed_10m: 6, uv_index: 3 } }) });
    if (/weather\.gov|noaa\.gov/.test(u)) outside.add(u);
    return r.abort();
  });
  page.on('request', (r) => { if (!r.url().startsWith('https://os.test/') && !/open-meteo\.com|fonts\.g|posthog/.test(r.url())) outside.add(r.url()); });
  return { page, s, close: () => ctx.close() };
}
const LOOK = () => {
  const t = (q) => (document.querySelector(q) || { innerText: '' }).innerText, a = document.querySelector('a.alt');
  return { slot: t('#nws-today'), body: t('#cond-body'), good: !!document.querySelector('.cond .good'), alt: a ? getComputedStyle(a).display !== 'none' : null,
    glance: ([...document.querySelectorAll('#tldr p')].find((p) => /surf alert|Surf advisories|High Surf|NWS alert/.test(p.textContent) && !/^Official/.test(p.textContent)) || { textContent: '' }).textContent };
};
const look = (page) => page.evaluate(LOOK);
async function open(t, p) {
  await t.page.goto(`https://os.test/${p.t}/${p.id}`, { waitUntil: 'domcontentloaded' });
  await t.page.waitForFunction(() => document.querySelector('.cond .metrics') && !/Checking for surf/.test(document.querySelector('#nws-today').textContent), null, { timeout: 15000, polling: 50 });
  return look(t.page);
}
const evs = (s) => [...new Set(s.match(/High Surf (?:Warning|Advisory)/g) || [])].join();
const SMALL = /surf is small right now/i, CALM = /surf is small right now|elevated today/i;
// What a page says of small surf with nothing in force. hz: the app names dangers there on any day.
const hz = (p) => /"nws": \{[^}]*"hz": true/.test(p.html), noswim = (p) => p.html.includes('"category": "noswim"');
const plain = (p, r) => p.id === 'kahului_harbor' ? /We give no surf for a harbor/.test(r.body) && !/Surf|unavailable/.test(r.body.replace(/We give no surf[^]*/, '')) && !r.good : (noswim(p) ? /not a swimming beach/ : hz(p) ? /The dangers named on this page are there on any day/ : SMALL).test(r.body) && r.good === !(noswim(p) || hz(p)) && SMALL.test(r.body) === r.good;
ok(pages.filter(hz).length === 67, `${pages.filter(hz).length} pages carry the mark of a caution beach, expected 67`);
// All the pages of one check load as frames of one document. Pictures, styles and other scripts are left out of
// the frames (nothing here reads them), and the saved copy of the alerts is off so each page does its own check.
const lite = (h) => '<!doctype html><meta charset="utf-8"><style>.alt{display:block}</style>' + ['<div class="tldr" id="tldr"[^]*?<!--/tldr-->', '<div class="cond">[^]*?<p class="cond-disclaimer">', '<a class="alt"[^]*?</a>', '<script>\\s*\\(function\\(\\)\\{\\s*var B=[^]*?</script>'].map((r) => (new RegExp(r).exec(h) || [''])[0]).join('\n');
async function each(list, now, feed, opt, fn) {
  const t = await tab(now, feed, opt), all = t.page;
  await all.addInitScript(() => { Storage.prototype.getItem = () => null; });
  await all.route('https://os.test/frames', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: list.map((p) => `<iframe name="${p.isl}/${p.id}" src="/lite/${p.t}/${p.id}"></iframe>`).join('') }));
  await all.route('https://os.test/lite/**', (r) => { const u = new URL(r.request().url()).pathname, p = pages.find((x) => `/lite/${x.t}/${x.id}` === u); return r.fulfill({ contentType: 'text/html; charset=utf-8', body: lite(p.html) }); });
  await all.goto('https://os.test/frames', { waitUntil: 'load' });
  await all.waitForFunction(() => [...document.querySelectorAll('iframe')].every((f) => { const d = f.contentDocument, s = d && d.querySelector('#nws-today'); return s && d.querySelector('.cond .metrics') && !/Checking for surf/.test(s.textContent); }), null, { timeout: 45000, polling: 100 });
  const got = await all.evaluate((src) => { const f = new Function('document', 'getComputedStyle', 'return (' + src + ')()'); return Object.fromEntries([...document.querySelectorAll('iframe')].map((x) => [x.name, f(x.contentDocument, (e) => x.contentWindow.getComputedStyle(e))])); }, LOOK.toString());
  for (const p of list) fn(p, got[`${p.isl}/${p.id}`]);
  ok(!all.errs.length, `page error: ${all.errs[0]}`); await t.close();
}
for (const c of cases) {
  let n = 0, m = 0, k = 0; const w = (isl, id) => want[c.name][isl][id] || '', next = (isl, id) => want[c.name][isl]._then[id] || '', to = (isl, id) => (want[c.name][isl]._due[id] || '').replace(' from ', ' starts ');
  await each(pages, c.now, body(c), {}, (p, r) => {
    const x = `${c.name} ${p.isl}/${p.id}`, ev = w(p.isl, p.id), then = next(p.isl, p.id), late = to(p.isl, p.id), altId = (/<a class="alt"[^>]*href="\/today\/(\w+)"/.exec(p.html) || [])[1];
    ok(!/\b12 AM\b/.test(r.slot + r.glance), `${x}: a time reads "12 AM", "${r.slot}"`);
    if (ev) {
      n++; if (then) k++;
      ok(!then || (r.slot.includes(`A ${then.replace(' until ', ' follows until ')}.`) && r.glance.includes(`, then ${then}`)), `${x}: a ${then} follows, but "${r.slot}" "${r.glance}"`);
      ok(evs(r.slot) === (then ? `${ev},${evs(then)}` : ev) && / is in effect until \w{3} \w{3} \d+, [\d:]+ [AP]M\. /.test(r.slot) && /Stay out of the water, even if it looks calm/.test(r.slot), `${x}: says "${r.slot}", the app says ${ev}`);
      ok(!CALM.test(r.body) && !/\d ft/.test(r.body) && !r.good, `${x}: reads calm, "${r.body}"`);
      ok(evs(r.glance) === (then ? `${ev},${evs(then)}` : ev) && /in effect until/.test(r.glance), `${x}: glance box "${r.glance}"`);
    } else {
      ok(!/in effect/.test(r.slot), `${x}: names an alert the app does not, "${r.slot}"`);
      if (late) { m++; ok(r.slot.includes(`A National Weather Service ${late}. Surf can build before then.`) && r.glance.includes(late) && !SMALL.test(r.body) && !r.good, `${x}: before the ${late}: "${r.slot}" "${r.glance}" "${r.body}"`); }
      else ok(r.slot === '' && /^No NWS surf alert in effect for this beach, checked/.test(r.glance) && plain(p, r), `${x}: no alert, but "${r.slot}" "${r.glance}" "${r.body}"`);
    }
    if (altId) ok(r.alt === !(ev || late || w('kauai', altId) || to('kauai', altId)), `${x}: suggested beach ${altId} shown ${r.alt}`);
  });
  console.log(`${c.name.padEnd(16)} ${String(n).padStart(3)} pages name an alert, ${k} the one that follows, ${m} say one starts within 24 hours`);
  ok(c.name !== 'follows' || (k > 0 && m > 0), 'follows: no page with an alert that follows or one to come, so those checks prove nothing');
}
// Tsunami and storm alerts, for a whole island.
const big = JSON.parse(read('tests/nws/big.json')), WORDS = new Function(`${read('scripts/nws_surf.inc.js')}; return NWS_WORDS;`)(), told = {}; let surfToo = 0;
for (const c of big) await each(pages, c.now, body(c), {}, (p, r) => {
  const ev = c.big[p.isl], w = WORDS[ev], watch = /^(Hurricane|Tropical Storm) Watch$/.test(ev), surf = /High Surf \w+ is in effect/.test(r.slot), at = `${c.name}, ${p.isl}/${p.id}: "${r.slot}" "${r.glance}" "${r.body}" alt ${r.alt}`;
  if (!ev) return ok(!/Tsunami|Hurricane|Tropical Storm/.test(r.slot + r.glance + r.body), `names an alert that is not for this island: ${at}`);
  told[ev] = (told[ev] || 0) + 1; if (watch && surf) surfToo++;
  ok(r.slot.includes(`A National Weather Service ${ev} is in effect`) && (watch && surf || r.slot.includes(w.act)), `does not say it or what to do: ${at}`);
  ok(watch || (r.slot.trim().startsWith(ev) && r.slot.includes(w.call + '.') && !evs(r.slot)), `the call is not first, or another alert stands beside it: ${at}`);
  ok(r.glance.includes(`${ev} in effect`) && !/No NWS|could not/.test(r.glance), `the box at the top does not say it: ${at}`);
  ok(!CALM.test(r.body) && !r.good && !r.alt && (watch && !surf || !/\d ft/.test(r.body)), `reads calm, gives a wave height or sends people to another beach: ${at}`);
});
for (const e of Object.keys(WORDS)) ok(told[e] > 20, `${e}: read on ${told[e] || 0} pages only`);
ok(surfToo > 5, `a surf alert beside a storm watch was read on ${surfToo} pages only`);
console.log('island alerts    ' + Object.entries(told).map(([e, n]) => `${e} ${n}`).join(', ') + ` pages, ${surfToo} of them with a surf alert too`);

// Flood alerts, by the area on the map. A watch has none: it goes by island and counts where a stream reaches the sea.
const rule = (now) => new Function('Date', `${read('scripts/nws_surf.inc.js')}${read('scripts/nws_flood.inc.js')}; return { NWS_FLOOD, NWS_FLOOD_AT, nwsFloods, nwsFlood, nwsFloodRank };`)(Object.assign(class extends Date {}, { now: () => now })), recs = JSON.parse(read('netlify/functions/data/beaches.json')).beaches, floods = {};
for (const c of JSON.parse(read('tests/nws/flood.json'))) {
  const t = Date.parse(c.now), FL = rule(t), l = FL.nwsFloods({ features: c.features }), ELSE = 'It covers part of this island', at = FL.NWS_FLOOD_AT.beach;
  const here = (b) => { const P = { isl: b.island, lat: b.lat, lon: b.lon, km: 3, wet: b.stream_mouth }, on = FL.nwsFlood(l, P, t), a = on || FL.nwsFlood(l, P, t, t + 864e5); return { a, on, w: a && FL.NWS_FLOOD[a.ev] }; };
  await each(pages, c.now, body(c), {}, (p, r) => {
    const b = recs.find((x) => x.island === p.isl && x.id === p.id), { a, on, w } = here(b), up = on && w.rank > 0, wet = b.stream_mouth, flash = !(w && w.rank > 2) && FL.nwsFlood(l.filter((x) => FL.nwsFloodRank(x) > 2), { isl: p.isl }, t);
    const big = c.big && c.big[p.isl], surf = evs(r.slot), altId = (/<a class="alt"[^>]*href="\/today\/(\w+)"/.exec(p.html) || [])[1], x = `${c.name}, ${p.isl}/${p.id}: "${r.slot}" "${r.glance}" "${r.body}" alt ${r.alt}`, say = (m) => (floods[m] = (floods[m] || 0) + 1);
    ok(!/\b12 AM\b/.test(r.slot + r.glance), `a time reads "12 AM": ${x}`);
    ok(r.slot.includes(ELSE) === !!flash && (!flash || r.slot.includes('Flash Flood Warning Keep away from streams.')), `the Flash Flood Warning elsewhere on the island: ${x}`);
    if (flash) say('a warning elsewhere on the island');
    ok(big || surf || /No NWS surf alert in effect for this beach, checked/.test(r.glance), `the line on surf is gone: ${x}`);
    if (!a) { ok(!/Flood/.test(r.glance + r.body) && (flash || !/Flood/.test(r.slot)), `names a flood alert that is not for this beach: ${x}`); return; }
    say(a.ev + (on ? '' : ' to come'));
    ok(r.slot.includes(`${a.ev} ${w.call}.`) && r.slot.includes(`A National Weather Service ${a.ev} ${on ? 'is in effect' : 'starts '}`) && r.slot.includes(w.why), `the alert is not named: ${x}`);
    ok(r.slot.includes(w.act) === w.rank > 0 && r.slot.includes(at.near) === a.area.length > 0 && r.slot.includes(at.wet) === wet, `what to do, or why it counts here: ${x}`);
    ok(r.glance.includes(`NWS alert: ${a.ev} ${on ? 'in effect' : 'starts '}`) && (big && !/Watch$/.test(big) || r.glance.startsWith(`NWS alert: ${a.ev}`)), `the box at the top: ${x}`);
    if (up) ok(!r.good && !CALM.test(r.body) && (wet && !big && !surf ? /Runoff/.test(r.body) : true), `reads calm, or clear water, under it: ${x}`);
    else if (!surf && !big) ok(plain(p, r), `an alert that only says a flood is possible, or has not started, takes the reading away: ${x}`);
    if (altId) { const o = here(recs.find((y) => y.island === 'kauai' && y.id === altId)); if (w.rank > 0 || (o.w && o.w.rank > 0)) ok(!r.alt, `sends people to another beach: ${x}`); }
  });
}
for (const k of ['Flash Flood Warning', 'Flood Warning', 'Flood Advisory', 'Flood Watch', 'Flood Watch to come', 'a warning elsewhere on the island']) ok(floods[k] > 4, `${k}: read on ${floods[k] || 0} pages only`);
console.log('flood alerts     ' + Object.entries(floods).map(([e, n]) => `${e} ${n}`).join(', '));

const c0 = by.dec16_warning, bad = { 'server error': { status: 502, body: '{}' }, malformed: { status: 200, body: '{"features": [' }, 'wrong shape': body(c0, [{ x: 1 }]), 'no answer': null, '46 minutes old': body(c0, [], 46 * 6e4), 'no time on it': { status: 200, body: '{"features":[]}' } };
for (const [k, f] of Object.entries(bad)) await each(k === 'server error' ? pages : pages.filter((p, i) => i % 6 === 0 || p.html.includes('class="alt"')), c0.now, f, {}, (p, r) => {
  ok(/could not be checked/.test(r.slot) && /could not be checked/.test(r.glance) && !/^No /.test(r.glance) && !CALM.test(r.body) && !r.good && !r.alt, `${k} ${p.t}/${p.id}: "${r.slot}" "${r.glance}" "${r.body}" alt ${r.alt}`);
});
console.log(`failed check     ${Object.keys(bad).join(', ')}: every page says so and none reads calm`);

// An open page. Hanalei: alert running, ending, then one arriving, then the server failing.
{
  const p = pages.find((x) => x.id === 'hanalei'), c = by.dec16_warning, end = Date.parse('2026-12-17T16:00:00Z'), t = await tab(end - 10 * 6e4, null, { tick: true });
  let list = c.features, down = false; t.s.feed = () => down ? { status: 502, body: '{}' } : { status: 200, body: JSON.stringify({ at: new Date(clock).toISOString(), features: list }) };
  let clock = end - 10 * 6e4; const go = async (ms) => { for (let i = 0; i < ms; i += 6e4) { clock += 6e4; await t.page.clock.runFor(6e4); await t.page.waitForTimeout(15); } await t.page.waitForTimeout(80); return look(t.page); };
  let r = await open(t, p); ok(evs(r.slot) === 'High Surf Warning', `open page: "${r.slot}"`);
  r = await go(11 * 6e4); ok(r.slot === '' && /^No NWS/.test(r.glance), `alert ended with the page open: "${r.slot}" "${r.glance}"`);
  const late = JSON.parse(JSON.stringify(c.features)); late.forEach((f) => { f.properties.onset = new Date(clock + 20 * 6e4).toISOString(); f.properties.ends = new Date(clock + 9e7).toISOString(); }); list = late;
  r = await go(6 * 6e4); ok(/ starts /.test(r.slot) && !SMALL.test(r.body) && !r.alt, `new alert, not started: "${r.slot}"`);
  r = await go(16 * 6e4); ok(/ is in effect/.test(r.slot) && !CALM.test(r.body), `alert started with the page open: "${r.slot}"`);
  down = true; r = await go(6 * 6e4); ok(/ is in effect/.test(r.slot) && /could not be checked/.test(r.slot), `server down keeps the alert: "${r.slot}"`);
  r = await open(t, p); ok(/ is in effect/.test(r.slot) && /could not be checked/.test(r.slot) && !CALM.test(r.body), `opened again with the server down: "${r.slot}"`);
  list = []; down = false; r = await go(3 * 6e4); ok(r.slot === '', `server back, alert withdrawn: "${r.slot}"`);
  ok(!t.page.errs.length, `open page error: ${t.page.errs[0]}`); await t.close();
}
// Rough sea and no alert, and no sea reading or one of two hours ago: the page's own warnings still show, checked or not.
for (const [sea, re, old] of [[9, /too high for swimming/], [3, /too high for swimming/], [2.9, /elevated today/], [2, /elevated today/], [null, /unavailable/], [0.8, /unavailable/, 121]]) for (const f of [body(by.all_clear), null]) await each(pages.filter((p, i) => i % 9 === 0 && !noswim(p)), by.all_clear.now, f, { sea, old }, (p, r) => ok(re.test(r.body) && !r.good && !SMALL.test(r.body), `sea ${sea} ${p.id}: "${r.body}"`));
await each(pages.filter((p, i) => i % 9 === 0), by.all_clear.now, body(by.all_clear), { sea: 1.9, old: 119 }, (p, r) => ok(plain(p, r), `1.9 feet at ${p.id}: "${r.body}"`));
// Small surf behind a reef with 3 feet or more outside it: no page reads calm, and one for swimming says why. Under 3 feet it reads as any other.
const REEF = /small near shore, but the sea outside the reef or breakwater is about (3\.0|7\.4) ft/; let behind = 0;
for (const out of [2.9, 3, 7.4]) await each(pages, by.all_clear.now, body(by.all_clear), { sea: 1.2, out }, (p, r) => {
  const on = reef(p) && out >= 3; behind += on && !noswim(p) && !hz(p);
  ok(on ? !r.good && !SMALL.test(r.body) && REEF.test(r.body) === !(noswim(p) || hz(p)) : plain(p, r) && !REEF.test(r.body), `1.2 feet at ${p.id}, ${reef(p) ? out + ' outside the reef' : 'no reef'}: "${r.body}"`);
});
ok(behind >= 80, `the sea outside the reef was read on ${behind} pages only`);
await br.close();
ok(!outside.size, `asked an outside service: ${[...outside].slice(0, 3)}`);
if (fails.length) { console.log([...new Set(fails)].slice(0, 25).join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks`);
