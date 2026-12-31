// The tour cards of the four islands: node tests/tours/run.mjs
// What each card says is compared with what its booking number sells (scripts/data/tours_sold.json), and the app's own code is run on made up days:
// a day the tour does not run, an hour that is too late, a season that is over, rain, surf, no surf reading, a surf alert, a tsunami, a storm or a flood.
// No browser and no network. Until Dec 27 2026 a day with 0.5 mm of rain, which is most days on Kauaʻi, counted as heavy rain here.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const app = read('index.html'), sold = JSON.parse(read('scripts/data/tours_sold.json'));
const OTHERS = ['maui', 'oahu', 'hawaii'];
// The names an island file may call. A phone can hold a new island file with an older app, so this list never grows on its own.
const NAMES = ['windAbove', 'bigSurf', 'rainActive', 'rainLikely', 'cloudAbove', 'brown', 'hourBetween', 'hourBelow', 'hourFrom'];

const fails = [];
let ran = 0;
const ok = (cond, msg) => { ran++; if (!cond) fails.push(msg); };
const between = (from, to) => { const i = app.indexOf(from), j = app.indexOf(to, i); if (i < 0 || j < 0) throw new Error('not found in index.html: ' + from); return app.slice(i, j); };
const func = name => between(`function ${name}(`, '\n}\n') + '\n}\n', line = name => app.match(new RegExp(`^function ${name}\\(.*$`, 'm'))[0] + '\n';
const fixed = name => app.match(new RegExp(`^const ${name}\\b.*$`, 'm'))[0] + '\n';

// ---- the app's own code, with a clock that can be set
let now = 0;
class Clock extends Date { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } }
const at = (day, hour) => { now = Date.parse(`${day}T00:00:00-10:00`) + hour * 36e5; };
const DAY = { es: 2, surf_unknown: false, nws: null, wind: 10, brown: false, cloud: 30, precip: 0, precip_chance: 40, uv: 6, day_idx: 0 };
const ctx = vm.createContext({ console, DAY, Date: Clock, window: { ISLANDS: { maui: {}, oahu: {}, hawaii: {} } } });
ctx.ISLANDS = ctx.window.ISLANDS;
vm.runInContext(func('pcHnow') + 'function nwsUn(){ return null; }\nfunction _noTours(){ return false; }\nconst NWS = { list: [], floods: [] };\n' + read('scripts/nws_surf.inc.js') + '\n' + read('scripts/nws_flood.inc.js') + '\n'
  + func('_floodP') + line('nwsFloodFor') + func('nwsFloodArea')
  + func('nwsBig') + line('nwsHalt') + func('_nwsDay') + func('nwsWhen') + line('nwsStarts')
  + 'let B = [];\n' + fixed('BEACH_NWS_ZONE') + fixed('NWS_MAX_AGE') + line('_nwsB') + line('nwsFor') + func('nwsAhead') + func('nwsArea') + func('nwsAreaAhead') + line('_seaShores')
  + between('const FEED_CAL = {', '\n};') + '\n};\n' + ['EXPOSURE_FLOOR', 'BEND', 'REEF'].map(fixed).join('') + line('proj') + line('hCal') + ['swellFloor', 'reefFactor', 'eff', 'effShore'].map(func).join('')
  + between('const RULES = {', '// Aggregate current conditions') + '\n' + func('pickFeaturedTour')
  + 'let FORECAST = Array(7).fill({}); const getDayConditions = i => ({ ...DAY, day_idx: i, nws: nwsArea(null, ..._nwsDay(i)), nws_soon: i ? null : nwsAreaAhead(null) });\n' + func('_tourFirstDay')
  + 'let _planTours = false, _planDay = 0, _planSlots = [], tone = "good"; const _planDayOutlook = () => "ok", _planWhyTone = () => tone;\n'
  + between('function _planHasLL(', '\n') + '\n' + func('_planDriveMin') + func('_planOffer')
  + 'globalThis.app = { RULES, nws: features => { NWS.list = nwsRead({ features }); NWS.floods = nwsFloods({ features }); }, matchTour, _tourRuns, pickFeaturedTour, _tourFirstDay, _tourWhy, kauai: TOURS_LIBRARY, list: (l, b = []) => { TOURS_LIBRARY = l; B = b; },\n'
  + '  sea: f => { FORECAST = f || Array(7).fill({}); }, alert: (t, day) => _tourSurf(_tourAt(t, getDayConditions(day))), day: getDayConditions, _tourCalm,\n'
  + '  offer: (day, stop, t) => { _planDay = day; _planSlots = [{ ref: stop }]; tone = t; return _planOffer(); } };', ctx);
for (const i of OTHERS) vm.runInContext(read(`data/${i}.js`), ctx);
const A = ctx.app, tours = { kauai: A.kauai }, beaches = { kauai: vm.runInNewContext('(' + between('let B=[', '\n];').slice('let B='.length) + '\n])') };
for (const i of OTHERS) { tours[i] = ctx.window.ISLANDS[i].data.tours; beaches[i] = ctx.window.ISLANDS[i].data.beaches; }
const island = isl => { A.list(tours[isl], beaches[isl]); ctx.window.ACTIVE = ctx.ACTIVE = { slug: isl }; };
const every = Object.entries(tours).flatMap(([isl, l]) => l.map(t => ({ isl, t })));
const level = (t, over) => A.matchTour(t, { ...DAY, ...over });

// ---- Japanese and Hindi, by the app's own lookup
const LANG = {};
for (const l of ['ja', 'hi']) {
  const c = {}; c.window = c; vm.createContext(c); vm.runInContext(read(`data/i18n-${l}.js`), c);
  const dict = c.I18N[l], pats = (c.I18N_PAT[l] || []).map(p => new RegExp('^' + p[0] + '$'));
  LANG[l] = s => dict[s] != null || pats.some(p => p.test(s));
}

// ---- 1. every card against what its number sells
const BOX = { kauai: [21.85, 22.24, -159.8, -159.28], maui: [20.56, 21.04, -156.72, -155.96], oahu: [21.24, 21.72, -158.29, -157.64], hawaii: [18.9, 20.28, -156.1, -154.8] };
const ICONS = vm.runInNewContext('(' + between('const OS_TOUR_ICON = {', ';').slice('const OS_TOUR_ICON = '.length) + ')');
const seen = new Set(), pins = new Set();
for (const { isl, t } of every) {
  const s = sold.tours[t.id], id = `${isl} ${t.id}`;
  ok(!seen.has(t.id), `${id}: the number stands twice`); seen.add(t.id);
  ok(!sold.not_found[t.id], `${id}: nothing was found under this number`);
  ok(s && s.island === isl, `${id}: not in tours_sold.json for this island`);
  if (!s) continue;
  ok(t.title === s.title, `${id}: the card says "${t.title}", the table "${s.title}". Read what the number sells before changing either`);
  ok(['water', 'land', 'air'].includes(t.category), `${id}: category ${t.category}`);
  for (const k of ['title', 'subtitle', 'when', 'place', 'color', 'g']) ok(t[k], `${id}: no ${k}`);
  const pin = typeof t.lat === 'number' && typeof t.lon === 'number' && !!t.n;
  ok(ICONS[t.g], `${id}: no icon for ${t.g}`);
  if (pin) {
    const [s0, n0, w0, e0] = BOX[isl], at5 = t.lat.toFixed(5) + ',' + t.lon.toFixed(5);
    ok(t.lat > s0 && t.lat < n0 && t.lon > w0 && t.lon < e0, `${id}: the pin is off the island`);
    ok(!pins.has(at5), `${id}: its pin hides another at ${at5}`); pins.add(at5);
  }
  ok(pin === (s.meet === 'place'), `${id}: ${pin ? 'a pin, though' : 'no pin, though'} it is a ${s.meet} tour`);
  ok(s.meet !== 'pickup' || /^Pick/.test(t.place), `${id}: a pickup tour that says "${t.place}"`);
  const texts = [t.title, t.subtitle, t.when, t.place, t.n, ...t.rules.map(r => r.reason), t.default.reason, (t.runs || {}).say].filter(Boolean);
  for (const x of texts) {
    ok(!/[\u2012-\u2014]|\[|verify|placeholder/i.test(x), `${id}: "${x}" holds a long dash or a note to ourselves`);
    ok(!/\bcalm|\bsafe/i.test(x), `${id}: "${x}" says calm or safe`);
    for (const l of ['ja', 'hi']) ok(LANG[l](x), `${id}: no ${l} for "${x}"`);
  }
  for (const r of [...t.rules, t.default]) ok(!/[.!]$/.test(r.reason) && ['yes', 'maybe', 'no'].includes(r.level), `${id}: "${r.reason}" ends with a period or has no level`);
}
for (const id of Object.keys(sold.tours)) ok(seen.has(id), `${id} is in tours_sold.json and on no card`);
for (const x of ['Too late for today. Book another day', 'Another day', 'Good today', 'Good Mon', 'Calmer Tue', 'Caution Sat', "Mon's Top Pick", 'Forecast for Thu, 12/31', '2.1 ft surf', '9 mph wind'])
  for (const l of ['ja', 'hi']) ok(LANG[l](x), `no ${l} for "${x}"`);

// ---- 2. island files call only the names an older app knows
for (const n of NAMES) ok(typeof A.RULES[n] === 'function', `RULES.${n} is gone, and an older island file may call it`);
for (const i of OTHERS) for (const m of read(`data/${i}.js`).matchAll(/RULES\.(\w+)/g)) ok(NAMES.includes(m[1]), `data/${i}.js calls RULES.${m[1]}`);

// ---- 3. days, months and hours. 2027-02-01 is a Monday.
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], mm = d => new Date(Date.parse('2027-02-01T12:00:00Z') + d * 864e5).toISOString().slice(0, 10);
for (const { isl, t } of every) {
  const r = t.runs || {}, id = `${isl} ${t.id}`;
  if (r.months) {
    const [a, z] = r.months, inside = a <= z ? '2027-07-01' : '2027-01-15', outside = a <= z ? '2027-01-15' : '2027-07-01';
    at(outside, 1); ok(level(t).level === 'no', `${id}: offered out of its season`);
    at(inside, 1); ok(level(t).level === 'yes', `${id}: not offered in its season (${level(t).reason})`);
    at(`2027-${z}`, 1); ok(level(t).level === 'yes', `${id}: not offered on the last day of its season`);
    at(`2027-${z}`, 1); ok(level(t, { day_idx: 1 }).level === 'no', `${id}: offered the day after its season`);
    continue;
  }
  for (let d = 0; d < 7; d++) {
    at(mm(d), 1);
    const runs = !r.days || r.days.includes(WEEK[d]), m = level(t, { day_idx: 0 }), booked = !r.ahead;
    if (!runs || !booked) ok(m.level === 'maybe' && m.badge === 'Another day' && m.reason === r.say, `${id}: ${WEEK[d]} reads "${m.reason}"`);
    else ok(!m.badge && m.level === t.default.level, `${id}: a plain ${WEEK[d]} reads ${m.level}, "${m.reason}"`);
    // the same weekday, seen from four days earlier
    at(mm(d - 4), 23);
    const later = level(t, { day_idx: 4 });
    ok(runs ? later.level === t.default.level : later.badge === 'Another day', `${id}: ${WEEK[d]}, four days ahead, reads "${later.reason}"`);
  }
  // single days: '12-25' every year, '2027-11-25' once
  for (const o of r.off || []) {
    const f = o.length === 5 ? `${o === '12-25' ? 2026 : 2027}-${o}` : o;
    ok(/^\d{4}-\d\d-\d\d$/.test(f), `${id}: cannot read the day ${o}`);
    at(f, 1); ok(level(t).badge === 'Another day' && level(t).reason === r.say, `${id}: offered on ${f}, when it is closed`);
    at(new Date(Date.parse(f) - 3 * 864e5).toISOString().slice(0, 10), 12); ok(level(t, { day_idx: 3 }).badge === 'Another day', `${id}: offered on ${f}, seen from three days before`);
  }
  for (const o of r.also || []) { at(o, 1); ok(!level(t).badge && !r.days.includes(WEEK[(new Date(o).getUTCDay() + 6) % 7]), `${id}: not offered on ${o}, when it is open`); }
  if (r.leaves != null && !r.ahead) {
    const d = r.days ? WEEK.indexOf(r.days[0]) : 0;
    at(mm(d), r.leaves); ok(level(t).reason === 'Too late for today. Book another day', `${id}: still offered at ${r.leaves}`);
    at(mm(d), r.leaves - 0.25); ok(!level(t).badge, `${id}: too late already at ${r.leaves - 0.25}`);
  }
}

// Late in the evening nothing is offered for today, so the list opens on tomorrow. In the morning it opens on today, and its top pick runs that day.
for (const [isl, l] of Object.entries(tours)) {
  A.list(l);
  for (let d = 0; d < 7; d++) {
    at(mm(d), 21.5);
    for (const t of l) { const m = level(t); ok(m.level === 'no' || m.badge, `${isl} ${t.id}: offered for today at 9:30 PM`); }
    ok(A._tourFirstDay() === 1, `${isl}: the list opens on today at 9:30 PM`);
    at(mm(d), 7);
    ok(A._tourFirstDay() === 0, `${isl}: the list opens on tomorrow at 7 AM`);
    ok(!level(A.pickFeaturedTour(DAY)).badge, `${isl}: at 7 AM on ${WEEK[d]} the top pick is not one for that day`);
  }
}

// ---- 4. weather. A Wednesday in February, an hour after midnight, four days ahead for the tours that need booking.
const dry = /no .*rain|little or no rain/i;
const runsOn = t => { const r = t.runs || {}; at(r.months && r.months[0] < r.months[1] ? '2027-07-07' : '2027-02-03', 1); return [0, 1, 2, 3, 4, 5, 6].find(d => d >= (r.ahead || 0) && (!r.days || r.days.includes(WEEK[(d + 2) % 7]))); };
for (const { isl, t } of every) {
  const id = `${isl} ${t.id}`, k = runsOn(t), m = over => level(t, { day_idx: k, ...over });
  const light = m({ precip: 1.9, precip_chance: 90 }), heavy = m({ precip: 9 });
  ok(light.level === t.default.level && light.reason === t.default.reason, `${id}: 1.9 mm in a day reads "${light.reason}"`);
  ok(!dry.test(heavy.reason) || t.category === 'water', `${id}: 9 mm in a day reads "${heavy.reason}"`);
  if (t.category === 'air') ok(heavy.level === 'no', `${id}: flies in heavy rain`);
  // Left out: the aquarium, Pearl Harbor and the lūʻau with a roof, a surf lesson, which is wet anyway, and the Nā Pali boat, which leaves
  // from the dry side while the reading is Līhuʻe's.
  if (!['1192023', '188769', '75874', '925544', '951413'].includes(t.id)) ok(heavy.level !== 'yes', `${id}: a plain yes in heavy rain, "${heavy.reason}"`);
  const blind = m({ es: 99, surf_unknown: true });
  if (t.category === 'water') { if (t.id !== '726812') ok(blind.level === 'no', `${id}: a boat offered without a surf reading`); }
  else ok(!/rough|surf/i.test(blind.reason), `${id}: no surf reading reads "${blind.reason}"`);
  if (t.category === 'water') ok(m({ es: 9 }).level === 'no' || t.id === '726812', `${id}: offered in 9 ft surf`);
}

// ---- 4b. a tsunami or a storm alert (tests/nws/big.json): no tour on the days it covers. Under a storm watch no plain yes today, and nothing on the
// days after it, when the storm would be here
for (const d of JSON.parse(read('tests/nws/big.json'))) for (const [isl, l] of Object.entries(tours)) {
  now = Date.parse(d.now); island(isl);
  const ev = d.big[isl], watch = /^(Hurricane|Tropical Storm) Watch$/.test(ev), say = `${d.name}, ${isl}`;
  A.nws([]); const plain = l.map(t => [0, 1, 2, 3].map(i => level(t, { day_idx: i })));
  A.nws(d.features); const out = l.map(t => [0, 1, 2, 3].map(i => level(t, { day_idx: i })));
  // the last day it counts for: one that ends at 3 PM is over tomorrow. Without an end a tsunami alert counts for 24 hours and a storm for 48
  const last = !ev || d.features.some(f => f.properties.event === ev && f.properties.ends) ? 0 : /^Tsunami/.test(ev) ? 1 : 2;
  out.forEach((days, i) => days.forEach((m, k) => {
    const id = `${say}: ${l[i].id}, day ${k}, reads ${m.level}, "${m.reason}"`, was = plain[i][k];
    if (ev && (k ? k <= last : !watch)) ok(m.level === 'no' && m.reason === `${ev} in effect`, id);
    else if (watch && !k && was.level === 'yes') ok(m.level === 'maybe' && m.reason === `${ev} in effect. Ask the operator before you book`, id);
    else if (!ev && was.level === 'yes' && l[i].category === 'water' && A.alert(l[i], k)) ok(m.level === 'maybe' && m.reason === `${A.alert(l[i], k)}. Ask the operator before you book`, id);   // the high surf ahead of the storm (4d)
    else ok(m.level === was.level && m.reason === was.reason, id);
    for (const x of ['ja', 'hi']) ok(LANG[x](m.reason), `no ${x} for "${m.reason}"`);
  }));
  if (ev && !watch) ok(A._tourFirstDay() === 0 && !A.offer(0, { lat: l[0].lat ?? 21, lon: l[0].lon ?? -157 }, 'good'), `${say}: the list opens on another day, or a plan offers a tour`);
  if (watch) ok(!A.offer(1, { lat: 21, lon: -157 }, 'good'), `${say}: a plan for tomorrow offers a tour`);
}

// ---- 4c. flood alerts (tests/nws/flood.json). A tour whose guests meet in the area says "Ask the operator before you book", and so does one that
// picks them up and drives, under a flood warning anywhere on the island. A kayak on the river is off the list under a warning, and it names a watch.
// Everything else stays as it was. [day of the file, island, days from today, alert, tours]
const FLOOD = [
  [0, 'kauai', [0], 'Flood Advisory', '408685 75874 726812 507192'], [0, 'kauai', [0], 'Flash Flood Warning', '464641'],
  [1, 'kauai', [1, 2], 'Flood Watch', '726812'], [1, 'oahu', [1, 2], 'Flood Watch', '266737'],
  [2, 'oahu', [0], 'Flood Advisory', '11476'], [2, 'hawaii', [0, 1], 'Flood Warning', '401787 711270 30695'],
  [2, 'hawaii', [1], 'Flood Warning', '775483 173994 204244 322973'],   // at 10 AM they have left for today
  [3, 'oahu', [1], 'Flood Watch', '266737'],
  [5, 'kauai', [0], 'Flood Warning', '408685 464641 75874 507192 1051894 264217'], [5, 'kauai', [0], 'Flood Warning', '726812', 'no']
];
const wet = JSON.parse(read('tests/nws/flood.json')); ok(wet.length === 6, 'tests/nws/flood.json does not hold its six days');
wet.forEach((d, n) => { for (const [isl, l] of Object.entries(tours)) {
  now = Date.parse(d.now); island(isl); let named = 0;
  A.nws([]); const plain = l.map(t => [0, 1, 2, 3].map(i => level(t, { day_idx: i })));
  A.nws(d.features); const out = l.map(t => [0, 1, 2, 3].map(i => level(t, { day_idx: i })));
  out.forEach((days, i) => days.forEach((m, k) => {
    const id = `${d.name}, ${isl}: ${l[i].id}, day ${k}, reads ${m.level}, "${m.reason}"`, was = plain[i][k];
    if ((d.big || {})[isl]) { ok(!/Flood/.test(m.reason), `${id} beside a storm alert`); return; }
    const hit = FLOOD.find(f => f[0] === n && f[1] === isl && f[2].includes(k) && f[4].split(' ').includes(l[i].id));
    if (hit && hit[5]) ok(++named && m.level === 'no' && m.reason === `${hit[3]} in effect`, id);
    else if (hit && was.level !== 'no') ok(++named && m.level === 'maybe' && m.reason.endsWith(`${hit[3]} in effect. Ask the operator before you book`), id);
    else ok(m.level === was.level && m.reason === was.reason, id);
    for (const x of ['ja', 'hi']) ok(LANG[x](m.reason), `no ${x} for "${m.reason}"`);
  }));
  ok(!FLOOD.some(f => f[0] === n && f[1] === isl) || named, `${d.name}, ${isl}: no tour names the alert`);
} });

// ---- 4d. the sea each boat goes out on. Until Dec 28 2026 all boats of an island went by one point: Kahului's surf took the kayak at Mākena off the
// list on four days out of five. sea on the record names its own shores, for the height and for the surf alert.
A.nws([]);
const SIDES = vm.runInNewContext('(' + /const SHORE_PTS = (\{[\s\S]*?\n\});/.exec(read('netlify/functions/wx.mjs'))[1] + ')', { NORTH_MAUI: [] });
const days = JSON.parse(read('tests/nws/cases.json')), zones = new Set(days.flatMap(d => d.features.flatMap(f => f.properties.geocode.UGC)));
const boats = every.filter(({ t }) => t.category === 'water'), quiet = sides => Object.fromEntries(sides.map(s => [s, { surf: 0.5, swell_dir: 0, period: 9 }]));
// Which water each boat reads, by hand: a slip in a record would send it to another sea and pass everything below.
const READS = {
  kauai: { 951413: 'West Side, North Shore', 726812: 'a river', 507192: 'East Side, South Shore' },
  maui: { 163839: 'South Maui', 417325: 'West Maui', 21992: 'West Maui', 978873: 'West Maui, South Maui', 194552: 'South Maui', 925544: 'South Maui' },
  oahu: { 646097: 'hanauma_bay', 1323789: 'Windward', 399303: 'North Shore', 11476: 'Honolulu', 652208: 'Leeward' },
  hawaii: { 76846: 'Kona', 176787: 'Kona', 148256: 'Kona', 395286: 'Kona', 76840: 'Kona' }
};
for (const [isl, l] of Object.entries(tours)) {
  const got = Object.fromEntries(l.filter(t => t.category === 'water').map(t => [t.id, t.beach_id || (t.sea || []).filter(s => s[2]).map(s => s[2]).join(', ') || 'a river']));
  for (const id of new Set([...Object.keys(got), ...Object.keys(READS[isl])])) ok(got[id] === READS[isl][id], `${isl} ${id}: reads ${got[id]}, by hand ${READS[isl][id]}`);
}
for (const { isl, t } of every.filter(({ t }) => t.category !== 'water')) ok(!t.sea && !t.beach_id, `${isl} ${t.id}: a tour on land with a sea of its own`);
for (const { isl, t } of boats) {
  island(isl);
  // k: another day than today when it runs on one, so that a boat read at the sea of today shows up
  const first = runsOn(t), later = [6, 5, 4, 3, 2, 1].find(d => !level(t, { day_idx: d }).badge), k = later || first;
  const id = `${isl} ${t.id}`, sides = Object.keys(SIDES[isl]), own = (t.sea || []).filter(s => s[2]);
  ok(!t.sea !== !t.beach_id, `${id}: sea or beach_id says on which water it goes, one of the two`);
  ok(!t.beach_id || beaches[isl].some(b => b.id === t.beach_id), `${id}: ${t.beach_id} is no beach of this island`);
  ok(t.beach_id || own.length || t.stream, `${id}: no side of the island to read the height from, and no river either`);
  for (const [zone, facing, side, share] of t.sea || []) {
    ok(zones.has(zone) && facing >= 0 && facing < 360, `${id}: the shore ${zone}, ${facing} degrees`);
    ok(side ? sides.includes(side) && (share == null || (share > 0 && share <= 1)) : share == null, `${id}: the feed has no "${side}", or the share ${share} is none`);
  }
  // mine: the height off its own sides, coming head on. rest: everywhere else and at the island's one point. Only the day asked about has it.
  const sea = (mine, rest, drop, only) => {
    const f = { es: rest, swell_dir: 0, period: 9, shores: { ...quiet(sides) } }, still = { es: 0.5, swell_dir: 0, period: 9, shores: quiet(sides) };
    for (const s of sides) f.shores[s] = { surf: rest, swell_dir: 0, period: 9 };
    for (const [, facing, side] of own) if (!only || side === only) f.shores[side] = { surf: mine, swell_dir: facing, period: 9 };
    if (drop) delete f.shores[drop];
    A.sea(Array.from({ length: 7 }, (_, i) => (i === k ? f : still)));
    return level(t, { es: rest, day_idx: k });
  };
  const same = (m, l, r) => m.level === l && m.reason === r;
  if (own.length) {
    const part = Math.max(...own.map(s => s[3] || 1)), rough = sea(16, 0.5), flat = sea(0.5, 16);
    ok(rough.level === 'no' && /surf|swell/i.test(rough.reason), `${id}: 16 ft where it goes reads ${rough.level}, "${rough.reason}"`);
    ok(same(flat, 'yes', t.default.reason) && Math.abs(flat.es - 0.5 * part) < 1e-9, `${id}: a flat sea where it goes, and 16 ft elsewhere, reads ${flat.level}, "${flat.reason}", ${flat.es} ft`);
    let last = 0; const order = ['yes', 'maybe', 'no'];
    for (let h = 0; h <= 16; h += 0.25) {
      const m = sea(h, 0.5), v = order.indexOf(m.level), ft = h * part;
      ok(v >= last && Math.abs(m.es - ft) < 1e-9, `${id}: ${h} ft off its side reads ${m.level} and ${m.es} ft`); last = v;
      ok(ft <= 4 || !/^No big surf|^Small/.test(m.reason), `${id}: ${ft} ft reads "${m.reason}"`);
    }
    // Of two shores the rougher one counts
    if (own.length > 1) for (const s of own) { const m = sea(9, 0.25, '', s[2]); ok(Math.abs(m.es - 9 * (s[3] || 1)) < 1e-9 && m.level !== 'yes', `${id}: 9 ft off ${s[2]} alone reads ${m.level}, ${m.es} ft`); }
    for (const s of own) { const m = sea(0.5, 16, s[2]); ok(m.level === 'no' && m.es == null, `${id}: without a reading off ${s[2]} the island's height stands, not ${m.level} with ${m.es} ft`); }
    sea(0.5, 0.5); ok(level(t, { es: 99, surf_unknown: true, day_idx: k }).level === 'no', `${id}: offered on a day without a surf reading`);
    A.sea(Array(7).fill({ es: 0.5 })); ok(level(t, { es: 0.5, day_idx: k }).es == null, `${id}: gives a height as its own that nobody read there`);
  }
  // The ticket for the bay: the app's own limits for snorkeling and swimming, from what the bay's card reads
  if (t.beach_id) for (const [h, want] of [[1.9, 'yes'], [2.1, 'maybe'], [2.9, 'maybe'], [3.1, 'no']]) {
    const b = beaches[isl].find(x => x.id === t.beach_id), f = { es: 0.5, swell_dir: 0, period: 9, shores: quiet(sides) }; f.shores[b.swell_side || b.r] = { surf: h / (b.reef ? 0.4 : 1), swell_dir: b.facing, period: 9 };
    A.sea(Array(7).fill(f)); const m = level(t, { es: 0.5, day_idx: k }); ok(m.level === want && Math.abs(m.es - h) < 1e-9, `${id}: ${h} ft in the bay reads ${m.level}, ${m.es} ft`);
  }
  // A river has no sea: neither the surf nor a surf alert changes it.
  if (t.sea && !t.sea.length) { const m = level(t, { es: 16, day_idx: k }); ok(same(m, t.default.level, t.default.reason) && m.es == null, `${id}: 16 ft on the coast reads "${m.reason}"`); }
  A.sea();
}
// The height stands behind the reason, each in a tag of its own, and has its Japanese and Hindi.
{
  const w = A._tourWhy({ reason: 'No big surf in the forecast', es: 2.34 });
  ok(w === '<span>No big surf in the forecast</span> · <span>2.3 ft surf where you go</span>', `the reason of a boat reads ${w}`);
  ok(A._tourWhy({ reason: 'Windy' }) === '<span>Windy</span>', 'a tour without a height of its own shows one');
  for (const l of ['ja', 'hi']) ok(LANG[l]('2.3 ft surf where you go'), `no ${l} for the height behind a reason`);
  // "Calmer" on a badge: a yes, with a height of its own under 2 feet. A river and a tour on land have none.
  for (const [m, want] of [[{ level: 'yes', es: 1.9 }, true], [{ level: 'yes', es: 0 }, true], [{ level: 'yes', es: 2 }, false], [{ level: 'maybe', es: 1 }, false], [{ level: 'yes' }, false], [{ level: 'yes', es: null }, false]]) ok(A._tourCalm(m) === want, `a boat with ${JSON.stringify(m)} is ${want ? 'not ' : ''}called calmer`);
}
// Which boats each surf alert is about, by its own words (tests/nws/cases.json). "South facing shores" on July 25 is no word on the boats of the north
// shore. [day, island, days from then, what the card says, boats]. Every other boat stays as it was. A tour on land may say that it stays on land.
const IN = 'in effect', SOME = 'on some shores', ADV = 'High Surf Advisory', WARN = 'High Surf Warning', KONA = '76846 176787 148256 395286 76840', MAUI_S = '163839 417325 978873 194552 925544';
const SURF = [
  ['dec16_warning', 'kauai', [0], `${WARN} ${IN}`, '951413'], ['dec16_warning', 'oahu', [0], `${WARN} ${IN}`, '399303 652208'],
  ['dec23_advisory', 'kauai', [0, 1], `${ADV} ${IN}`, '951413'], ['dec23_advisory', 'oahu', [0, 1], `${ADV} ${IN}`, '399303 652208'],
  ['south_summer', 'kauai', [0], `${ADV} ${SOME}`, '951413 507192'], ['south_summer', 'maui', [0], `${ADV} ${IN}`, MAUI_S], ['south_summer', 'oahu', [0], `${ADV} ${IN}`, '646097 11476 652208'], ['south_summer', 'hawaii', [0], `${ADV} ${IN}`, KONA],
  ['east_trades', 'kauai', [0, 1], `${ADV} ${SOME}`, '507192'], ['east_trades', 'oahu', [0, 1], `${ADV} ${IN}`, '646097 1323789'],
  ['overlap', 'kauai', [0], `${WARN} ${SOME}`, '951413'], ['overlap', 'kauai', [0], `${WARN} ${IN}`, '507192'], ['overlap', 'maui', [0], `${WARN} ${IN}`, MAUI_S],
  ['overlap', 'oahu', [0], `${WARN} ${IN}`, '646097 11476 652208'], ['overlap', 'oahu', [0], `${ADV} ${IN}`, '1323789'], ['overlap', 'hawaii', [0], `${WARN} ${IN}`, KONA],
  ['split_shores', 'kauai', [0], `${WARN} ${SOME}`, '951413 507192'], ['split_shores', 'maui', [0], `${ADV} ${SOME}`, '417325 978873'], ['split_shores', 'maui', [0], `${ADV} ${IN}`, '21992'], ['split_shores', 'oahu', [0], `${WARN} ${IN}`, '1323789 399303'],
  ['portions', 'kauai', [0], `${ADV} ${SOME}`, '951413 507192'], ['portions', 'maui', [0], `${ADV} ${IN}`, `${MAUI_S} 21992`], ['portions', 'oahu', [0], `${ADV} ${IN}`, '646097 11476 652208'], ['portions', 'hawaii', [0], `${ADV} ${IN}`, KONA],
  ['no_shore_named', 'kauai', [0, 1], `${ADV} ${IN}`, '951413'], ['no_shore_named', 'oahu', [0, 1], `${ADV} ${IN}`, '399303 652208'],
  ['pooled', 'maui', [0, 1], `${ADV} ${IN}`, '21992'], ['pooled', 'hawaii', [0, 1], `${ADV} ${IN}`, KONA],
  ['not_started', 'kauai', [0], `${ADV} starts Wed Dec 23, 6 AM`, '951413'], ['not_started', 'oahu', [0], `${ADV} starts Wed Dec 23, 6 AM`, '399303 652208'],
  ['not_started', 'kauai', [1], `${ADV} ${IN}`, '951413'], ['not_started', 'oahu', [1], `${ADV} ${IN}`, '399303 652208'],
  ['follows', 'kauai', [0], `${ADV} ${SOME}`, '951413'], ['follows', 'kauai', [1], `${WARN} ${IN}`, '951413'], ['follows', 'oahu', [0], `${ADV} ${IN}`, '399303'], ['follows', 'oahu', [1], `${WARN} ${IN}`, '399303'],
  ['follows', 'oahu', [0], `${ADV} starts Mon Dec 28, 12:01 AM`, '652208'], ['follows', 'oahu', [1], `${ADV} ${IN}`, '652208']
];
const said = new Set(), LAND = 'Rough or brown water in the forecast on some shores. This one stays on land';
let dryLand = 0;
for (const d of days) for (const [isl, l] of Object.entries(tours)) {
  now = Date.parse(d.now); island(isl);
  A.sea(Array(7).fill({ es: 1, swell_dir: 0, period: 9, shores: quiet(Object.keys(SIDES[isl])) }));
  const see = () => l.map(t => [0, 1, 2].map(day => ({ ...A.matchTour(t, A.day(day)), say: t.category === 'water' ? A.alert(t, day) : '' })));
  A.nws([]); const plain = see(); A.nws(d.features); const out = see();
  out.forEach((row, i) => row.forEach((m, day) => {
    const hit = SURF.find(s => s[0] === d.name && s[1] === isl && s[2].includes(day) && s[4].split(' ').includes(l[i].id)), was = plain[i][day], id = `${d.name}, ${isl}, day ${day}: ${l[i].id} reads ${m.level}, "${m.reason}"`;
    ok(m.say === (hit ? hit[3] : ''), `${id} under "${m.say}", which should be "${hit ? hit[3] : ''}"`);
    if (hit && was.level === 'yes') { said.add(hit); ok(m.level === 'maybe' && m.reason === `${hit[3]}. Ask the operator before you book` && (m.es == null || /starts/.test(hit[3])), id); } else {
      const onLand = l[i].category !== 'water' && was.level === 'yes' && m.reason === LAND; if (onLand) dryLand++;
      ok(m.level === was.level && (onLand || m.reason === was.reason) && (hit || m.es === was.es), id);
    }
    for (const x of ['ja', 'hi']) ok(LANG[x](m.reason), `no ${x} for "${m.reason}"`);
  }));
}
ok(said.size > 20 && dryLand > 50, `only ${said.size} of ${SURF.length} rows changed what a card says, and ${dryLand} tours stayed on land`);
A.nws([]); A.sea(); delete ctx.window.ACTIVE; delete ctx.ACTIVE;

// ---- 5. the tour offered under a day plan: a plain yes that day, no boat when the water call is not green, and one that meets nearby when there is one
const STOPS = {
  kauai: [['Kapaʻa', 22.079, -159.322, t => t.id !== '951413']],
  maui: [['Kīhei', 20.739, -156.456, t => t.lon > -156.6]],
  oahu: [['Haleʻiwa', 21.592, -158.104, t => t.lat > 21.4], ['Waikīkī', 21.277, -157.827, () => true]],
  hawaii: [['Hilo', 19.722, -155.079, t => t.lon > -155.3], ['Kailua-Kona', 19.64, -155.997, t => t.lon < -155.7]]
};
for (const [isl, l] of Object.entries(tours)) {
  A.list(l);
  for (const [town, lat, lon, near] of STOPS[isl]) for (let d = 0; d < 7; d++) for (const tone of ['good', 'bad']) {
    at(mm(0), 1);
    const html = A.offer(d, { lat, lon }, tone), id = (/openToursSheet\((\d)\);scrollToTourCard\('(\d+)'\)/.exec(html) || []), t = l.find(x => x.id === id[2]), say = `${isl}: a plan for ${town}, ${d} days ahead`;
    ok(t && +id[1] === d, `${say}: no offer, or one that opens another day`);
    if (!t) continue;
    ok(level(t, { day_idx: d }).level === 'yes', `${say}: offers ${t.title}, which is not a yes that day`);
    ok(tone === 'good' || t.category !== 'water', `${say}: offers a boat when the water call is not green`);
    if (tone === 'good') ok(near(t), `${say}: offers ${t.title}, far from there`);
  }
}
ctx.window.OS_WIDGET = true; ok(A.offer(0, { lat: 21.3, lon: -157.8 }, 'good') === '', 'a tour is offered inside a partner widget'); delete ctx.window.OS_WIDGET;
A.list(A.kauai);

// ---- 6. the hotel Dashboard keeps its own copy of the Kauaʻi rules: the same limits
{
  const dash = read('dashboard.html'), i = dash.indexOf("    { id:'napali', gid:"), T = vm.runInNewContext('[' + dash.slice(i, dash.indexOf('\n  ];', i)) + ']', { hourIn: () => false });
  const day = { es: 2, wind: 10, cloud: 30, precip: 0, precip_chance: 90, brown: false, h: 9 };
  const read1 = (t, over) => { const h = t.rules.find(x => x[0]({ ...day, ...over })); return h ? h[1] : t.def[0]; };
  ok(T.length === 8, `the Dashboard has ${T.length} kinds of tours`);
  for (const t of T) {
    const card = A.kauai.find(x => x.id === t.gid);
    ok(card, `the Dashboard's ${t.id} names a number that is on no card`);
    ok(read1(t, { precip: 1.9 }) === read1(t, {}), `the Dashboard's ${t.id}: 1.9 mm changes its read`);
    ok(!t.rules.some(x => /High surf|rough/i.test(x[2]) && x[1] === 'good' && x[0]({ ...day, es: 99 })), `the Dashboard's ${t.id}: no surf reading counts as high surf`);
    if (card) for (const [over, what] of [[{ precip: 9 }, 'heavy rain'], [{ wind: 30 }, 'strong wind'], [{ es: 8 }, 'big surf']]) {
      at('2027-02-02', 1);
      const no = level(card, { ...over, day_idx: 0 }).level === 'no';
      ok(no === (read1(t, over) === 'skip'), `the Dashboard's ${t.id} and the guide differ in ${what}`);
    }
  }
}

console.log(`${every.length} tours, ${ran} checks`);
if (fails.length) { console.log(`${fails.length} FAILED`); [...new Set(fails)].slice(0, 40).forEach(f => console.log('  ' + f)); process.exit(1); }
console.log('PASS');
