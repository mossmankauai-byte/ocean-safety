/* Surf alert check for the embed cards. Renders embed/badge.js and embed/multi.js in a real browser
 * with every outside request faked and the clock pinned, on the same alerts as run.mjs.
 *
 *   node tests/nws/cards.mjs
 *   Run it with no other browser suite going. The cards give up on the weather lookup after 7 seconds,
 *   so on a choked machine they say "Could not check for a surf advisory" and this reports a mismatch.
 *
 * 1. For every case and every beach, both cards name the alert expected.json says the app names, or the one that starts
 *    within 24 hours. Before one starts the surf is not in the calm color and nothing reads as a plain estimate.
 * 2. The island overview names an alert when any beach on the island has one, now or within 24 hours.
 * 3. When the lookup fails, no card reads calm: no calm color, no "modeled estimate" line, and
 *    every card and every list row says the advisory was not checked.
 * 4. The color and the words go by the number on the card, which is the app's: from 2 feet amber, from 3 red, whatever the open ocean has.
 *    Where that number is missing, old or without the point off the beach's own side, high open ocean surf still warns, on every beach.
 *    The same holds for a copy older than the app's 45 minute limit, or with no time on it.
 *    No card ever asks anyone but our server.
 * 5. A feed that is down or empty never hides high surf, never prints a zero, never reads calm.
 * 6. When one part is missing or too old, the surf is never in the calm color.
 * 7. A park its agency has closed says so first on both cards and in the list, never sends anyone to a
 *    lifeguard, and keeps every warning. No open park is called closed. Run again on made up closures,
 *    so the path stays tested on the day no park is closed.
 * 8. On the seven made up days of big.json every card of an island under a tsunami alert, a hurricane warning or a tropical
 *    storm warning says that and what to do, in the rule's words, and nothing else: no wave height, no closed park, no estimate.
 *    A storm watch stands beside the rest and keeps the surf out of the calm color. The other islands do not hear of it.
 * 9. On the six made up days of flood.json a card of a beach in the area of a flood warning or advisory says so, and to stay out of
 *    the water where a stream reaches the sea. Its surf is not in the calm color. No other card names a flood, a watch is on none,
 *    and under a storm alert the card has the words of that alone. The island overview names the strongest one on the island.
 * 10. The State's water advisories (brown water, bacteria, sewage): a card says every one open for its beach or for the whole island,
 *    in the words of our pages, with a red surf box and nothing that sends anyone in where one closes the beach. The overview counts the
 *    beaches. A list that was not read, or is over three hours old, says nothing. A name in it is text, whatever it holds.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const cases = JSON.parse(read('tests/nws/cases.json')), want = JSON.parse(read('tests/nws/expected.json'));
const beaches = JSON.parse(read('embed/beaches.json')), js = { badge: read('embed/badge.js'), multi: read('embed/multi.js') };
const direct = [], fails = [], noApp = new Set(); let checks = 0;
const ok = (c, m) => { checks++; if (!c) fails.push(m); };
// Parks an agency has closed, as the cards carry them: island -> {beach id: who says so and the date of the notice}.
const SHUT_RE = /var SHUT=(\{.*?\});/, shutIn = (s) => { const m = SHUT_RE.exec(s); return m ? JSON.parse(m[1]) : null; };
const SHUT = shutIn(js.badge);
ok(SHUT && JSON.stringify(SHUT) === JSON.stringify(shutIn(js.multi)), 'the two cards carry different closed parks, or no list of them');
// The one place without surf: its box is amber, or gone when the wind and the UV index are missing too, and no word of high surf stands there.
const HARBOR = 'kahului_harbor', noSurf = (x, at) => ok(/^(w|none)$/.test(x.chip) && !/surf is high|modeled estimate|could not read/i.test(x.note), `the harbor gives surf: ${at}`);
const lead = (isl, id, S = SHUT) => ((S || {})[isl] || {})[id] ? `Park closed until further notice (${S[isl][id]}). ` : '';
// Both cards and the list row for one beach: the closure comes first, or is not there at all.
function closure(r, isl, id, where, S = SHUT) {
  const l = lead(isl, id, S);
  for (const [w, x] of [['one beach card', r.badge[id]], ['several beaches card', r.multi[id]]]) {
    ok(l ? x.note.startsWith(l) && !/ask a lifeguard|modeled estimate/i.test(x.note) && /before you go\.$/.test(x.note) : !/park closed/i.test(x.note), `${where} ${isl}/${id}: ${w} ${l ? 'does not open with the closure, or sends people to a lifeguard' : 'calls an open park closed'}: "${x.note}"`);
  }
  ok(r.multi[id].row === null || /^Park closed/.test(r.multi[id].row) === !!l, `${where} ${isl}/${id}: list row "${r.multi[id].row}"`);
}
const br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

// Calm sea and light wind, so the only thing that can raise a warning is the alert.
// live is the app's feed: null when it is down, else the wave height at the island point and at the point off each side, from dir degrees.
// sides: false is the feed without the points off the sides.
const SIDES = Object.fromEntries(Object.entries((await import(pathToFileURL(path.join(root, 'netlify/functions/data/beach_surf.mjs')).href)).default).map(([isl, m]) => [isl, [...new Set(Object.values(m).map((b) => b.r))]]));
async function cards(isl, now, nws, sea = 0.8, met = { wind_speed_10m: 6, uv_index: 3 }, { live = null, dir = 0, sides = true, liveAge = 0, readAge = 0, shut = null, doh = {}, dohAge = 0 } = {}) {
  const src = (f) => shut ? js[f].replace(SHUT_RE, () => 'var SHUT=' + JSON.stringify(shut) + ';') : js[f];
  const ids = beaches[isl].map((b) => b.id), groups = [];
  for (let i = 0; i < ids.length; i += 12) groups.push(ids.slice(i, i + 12));
  const tag = (f, d) => `<script src="https://cards.test/${f}.js" data-island="${isl}" ${d}></script>`;
  const html = '<!doctype html><meta charset="utf-8"><body>' + tag('badge', 'data-k="over"') + ids.map((i) => tag('badge', `data-k="${i}" data-beach="${i}"`)).join('') +
    groups.map((g) => tag('multi', `data-k="${g.join()}" data-beaches="${g.join()}"`)).join('');
  const page = await br.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.clock.setFixedTime(new Date(now));
  await page.route('**/*', (r) => {
    const u = r.request().url(), send = (o, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: typeof o === 'string' ? o : JSON.stringify(o) });
    if (u === 'https://cards.test/') return r.fulfill({ contentType: 'text/html', body: html });
    const f = /cards\.test\/(badge|multi)\.js/.exec(u); if (f) return r.fulfill({ contentType: 'text/javascript', body: src(f[1]) });
    if (!/^https:\/\/(cards\.test|oceansafety\.app)\//.test(u)) { direct.push(u); return r.abort(); }
    if (u.includes('/api/wx?k=alerts')) return nws === null ? r.abort() : send(typeof nws.body === 'string' ? nws.body : { at: new Date(Date.parse(now) - (nws.age || 0)).toISOString(), ...nws.body }, nws.status);
    if (u.includes('/api/wx?k=cards')) {
      if (!u.endsWith('&island=' + isl)) direct.push(u);
      if (sea === null && met === null) return send({ at: new Date(now).toISOString(), b: null });
      const row = [met && met.wind_speed_10m, met && met.uv_index, sea];
      return send({ at: new Date(Date.parse(now) - readAge).toISOString(), b: Object.fromEntries(['_island', ...ids].map((k) => [k, row])) });
    }
    if (u.endsWith('/api/water?k=adv')) return doh === null ? r.abort() : send({ at: new Date(Date.parse(now) - dohAge).toISOString(), adv: { kauai: [], maui: [], oahu: [], hawaii: [], ...doh } });
    if (u.includes('/api/wx?k=live') && live !== null) {
      const time = new Date(Date.parse(now) - liveAge - 10 * 36e5).toISOString().slice(0, 16), current = { time, wave_height: live, wave_direction: dir };
      return send({ s: { current }, sm: sides ? Object.fromEntries(SIDES[isl].map((r) => [r, current])) : null });
    }
    return r.abort();
  });
  await page.goto('https://cards.test/', { timeout: 90000 });
  await page.waitForFunction(() => { const c = [...document.querySelectorAll('.osb-card')]; const m = [...document.querySelectorAll('script[src*="multi"]')].map((s) => { let h = s.nextElementSibling; while (h && !h.shadowRoot) h = h.nextElementSibling; return h; }); return c.length && c.every((x) => x.querySelector('.osb-chip') || x.querySelector('.osb-note').textContent) && m.every((h) => h && [...h.shadowRoot.querySelectorAll('.osm-note')].every((n) => n.textContent)); }, null, { timeout: 90000 });
  await page.waitForTimeout(150);
  const out = await page.evaluate(() => {
    const badge = {}, multi = {}, ev = (t) => (/High Surf (?:Warning|Advisory)(?= is in effect)/.exec(t) || [''])[0], due = (t) => { const m = /A (High Surf (?:Warning|Advisory)) starts ([^()]+) \(National Weather Service\)\. /.exec(t); return m ? `${m[1]} from ${m[2]}` : ''; };
    for (const s of document.querySelectorAll('script[src*="badge"]')) { const c = s.nextElementSibling, n = c.querySelector('.osb-note').textContent, p = (c.querySelector('.osb-chip') || { className: 'none' }).className; badge[s.dataset.k] = { ev: ev(n), due: due(n), note: n, all: c.querySelector('.osb-m').textContent, chip: p.replace('osb-chip', '').trim(), tags: c.querySelector('.osb-note').children.length }; }
    for (const s of document.querySelectorAll('script[src*="multi"]')) {
      let h = s.nextElementSibling; while (h && !h.shadowRoot) h = h.nextElementSibling;
      const notes = [...h.shadowRoot.querySelectorAll('.osm-note')], chips = [...h.shadowRoot.querySelectorAll('.osm-m')].map((m) => m.querySelector('.osm-chip')), rows = [...h.shadowRoot.querySelectorAll('[data-i]')].filter((r) => r.querySelector('.osm-x'));
      s.dataset.k.split(',').forEach((k, i) => { multi[k] = { ev: ev(notes[i].textContent), due: due(notes[i].textContent), note: notes[i].textContent, all: (chips[i] ? chips[i].parentNode.textContent : ''), chip: (chips[i] || { className: 'none' }).className.replace('osm-chip', '').trim(), row: rows[i] ? rows[i].querySelector('i').textContent : null, tags: notes[i].children.length }; });
    }
    return { badge, multi };
  });
  ok(!errs.length, `${isl}: page error ${errs[0]}`);
  await page.close(); return out;
}
async function pool(jobs, n = 6) { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); }

const sum = {}, soon = {}, met0 = { wind_speed_10m: 6, uv_index: 3 }, none0 = { status: 200, body: { features: [] } };
await pool(cases.flatMap((c) => Object.keys(beaches).map((isl) => async () => {
  const r = await cards(isl, c.now, { status: 200, body: { features: c.features } }), app = want[c.name][isl]; let n = 0, d = 0;
  for (const { id } of beaches[isl]) {
    const known = id in app || app._not.includes(id);
    if (!known) noApp.add(`${isl}/${id}`);
    const w = known ? app[id] || '' : r.badge[id].ev;
    ok(r.badge[id].ev === w, `${c.name} ${isl}/${id}: one beach card says "${r.badge[id].ev}", the app says "${w}", note "${r.badge[id].note}"`);
    ok(r.multi[id].ev === w, `${c.name} ${isl}/${id}: several beaches card says "${r.multi[id].ev}", the app says "${w}", note "${r.multi[id].note}"`);
    if (r.badge[id].ev) { n++; ok(r.badge[id].chip === 'b' && r.multi[id].chip === 'b' && (r.multi[id].row === null || /high surf/i.test(r.multi[id].row)), `${c.name} ${isl}/${id}: alert without the red surf box or list flag`); }
    // One that starts within 24 hours: named with its start, in the app's words, and nothing in the calm color.
    const s = known && !w ? app._due[id] || '' : r.badge[id].due;
    ok(r.badge[id].due === s && r.multi[id].due === s, `${c.name} ${isl}/${id}: the cards say "${r.badge[id].due}" and "${r.multi[id].due}", the app says "${s}", note "${r.badge[id].note}"`);
    if (s) { d++; ok(r.badge[id].chip === 'w' && r.multi[id].chip === 'w' && !/modeled estimate/i.test(r.badge[id].note + r.multi[id].note) && (r.multi[id].row === null || /high surf expected/i.test(r.multi[id].row)), `${c.name} ${isl}/${id}: an alert is on the way, but surf box "${r.badge[id].chip}" and "${r.multi[id].chip}", list row "${r.multi[id].row}"`); }
    closure(r, isl, id, c.name);
  }
  const any = Object.keys(app).filter((k) => !k.startsWith('_')).length > 0, first = Object.values(app._due)[0] || '';
  ok(!!r.badge.over.ev === any, `${c.name} ${isl}: overview says "${r.badge.over.ev}", the app covers ${any ? 'some' : 'no'} beaches`);
  ok(r.badge.over.due === (any ? '' : first), `${c.name} ${isl}: overview says "${r.badge.over.due}" is on the way, the app says "${any ? '' : first}"`);
  sum[c.name] = (sum[c.name] || 0) + n; soon[c.name] = (soon[c.name] || 0) + d;
})));
for (const c of cases) console.log(`${c.name.padEnd(16)} ${String(sum[c.name]).padStart(3)} beaches flagged on both cards${soon[c.name] ? `, ${soon[c.name]} more before one starts` : ''}`);
ok(soon.not_started > 0 && soon.follows > 0, 'no card with an alert on the way, so those checks prove nothing');

// Tsunami and storm alerts, for a whole island.
const big = JSON.parse(read('tests/nws/big.json')), WORDS = new Function(`${read('scripts/nws_surf.inc.js')}; return NWS_WORDS;`)(), inEffect = (e) => `A ${e} is in effect (National Weather Service). `, told = {};
await pool(big.flatMap((c) => Object.keys(beaches).flatMap((isl) => [[0.8, met0], [null, null]].map(([sea, met]) => async () => {
  const ev = c.big[isl], w = WORDS[ev], watch = /^(Hurricane|Tropical Storm) Watch$/.test(ev), r = await cards(isl, c.now, { status: 200, body: { features: c.features } }, sea, met), down = sea === null;
  for (const [k, set] of Object.entries(r)) for (const id in set) {
    const x = set[id], at = `${c.name}, ${isl}/${id}, ${k}${down ? ', no reading' : ''}: surf box "${x.chip}", row "${x.row}", "${x.note}"`, both = w && !watch && inEffect(ev) + `${w.call}. ${w.act} `;
    if (!ev) { ok(!/Tsunami|Hurricane|Tropical Storm/.test(x.note + x.all + (x.row || '')), `names an alert that is not for this island: ${at}`); continue; }
    told[ev] = (told[ev] || 0) + 1;
    if (watch) {
      ok(x.note.includes(inEffect(ev)) && (x.ev || x.note.includes(`${w.call}. ${w.act}`)) && !/modeled estimate|calmer/i.test(x.note) && (down ? x.chip === 'none' : x.chip === (x.ev ? 'b' : 'w')), `the watch is lost or the surf reads calm: ${at}`);
      ok(!x.row || x.row.includes(x.ev ? 'igh surf' : ev), `the list row does not say it: ${at}`);
      if (id !== 'over') closure(r, isl, id, c.name);
    } else {
      ok(x.note.startsWith(both) && x.note.slice(both.length).replace(/A Hurricane Watch is in effect \(National Weather Service\)\. /, '').trim() === '', `does not say the alert and only that: ${at}`);
      ok(down ? x.all === '' : x.chip === 'b' && x.all.includes(ev.split(' ').pop()) && !/\dft/.test(x.all), `the surf box still speaks of surf, "${x.all}": ${at}`);
      ok(x.row === null || x.row === undefined || x.row === ev, `the list row says something else: ${at}`);
    }
  }
}))));
for (const e of Object.keys(WORDS)) ok(told[e] > 40, `${e}: read on ${told[e] || 0} cards only`);
console.log('island alerts    ' + Object.entries(told).map(([e, n]) => `${e} ${n}`).join(', ') + ' cards, with and without a reading');

// Flood alerts, by the area they cover. The rule is held to the map in flood.mjs. Here it is asked about our record of each beach.
// Without an end a warning counts for a day from now, so the rule gets the clock of the day.
let T = 0; const RULE = new Function('Date', `${read('scripts/nws_surf.inc.js')}${read('scripts/nws_flood.inc.js')}; return { nwsFloods, nwsFlood, NWS_FLOOD, NWS_FLOOD_AT };`)(class extends Date { static now() { return T; } }), REC = Object.fromEntries(JSON.parse(read('netlify/functions/data/beaches.json')).beaches.map((b) => [`${b.island}/${b.id}`, b]));
const ISLE = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' }, wet = {};
await pool(JSON.parse(read('tests/nws/flood.json')).flatMap((c) => Object.keys(beaches).flatMap((isl) => [[0.3, met0, { live: 0.3 }], [null, null, {}]].map(([sea, met, o]) => async () => {
  const r = await cards(isl, c.now, { status: 200, body: { features: c.features } }, sea, met, o), down = sea === null, now = Date.parse(c.now), storm = (c.big || {})[isl]; T = now; const fl = RULE.nwsFloods(c).filter((a) => RULE.NWS_FLOOD[a.ev].rank > 0);
  for (const [k, set] of Object.entries(r)) for (const id in set) {
    const x = set[id], b = REC[`${isl}/${id}`], over = id === 'over', at = `${c.name}, ${isl}/${id}, ${k}${down ? ', no reading' : ''}: surf box "${x.chip}", row "${x.row}", "${x.note}"`; if (!b && !over) { ok(noApp.has(`${isl}/${id}`), `no record of ${isl}/${id}`); continue; }
    const p = over ? { isl, wet: 1 } : { isl, lat: b.lat, lon: b.lon, km: 3, wet: b.stream_mouth }, a = RULE.nwsFlood(fl, p, now), out = !over && b.stream_mouth;
    if (!a || /Warning$/.test(storm)) { ok(!/flood/i.test(x.note + (x.row || '')), `names a flood that is not there, or beside a storm alert: ${at}`); continue; }
    wet[a.ev] = (wet[a.ev] || 0) + 1; const where = !a.area.length ? '' : over ? ` for part of ${ISLE[isl]}` : ' here or close by';
    ok(x.note.includes(`A ${a.ev} is in effect${where} (National Weather Service). ${out ? `${RULE.NWS_FLOOD_AT.beach.wet} Stay out of the water. ` : `${RULE.NWS_FLOOD[a.ev].call}. `}`), `does not say the alert: ${at}`);
    ok(!/modeled estimate/i.test(x.note) && (down ? x.chip === 'none' : x.chip === (out || x.ev ? 'b' : 'w')), `the surf reads calm, or not as the app has it: ${at}`); ok(!out || !/before you go in\.|before entering/.test(x.note), `sends people into the water: ${at}`);
    ok(!x.row || x.row.toLowerCase().includes(a.ev.toLowerCase()), `the list row does not say it: ${at}`); if (!over) closure(r, isl, id, c.name);
  }
}))));
for (const e of Object.keys(RULE.NWS_FLOOD).filter((e) => RULE.NWS_FLOOD[e].rank > 0)) ok(wet[e] > 20, `${e}: read on ${wet[e] || 0} cards only`);
console.log('flood alerts     ' + Object.entries(wet).map(([e, n]) => `${e} ${n}`).join(', ') + ' cards, with and without a reading');

// The State's water advisories. tests/water/pages.mjs holds the words and the rule to the app. Here they are asked about our record of each beach.
const DOH = new Function(`${read('scripts/state_water.inc.js')}; return { dohRead, dohFor, dohStop, dohSays, DOH_WORDS };`)(), CALM = { live: 0.3 }, state = {};
const lists = (isl) => {
  const own = beaches[isl].map((b) => b.id).filter((id) => REC[`${isl}/${id}`]), stream = own.find((id) => REC[`${isl}/${id}`].stream_mouth), dry = own.filter((id) => !REC[`${isl}/${id}`].stream_mouth);
  const adv = (type, place, posted, ...ids) => ({ type, place, posted, wide: !ids.length, beaches: ids }), here = 'Somewhere <img src=x onerror="document.title=1"> & Beach';
  const some = [adv('brown', 'A Stream', '2025-10-09', stream), adv('bacteria', "Gillin's Beach", '2026-01-02', stream, dry[0]), adv('sewage', here, '2026-01-03', dry[1])];
  return { some, wide: [adv('brown', '', '2026-01-02'), adv('sewage', 'A Spill', null, dry[2])] };
};
const waterDays = { some: ['some', none0, 0.3, met0, CALM], wide: ['wide', none0, 0.3, met0, CALM], 'high surf': ['some', none0, 4, met0, {}], 'no reading': ['some', none0, null, null, {}], 'no alerts': ['wide', null, 0.3, met0, CALM],
  'not read': [null, none0, 0.3, met0, CALM], 'over three hours old': ['some', none0, 0.3, met0, { ...CALM, dohAge: 181 * 60e3 }], 'none open': ['', none0, 0.3, met0, CALM] };
await pool(Object.entries(waterDays).flatMap(([day, [which, nws, sea, met, o]]) => Object.keys(beaches).map((isl) => async () => {
  const now = cases[0].now, l = which ? lists(isl)[which] : [], known = o.dohAge ? [] : l, r = await cards(isl, now, nws, sea, met, { ...o, doh: which === null ? null : { [isl]: l, [isl === 'maui' ? 'oahu' : 'maui']: lists(isl).wide } });
  for (const [k, set] of Object.entries(r)) for (const id in set) {
    const x = set[id], b = REC[`${isl}/${id}`], over = id === 'over', on = DOH.dohFor(known, id), out = !over && DOH.dohStop(on, b && b.stream_mouth), at = `${day}, ${isl}/${id}, ${k}: surf box "${x.chip}", row "${x.row}", "${x.note}"`;
    const says = on.map((a) => `${DOH.DOH_WORDS[a.type][0]}. ${DOH.dohSays(a, Date.parse(now)).join(' ')}`), n = new Set(known.filter((a) => !a.wide).flatMap((a) => a.beaches)).size;
    ok(says.every((s) => x.note.includes(s + ' ')) && (x.note.match(/State \w+ (?:water |spill )?advisory\./g) || []).length === says.length, `not every State advisory, or one too many: ${at}`);
    ok(!x.tags, `a name of the State's list became markup: ${at}`); on.forEach((a) => { state[a.type] = (state[a.type] || 0) + 1; });
    if (over) { ok(n ? x.note.includes(n > 1 ? `State water advisories are open at ${n} beaches on the full map. ` : 'A State water advisory is open at one beach on the full map. ') : !/on the full map/.test(x.note.replace(/live conditions on the full map/, '')), `counts ${n} beaches otherwise: ${at}`); if (n) state.over = (state.over || 0) + 1; }
    if (out) ok((met ? x.chip === 'b' : x.chip === 'none') && !/before you go in\.|before entering|modeled estimate/i.test(x.note), `an advisory closes the beach and the card sends people in: ${at}`);
    else if (day === 'some' || day === 'wide' || which === null || which === '' || o.dohAge) ok(noApp.has(`${isl}/${id}`) || x.chip === (on.length || id === HARBOR ? 'w' : ''), `the surf box does not fit the advisories: ${at}`);
    if (day === 'high surf' && id !== HARBOR) ok(x.chip === 'b' && /surf is high today/i.test(x.note), `the high surf is lost beside an advisory: ${at}`);
    ok(!x.row || on.every((a) => x.row.includes(DOH.DOH_WORDS[a.type][0])) && (on.length > 0 || !/State/.test(x.row)), `the list row says something else: ${at}`); ok(!on.length || x.row !== '', `the list row is empty: ${at}`);
  }
})));
await pool(big.filter((c) => Object.values(c.big).some((e) => e && !/^(Hurricane|Tropical Storm) Watch$/.test(e))).flatMap((c) => Object.keys(beaches).filter((isl) => c.big[isl] && !/^(Hurricane|Tropical Storm) Watch$/.test(c.big[isl])).map((isl) => async () => {
  const r = await cards(isl, c.now, { status: 200, body: { features: c.features } }, 0.8, met0, { doh: { [isl]: lists(isl).some } });
  for (const [k, set] of Object.entries(r)) for (const id in set) ok(!/State (?:\w+ ){1,2}advisor/.test(set[id].note + (set[id].row || '')), `${c.name}, ${isl}/${id}, ${k}: a water advisory beside a tsunami or a storm alert, "${set[id].note}"`);
})));
for (const k of ['brown', 'bacteria', 'sewage', 'over']) ok(state[k] >= 20, `State advisories, ${k}: read on ${state[k] || 0} cards only`);
console.log('State water      ' + Object.entries(state).map(([k, n]) => `${k === 'over' ? 'counted on the overview' : k} ${n}`).join(', ') + ' cards, on ' + Object.keys(waterDays).join(', '));

const bad = { 'server error': { status: 502, body: '{}' }, 'malformed JSON': { status: 200, body: '{"features": [' }, 'wrong shape': { status: 200, body: { features: [{ x: 1 }] } }, 'no answer': null, 'copy 46 minutes old': { status: 200, age: 46 * 60e3, body: { features: cases[0].features } }, 'copy with no time': { status: 200, body: { at: null, features: cases[0].features } } };
await pool(Object.entries(bad).flatMap(([k, nws]) => Object.keys(beaches).map((isl) => async () => {
  const r = await cards(isl, cases[0].now, nws);
  for (const [w, set] of Object.entries(r)) for (const id in set) {
    const x = set[id];
    ok(x.chip === 'w' && !/modeled estimate|calmer/i.test(x.note) && /could not check for a surf advisory/i.test(x.note), `${k} ${w} ${isl}/${id}: surf box "${x.chip}", "${x.note}"`);
    if (w === 'multi') ok(x.row === null || /advisory not checked/i.test(x.row), `${k} list row ${isl}/${id}: "${x.row}"`);
  }
})));
console.log('failed lookup    ' + Object.keys(bad).join(', ') + ': rendered on every beach');
// The feed is down and the error of our server holds its last list, of two hours and ten minutes ago (last_alerts.mjs): the cards name the
// alerts on it, those to come as well, give the hour of that list, and no box is in its calm color.
const lastDays = ['dec16_warning', 'dec23_advisory', 'not_started', 'all_clear'], tally = [0, 0, 0, 0];
await pool([...lastDays.map((n) => cases.find((c) => c.name === n)), big[0]].flatMap((c) => Object.keys(beaches).flatMap((isl) => [[0.3, met0, { live: 0.3 }], [null, null, {}]].map(([sea, met, o]) => async () => {
  const t = Date.parse(c.now) - 130 * 60e3, app = want[c.name] && want[c.name][isl], storm = c.big && c.big[isl];
  const r = await cards(isl, c.now, { status: 502, body: { error: 'upstream', last: { at: new Date(t).toISOString(), features: c.features } } }, sea, met, o);
  const hour = `Last checked ${new Date(t).toLocaleString('en-US', { timeZone: 'Pacific/Honolulu', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(',', '').replace(':00', '').replace(/\s/g, ' ')}.`;
  for (const [w, set] of Object.entries(r)) for (const id in set) {
    const x = set[id], at = `last list, ${c.name} ${w} ${isl}/${id}${sea === null ? ', no reading' : ''}: surf box "${x.chip}", "${x.note}"`;
    ok(x.note.split(hour).length === 2, `the hour of the list is not on the card: ${at}`);
    ok(sea === null || x.chip === 'b' || x.chip === 'w', `a calm box: ${at}`);
    if (storm) { ok(x.note.includes(`A ${storm} is in effect`) && !/could not check/i.test(x.note), at); tally[0]++; continue; }
    ok(!!x.ev !== /could not check for a surf advisory/i.test(x.note), `an alert and no check, or neither: ${at}`);
    if (x.row != null && !x.ev && !x.due) { ok(/advisory not checked/i.test(x.row), `the row says "${x.row}" and not that the check failed: ${at}`); tally[3]++; }
    if (!app || id === 'over' || noApp.has(`${isl}/${id}`)) continue;
    ok(x.ev === (app[id] || '') && x.due === (app[id] ? '' : app._due[id] || ''), `the app says "${app[id] || app._due[id] || ''}": ${at}`);
    tally[x.ev ? 0 : x.due ? 1 : 2]++;
  }
}))));
ok(tally.every((n) => n > 50), `last list: ${tally} cards with an alert, with one to come, with none, rows that say so`);
console.log(`last list        ${tally[0]} cards with an alert, ${tally[1]} with one to come, ${tally[2]} with none: each gives the hour of the list`);
await pool(Object.keys(beaches).map((isl) => async () => {
  const r = await cards(isl, cases[0].now, { status: 200, body: { features: [] } }, 4);
  for (const [w, set] of Object.entries(r)) for (const id in set) if (id === HARBOR) noSurf(set[id], `open ocean 4 ft ${w}: "${set[id].chip}", "${set[id].note}"`); else ok(set[id].chip === 'b' && /surf is high today/i.test(set[id].note), `open ocean 4 ft ${w} ${isl}/${id}: surf box "${set[id].chip}", "${set[id].note}"`);
}));
console.log('open ocean 4 ft  no alert in effect: high surf warning on every beach, and no surf at the harbor');
const none = none0, empty = { wind_speed_10m: null, uv_index: null };
const down = { 'wind down, 9 ft': [9, null, 'b', /surf is high today/i], 'wind empty, 9 ft': [9, empty, 'b', /surf is high today/i], 'surf down': [null, undefined, 'w', /could not read the surf/i], 'all down': [null, null, 'none', /check live conditions/i] };
await pool(Object.entries(down).flatMap(([k, [sea, met, chip, note]]) => Object.keys(beaches).map((isl) => async () => {
  const r = await cards(isl, cases[0].now, none, sea, met);
  for (const [w, set] of Object.entries(r)) for (const id in set) {
    const x = set[id]; if (id === HARBOR) { noSurf(x, `${k} ${w}: "${x.chip}", "${x.note}"`); continue; }
    ok(x.chip === chip && note.test(x.note) && !/modeled estimate|calmer/i.test(x.note) && !(met !== undefined && /(^|[^0-9.])0(mph|UV)/.test(x.all)), `${k} ${w} ${isl}/${id}: surf box "${x.chip}", "${x.note}", "${x.all}"`);
  }
})));
console.log('feeds down       ' + Object.keys(down).join('; ') + ': no hidden warning, no zero, no calm reading');
// The app's feed answers. Any part that failed or is too old keeps the surf out of the calm color.
const MIN = 60e3;
const parts = {
  'all fresh': [0.3, met0, { live: 0.3 }, 'calm'],
  // The number of the app is whole: the open ocean does not count beside it, missing or high.
  'open ocean wave down': [null, met0, { live: 0.3 }, 'calm'],
  'open ocean 9 ft, 0.3 at the beach': [9, met0, { live: 0.3 }, 'calm'],
  // Without the point off a beach's own side the number is the island point's alone. The overview shows that point itself.
  'no point off the sides': [0.3, met0, { live: 0.3, sides: false }, 'w', 'calm'],
  'no point off the sides, 9 ft': [9, met0, { live: 0.3, sides: false }, 'b', 'calm'],
  'readings 91 minutes old': [0.3, met0, { live: 0.3, readAge: 91 * MIN }, 'w'],
  'readings 60 minutes old': [0.3, met0, { live: 0.3, readAge: 60 * MIN }, 'calm'],
  'app feed 121 minutes old': [0.3, met0, { live: 0.3, liveAge: 121 * MIN }, 'w'],
  // A device clock three hours fast makes every reading look old. High surf still warns.
  'clock 3 hours fast, calm': [0.3, met0, { live: 0.3, liveAge: 180 * MIN, readAge: 180 * MIN }, 'w'],
  'clock 3 hours fast, 9 ft': [9, met0, { live: 0.3, liveAge: 180 * MIN, readAge: 180 * MIN }, 'b'],
  // One three hours slow makes them look brand new, so the number of the app counts.
  'clock 3 hours slow, 0.3 at the beach': [9, met0, { live: 0.3, liveAge: -180 * MIN, readAge: -180 * MIN }, 'calm'],
};
await pool(Object.entries(parts).flatMap(([k, [sea, met, o, each, over = each]]) => Object.keys(beaches).map((isl) => async () => {
  const r = await cards(isl, cases[0].now, none, sea, met, o);
  for (const [w, set] of Object.entries(r)) for (const id in set) {
    if (id === HARBOR) { noSurf(set[id], `${k} ${w}: "${set[id].chip}", "${set[id].note}"`); continue; }
    const chip = id === 'over' ? over : each;
    const x = set[id], est = /modeled estimate/i.test(x.note), noRec = noApp.has(`${isl}/${id}`);
    if (chip === 'calm') ok(noRec || (x.chip === '' || x.chip === 'osb-chip'), `${k} ${w} ${isl}/${id}: surf box "${x.chip}", "${x.note}"`);
    // No app record and no other reading: the card shows no numbers at all, which is right.
    else if (noRec && x.chip === 'none') { ok(!est && x.all === '', `${k} ${w} ${isl}/${id}: "${x.note}"`); continue; }
    else ok(x.chip === chip && !est, `${k} ${w} ${isl}/${id}: surf box "${x.chip}", "${x.note}"`);
    if (o.readAge > 90 * MIN) ok(/n\/a\s*Wind/i.test(x.all) && /n\/a\s*UV/i.test(x.all), `${k} ${w} ${isl}/${id}: old wind or UV shown, "${x.all}"`);
    if (chip === 'b') ok(/surf is high today/i.test(x.note), `${k} ${w} ${isl}/${id}: high surf warning lost, "${x.note}"`);
    if (o.liveAge > 0) ok(/n\/a\s*Surf/i.test(x.all), `${k} ${w} ${isl}/${id}: old surf shown, "${x.all}"`);
  }
})));
// The color and the words go by the number on the card: from 2 feet amber, from 3 red. The open ocean is at 12 feet all the while. Behind a reef
// the color is amber as well with 3 feet or more outside it: the same number without what the reef takes.
const { default: SPOTS, surfFor } = await import(path.join(root, 'netlify/functions/data/beach_surf.mjs')), seen = { b: 0, w: 0, '': 0, reef: 0 }; let harbor = 0;
await pool([[1.4, 0], [2.4, 90], [3.3, 200], [8, 315, -180 * MIN]].flatMap(([live, dir, liveAge = 0]) => Object.keys(beaches).map((isl) => async () => {
  const r = await cards(isl, cases[0].now, none, 12, met0, { live, dir, liveAge });
  for (const [w, set] of Object.entries(r)) for (const id in set) {
    const x = set[id], n = parseFloat((/^([\d.]+)ft/.exec(x.all) || [])[1]), sea = { wave_height: live, wave_direction: dir }, spot = SPOTS[isl][id], out = spot && spot.rf ? +surfFor({ s: { current: sea }, sm: { [spot.r]: sea } }, { ...spot, rf: 0 }).toFixed(1) : 0;
    if (id === HARBOR) { harbor++; noSurf(x, `${w}: "${x.chip}", "${x.note}"`); ok(/n\/a\s*Surf/i.test(x.all) && /No surf is given for a harbor\./.test(x.note), `the harbor does not say why: ${w}, "${x.all}", "${x.note}"`); continue; }
    if (id !== 'over' && !spot) { ok(noApp.has(`${isl}/${id}`), `no record of ${isl}/${id}`); continue; }
    const want = n >= 3 ? 'b' : n >= 2 || out >= 3 ? 'w' : '', at = `${live} ft from ${dir}, ${w} ${isl}/${id}, ${out} ft outside the reef: surf box "${x.chip}", "${x.all}", "${x.note}"`;
    ok(x.chip === want, `the color does not go by the number: ${at}`); ok(/surf is high today/i.test(x.note) === (want === 'b'), `the words do not go by the number: ${at}`);
    ok(!out || n <= out, `the reef adds to the sea: ${at}`); ok(out < 3 || !/modeled estimate/i.test(x.note), `reads as a plain estimate: ${at}`);
    ok(n >= 0, `no number: ${at}`); seen[want]++; seen.reef += n < 2 && out >= 3;
  }
})));
ok(harbor === 8 && Object.values(seen).every((n) => n > 60), `the numbers give ${JSON.stringify(seen)} cards, too few of one color`);
console.log(`the number       ${seen['']} cards calm, ${seen.w} amber (${seen.reef} for the sea outside the reef), ${seen.b} high: the color and the words go by it, with 12 ft on the open ocean`);
console.log('one part missing ' + Object.keys(parts).join('; ') + ': no calm reading unless everything is fresh, no high surf warning lost');
// Made up closures on the first and last beach of each island, under calm water, high surf and a failed lookup.
// Every warning the open card gives is still there, and the closure is in front of it.
const made = Object.fromEntries(Object.keys(beaches).map((isl) => [isl, Object.fromEntries([beaches[isl][0], beaches[isl][beaches[isl].length - 1]].map((b) => [b.id, 'County of Test, January 2']))]));
const shutRuns = { 'calm': [none, 0.3, { live: 0.3 }, null], 'open ocean 4 ft': [none, 4, {}, /surf is high today/i], 'no answer on alerts': [null, 0.3, { live: 0.3 }, /could not check for a surf advisory/i], 'all down': [none, null, {}, /check live conditions/i] };
await pool(Object.entries(shutRuns).flatMap(([k, [nws, sea, o, must]]) => Object.keys(beaches).map((isl) => async () => {
  const r = await cards(isl, cases[0].now, nws, sea, sea === null ? null : met0, { ...o, shut: made });
  for (const { id } of beaches[isl]) {
    closure(r, isl, id, `made up closure, ${k},`, made);
    if (must && lead(isl, id, made)) for (const x of [r.badge[id], r.multi[id]]) ok(must.test(x.note), `made up closure, ${k}, ${isl}/${id}: a warning was lost behind the closure: "${x.note}"`);
  }
})));
console.log('closed parks     ' + (Object.entries(SHUT || {}).flatMap(([isl, m]) => Object.keys(m).map((id) => `${isl}/${id}`)).join(', ') || 'none today') + '; made up closures under ' + Object.keys(shutRuns).join(', ') + ': the closure comes first, no warning lost');
await br.close();
ok(!direct.length, `a card asked someone other than our server: ${direct[0]}`);
if (noApp.size) console.log('no app record to compare, both cards agree with each other: ' + [...noApp].join(', '));
if (fails.length) { console.log([...new Set(fails)].slice(0, 40).join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks`);
