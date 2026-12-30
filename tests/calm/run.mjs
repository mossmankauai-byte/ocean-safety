/* The "where the water is calmest right now" answer on the four island pages and the four snorkel pages.
 *
 *   node tests/calm/run.mjs        About ten seconds. Run it after a change to scripts/calm_now*.js, nws_surf.inc.js
 *                                  or surf_forecast.py, and after the page builders.
 *
 * Alerts, forecast and beaches are the real ones of December 26, 2026: a High Surf Warning on north facing shores,
 * an Advisory on west facing ones, and 2 to 4 feet forecast in the south.
 *
 * 1. The alert comes first. A beach under one, now or within 24 hours, is never picked and is listed apart.
 * 2. Beaches are listed lowest forecast first. The picked ones are swimming beaches with a tower that is staffed that day.
 * 3. Alerts not read, an old check, no forecast, a forecast that ran out: the page says so and picks nothing.
 * 4. No text ever says safe, says there is no alert, or calls a beach calm.
 * 5. In a browser the answer follows the alerts, and fits a phone.
 * 6. Every built page holds the words its own record gives.
 * 7. "The lowest surf on" an island is never said when another shore on the page is forecast lower. The answer then
 *    speaks of the beaches, and the lower shore says why it was passed over.
 * 8. The alert that follows the one in force is named with its own end, on the real alerts of December 27, 2026: an Advisory
 *    until midnight, a Warning right after it. No time reads "12:00 AM", which is taken for either night.
 * 9. A beach whose park is closed is never picked and never in the open list, whatever the surf. Its row says who closed
 *    it and when, in place of lifeguard hours.
 * 10. A part of the forecast that could not be read takes its beaches out of the answer, which says so, and nothing more.
 *    On December 27, 2026 the page of Hawaiʻi Island had none for its Kona side and stopped at the first beach without one.
 * 11. Under a tsunami alert, a hurricane warning or a tropical storm warning the answer is that and what to do. No beach is
 *    named, no lowest surf is given and every beach stands in the list under it. A storm watch comes first and the answer follows.
 *    An island the alert does not cover does not hear of it. The seven made up days are those of tests/nws/big.json.
 * 12. On the six made up days of tests/nws/flood.json a Flash Flood Warning on the island comes before the surf, and a beach in or
 *    close to the area of a flood warning or advisory is no pick and stands in a group of its own. A flood watch changes nothing
 *    here, and neither does a flood on another island. The daily job knows of no flood alert, so none can stay on the page.
 * 13. A beach that a State water advisory closes is no pick, stands in a group of its own and is named with its advisory at the top and
 *    in its row, by the app's rule: brown water over a whole island closes the beaches where a stream reaches the sea. A river over its
 *    mark takes those out too, as long as it was read within three hours. An answer that did not come leaves the advisories the page
 *    was written with, and with neither the page says that they could not be read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const { nwsRead, nwsFind, nwsFloods, nwsFlood, calmNow, NWS_WORDS, NWS_FLOOD, DOH_WORDS } = new Function(`${['nws_surf', 'nws_flood', 'state_water', 'calm_now'].map((f) => read(`scripts/${f}.inc.js`)).join('')}; return { nwsRead, nwsFind, nwsFloods, nwsFlood, calmNow, NWS_WORDS, NWS_FLOOD, DOH_WORDS };`)();
const records = JSON.parse(read('tests/calm/records.json')), feed = JSON.parse(read('tests/calm/alerts-dec26.json')), alerts = nwsRead(feed);
const streams = new Set(JSON.parse(read('netlify/functions/data/beaches.json')).beaches.filter((b) => b.stream_mouth).map((b) => b.page.replace('https://oceansafety.app', '')));
for (const D of Object.values(records)) for (const b of D.b) if (streams.has(b.h)) b.sm = true;          // as hub_data in scripts/prerender_conditions.py writes it
const T = (s) => Date.parse(`2026-12-${s}:00-10:00`), H = 36e5, NOW = T('26T08:00');
const copy = (x) => JSON.parse(JSON.stringify(x)), K = Object.keys(records);
const text = (h) => h.replace(/<\/?(?:p|div|tr|h2|table)[^>]*>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/ ([,.;:])/g, '$1').trim();

const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); };
const towers = { none: 0, left: 0 };
const said = [];                                   // everything any case wrote, for the wording rules at the end
const water = (D, now, adv = [], rivers = {}) => ({ at: new Date(now - 6e5).toISOString(), island: D.k, adv, rivers });
function write(k, D, al = alerts, fresh = true, now = NOW, fl, wa = water(D, now)) {
  const r = calmNow(D, al, fresh, now, fl, wa); r.html = r.top + r.list; said.push([k, r.html]);
  // "No swimming beach there has a lifeguard tower" is about the shore with the lowest surf, whatever keeps a beach off the list today.
  const shore = /is forecast on (\w+) facing shores( on the [^,]+ side)?, /.exec(r.top), its = shore && D.b.filter((b) => b.o === shore[1] && (b.a ? ' ' + b.a : '') === (shore[2] || '') && b.c === 'swim' && b.g);
  if (r.top.includes('No swimming beach there has a lifeguard tower')) { towers.none++; ok(!its.length, `${k}: there is a tower on that shore, at ${its.map((b) => b.n)}: ${text(r.top).slice(0, 700)}`); }
  const left = /swimming beach(?:es)? there with a lifeguard tower (?:is|are) ([^.]*)\. The lowest forecast at another one with a tower is/.exec(r.top);
  if (left) { towers.left++; ok(its.length && /^(under an alert|under a State water advisory|beside a river running high|closed today|known for big surf in winter|among those without a forecast)( or (under a State water advisory|beside a river running high|closed today|known for big surf in winter|among those without a forecast))*$/.test(left[1]), `${k}: why the towers there are left out: ${text(r.top).slice(0, 700)}`); }
  const groups = r.html.split('<tr class="cn-g">'), rows = (s) => [...s.matchAll(/<tr><td><a href="([^"]+)">/g)].map((m) => m[1]);
  const g = (name) => rows(groups.find((x) => x.includes(name)) || '');
  return { ...r, text: text(r.html), topText: text(r.top), named: [...r.top.matchAll(/<a href="(\/[^"]+)">/g)].map((m) => m[1]), open: rows(groups[0]), under: g('Under a surf alert'), never: g('Not swimming beaches'), foul: g('Under a State water advisory'), runs: g('A river beside it is running high'), shut: g('Park closed until further notice'), wet: g('Under a flood alert or close to one') };
}
const beach = (D, h) => D.b.find((b) => b.h === h);
const covered = (D, b, now = NOW) => { const n = { zone: b.z, facing: b.f, isl: D.k }; return !!(nwsFind(alerts, n, now) || nwsFind(alerts, n, now, now + 24 * H)); };

// ── the real day ──
for (const k of K) {
  const D = records[k], r = write(k, D);
  ok(r.html.startsWith('<div class="cn-alert"><b>High Surf'), `${k}: the alert is not first`);
  ok(JSON.stringify([...r.under].sort()) === JSON.stringify(D.b.filter((b) => covered(D, b)).map((b) => b.h).sort()), `${k}: the beaches under an alert are not the ones the app covers`);
  ok(new RegExp(`Stay out of the water at every beach (it covers|they cover) \\(${r.under.length} on this list\\)`).test(r.topText), `${k}: wrong count in the alert, ${r.topText.slice(0, 260)}`);
  ok(r.open.length + r.under.length + r.never.length === D.b.length && new Set([...r.open, ...r.under, ...r.never]).size === D.b.length, `${k}: a beach is missing or listed twice`);
  ok(r.named.length && r.named.every((h) => r.open.includes(h) && beach(D, h).c === 'swim' && beach(D, h).g && !beach(D, h).w), `${k}: picked ${r.named}`);
  const highs = r.open.map((h) => beach(D, h).r[0][1]);
  ok(highs.every((v, i) => !i || v >= highs[i - 1]), `${k}: not lowest first, ${highs}`);
}
const kauai = write('kauai', records.today);
ok(kauai.topText.includes('Saturday, December 26, morning: the lowest surf on Kauaʻi is forecast on south facing shores, 2 to 4 feet.'), `kauai says "${kauai.topText.slice(0, 500)}"`);
ok(kauai.topText.includes('Swimming beaches there with a lifeguard tower: Poʻipū Beach Park, 8 AM to 6 PM.'), 'kauai: Poʻipū is not picked');
ok(kauai.alert === 'High Surf Warning for north facing shores until 12:00 PM HST Sunday, December 27, then a High Surf Advisory until 11:59 PM HST Sunday, December 27. High Surf Advisory for west facing shores until 12:00 PM HST Sunday, December 27', `kauai alert "${kauai.alert}"`);
ok(kauai.topText.includes('Other shores: east facing, 5 to 7 feet; west facing, 12 to 16 feet; north facing, 20 to 30 feet.'), 'kauai: the other shores');
ok(!/<table|<h2/.test(kauai.top) && /^<h2>Every Kauaʻi beach, lowest surf first<\/h2>/.test(kauai.list), 'the answer and the list are not apart');
const maui = write('maui', records['maui/today']);
ok(/No swimming beach there has a lifeguard tower\. The lowest forecast at one that does is 5 to 7 feet, on west facing shores: Kamaʻole/.test(maui.topText), `maui says "${maui.topText.slice(0, 700)}"`);

// ── what each part of the day is called, and a forecast that builds ──
for (const [t, w] of [['26T03:00', 'Early Saturday, December 26: '], ['26T08:00', 'Saturday, December 26, morning: '], ['26T13:00', 'Saturday, December 26, afternoon: '], ['26T19:30', 'Saturday, December 26, evening: ']])
  ok(write('time', records.today, alerts, true, T(t)).text.includes(w + 'the lowest surf'), `${t} is not called "${w}"`);
{
  const D = copy(records.today); D.b.forEach((b) => { if (b.o === 'south') b.r[1] = [6, 8]; }); D.srf.s.forEach((s) => { if (s.o === 'south') s.r[1] = [6, 8]; });
  ok(write('builds', D).topText.includes('It builds there to 6 to 8 feet after that.'), 'a forecast that builds is not said');
  const E = copy(records.today); E.b.forEach((b) => { b.r = b.r.map(() => [5, 7]); }); E.srf.s.forEach((s) => { s.r = s.r.map(() => [5, 7]); });
  ok(write('big', E).topText.includes('That is not small surf'), 'a low that is not small reads as small');
}

// ── a shore that is forecast lower and has no beach to send anyone to ──
{
  const lowShore = (change) => { const D = copy(records.today); D.srf.s.forEach((s) => { if (s.o === 'east') s.r = s.r.map(() => [0, 1]); }); D.b.forEach((b) => { if (b.o === 'east') b.r = b.r.map(() => [0, 1]); }); change(D); return write('lower shore', D).topText; };
  const none = lowShore((D) => { D.b = D.b.filter((b) => b.o !== 'east'); });
  ok(none.includes('the lowest surf at Kauaʻi swimming beaches is forecast on south facing shores, 2 to 4 feet.') && none.includes('Other shores: east facing, 0 to 1 feet, where this guide has no beach;'), `no beach on the lowest shore: "${none.slice(0, 700)}"`);
  const rough = lowShore((D) => { D.b.forEach((b) => { if (b.o === 'east') b.c = 'noswim'; }); });
  ok(rough.includes('at Kauaʻi swimming beaches is forecast on south') && rough.includes('east facing, 0 to 1 feet, where the beaches are not for swimming or carry a hazard warning;'), `no swimming beach on the lowest shore: "${rough.slice(0, 700)}"`);
  ok(lowShore(() => {}).includes('the lowest surf on Kauaʻi is forecast on east facing shores, 0 to 1 feet.'), 'a lowest shore with a beach is not named for the island');
  const D = records['big-island/today'], big = write('big-island', D), snorkel = write('big-island snorkel', { ...copy(D), q: 'snorkel' });
  ok(big.topText.includes('the lowest surf at Hawaiʻi Island swimming beaches is forecast on west facing shores on the Kona and Kohala side') && /south facing on the Kona and Kohala side, \d+ to \d+ feet, where this guide has no beach;/.test(big.topText), `Hawaiʻi Island: "${big.topText.slice(0, 700)}"`);
  ok(/south facing on the Kona and Kohala side, \d+ to \d+ feet, where this guide has no snorkel beach;/.test(snorkel.topText), `Hawaiʻi Island snorkel: "${snorkel.topText.slice(0, 700)}"`);
}

// ── no alerts ──
for (const k of K) {
  const D = records[k], r = write(`${k} quiet`, D, []);
  ok(!r.html.includes('cn-alert') && !r.under.length && r.alert === '', `${k}: an alert with none in effect`);
  ok(r.named.every((h) => !beach(D, h).w && beach(D, h).c === 'swim'), `${k}: a north shore winter beach is picked, ${r.named}`);
}

// ── alerts not read, forecast missing or out of date ──
for (const k of K) {
  const D = records[k], none = { ...copy(D), srf: undefined };
  for (const [name, r] of [['not read', write(k, D, alerts, false)], ['never read', write(k, D, [], false)]]) {
    ok(/Surf alerts could not be read at 8:00 AM HST Saturday, December 26\. Look at National Weather Service Honolulu before you go in\./.test(r.topText), `${k} ${name}: does not say so`);
    ok(!r.named.length, `${k} ${name}: still picks ${r.named}`);
  }
  ok(write(k, D, alerts, false).html.startsWith('<div class="cn-alert"><b>High Surf'), `${k}: a known alert is dropped when the next check fails`);
  for (const [name, r] of [['no forecast', write(k, none)], ['forecast ran out', write(k, D, [], true, T('28T01:00'))]])
    ok(r.topText.includes('surf forecast for ' + D.n + ' could not be read') && !/is forecast on/.test(r.text) && /Surf forecast\s/.test(r.text), `${k} ${name}: "${r.topText.slice(0, 200)}"`);
}
{
  const D = copy(records.today); D.b.forEach((b) => { b.v = b.d = b.m = null; }); delete D.at;
  const r = write('no reading', D); ok(/2 to 4 ft n\/a n\/a/.test(r.text) && r.text.includes('at a time the feed did not give'), 'a missing reading is not named as missing');
}

// ── every shore under an alert, one that starts later, a closed gate, a snorkel page ──
{
  const all = [{ ev: 'High Surf Warning', warn: true, zones: [], from: NOW - H, to: NOW + 9 * H, end: true, tx: '' }], r = write('all', records.today, all);
  ok(r.topText.includes('every Kauaʻi beach in this guide is under a surf alert.') && !r.open.length && !r.named.length, `all under an alert: "${r.topText.slice(0, 300)}"`);
  const later = (h) => [{ ...all[0], from: NOW + h * H, to: NOW + 40 * H }];
  // Midnight in Hawaii ends one day and starts the next. Two of one kind in a row read as one alert.
  ok(write('starts at midnight', records.today, later(16)).alert === 'High Surf Warning from 12:01 AM HST Sunday, December 27', 'a start at midnight is not said as 12:01 AM');
  ok(write('ends at midnight', records.today, [{ ...all[0], to: NOW + 16 * H }]).alert === 'High Surf Warning until 11:59 PM HST Saturday, December 26', 'an end at midnight is not said as 11:59 PM');
  ok(write('one after the other', records.today, [{ ...all[0], to: NOW + 16 * H }, { ...all[0], from: NOW + 16 * H, to: NOW + 40 * H }]).alert === 'High Surf Warning until 11:59 PM HST Sunday, December 27', 'two of one kind in a row do not read as one');
  ok(!write('starts later', records.today, later(20)).open.length, 'an alert that starts within 24 hours leaves a beach in the list');
  ok(write('starts later', records.today, later(20)).alert === 'High Surf Warning from 4:00 AM HST Sunday, December 27', 'when it starts is not said');
  ok(!write('far off', records.today, later(30)).under.length, 'an alert more than 24 hours off already hides the beaches');
  // Hanauma Bay is closed Mondays and Tuesdays. Count it as a swimming beach here, so that only the day decides.
  const gate = (d) => {
    const O = copy(records['oahu/today']); O.b = O.b.filter((b) => b.i === 'hanauma_bay').map((b) => ({ ...b, c: 'swim' })); O.srf.p = O.srf.p.map((p) => p.map((x) => x + (d - 26) * 24 * H));
    return write('gate', O, [], true, T(`${d}T09:00`)).named.length;
  };
  ok(gate(28) === 0 && gate(29) === 0 && gate(30) === 1, `Hanauma Bay picked on Monday ${gate(28)}, Tuesday ${gate(29)}, Wednesday ${gate(30)}`);
  const S = { ...copy(records['maui/today']), q: 'snorkel' }; S.b = S.b.filter((b, i) => i % 3 === 0); const s = write('snorkel', S);
  ok(s.topText.includes('the lowest surf at Maui snorkel beaches is forecast on') && s.text.includes('Every Maui snorkel beach, lowest surf first') && /at every snorkel beach (it covers|they cover) \(\d+ on this list\)/.test(s.topText), `snorkel: "${s.topText.slice(0, 400)}"`);
  const Q = copy(records.today); Q.b[0].n = '<img src=x onerror=1>"'; ok(!/<img/.test(write('escape', Q).html), 'a name is written as markup');
}

// ── an alert that another one follows, as the Weather Service had it on December 27 ──
{
  const day = JSON.parse(read('tests/nws/cases.json')).find((c) => c.name === 'follows'), al = nwsRead(day), t = Date.parse(day.now);
  const north = 'High Surf Advisory for north facing shores until 11:59 PM HST Sunday, December 27, then a High Surf Warning until 11:59 PM HST Monday, December 28', west = 'High Surf Advisory for west facing shores from 12:01 AM HST Monday, December 28';
  for (const [k, want] of [['today', `${north}. ${west}`], ['maui/today', north], ['oahu/today', `${north}. ${west}`], ['big-island/today', 'High Surf Advisory for north facing shores until 11:59 PM HST Monday, December 28']]) {
    const r = write(`${k} follows`, records[k], al, true, t);
    ok(r.alert === want, `${k}: the alert that follows reads "${r.alert}"`);
    ok(!r.named.some((h) => r.under.includes(h)), `${k}: a beach under an alert that follows is picked`);
  }
}

// ── a park that is closed (Salt Pond, by the County of Kauaʻi on December 18, 2026, after the hurricane) ──
{
  const say = 'County of Kauaʻi, December 18', close = (...ids) => { const D = copy(records.today); D.b.forEach((b) => { if (ids.includes(b.i)) { b.shut = say; delete b.g; } }); return D; };
  const at = (r, n) => (r.list.split('<tr>').find((x) => x.includes(`>${n}</a>`)) || '');
  const quiet = write('closed, no alert', close('salt_pond'), []);
  ok(quiet.shut.join() === '/today/salt_pond' && !quiet.open.includes('/today/salt_pond') && !quiet.named.includes('/today/salt_pond'), `a closed park is still offered: ${quiet.named} / ${quiet.shut}`);
  ok(quiet.open.length + quiet.under.length + quiet.never.length + quiet.shut.length === records.today.b.length, 'closed: a beach is missing or listed twice');
  ok(at(quiet, 'Salt Pond Beach').includes(`park closed (${say})`) && !/lifeguard/.test(at(quiet, 'Salt Pond Beach')), `closed: its row says "${text(at(quiet, 'Salt Pond Beach'))}"`);
  const alert = write('closed, under an alert', close('salt_pond'));      // the alert stays the first thing said about it
  ok(alert.under.includes('/today/salt_pond') && !alert.shut.length && at(alert, 'Salt Pond Beach').includes(`park closed (${say})`), 'closed and under an alert: not under the alert, or the row does not say closed');
  const south = records.today.b.filter((b) => b.o === 'south' && b.c !== 'noswim').map((b) => b.i), none = write('closed shore', close(...south), []);
  ok(!none.named.some((h) => south.includes(h.split('/').pop())) && /at Kauaʻi swimming beaches is forecast on /.test(none.topText) && /south facing, 2 to 4 feet, where [^;.]*Poʻipū Beach Park[^;.]* are closed[;.]/.test(none.topText), `the lowest shore is closed: "${none.topText.slice(0, 700)}"`);
  const every = write('all closed', close(...records.today.b.map((b) => b.i)), []);
  ok(!every.open.length && !every.named.length && every.topText.includes('every Kauaʻi beach in this guide is closed or is not a swimming beach.'), `every park closed: "${every.topText.slice(0, 300)}"`);
}

// ── a tsunami or a storm alert, for a whole island ──
const big = JSON.parse(read('tests/nws/big.json')), told = {};
for (const c of big) {
  const t = Date.parse(c.now), al = new Function('nwsRead', 'c', 'T', 'const D = Date.now; Date.now = () => T; try { return nwsRead(c); } finally { Date.now = D; }')(nwsRead, c, t);
  for (const k of K) for (const q of ['', 'snorkel']) for (const fresh of [true, false]) {
    const D = { ...copy(records[k]), ...(q ? { q } : {}) }, r = write(`${k} ${q} big`, D, al, fresh, t), ev = c.big[D.k], w = NWS_WORDS[ev], watch = /^(Hurricane|Tropical Storm) Watch$/.test(ev), at = `${c.name}, ${k} ${q}${fresh ? '' : ' (not read just now)'}: "${r.topText.slice(0, 420)}"`;
    ok(r.ev === ev, `${at}: it says "${r.ev}"`);
    if (!ev) { ok(!/Tsunami|Hurricane|Tropical Storm/.test(r.text) && r.box === '', `names an alert that is not for this island: ${at}`); continue; }
    told[ev] = (told[ev] || 0) + 1;
    ok(r.topText.startsWith(`${ev} in effect for ${D.n}`) && r.topText.includes(`${w.call}.`) && r.topText.includes(w.why) && r.topText.includes(w.act), `the alert, the call or what to do is not first: ${at}`);
    ok(r.html.includes('tsunami.coast.noaa.gov') === /^Tsunami/.test(ev), `the map of the evacuation zones: ${at}`);
    // One call for one island. The Hurricane Watch beside a Tropical Storm Warning is named without its own, weaker one.
    ok(new Set(Object.values(NWS_WORDS).map((x) => x.call).filter((x) => r.topText.includes(`${x}.`))).size === 1, `two calls: ${at}`);
    if (ev === 'Tropical Storm Warning') ok(r.topText.includes(`A Hurricane Watch is in effect as well. ${NWS_WORDS['Hurricane Watch'].why}`), `the Hurricane Watch beside it: ${at}`);
    ok((r.topText.includes('could not be read at')) === !fresh, `whether it was read: ${at}`);
    const group = r.list.split('<tr class="cn-g">').find((x) => x.includes(`Under the ${ev}: ${w.call[0].toLowerCase()}${w.call.slice(1)}`)) || '', n = (group.match(/<tr><td>/g) || []).length;
    if (watch) ok(!n && /the lowest surf |under a surf alert or/.test(r.topText), `a storm watch takes the answer away: ${at}`);
    else ok(n === D.b.length && !r.open.length && !r.named.length && !/lowest surf|High Surf|under a surf alert|\d+ to \d+ (?:feet|ft)/.test(r.text) && /^<h2>Every [^,<]* beach<\/h2>/.test(r.list), `under it only ${n} of ${D.b.length} beaches, or it still speaks of surf or picks ${r.named}: ${at}`);
  }
}
for (const e of Object.keys(NWS_WORDS)) ok(told[e] >= 4, `${e}: read ${told[e] || 0} times only`);

// ── flood alerts ── the made up days moved to the morning of December 26, whose surf forecast the records hold
const dry = { 'Flash Flood Warning': 0, 'Flood Warning': 0, 'Flood Advisory': 0, 'to come': 0, 'a watch or nothing': 0, 'high surf too': 0, 'a tropical storm too': 0, 'no beach left': 0, 'far from every beach': 0 };
const at = (now, fn) => { const D = Date.now; Date.now = () => now; try { return fn(); } finally { Date.now = D; } };
const moved = (c, by = NOW - Date.parse(c.now)) => c.features.map((f) => { const g = copy(f); for (const k of ['sent', 'effective', 'onset', 'ends', 'expires']) if (g.properties[k]) g.properties[k] = new Date(Date.parse(g.properties[k]) + by).toISOString(); return g; });
const wetDays = JSON.parse(read('tests/nws/flood.json')).map((c) => ({ ...c, features: moved(c) }));
wetDays.push({ name: 'an advisory over Wailua that starts in three hours', features: wetDays[0].features.filter((f) => f.properties.event === 'Flood Advisory').map((f) => { const g = copy(f); g.properties.onset = g.properties.effective = new Date(NOW + 3 * H).toISOString(); g.properties.ends = new Date(NOW + 6 * H).toISOString(); return g; }) });
{ const g = copy(wetDays[0].features.find((f) => f.properties.event === 'Flash Flood Warning')); g.geometry.coordinates = [[[-159.52, 22.05], [-159.48, 22.05], [-159.48, 22.09], [-159.52, 22.09], [-159.52, 22.05]]]; wetDays.push({ name: 'a warning in the mountains of Kauaʻi', features: [g] }); }
for (const c of wetDays) for (const k of K) for (const q of ['', 'snorkel']) {
  const [al, fl] = at(NOW, () => [nwsRead({ features: c.features }), nwsFloods({ features: c.features })]), D = { ...copy(records[k]), ...(q ? { q } : {}) }, r = write(`${k} ${q} flood`, D, al, true, NOW, fl), plain = write(`${k} ${q} no flood`, D, al), x = `${c.name}, ${k} ${q}: "${r.topText.slice(0, 700)}"`;
  const on = fl.filter((a) => NWS_FLOOD[a.ev].rank > 0), best = (p) => nwsFlood(on, p, NOW) || nwsFlood(on, p, NOW, NOW + 24 * H), storm = (c.big || {})[D.k], big = storm && !/Watch$/.test(storm);
  const hit = D.b.map((b) => [b, best({ isl: D.k, lat: b.la, lon: b.lo, km: 3 })]).filter(([, a]) => a), flash = nwsFlood(on.filter((a) => a.ev === 'Flash Flood Warning'), { isl: D.k }, NOW), names = new Set([...hit.map(([, a]) => a), flash].filter(Boolean).map((a) => a.ev));
  if (!names.size) { ok(r.html === plain.html, `a watch, a flood somewhere else or none at all changes the page: ${x}`); dry['a watch or nothing']++; continue; }
  if (flash && !hit.length) dry['far from every beach']++; if (storm) dry['a tropical storm too']++; if (r.under.length && !big) dry['high surf too']++;
  const heads = [...r.top.matchAll(/<div class="cn-alert( cn-wait)?"><b>([^<]*)<\/b>([^<]*)/g)].map((m) => ({ amber: !!m[1], b: m[2], rest: m[3] })), first = (re) => heads.findIndex((h) => re.test(h.b));
  for (const ev of names) {
    const w = NWS_FLOOD[ev], h = heads.find((y) => y.b.startsWith(`${ev} for `)), l = hit.filter(([b, a]) => a.ev === ev && r.wet.includes(b.h)), a = hit.map((y) => y[1]).concat(flash || []).find((y) => y.ev === ev), late = a.from > NOW; dry[late ? 'to come' : ev]++;
    ok(h && h.b.endsWith(`. ${w.call}.`) && h.rest.includes(w.why) && h.rest.includes(w.act) && h.amber === (w.rank < 2), `${ev} is not named, or not with what to do: ${x}`); if (!h) continue;
    ok(h.b.startsWith(`${ev} for ${a.area.length ? 'part of ' : ''}${D.n}${late ? ' from ' : a.end ? ' until ' : '. '}`), `its area or its time: ${x}`);
    ok(h.rest.includes(`${l.length > 1 ? `The ${l.length} ${q ? q + ' ' : ''}beaches` : `The ${q ? q + ' ' : ''}beach`} in that area or close to it`) === !!(l.length && a.area.length), `${l.length} beaches under the ${ev}: ${x}`);
  }
  ok(heads.filter((h) => /Flood/.test(h.b)).length === names.size, `a flood alert is named twice: ${x}`);
  const surf = first(/^High Surf/), red = first(/^Fl(ash Flood|ood) Warning/), amber = first(/^Flood Advisory/), ts = first(/^Tropical/);
  ok((red < 0 || surf < 0 || red < surf) && (amber < 0 || surf < 0 || surf < amber) && (ts < 0 || ts === 0), `the order of the alerts: ${x}`);
  const want = big ? [] : hit.filter(([b]) => b.c !== 'noswim' && !b.shut && !r.under.includes(b.h)).map(([b]) => b.h);
  ok([...r.wet].sort().join() === want.sort().join(), `under a flood alert stand ${r.wet}, the rule says ${want}: ${x}`);
  ok(!r.named.some((h) => hit.some(([b]) => b.h === h)), `picks a beach under a flood alert: ${x}`);
  ok(new Set([...r.open, ...r.under, ...r.wet, ...r.never, ...r.shut]).size === D.b.length || big, `a beach is missing or listed twice: ${x}`);
  if (!r.open.length && !big) { dry['no beach left']++; ok(r.topText.includes(`every ${D.n} ${q ? q + ' ' : ''}beach in this guide is under a flood alert${r.never.length ? ' or is not a swimming beach' : ''}.`), `no beach left to name: ${x}`); }
}
for (const [k, n] of Object.entries(dry)) ok(n > 1, `flood days: ${k} read ${n} times only`);
{ // the lowest shore is under a flood alert: the answer goes to the next one and says why
  const D = records.today, p = D.b.find((b) => b.i === 'poipu'), box = [[p.lo - 0.2, p.la - 0.1], [p.lo + 0.2, p.la - 0.1], [p.lo + 0.2, p.la + 0.08], [p.lo - 0.2, p.la + 0.08], [p.lo - 0.2, p.la - 0.1]], fl = [{ ev: 'Flood Advisory', zones: ['HIC007'], area: [box], from: NOW - H, to: NOW + H, end: true }], r = write('flood on the lowest shore', D, [], true, NOW, fl);
  ok(r.wet.includes('/today/poipu') && !/is forecast on south/.test(r.topText) && /south facing, 2 to 4 feet, where the beaches are under a flood alert or close to one[;.]/.test(r.topText), `the lowest shore under a flood alert: "${r.topText.slice(0, 900)}"`);
}

// ── the State's water advisories and the rivers ──
{
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, kinds = Object.keys(DOH_WORDS), n = { foul: 0, runs: 0, wide: 0, many: 0, moved: 0, none: 0, big: 0 };
  const day = ['2026-10-09', '2026-12-20', '2025-12-30', null], say = { '2026-10-09': 'Oct 9', '2026-12-20': 'Dec 20', '2025-12-30': 'Dec 30, 2025' };
  for (const k of K) for (const q of ['', 'snorkel']) for (const al of [alerts, []]) for (let i = 0; i < 24; i++) {
    const D = { ...copy(records[k]), ...(q ? { q } : {}) }, ids = D.b.map((b) => b.i), adv = [], rivers = {}, at = `${k} ${q} ${al.length} alerts, water day ${i}`;
    for (let x = 0; x < 1 + i % 4; x++) { const wide = rnd() < .2, type = kinds[Math.floor(rnd() * 3)]; adv.push({ type, wide, place: wide ? '' : 'A Place', posted: day[Math.floor(rnd() * 4)], beaches: wide ? [] : ids.filter(() => rnd() < (i % 5 ? .15 : .6)) }); }
    for (const id of ids) if (rnd() < .3) rivers[id] = { name: 'A Stream', high: rnd() < .5 };
    const r = write(at, D, al, true, NOW, undefined, water(D, NOW, adv, rivers)), plain = write(at, D, al);
    const stop = (b) => adv.some((a) => a.beaches.includes(b.i) || (a.wide && (a.type !== 'brown' || b.sm))), high = (b) => !!(b.sm && rivers[b.i] && rivers[b.i].high), free = (b) => plain.open.includes(b.h);
    const foul = D.b.filter((b) => free(b) && stop(b)), runs = D.b.filter((b) => free(b) && !stop(b) && high(b)), h = (l) => l.map((b) => b.h).sort().join();
    ok([...r.foul].sort().join() === h(foul) && [...r.runs].sort().join() === h(runs) && [...r.open].sort().join() === h(D.b.filter((b) => free(b) && !stop(b) && !high(b))), `${at}: in the wrong group, ${r.foul} / ${r.runs}`);
    ok(['under', 'never', 'shut'].every((g) => r[g].join() === plain[g].join()), `${at}: moves a beach out of another group`);
    const answer = r.top.slice(r.top.indexOf('<p class="cn-a">')), picks = [...answer.matchAll(/<a href="(\/[^"]+)">/g)].map((m) => m[1]).filter((x) => x.includes('/today/'));
    ok(!picks.some((x) => [...foul, ...runs].some((b) => b.h === x)), `${at}: picks ${picks}`);
    n.foul += foul.length; n.runs += runs.length; if (picks.join() !== [...plain.top.slice(plain.top.indexOf('<p class="cn-a">')).matchAll(/<a href="(\/[^"]+)">/g)].map((m) => m[1]).filter((x) => x.includes('/today/')).join()) n.moved++; if (!r.open.length) n.none++;
    const box = (/<div class="cn-alert cn-wait">(?:(?!<\/div>).)*Department of Health<\/a>(?:(?!<\/div>).)*<\/div>/.exec(r.top) || [''])[0], words = text(box);
    ok(!!box === adv.some((a) => a.wide || a.beaches.length), `${at}: the box "${words.slice(0, 200)}"`);
    if (box) ok(words.includes('read at 7:50 AM HST Saturday, December 26.') && box.includes(`href="/hawaii/brown-water-advisory-${D.k === 'hawaii' ? 'big-island' : D.k}"`), `${at}: when it was read, or the link: "${words.slice(-260)}"`);
    for (const t of kinds) {
      const here = D.b.filter((b) => adv.some((a) => a.type === t && a.beaches.includes(b.i))), wide = adv.filter((a) => a.type === t && a.wide);
      const b = new RegExp(`<b>${DOH_WORDS[t][0]} at (.*?)\\.</b> ([^.]*)\\.`).exec(box), m = b && [0, text(b[1]), b[2]], shown = b ? b[1].split('<a ').length - 1 : 0;
      ok(!!m === !!here.length && (!m || (here.length > 6 ? (n.many++, m[1].endsWith(` and ${here.length - 5} more beaches`)) : shown === here.length && here.every((b) => m[1].includes(text(b.n))))), `${at}: ${t} at "${m && m[1]}", should be ${here.map((b) => b.n)}`);
      if (m) ok(!/here today/.test(m[2]) && /^Stay out of the water/.test(m[2]), `${at}: what to do under ${t}: "${m[2]}"`);
      ok(words.includes(`${DOH_WORDS[t][0]} for the whole island${wide[0] && wide[0].posted ? ', posted ' : '.'}`) === !!wide.length, `${at}: ${t} over the island`); n.wide += wide.length;
      for (const b of D.b) {
        const row = r.html.split('<tr><td>').find((x) => x.startsWith(`<a href="${b.h}">`)), a = adv.find((x) => x.type === t && x.beaches.includes(b.i));
        ok(row && text(row).includes(`${DOH_WORDS[t][0]}${a && a.posted ? ' since ' + say[a.posted] : ''}`) === !!a, `${at}: the row of ${b.n} says "${row && text(row).slice(0, 200)}"`);
      }
    }
  }
  ok(Object.entries(n).every(([k, x]) => k === 'big' || x > 5), `water days read: ${JSON.stringify(n)}`);
  // What was read when: the page's own record, a new answer over it, an old river, nothing at all.
  const D = copy(records.today), mine = [{ type: 'brown', wide: false, place: 'Poʻipū', posted: '2026-12-01', beaches: ['poipu'] }], old = { at: '2026-12-25T18:00:00-10:00', island: 'kauai', adv: mine };
  const none = calmNow(D, [], true, NOW), kept = calmNow({ ...D, wa: old }, [], true, NOW), unread = calmNow({ ...D, wa: old }, [], true, NOW, undefined, { at: new Date(NOW).toISOString(), island: 'kauai', adv: null, rivers: null }), anew = calmNow({ ...D, wa: old }, [], true, NOW, undefined, water(D, NOW));
  const sorry = "The State's water advisories could not be read. Look at the Hawaiʻi Department of Health list before you go in.";
  ok(text(none.top).includes(sorry) && !text(none.top).includes('State brown'), `never read: "${text(none.top).slice(0, 500)}"`);
  for (const [w, r] of [['the record', kept], ['the State not read', unread]]) ok(text(r.top).includes('State brown water advisory at Poʻipū Beach Park.') && text(r.top).includes('read at 6:00 PM HST Friday, December 25.') && !text(r.top).includes(sorry), `${w}: "${text(r.top).slice(0, 400)}"`);
  ok(!/State/.test(text(anew.top)), `closed since: "${text(anew.top).slice(0, 300)}"`);
  const high = { hanalei: { name: 'Hanalei River', high: true } }, river = (h) => calmNow(D, [], true, NOW, undefined, { ...water(D, NOW, [], high), at: new Date(NOW - h * H).toISOString() }).list.includes('A river beside it');
  ok(river(2.9) && !river(3.1), 'a river read more than three hours ago still counts, or a new one does not');
  for (const { alerts: feed, day: d } of [{ alerts: big[0].features }]) { const r = calmNow({ ...D, wa: old }, nwsRead({ features: feed }), true, T('27T08:00')); ok(/^Tsunami/.test(r.ev) && !/State brown water advisory at/.test(text(r.top)), `under a tsunami alert a second call: "${text(r.top).slice(0, 300)}"`); }
  const evil = calmNow(D, [], true, NOW, undefined, water(D, NOW, [{ type: 'brown', wide: false, place: '<img src=x onerror=1>', posted: '2026-12-01', beaches: ['poipu'] }])); ok(!/<img/.test(evil.top + evil.list), 'a place is written as markup');
}

// ── a part of the forecast that could not be read ──
let parts = 0;
for (const k of K) for (const z of new Set(records[k].b.map((b) => b.z))) for (const al of [alerts, []]) for (let h = 0; h < 40; h += 5) {
  const D = copy(records[k]), at = `${k} without a forecast for ${z}, hour ${h}, ${al.length} alerts`; D.b.forEach((b) => { if (b.z === z) b.r = null; });
  let r; try { r = write(k, D, al, true, NOW + h * H); } catch (e) { ok(false, `${at}: ${e.message}`); continue; }
  parts++;
  const none = r.open.filter((x) => !beach(D, x).r), said = / of the beaches below could not be read/.exec(r.topText);
  if (!/: the lowest surf /.test(r.topText)) { ok(!said, `${at}: speaks of a part of the forecast without an answer`); continue; }
  ok(r.named.every((x) => beach(D, x).r), `${at}: picks ${r.named.filter((x) => !beach(D, x).r)}, which has no forecast`);
  ok(none.length ? r.topText.includes(`The forecast for ${none.length} of the beaches below could not be read, so this answer leaves ${none.length > 1 ? 'them' : 'it'} out.`) : !said, `${at}: ${none.length} beaches without a forecast, and it says "${r.topText.slice(0, 400)}"`);
}
ok(parts > 200, `only ${parts} days with a part of the forecast missing were read`);

ok(towers.none > 20 && towers.left > 5, `no tower on the lowest shore ${towers.none} times, towers left out there ${towers.left} times: those checks prove little`);

// ── wording ──
for (const [k, h] of said) {
  const t = text(h);
  ok(!/[\u2013\u2014]/.test(h), `${k}: a long dash`);
  ok(!/\bsafe/i.test(t), `${k}: says safe`);
  ok(!/\bno (?:\w+ ){0,3}(?:alerts?|advisor|warning)/i.test(t), `${k}: says there is no alert`);
  ok(!/calm/i.test(t.replace(/even where it looks calm/g, '')), `${k}: calls something calm, "${(/.{40}calm.{20}/i.exec(t.replace(/even where it looks calm/g, '')) || [''])[0]}"`);
  ok(!/undefined|NaN|\bnull\b|Invalid/.test(h), `${k}: a value is missing its words`);
  ok(!/\b12:00 AM\b/.test(t), `${k}: "12:00 AM" reads as either night`);
  const best = /the lowest surf on [^.]*?, (?:(\d+) to )?(\d+) feet\./.exec(t), other = /Other shores: ([^.]*)\./.exec(t);
  if (best && other) for (const m of other[1].matchAll(/(?:(\d+) to )?(\d+) feet/g)) ok(+m[2] > +best[2] || (+m[2] === +best[2] && +(m[1] ?? m[2]) >= +(best[1] ?? best[2])), `${k}: says the island's lowest is ${best[0].slice(-14)} and another shore is ${m[0]}`);
}

// ── the built pages ──
const HUBS = { today: 'kauai', 'maui/today': 'maui', 'oahu/today': 'oahu', 'big-island/today': 'big-island' };
let built = 0;
for (const f of Object.entries(HUBS).flatMap(([hub, k]) => [`${hub}/index.html`, `${k}/beaches/${k}-snorkel-conditions-today.html`])) {
  const h = read(f), rec = /<script type="application\/json" id="calm-data">([\s\S]*?)<\/script>/.exec(h), box = /<section id="calm-now">([\s\S]*?)<\/section><!--\/calm-now-->/.exec(h), list = /<section id="calm-list">([\s\S]*?)<\/section><!--\/calm-list-->/.exec(h);
  ok(box && list && rec, `${f}: no answer on the page`); if (!box || !list || !rec) continue;
  const D = JSON.parse(rec[1]), r = calmNow(D, D.al, D.ok, D.t); built++;
  ok(r.top === box[1] && r.list === list[1], `${f}: the words are not the ones its record gives. Run node scripts/calm_now.mjs --pages`);
  ok(h.indexOf('<section id="calm-now">') > h.indexOf('</h1>') && h.slice(h.indexOf('</h1>'), h.indexOf('<section id="calm-now">')).trim() === '</h1>', `${f}: the answer is not right under the title`);
  const v = /<script src="\/assets\/calm-now\.js\?v=([0-9a-f]{10})" defer><\/script>/.exec(h);
  ok(v, `${f}: no script to keep it live`);
  ok(v && v[1] === createHash('sha256').update(read('assets/calm-now.js')).digest('hex').slice(0, 10), `${f}: loads an older copy of its script. Run node scripts/calm_now.mjs --pages`);
}

// ── in a browser ──
const page0 = (D, al, now) => read('today/index.html')
  .replace(/<section id="calm-now">[\s\S]*?<\/section><!--\/calm-now-->/, () => `<section id="calm-now">${calmNow(D, al, true, now).top}</section><!--/calm-now-->`)
  .replace(/<section id="calm-list">[\s\S]*?<\/section><!--\/calm-list-->/, () => `<section id="calm-list">${calmNow(D, al, true, now).list}</section><!--/calm-list-->`)
  .replace(/<!-- calm-data -->[\s\S]*?<!-- \/calm-data -->/, () => `<!-- calm-data --><script type="application/json" id="calm-data">${JSON.stringify({ ...D, t: now, ok: true, al })}</script><script src="/assets/calm-now.js" defer></script><!-- /calm-data -->`);
const br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), outside = new Set();
async function open({ now = NOW, answer, wave = 1.1, read_ = '2026-12-26T07:45', tick = false, D = records.today, al = alerts, state = () => water(D, now) }) {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } }), page = await ctx.newPage(); page.errs = [];
  if (tick) await page.clock.install({ time: new Date(now) }); else await page.clock.setFixedTime(new Date(now));
  page.on('pageerror', (e) => page.errs.push(e.message));
  await page.route('**/*', (r) => {
    const u = r.request().url(), json = { contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }, n = D.b.length;
    if (u.startsWith('https://os.test/api/wx?k=alerts')) { const a = answer(); return a ? r.fulfill({ ...json, ...a }) : r.abort(); }
    if (u === `https://os.test/api/water?island=${D.k}`) { const a = state(); return a ? r.fulfill({ ...json, body: JSON.stringify(a) }) : r.abort(); }
    if (u === 'https://os.test/today/') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: page0(D, al, now) });
    if (u.startsWith('https://os.test/assets/') && fs.existsSync(path.join(root, new URL(u).pathname))) return r.fulfill({ path: path.join(root, new URL(u).pathname) });
    if (u === `https://os.test/api/wx?k=surf&island=${D.k}`) return wave === null ? r.abort() : r.fulfill({ ...json, body: JSON.stringify({ time: read_, b: Object.fromEntries(D.b.map((b) => [b.i, [wave, wave, wave + 2, 9]])) }) });
    if (u.includes('api.open-meteo.com')) return r.fulfill({ ...json, body: JSON.stringify(Array(n).fill({ current: { wind_speed_10m: 7 } })) });
    if (/weather\.gov|noaa\.gov/.test(u)) outside.add(u);
    return r.abort();
  });
  await page.goto('https://os.test/today/', { waitUntil: 'load' }); await page.waitForTimeout(250);
  return { page, say: () => page.evaluate(() => document.getElementById('calm-now').innerText + '\n' + document.getElementById('calm-list').innerText), close: async () => { ok(!page.errs.length, `page error: ${page.errs[0]}`); await ctx.close(); } };
}
const fresh = (now, features = feed.features, age = 0) => ({ status: 200, body: JSON.stringify({ at: new Date(now - age).toISOString(), features }) });
{
  const p = await open({ answer: () => fresh(NOW) }), s = await p.say();
  ok(/^High Surf Warning for north facing shores/.test(s) && /Poʻipū Beach Park, 8 AM to 6 PM/.test(s) && /1\.1 ft\s+7 mph/.test(s) && /read at 7:45 AM HST Saturday, December 26/.test(s), `live answer: "${s.slice(0, 400)}"`);
  const wide = await p.page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); ok(wide[0] <= wide[1], `wider than a phone: ${wide}`);
  await p.close();
}
for (const [name, answer] of [['server error', () => ({ status: 502, body: '{}' })], ['malformed', () => ({ status: 200, body: '{"features": [' })], ['no answer', () => null], ['46 minutes old', () => fresh(NOW, [], 46 * 6e4)]]) {
  const p = await open({ answer }), s = await p.say();
  ok(/^High Surf Warning/.test(s) && /Surf alerts could not be read at 8:00 AM/.test(s) && !/with a lifeguard tower:/.test(s), `${name}: "${s.slice(0, 420)}"`); await p.close();
}
{ // a calm morning on the page, then the server names an alert the page did not know
  const p = await open({ al: [], answer: () => fresh(NOW) }), s = await p.say(); ok(/^High Surf Warning/.test(s) && /Under a surf alert/.test(s), `a new alert is not shown: "${s.slice(0, 200)}"`); await p.close();
}
{
  const p = await open({ wave: null, answer: () => fresh(NOW) }), s = await p.say(); ok(/5\.6 ft/.test(s) && !/n\/a/.test(s), 'the last waves are dropped when the wave feed fails'); await p.close();
  const o = await open({ read_: '2026-12-26T05:59', answer: () => fresh(NOW) }), a = await o.say(); ok(/5\.6 ft/.test(a) && !/1\.1 ft/.test(a), 'a surf reading of more than two hours ago takes the place of the one on the page'); await o.close();
}
{ // a Tsunami Warning comes with the page open and is called off again
  let clock = T('27T08:00'), list = []; const p = await open({ now: clock, tick: true, al: [], answer: () => fresh(clock, list) }), a = await p.say(), go = async () => { for (let i = 0; i < 6; i++) { clock += 6e4; await p.page.clock.runFor(6e4); await p.page.waitForTimeout(15); } await p.page.waitForTimeout(80); return p.say(); };
  list = big[0].features; const b = await go(); list = []; const c = await go();
  ok(/the lowest surf /.test(a) && b.startsWith('Tsunami Warning in effect for Kauaʻi') && b.includes('Leave the shore now.') && !/lowest surf|lifeguard tower:/i.test(b) && c.replace(/\d+:\d\d [AP]M/g, '') === a.replace(/\d+:\d\d [AP]M/g, ''), `a Tsunami Warning on an open page: "${a.slice(0, 160)}" then "${b.slice(0, 260)}" then "${c.slice(0, 160)}"`);
  await p.close();
}
{ // a Flash Flood Warning comes with the page open and ends again
  let clock = NOW, list = []; const p = await open({ now: clock, tick: true, al: [], answer: () => fresh(clock, list) }), a = await p.say(), go = async () => { for (let i = 0; i < 6; i++) { clock += 6e4; await p.page.clock.runFor(6e4); await p.page.waitForTimeout(15); } await p.page.waitForTimeout(80); return p.say(); };
  list = wetDays[0].features; const b = await go(); list = []; const c = await go();
  ok(!/Flood/.test(a + c) && b.startsWith('Flash Flood Warning for part of Kauaʻi until') && b.includes('Keep away from streams.') && b.includes('Under a flood alert or close to one'), `a Flash Flood Warning on an open page: "${a.slice(0, 160)}" then "${b.slice(0, 300)}" then "${c.slice(0, 160)}"`);
  const wide = await p.page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); ok(wide[0] <= wide[1], `wider than a phone under a flood alert: ${wide}`); await p.close();
}
{ // the State posts an advisory with the page open, then its list cannot be read, then it is closed
  let clock = NOW, now = []; const D = records.today, mine = [{ type: 'sewage', wide: false, place: 'Poʻipū Beach', posted: '2026-12-26', beaches: ['poipu'] }];
  const p = await open({ now: clock, tick: true, al: [], answer: () => fresh(clock, []), state: () => now && water(D, clock, now) }), a = await p.say(), go = async () => { for (let i = 0; i < 16; i++) { clock += 6e4; await p.page.clock.runFor(6e4); await p.page.waitForTimeout(10); } await p.page.waitForTimeout(80); return p.say(); };
  now = mine; const b = await go(); now = null; const c = await go(); now = []; const d = await go();
  ok(/Swimming beaches there with a lifeguard tower: Poʻipū/.test(a) && !/State (?:water|brown|sewage)/.test(a), `before the advisory: "${a.slice(0, 300)}"`);
  for (const [w, s] of [['posted', b], ['then not read', c]]) ok(s.startsWith('State sewage spill advisory at Poʻipū Beach Park. Stay out of the water until the State lifts this advisory.') && !/lifeguard tower: Poʻipū/.test(s) && /Under a State water advisory: stay out of the water\s+Poʻipū Beach Park/.test(s), `${w}: "${s.slice(0, 400)}"`);
  ok(!/State (?:water|brown|sewage)/.test(d) && /lifeguard tower: Poʻipū/.test(d), `closed again: "${d.slice(0, 300)}"`);
  await p.close();
}
{ // the State's list cannot be read from the start: the page keeps what the daily job wrote
  const D = { ...copy(records.today), wa: { at: '2026-12-26T04:20:00-10:00', island: 'kauai', adv: [{ type: 'brown', wide: false, place: 'Poʻipū', posted: '2026-12-01', beaches: ['poipu'] }] } };
  const p = await open({ D, al: [], answer: () => fresh(NOW, []), state: () => null }), s = await p.say();
  ok(s.startsWith('State brown water advisory at Poʻipū Beach Park.') && s.includes('read at 4:20 AM HST Saturday, December 26.'), `the record on a failed read: "${s.slice(0, 300)}"`); await p.close();
}
{ // the Warning ends with the page open and an Advisory follows it
  let clock = T('27T11:57'); const p = await open({ now: clock, tick: true, answer: () => fresh(clock) }), a = await p.say();
  for (let i = 0; i < 7; i++) { clock += 6e4; await p.page.clock.runFor(6e4); await p.page.waitForTimeout(15); }
  await p.page.waitForTimeout(80); const b = await p.say();
  ok(/High Surf Warning for north facing shores until 12:00 PM/.test(a) && !/High Surf Warning/.test(b) && /High Surf Advisory for north facing shores until 11:59 PM HST Sunday, December 27/.test(b), `alert ending on an open page: "${a.slice(0, 160)}" then "${b.slice(0, 160)}"`);
  await p.close();
}
await br.close();
ok(!outside.size, `asked the weather service directly: ${[...outside][0]}`);
console.log(`${checks} checks, ${said.length} answers read, ${built} built pages, ${fails.length} failed`);
for (const f of fails.slice(0, 40)) console.log('FAIL ' + f);
process.exit(fails.length ? 1 : 0);
