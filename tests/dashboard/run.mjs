// The Dashboard's Today tab and Home card on made up days: node tests/dashboard/run.mjs
// Their scripts run in Node as they stand in dashboard.html, on a page that only keeps text. Each day here sets the clock, the weather
// feed, the Weather Service's surf, storm and flood alerts and the State's water answer, then reads what the front desk would. No browser and no network.
// Until Dec 27 2026 the tab never named a surf alert, offered a park the County had closed and two trails the State had closed, and
// on another island it read Kauaʻi's beaches with that island's surf.
// Another file can be read in place of dashboard.html: node tests/dashboard/run.mjs <file>
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'dashboard.html'), 'utf8');

const fails = [];
let ran = 0;
const ok = (cond, msg) => { ran++; if (!cond) fails.push(msg); };

// ---- the scripts, and the tables the builder writes into them
const all = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const script = mark => { const s = all.filter(x => x.includes(mark)); if (s.length !== 1) throw new Error(`${s.length} scripts hold "${mark}"`); return s[0]; };
const table = name => { const m = html.match(new RegExp(`^ *var ${name} = (\\{.*\\});$`, 'm')); if (!m) throw new Error('no table ' + name); return vm.runInNewContext('(' + m[1] + ')'); };
const NOTICES = script('window.OS_NOTICES = (function(){'), HOME = script('Four counted numbers, a to-do list'), TODAY = script('The concierge outlook. The real guest guide');
const EXP = table('EXP'), INFO = table('INFO'), DATA = table('DATA');
const HAZARD = new Set(DATA.beaches.filter(b => b.h).map(b => b.id)), RANKED = DATA.beaches.filter(b => !b.h).map(b => b.id);
const SHORE = { 'North Shore': 'North', 'East Side': 'East', 'South Shore': 'South', 'West Side': 'West' };
const NAME = Object.fromEntries(Object.values(DATA).flat().map(x => [x.id, x.n]));
// is a place shut all day by the hours on its card? Asked of the rule in the guide. day: '2026-12-27'
const GUIDE = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), HOURS = vm.createContext({ _nwsDay: () => [0], _planDay: 0 });
vm.runInContext(GUIDE.slice(GUIDE.indexOf('function _shutNow(x)'), GUIDE.indexOf('// Shave ice, sweets, juice and coffee are a stop')), HOURS);
const shutAllDay = (h, day) => { const d = new Date(day + 'T00:00:00Z'), w = HOURS._DOW[d.getUTCDay()], r = HOURS._readHours(h || '');
  return HOURS._holidayShut(h, d) || HOURS._firstShut(h, d) || r.shut.includes(w) || (r.said.length > 0 && !r.said.some(c => c.every || c.days.includes(w))); };
const on = zone => RANKED.filter(id => EXP[id].z === zone);
// the shores that have a beach in a zone, in the words of the line at the top: Polihale, on the west side, lies in the zone of the north
const shores = zone => { const s = ['North', 'East', 'South', 'West'].filter(k => DATA.beaches.some(b => EXP[b.id] && EXP[b.id].z === zone && SHORE[b.r] === k)); return s.length > 1 ? `${s.slice(0, -1).join(', ')} and ${s.at(-1)} shores.` : `${s[0]} shore.`; };

// ---- made up days, all on Sunday Dec 27 2026
const NORTH = 'HIZ029', EAST = 'HIZ030', SOUTH = 'HIZ031', WEST = 'HIZ003', KAUAI = [NORTH, EAST, SOUTH, WEST];
const hst = (hour, day = 27) => Date.parse(`2026-12-${day}T00:00:00-10:00`) + hour * 36e5;
const alert = (ev, from, to, zones = KAUAI, where = 'All shores of Kauai.') => ({ properties: {
  event: ev, status: 'Actual', messageType: 'Alert', onset: new Date(from).toISOString(), ends: new Date(to).toISOString(),
  geocode: { UGC: zones }, description: '* WHAT...Surf building. * WHERE...' + where + ' * WHEN...Until further notice.' } });
const WARNING = 'High Surf Warning', ADVISORY = 'High Surf Advisory';
const pad = n => String(n).padStart(2, '0');

// one reading, the same in every hour: a calm, dry day unless told otherwise
function weather(o = {}) {
  const w = { ft: 1, dir: 90, per: 7, wind: 8, from: 60, rain: 0, chance: 10, cloud: 20, ...o };
  const days = [24, 25, 26, 27, 28].map(d => `2026-12-${d}`), hours = days.flatMap(d => [...Array(24).keys()].map(h => `${d}T${pad(h)}:00`));
  const each = v => hours.map(() => v), daily = v => days.map(() => v);
  const sea = { wave_height: w.ft, wave_direction: w.dir, wave_period: w.per, swell_wave_height: w.ft * .8, swell_wave_direction: w.dir, swell_wave_period: w.per, wind_wave_height: w.ft * .4, wind_wave_direction: w.dir };
  return {
    w: {
      current: { precipitation: 0, cloud_cover: w.cloud, wind_speed_10m: w.wind, wind_direction_10m: w.from, uv_index: 4, temperature_2m: 76 },
      hourly: { time: hours, precipitation: each(w.rain / 24), precipitation_probability: each(w.hourChance ?? w.chance), temperature_2m: each(76), cloud_cover: each(w.cloud), wind_speed_10m: each(w.wind), wind_direction_10m: each(w.from), uv_index: each(4), weather_code: each(1) },
      daily: { time: days, precipitation_sum: daily(w.rain), precipitation_probability_max: daily(w.chance), uv_index_max: daily(6), sunrise: days.map(d => d + 'T07:14'), sunset: days.map(d => d + 'T18:02') },
    },
    s: { current: sea, hourly: { time: hours, ...Object.fromEntries(Object.entries(sea).map(([k, v]) => [k, each(v)])) } },
    td: { predictions: [...Array(24).keys()].map(h => ({ t: `2026-12-27 ${pad(h)}:00`, v: String((1 + Math.cos((h - 7) / 12 * 2 * Math.PI)).toFixed(3)) })) },
    q: null,
  };
}
const water = (o = {}) => ({ island: 'kauai', rivers: {}, tests: {}, adv: [], ...o });

// ---- a page that keeps text
const read = s => String(s).replace(/<\/(p|li|div|td|h1|h2|h3|span|b|small|button)>/g, ' ').replace(/<[^>]+>/g, '')
  .replace(/&(rsquo|lsquo|ldquo|rdquo|middot|hellip|deg|amp|lt|gt|quot|nbsp);/g, (_, e) => ({ rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', middot: '·', hellip: '…', deg: '°', amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' })[e]).replace(/\s+/g, ' ').trim();
class Element {
  constructor() { Object.assign(this, { innerHTML: '', textContent: '', className: '', hidden: false, style: {}, on: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false } }); }
  addEventListener(k, f) { this.on[k] = f; }
  closest() { return null; } querySelector() { return null; } getAttribute() { return null; } setAttribute() {} focus() {}
}

// d: { at, wx, hours, alerts, alertsAge, water, slug, island, closed, trails, home, events, house, feature: the ids a hotel put first }. null for wx, alerts or water is a feed that does not answer.
// last: { at, features }, the list our server hands on with its error while alerts is null (tests/nws/last_alerts.mjs)
async function open(d = {}) {
  const day = { at: hst(8), wx: weather(), alerts: [], alertsAge: 0, water: water(), closed: {}, trails: {}, ...d };
  let now = day.at, n = 0;
  class Clock extends Date { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } }
  const els = {}, el = id => els[id] || (els[id] = new Element()), tab = new Element(), listen = {}, timers = new Map(), every = [], printed = [], asked = [];
  el('view-today').hidden = true;
  const answer = u => {
    if (u.searchParams.get('k') === 'hours') return day.hours;
    if (u.pathname === '/api/wx') return u.searchParams.get('k') === 'alerts' ? day.alerts ? { at: new Date(now - day.alertsAge).toISOString(), features: day.alerts } : day.last && { error: 'upstream', last: day.last } : day.wx;
    if (u.pathname === '/api/water') return day.water && { at: new Date(now - (day.waterAge || 0)).toISOString(), ...day.water };
    if (u.pathname === '/api/events') return day.events && { events: day.events };
    if (u.pathname.startsWith('/partner-config/')) return { island: day.island };
    return null;
  };
  const page = vm.createContext({
    console, URLSearchParams, AbortController, Date: Clock,
    location: { hostname: 'oceansafety.app', search: '', origin: 'https://oceansafety.app' }, localStorage: { getItem: () => null, setItem() {} },
    document: { getElementById: el, querySelector: q => q === '.viewtabs button[data-view="today"]' ? tab : null, querySelectorAll: () => [], addEventListener() {}, body: new Element() },
    addEventListener: (k, f) => { (listen[k] ||= []).push(f); },
    fetch: async url => { const u = new URL(url, 'https://oceansafety.app/'), body = answer(u); asked.push(u.pathname + u.search); if (!body) throw new Error('no answer'); return { ok: !body.error, status: body.error ? 502 : 200, json: async () => structuredClone(body) }; },
    setTimeout: (f, ms = 0) => { timers.set(++n, { f, at: now + ms }); return n; }, clearTimeout: id => { timers.delete(id); },
    setInterval: (f, ms) => { every.push({ f, ms, at: now + ms }); return 0; },
    open: () => ({ document: { open() {}, write: h => printed.push(h), close() {} }, focus() {}, print() {} }),
    OS_SLUG: day.slug || '', OS_SEGCFG: {}, OS_HOUSE: day.house || [],
    OS_PLACES: { DATA, CATS: Object.keys(DATA).map(key => ({ key })), st: (cat, id) => (day.feature || []).includes(id) ? 'feature' : (DATA[cat].find(x => x.id === id) || {}).h ? 'off' : 'show' },
  });
  page.window = page;
  // the closures and notices of the day, in place of the ones the records hold today
  const info = structuredClone(INFO);
  if (!day.asKept) {
    for (const r of [...Object.values(info.B), ...Object.values(info.P)]) delete r.park_closed;
    for (const r of Object.values(info.H)) delete r.status;
    for (const [id, p] of Object.entries(day.closed)) for (const k of ['B', 'P']) if (info[k][id]) info[k][id].park_closed = p;
    for (const [id, s] of Object.entries(day.trails)) info.H[id].status = s;
  }
  const settle = async () => {
    for (let i = 0; i < 10; i++) {
      await new Promise(r => setImmediate(r));
      for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.f(); }
    }
  };
  for (const s of [NOTICES, HOME, TODAY.replace(/^ *var INFO = \{.*\};$/m, () => 'var INFO = ' + JSON.stringify(info) + ';')]) vm.runInContext(s, page);
  await settle();
  if (!day.home) { el('view-home').hidden = true; el('view-today').hidden = false; tab.on.click(); await settle(); }
  const press = async (sel, attrs = {}) => {
    const t = { hasAttribute: a => a in attrs, getAttribute: a => attrs[a] ?? null };
    el('view-today').on.click({ target: { id: '', closest: q => q === sel ? t : null } }); await settle();
  };
  const D = {
    day, asked, home: () => read(el('ccWx').innerHTML), top: () => read(el('tdTop').innerHTML), rail: () => read(el('tdRail').innerHTML),
    strip: () => [...el('tdTop').innerHTML.matchAll(/<p class="td-tl-best (\w+)"[^>]*>(.*?)<\/p>/g)].map(m => ({ level: m[1], text: read(m[2]) })),
    wheel: () => Object.fromEntries([...el('tdTop').innerHTML.matchAll(/class="td-arc (\w+)[^"]*" data-shore="(\w+)"[^>]*><title>(.*?)<\/title>/g)].map(m => [m[2], { level: m[1], text: read(m[3]) }])),
    // the rows of one list of the rail, and the line under it that says what is not offered
    list: name => {
      const part = el('tdRail').innerHTML.split('<div class="rs">').find(p => p.startsWith(name + '</div>')) || '';
      return { text: read(part), off: (read(part).match(/Not today: .*?\)\.(?= |$)/) || [''])[0],
        rows: [...part.matchAll(/data-open="(\w+):([^"]+)"><span class="td-lv (\w+)">(.*?)<\/span>(.*?)<svg class="chev"/g)].map(m => ({ kind: m[1], id: m[2], level: m[3], label: read(m[4]), sub: read((m[5].match(/<small class="sub">(.*?)<\/small>/) || [])[1] || '') })) };
    },
    row: (name, id) => D.list(name).rows.find(r => r.id === id),
    note: async id => { await press('[data-open]', { 'data-open': id }); return read(el('tdDesk').innerHTML); },
    // the stretches of the day band in an open note
    band: () => [...el('tdDesk').innerHTML.matchAll(/<div class="td-tl-seg (\w+)/g)].map(m => m[1]),
    best: () => read((el('tdDesk').innerHTML.match(/<p class="td-tl-best \w+">(.*?)<\/p>/) || [])[1] || ''),
    pin: async (kind, id, name) => {
      const guide = {}; el('tdFrame').contentWindow = guide;
      for (const f of listen.message) f({ origin: 'https://oceansafety.app', source: guide, data: { type: 'os:poi', kind, id, name } });
      await settle(); return read(el('tdDesk').innerHTML);
    },
    when: w => press('.td-chip', { 'data-when': w }), refresh: () => press('#tdRefresh'),
    print: async () => { printed.length = 0; await press('#tdPrint'); return read((printed[0] || '').replace(/<style>.*?<\/style>/s, '')); },
    // a laptop that sleeps runs no timer
    sleep: ms => { now += ms; },
    pass: async ms => {
      now += ms;
      for (const t of every) while (t.at <= now) { t.at += t.ms; t.f(); }
      await settle();
    },
  };
  return D;
}

const TABS = ['Beaches', 'Trails', 'Tours', 'Parks, sights and culture'];
const HEIGHT = /[\d.]+ ft on this shore/;
// what every day has to keep to, whatever it brings
async function always(D, day) {
  const out = [D.home(), D.top(), D.rail(), await D.print()].join(' | ');
  ok(!/undefined|NaN|\[object|null/.test(out), `${day}: a value is missing in "${(out.match(/.{40}(undefined|NaN|\[object|null).{20}/) || [''])[0]}"`);
  ok(!/[\u2012-\u2014]/.test(D.top() + D.home()), `${day}: a long dash at the top of the tab`);
  ok(!/\bsafe\b/i.test(D.top() + D.home() + D.list('Beaches').text), `${day}: something is called safe`);
  for (const t of TABS) for (const r of D.list(t).rows) ok(!HAZARD.has(r.id) || r.kind !== 'beach', `${day}: ${r.id} is a hazard beach and is offered`);
  return out;
}

// ---- 0. the rule for which beach an alert covers is the guide's own, word for word
{
  const held = html.split('/* NWS SURF MATCH start: copy of scripts/nws_surf.inc.js */\n')[1]?.split('/* NWS SURF MATCH end */')[0] || '';
  const rule = s => s.split('\n').map(l => l.trim()).filter(Boolean).join('\n');
  ok(held && rule(held) === rule(fs.readFileSync(path.join(ROOT, 'scripts/nws_surf.inc.js'), 'utf8')), 'the alert rule in dashboard.html differs from scripts/nws_surf.inc.js: run python3 scripts/sync_nws_copies.py');
}

// ---- 1. a calm day without notices: the picks read as they always did
{
  const D = await open(), day = 'calm day';
  await always(D, day);
  ok(D.list('Beaches').rows.length === 3 && D.list('Beaches').rows.every(r => r.level === 'good' && r.label === 'Flat surf' && !r.sub), `${day}: the beaches are ${JSON.stringify(D.list('Beaches').rows)}`);
  ok(!D.list('Beaches').off && !D.list('Trails').off, `${day}: something is left out`);
  ok(!D.strip().length, `${day}: a line stands above the readings`);
  ok(Object.values(D.wheel()).length === 4 && Object.values(D.wheel()).every(a => a.level === 'good' && /up to [\d.]+ ft$/.test(a.text)), `${day}: the wheel is ${JSON.stringify(D.wheel())}`);
  ok(/Waves 1 ft/.test(D.home()) && !/alert/i.test(D.home()), `${day}: Home says "${D.home()}"`);
  ok(/Lowest surf among your beaches: \w+ ?, up to/.test(D.top()), `${day}: no line on the lowest surf`);
  const boat = await D.note('tour:napali');
  ok(/Nā Pali boat and snorkel Good/.test(boat), `${day}: the boat is not a yes: ${boat.slice(0, 90)}`);
  const note = await D.note('beach:hanalei');
  ok(HEIGHT.test(note) && /Best time: 6 to 9 am/.test(D.best()) && D.band().every(l => l === 'good'), `${day}: Hanalei reads "${D.best()}"`);
  ok(D.asked.filter(u => /k=alerts/.test(u)).length === 1, `${day}: the alerts were asked for ${D.asked.filter(u => /k=alerts/.test(u)).length} times`);
}

// ---- 2. a Warning on the north shore only
{
  const D = await open({ alerts: [alert(WARNING, hst(6), hst(18, 28), [NORTH], 'North facing shores of Kauai.')] }), day = 'Warning in the north';
  await always(D, day);
  const { rows, off } = D.list('Beaches');
  ok(on(NORTH).length > 2 && on(NORTH).every(id => !rows.some(r => r.id === id) && off.includes(NAME[id])), `${day}: north beaches are offered: ${JSON.stringify(rows)} ${off}`);
  ok(off.includes(`(${WARNING})`) && rows.length === 3 && rows.every(r => r.label === 'Flat surf'), `${day}: the other shores read ${JSON.stringify(rows)}`);
  ok(D.strip().length === 1 && D.strip()[0].level === 'skip' && D.strip()[0].text.startsWith(`${WARNING} on the ${shores(NORTH)} A National Weather Service ${WARNING} is in effect until Mon Dec 28, 6 PM. Keep guests out of the water there, even`), `${day}: the line at the top is ${JSON.stringify(D.strip())}`);
  ok(D.wheel().North.level === 'skip' && D.wheel().North.text === `North shore: ${WARNING}` && D.wheel().South.level === 'good', `${day}: the wheel is ${JSON.stringify(D.wheel())}`);
  ok(D.home().includes(`Surf alert ${WARNING} on some shores`) && !/Waves/.test(D.home()), `${day}: Home says "${D.home()}"`);
  const note = await D.note('beach:hanalei');
  ok(!HEIGHT.test(note) && note.includes('Expect very strong breaking waves') && D.best() === `Not a swim day here. ${WARNING}.` && D.band().every(l => l === 'skip'), `${day}: Hanalei reads "${D.best()}" ${note.slice(0, 200)}`);
  ok(note.includes('Family: not today') && note.includes('Good for on another day'), `${day}: the note still sends a family in`);
  ok((await D.note('beach:anini')).includes('The water inside the reef can look calm'), `${day}: nothing on the reef at ʻAnini`);
  ok((await D.note('tour:napali')).includes(`Maybe`) && D.best().includes(`${WARNING} on some shores. Ask the operator before you book.`), `${day}: the boat reads "${D.best()}"`);
  for (const id of ['sail', 'kayak']) { const n = await D.note('tour:' + id); ok(!n.includes(WARNING) && D.band().includes('good'), `${day}: ${id}, off the south and east or on the river, reads [${D.band()}] "${D.best()}"`); }
  await D.note('tour:canyon'); ok(D.best().startsWith('Best time') && D.best().includes('A good day for the canyon'), `${day}: the canyon reads "${D.best()}"`);
  await D.note('hike:kalalau_2mi'); ok(D.best().includes(`${WARNING} on this shore. Stay on the trail and well back from the water.`) && D.band().every(l => l === 'fair'), `${day}: the Kalalau Trail reads "${D.best()}"`);
  await D.note('hike:mahaulepu_trail'); ok(D.band().every(l => l === 'good'), `${day}: a south shore trail is held back`);
  const card = await D.print();
  ok(card.includes(`${WARNING} on the ${shores(NORTH)}`) && card.includes('Not today: ') && !new RegExp(`Flat surf ${NAME.hanalei}`).test(card), `${day}: the printed card says "${card.slice(0, 300)}"`);
}

// ---- 3. a Warning on every shore, on a day when the wave model reads one foot
{
  const D = await open({ alerts: [alert(WARNING, hst(6), hst(18, 28))] }), day = 'Warning on every shore';
  const out = await always(D, day);
  ok(!D.list('Beaches').rows.length && RANKED.every(id => D.list('Beaches').off.includes(NAME[id])), `${day}: a beach is offered: ${D.list('Beaches').text}`);
  ok(out.includes('Every beach you list calls for care today.') && !/\bCalm\b|(Flat|Small) surf/.test(out), `${day}: something reads calm: ${(out.match(/.{60}(\bCalm\b|(Flat|Small) surf).{40}/) || [''])[0]}`);
  ok(!/Lowest surf/.test(D.top()), `${day}: a shore is given as the lowest`);
  ok(D.strip()[0].text.startsWith(`${WARNING} on every shore.`), `${day}: ${D.strip()[0].text}`);
  ok(Object.values(D.wheel()).every(a => a.level === 'skip'), `${day}: the wheel is ${JSON.stringify(D.wheel())}`);
  for (const id of RANKED) { const n = await D.note('beach:' + id); ok(!HEIGHT.test(n) && D.band().every(l => l === 'skip'), `${day}: ${id} shows a height or an open stretch`); }
  for (const t of D.list('Tours').rows) ok(!['napali', 'sail'].includes(t.id) || t.level !== 'good', `${day}: ${t.id} is a plain yes`);
  ok(D.row('Tours', 'kayak').level === 'good', `${day}: the kayak on the river reads ${JSON.stringify(D.row('Tours', 'kayak'))}`);
}

// ---- 4. nobody answers for the alerts, or the answer is an hour old
for (const [day, d] of [['alerts do not answer', { alerts: null }], ['alerts are an hour old', { alertsAge: 60 * 6e4 }]]) {
  const D = await open(d);
  await always(D, day);
  ok(D.list('Beaches').rows.length === 3 && D.list('Beaches').rows.every(r => r.level === 'fair' && r.label === 'Check alerts'), `${day}: the beaches are ${JSON.stringify(D.list('Beaches').rows)}`);
  ok(D.strip().length === 1 && D.strip()[0].level === 'fair' && /^Surf alerts could not be checked\..*Look at weather\.gov\/hfo before you send anyone in\.$/.test(D.strip()[0].text), `${day}: the line at the top is ${JSON.stringify(D.strip())}`);
  ok(Object.values(D.wheel()).every(a => a.level === 'fair' && a.text.endsWith('surf alerts not checked')), `${day}: the wheel is ${JSON.stringify(D.wheel())}`);
  ok(D.home().includes('Surf alerts could not be checked.'), `${day}: Home says "${D.home()}"`);
  await D.note('beach:poipu'); ok(D.best().startsWith('Lowest surf: ') && !/Calm|Flat surf|Best time/.test(D.best()) && !D.band().includes('good'), `${day}: Poʻipū reads "${D.best()}"`);
  await D.note('tour:napali'); ok(!D.band().includes('good'), `${day}: the boat is a plain yes in ${D.band()}`);
  D.day.alerts = []; D.day.alertsAge = 0;
  await D.pass(61e3);
  ok(D.list('Beaches').rows.every(r => r.label === 'Flat surf') && !D.strip().length, `${day}: a minute later the answer is in and the tab still reads ${JSON.stringify(D.list('Beaches').rows)}`);
}

// ---- 5. the check fails after an alert was read: the alert stays up until its own end
{
  const D = await open({ alerts: [alert(WARNING, hst(6), hst(12), [NORTH], 'North facing shores of Kauai.')] }), day = 'check fails later';
  D.day.alerts = null; await D.pass(60 * 6e4);
  ok(D.strip().length === 2 && D.strip()[0].text.startsWith(WARNING) && D.strip()[1].text.startsWith('Surf alerts could not be checked. Last checked Sun Dec 27, 8 AM.'), `${day}: the top says ${JSON.stringify(D.strip())}`);
  ok(D.list('Beaches').off.includes(NAME.hanalei) && D.list('Beaches').rows.every(r => r.label === 'Check alerts'), `${day}: ${D.list('Beaches').text}`);
  await D.pass(3.1 * 36e5);
  ok(!D.list('Beaches').off && D.list('Beaches').rows.every(r => r.label === 'Check alerts'), `${day}: past its end ${D.list('Beaches').text}`);
}
// ... and when it fails from the start, the alerts of the last list our server has read, two hours old, are named all the same
{
  const held = features => ({ at: new Date(hst(6)).toISOString(), features }), north = alert(WARNING, hst(5), hst(12), [NORTH], 'North facing shores of Kauai.');
  const D = await open({ alerts: null, last: held([north]) }), day = 'last list of our server';
  await always(D, day);
  ok(D.strip().length === 2 && D.strip()[0].text.startsWith(WARNING) && D.strip()[1].text.startsWith('Surf alerts could not be checked. Last checked Sun Dec 27, 6 AM.'), `${day}: the top says ${JSON.stringify(D.strip())}`);
  ok(D.list('Beaches').off.includes(NAME.hanalei) && D.list('Beaches').rows.every(r => r.label === 'Check alerts'), `${day}: ${D.list('Beaches').text}`);
  D.day.alerts = []; await D.pass(61e3);
  ok(!D.strip().length && D.list('Beaches').rows.every(r => r.label === 'Flat surf'), `${day}: the feed is back without an alert and the top says ${JSON.stringify(D.strip())}`);
  // a fresh list counts as a failed check too
  const G = await open({ alerts: null, last: { ...held([north]), at: new Date(hst(8) - 6e5).toISOString() } });
  ok(G.strip().length === 2 && G.strip()[1].text.startsWith('Surf alerts could not be checked. Last checked Sun Dec 27, 7:50 AM.'), `${day}, ten minutes old: ${JSON.stringify(G.strip())}`);
  // a list this tab read later than that one counts for more
  const E = await open(); E.day.alerts = null; E.day.last = held([north]); await E.pass(60 * 6e4);
  ok(E.strip().length === 1 && E.strip()[0].text.startsWith('Surf alerts could not be checked. Last checked Sun Dec 27, 8 AM.') && !E.list('Beaches').off, `${day}, older than the tab's own: ${JSON.stringify(E.strip())}`);
  // an alert without an end of its own runs a day from the hour of the list
  const F = await open({ alerts: null, last: held([{ properties: { event: 'Tsunami Warning', status: 'Actual', messageType: 'Alert', geocode: { UGC: ['HIC007'] }, description: '' } }]) });
  await F.pass(21.9 * 36e5); ok(F.strip().length === 2 && F.strip()[0].text.startsWith('Tsunami Warning for'), `${day}, just under a day: ${JSON.stringify(F.strip())}`);
  await F.pass(.2 * 36e5); ok(F.strip().length === 1 && F.strip()[0].text.startsWith('Surf alerts could not be checked.'), `${day}, over a day: ${JSON.stringify(F.strip())}`);
}

// ---- 6. an alert that starts this afternoon
{
  const D = await open({ alerts: [alert(ADVISORY, hst(15), hst(18, 28), [SOUTH], 'South facing shores of Kauai.')] }), day = 'Advisory from 3 pm';
  await always(D, day);
  const south = on(SOUTH)[0], rows = D.list('Beaches').rows;
  ok(rows.length === 3 && rows.every(r => r.level === 'good' && !on(SOUTH).includes(r.id)), `${day}: the picks are ${JSON.stringify(rows)}`);
  ok(D.strip()[0].text.startsWith(`${ADVISORY} on the ${shores(SOUTH)}`) && / starts Sun Dec 27, 3 PM and runs until Mon Dec 28, 6 PM\. Keep guests out of the water there from then on/.test(D.strip()[0].text), `${day}: ${D.strip()[0].text}`);
  ok(D.wheel().South.level === 'fair' && D.wheel().South.text.endsWith(`${ADVISORY} from 3 pm`) && D.wheel().North.level === 'good' && /Waves 1 ft/.test(D.home()), `${day}: the wheel is ${JSON.stringify(D.wheel())}, Home "${D.home()}"`);
  const note = await D.note('beach:' + south); ok(D.band().join() === 'fair,fair,fair,skip,skip' && /^Lowest surf: 6 to 9 am/.test(D.best()) && !/Flat surf|Calm/.test(note) && note.includes(`${ADVISORY} starts Sun Dec 27, 3 PM`), `${day}: the band of ${south} is ${D.band()}, "${note.slice(0, 300)}"`);
  const boat = await D.note('tour:sail'); ok(boat.includes(`${ADVISORY} on some shores. Ask the operator before you book.`) && !D.band().includes('good'), `${day}: the sunset sail reads "${D.best()}"`);
  const trip = await D.note('tour:napali'); ok(trip.includes('Nā Pali boat and snorkel Good') && !trip.includes(ADVISORY) && D.band().every(l => l === 'good'), `${day}: the boat of the west side reads "${trip.slice(0, 200)}"`);
  const W = await open({ alerts: [alert(ADVISORY, hst(15), hst(18, 28), [WEST], 'West facing shores of Kauai.')] }), out = await W.note('tour:napali');
  ok(out.includes('Nā Pali boat and snorkel Maybe') && out.includes(`${ADVISORY} from 3 pm on some shores.`) && !W.band().includes('good'), `${day}, in the west: the boat reads "${out.slice(0, 200)}"`);
  const walk = await D.note('hike:mahaulepu_trail'); ok(D.band().join() === 'good,good,good,fair,fair' && /Heritage Trail Maybe/.test(walk) && walk.includes(`${ADVISORY} from 3 pm on this shore`), `${day}: the south shore trail is ${D.band()}, "${walk.slice(0, 300)}"`);
  await D.when('afternoon');
  ok(!D.row('Beaches', south) && D.list('Beaches').off.includes(NAME[south]) && D.wheel().South.level === 'skip', `${day}: this afternoon ${south} is offered`);
  await D.when('evening');
  ok(!D.row('Beaches', south), `${day}: this evening ${south} is offered`);
}

// ---- 6b. the night of Dec 27 2026: a Warning from midnight on. Nothing reads green in the 24 hours before it, as in the guide
{
  const D = await open({ alerts: [alert(WARNING, hst(24), hst(24, 28))] }), day = 'Warning from midnight';
  await always(D, day);
  ok(D.strip()[0].text.includes(`${WARNING} on every shore. A National Weather Service ${WARNING} starts Mon Dec 28, 12:01 AM and runs until Mon Dec 28, 11:59 PM.`), `${day}: ${D.strip()[0].text}`);
  ok(D.list('Beaches').rows.length === 3 && D.list('Beaches').rows.every(r => r.level === 'fair' && r.label === 'Small surf' && r.sub === `${WARNING} from midnight`), `${day}: the beaches are ${JSON.stringify(D.list('Beaches').rows)}`);
  ok(Object.values(D.wheel()).every(a => a.level === 'fair') && !/Flat surf|\bCalm\b/.test(D.top() + D.rail()), `${day}: the wheel is ${JSON.stringify(D.wheel())}`);
  ok((await D.note('tour:napali')).includes(`${WARNING} from midnight. Ask the operator before you book.`) && !D.band().includes('good'), `${day}: the boat's band is ${D.band()}`);
  // one that starts tomorrow morning is named by its day, and one more than 24 hours away is not named
  const E = await open({ alerts: [alert(WARNING, hst(6, 28), hst(24, 28))] }), F = await open({ alerts: [alert(WARNING, hst(9, 28), hst(24, 28))] });
  ok(E.list('Beaches').rows.every(r => r.sub === `${WARNING} from Mon 6 am`), `from tomorrow at 6: ${JSON.stringify(E.list('Beaches').rows)}`);
  ok(!F.strip().length && F.list('Beaches').rows.every(r => r.level === 'good' && !r.sub), `from tomorrow at 9, read at 8 today: ${JSON.stringify(F.list('Beaches').rows)}`);
}

// ---- 7. a Warning until noon, then an Advisory: both are named, and the day is called by the stronger one
{
  const D = await open({ alerts: [alert(ADVISORY, hst(12), hst(24), [NORTH], 'North facing shores of Kauai.'), alert(WARNING, hst(6), hst(12), [NORTH], 'North facing shores of Kauai.')] }), day = 'Warning, then Advisory';
  await always(D, day);
  ok(D.strip()[0].text.includes(`${WARNING} is in effect until Sun Dec 27, 12 PM, then a ${ADVISORY} until Sun Dec 27, 11:59 PM.`), `${day}: ${D.strip()[0].text}`);
  ok(D.home().includes(`then a ${ADVISORY} until`), `${day}: Home says "${D.home()}"`);
  const note = await D.note('beach:hanalei');
  ok(D.best() === `Not a swim day here. ${WARNING}.` && note.includes(`4 pm to sunset ${ADVISORY}.`) && note.includes(`6 to 9 am ${WARNING}.`), `${day}: Hanalei reads "${D.best()}"`);
  // Two of one kind in a row read as one, and midnight is never "12 AM", which is taken for either night.
  const E = await open({ alerts: [alert(ADVISORY, hst(6), hst(12), [NORTH], 'North facing shores of Kauai.'), alert(ADVISORY, hst(12), hst(24), [NORTH], 'North facing shores of Kauai.')] });
  ok(E.strip()[0].text.includes(`A National Weather Service ${ADVISORY} is in effect until Sun Dec 27, 11:59 PM.`), `two Advisories in a row: ${E.strip()[0].text}`);
}

// ---- 8. an Advisory now and a Warning tonight: the one in force comes first, and the Warning is named
{
  const D = await open({ alerts: [alert(WARNING, hst(20), hst(18, 28), [NORTH], 'North facing shores of Kauai.'), alert(ADVISORY, hst(6), hst(20), [NORTH], 'North facing shores of Kauai.')] }), day = 'Advisory, then Warning';
  await always(D, day);
  ok(D.strip()[0].text.includes(`A National Weather Service ${ADVISORY} is in effect until Sun Dec 27, 8 PM, then a ${WARNING} until Mon Dec 28, 6 PM.`), `${day}: ${D.strip()[0].text}`);
  ok(D.home().includes(`Surf alert ${ADVISORY}`), `${day}: Home says "${D.home()}"`);
}

// ---- 9. an alert that covers a part of one shore: that shore is never given as the lowest
{
  const by = { by: 'County of Kauaʻi', on: '2026-12-18', url: '' };
  const D = await open({ wx: weather({ ft: 3, dir: 270 }), closed: { poipu: by }, alerts: [alert(WARNING, hst(6), hst(18), KAUAI, 'North facing shores of Kauai.')] }), day = 'a part of one shore';
  await always(D, day);
  ok(EXP.kalapaki.f === 135 && D.row('Beaches', 'kalapaki'), `${day}: Kalapakī no longer faces away from the north, so this day needs another beach`);
  ok(D.top().includes(`East : ${WARNING}`) && /Lowest surf among your beaches: West/.test(D.top()), `${day}: ${D.top().slice(-200)}`);
}

// ---- 10. a laptop that slept: the answer it holds is old when somebody looks again
{
  const D = await open(), day = 'after a sleep';
  D.sleep(50 * 6e4); await D.when('afternoon');
  ok(D.strip()[0]?.text.startsWith('Surf alerts could not be checked.') && D.list('Beaches').rows.every(r => r.label === 'Check alerts'), `${day}: ${JSON.stringify([D.strip(), D.list('Beaches').rows])}`);
}

// ---- 11. the State's water advisories and the rivers
{
  const brown = { type: 'brown', posted: '2026-12-20', place: 'Kalapakī Bay', wide: false, beaches: ['kalapaki'] };
  const D = await open({ water: water({ adv: [brown] }) }), day = 'brown water at Kalapakī';
  await always(D, day);
  ok(!D.row('Beaches', 'kalapaki') && D.list('Beaches').off === `Not today: ${NAME.kalapaki} (State brown water advisory).`, `${day}: ${D.list('Beaches').text}`);
  ok((await D.note('beach:kalapaki')).includes('State brown water advisory at Kalapakī Bay, posted December 20. Keep guests out of the water here.') && D.band().every(l => l === 'skip'), `${day}: the note reads "${D.best()}"`);
  const wide = await open({ water: water({ adv: [{ ...brown, wide: true, place: 'Kauaʻi', beaches: [] }] }) });
  ok(RANKED.every(id => wide.list('Beaches').off.includes(NAME[id]) === !!EXP[id].stream), `an island wide advisory: ${wide.list('Beaches').off}`);
  const river = await open({ water: water({ rivers: { hanalei: { high: true } } }) });
  ok(!river.row('Beaches', 'hanalei') && (await river.note('beach:hanalei')).includes('Runoff'), 'a high Hanalei River: the bay is offered');
  ok(/Skip/.test((await river.note('tour:napali')).slice(0, 80)), 'a high Hanalei River: the boat is offered');
  for (const [w, d] of [['does not answer', { water: null }], ['is four hours old', { waterAge: 4 * 36e5, water: water({ adv: [brown] }) }]]) {
    const E = await open(d); await always(E, 'water ' + w); ok(E.list('Beaches').rows.length === 3 && !E.list('Beaches').off, `the State's answer ${w}: ${E.list('Beaches').text}`);
  }
}

// ---- 12. a park the County closed, a trail the State closed, one it opened in part
{
  const by = { by: 'County of Kauaʻi', on: '2026-12-18', url: 'https://www.kauai.gov/x' }, park = DATA.activities[0].id;
  const t = (k, note) => ({ k, t: note, u: 'https://dlnr.hawaii.gov/x' });
  const D = await open({ closed: { poipu: by, [park]: by }, trails: { pihea: t('closed', 'Closed by the State.'), canyon: t('partial', 'Open to the first mile marker.') } }), day = 'closures';
  await always(D, day);
  ok(!D.row('Beaches', 'poipu') && D.list('Beaches').off === `Not today: ${NAME.poipu} (park closed).`, `${day}: ${D.list('Beaches').text}`);
  ok(!D.row('Trails', 'pihea') && D.list('Trails').off === `Not today: ${NAME.pihea} (closed).`, `${day}: ${D.list('Trails').text}`);
  ok(!D.row(TABS[3], park) && D.list(TABS[3]).off.includes(`${NAME[park]} (closed)`), `${day}: ${D.list(TABS[3]).text}`);
  const beach = await D.note('beach:poipu');
  ok(beach.includes('The park is closed until further notice (County of Kauaʻi, December 18).') && beach.includes('Latest notice') && !beach.includes('Directions') && !D.band().length && !HEIGHT.test(beach), `${day}: the note on the park says "${beach.slice(0, 300)}"`);
  const trail = await D.note('hike:pihea'); ok(trail.includes('Closed by the State.') && trail.includes('The trail is closed, so offer another one.') && !trail.includes('Directions') && !D.band().length, `${day}: the note on the trail says "${trail.slice(0, 300)}"`);
  const part = await D.note('hike:canyon'); ok(part.includes('Open to the first mile marker.') && !D.band().includes('good'), `${day}: a trail open in part is a plain yes`);
  const card = await D.print(); ok(card.includes('(park closed)') && card.includes(`${NAME.pihea} (closed)`), `${day}: the printed card does not name them`);
  // and the ones the records hold today
  const T = await open({ asKept: true });
  const gone = [...Object.entries(INFO.B).filter(([, r]) => r.park_closed), ...Object.entries(INFO.P).filter(([, r]) => r.park_closed), ...Object.entries(INFO.H).filter(([, r]) => r.status && r.status.k === 'closed')].map(([id]) => id);
  for (const id of gone) ok(!TABS.some(x => T.row(x, id)), `${id} is closed and is offered`);
}

// ---- 13. the weather feed is down: the alert is still said
{
  const D = await open({ wx: null, alerts: [alert(WARNING, hst(6), hst(18, 28), [NORTH], 'North facing shores of Kauai.')] }), day = 'no weather';
  await always(D, day);
  ok(D.strip().length === 1 && D.strip()[0].text.startsWith(WARNING) && D.list('Beaches').off.includes(NAME.hanalei) && !D.list('Beaches').rows.length, `${day}: ${D.rail()}`);
  ok(D.home().includes(WARNING) && D.home().includes('Conditions are unavailable right now.'), `${day}: Home says "${D.home()}"`);
}

// ---- 14. a property on another island: its own alert, and no Kauaʻi beach read with its surf
{
  const D = await open({ slug: 'a-maui-hotel', island: 'maui', alerts: [alert(ADVISORY, hst(6), hst(18), ['HIZ017', 'HIZ045'], 'North facing shores of Maui.')] }), day = 'Maui';
  await always(D, day);
  for (const t of TABS) ok(!D.list(t).rows.length && D.list(t).text.includes('No picks for Maui yet.') && !D.list(t).off, `${day}: ${D.list(t).text}`);
  ok(D.strip()[0].text.startsWith(`${ADVISORY} on some shores of Maui.`) && Object.values(D.wheel()).every(a => a.level === 'na'), `${day}: ${JSON.stringify([D.strip(), D.wheel()])}`);
  ok(!HEIGHT.test(await D.note('beach:poipu')) && !D.band().length, `${day}: a Kauaʻi beach has a height`);
  ok((await D.print()).includes('No picks for Maui yet.') && !D.asked.some(u => u.startsWith('/api/water')), `${day}: the printed card or the State's answer`);
}

// ---- 15. what takes hours: an evening tour, and a trail that floods
{
  const D = await open(), day = 'evening tours';
  for (const id of ['sail', 'luau']) { await D.note('tour:' + id); ok(D.band().slice(0, 4).every(l => l === 'na') && D.band()[4] !== 'na' && D.best().includes('4 pm to sunset'), `${day}: ${id} reads "${D.best()}" ${D.band()}`); }
  const W = await open({ wx: weather({ chance: 70, hourChance: 20 }) });
  await W.note('hike:kalalau_2mi'); ok(W.band().every(l => l === 'skip') && W.best().startsWith('Not today. Flash-flood risk.'), `a wet day: the Kalalau Trail reads "${W.best()}"`);
}

// ---- 16. a pin of the guide that these tables do not hold
{
  const D = await open(), t = await D.pin('beach', 'a_beach_we_lack', 'Some Beach');
  ok(t.includes('Some Beach') && t.includes('No desk record for this pin yet.') && !/a_beach_we_lack|Entry|Lifeguard/.test(t), `a pin without a record says "${t}"`);
}

// ---- 17. Home says "now", so it reads again while it is the open tab
{
  const D = await open({ home: true });
  ok(/Waves 1 ft/.test(D.home()), `Home reads "${D.home()}"`);
  D.day.alerts = [alert(WARNING, hst(8), hst(18))]; await D.pass(11 * 6e4);
  ok(D.home().includes(`Surf alert ${WARNING}`), `an alert came out ten minutes ago and Home reads "${D.home()}"`);
}

// ---- 18. tsunami, hurricane and tropical storm alerts: the days of tests/nws/big.json on all four islands. While one is out nobody is
// sent anywhere, on land either, and under a storm watch nothing on or by the water, no trail and no tour reads green
{
  const NAMES = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' }, BIG = /Tsunami|Hurricane|Tropical Storm/;
  const CALL = { 'Tsunami Warning': 'Leave the shore now', 'Tsunami Advisory': 'Stay off the beach and out of the water', 'Tsunami Watch': 'Be ready to leave the shore', 'Hurricane Warning': 'Stay away from the shore', 'Tropical Storm Warning': 'Stay away from the shore', 'Hurricane Watch': 'Use caution today', 'Tropical Storm Watch': 'Use caution today' };
  const LINK = ev => /^Tsunami/.test(ev) ? 'Map of the evacuation zones: tsunami.coast.noaa.gov.' : 'The latest from the Weather Service: weather.gov/hfo.';
  const start = (date, time) => `${date}T${time}:00-10:00`, party = { id: 7, title: 'Hula at the park', start: start('2026-12-27', '18:00'), end: start('2026-12-27', '23:30'), venue: { name: 'The park', city: 'Kapaʻa', lat: 22.08, lon: -159.32 } };
  const house = [{ a: 'Our spa', b: 'A massage.', cat: 'spa' }, { a: 'Our grill', b: 'Dinner by the pool.', cat: 'dining', hours: '5pm to 9pm' }];
  const sights = DATA.activities.map(a => a.id), hikes = DATA.hikes.map(h => h.id), days = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/big.json'), 'utf8'));
  for (const d of days) for (const isl of Object.keys(NAMES)) {
    const ev = d.big[isl], halt = !!ev && !/^(Hurricane|Tropical Storm) Watch$/.test(ev), kauai = isl === 'kauai', day = `${d.name}, ${isl}`;
    const D = await open({ at: Date.parse(d.now), alerts: d.features, slug: kauai ? '' : 'a-hotel', island: isl, events: kauai ? [party] : [], house });
    const out = await always(D, day), strip = D.strip(), first = strip[0] || { text: '' }, card = await D.print();
    if (!ev) {
      ok(!BIG.test(out), `${day}: an alert of another island is named: ${(out.match(/.{30}(Tsunami|Hurricane|Tropical Storm).{60}/) || [''])[0]}`);
      if (kauai && !d.features.some(f => f.properties.event === WARNING)) ok(D.list('Beaches').rows.length === 3 && D.list('Beaches').rows.every(r => r.level === 'good') && !strip.length, `${day}: the beaches read ${JSON.stringify(D.list('Beaches').rows)}`);
      continue;
    }
    ok(first.level === (halt ? 'skip' : 'fair') && first.text.startsWith(`${ev} for ${NAMES[isl]}. ${CALL[ev]}. A National Weather Service ${ev} is in effect`) && first.text.includes(LINK(ev)) && first.text.endsWith('follow the emergency plan of your property.') === halt, `${day}: the top says ${JSON.stringify(first)}`);
    ok(D.home().includes(`${CALL[ev]}.`) && D.home().includes(LINK(ev)) && (D.home().includes(`Alert ${ev} for the whole island`) || (!halt && D.home().includes(`Surf alert ${WARNING}`))) && !/Waves/.test(D.home()), `${day}: Home says "${D.home().slice(0, 300)}"`);
    ok(card.includes(`${ev} for ${NAMES[isl]}. ${CALL[ev]}.`) && /Waves/.test(card) !== halt && /Waves|Swell/.test(D.top()) !== halt, `${day}: a wave height stands on the tab or the card: "${card.slice(0, 200)}"`);
    ok(/Tide/.test(D.top()) !== /^Tsunami/.test(ev) && /high tide/.test(card) !== /^Tsunami/.test(ev) && !(halt && /\b(North|East|South|West) ?: |Lowest surf|Highest/.test(D.top())), `${day}: the top speaks of the tide or of the shores: "${D.top().slice(0, 500)}"`);
    if (!kauai) { for (const t of TABS) ok(!D.list(t).rows.length, `${day}: ${t} are offered`); ok((await D.pin('beach', 'a_beach', 'Some Beach')).includes(CALL[ev]), `${day}: the note on a pin does not say it`); }
    if (halt) {
      ok(!/Our spa|Steer guests/.test(D.rail()), `${day}: the hotel's own offers stand beside it`);
      if (!kauai) continue;
      const line = `No picks while the ${ev} is in effect.`;
      for (const t of TABS) ok(!D.list(t).rows.length && D.list(t).text.endsWith(line), `${day}: ${t} says "${D.list(t).text}"`);
      ok(card.split(line).length === 4 && !D.list('Events').rows.length && !/data-open="market:[^"]+"><span class="td-lv \w+">(Open now|Today)/.test(D.rail()), `${day}: the card says "${card.slice(-600)}"`);
      ok(Object.values(D.wheel()).length === 4 && Object.values(D.wheel()).every(a => a.level === 'skip' && a.text.endsWith(ev)), `${day}: the wheel is ${JSON.stringify(D.wheel())}`);
      for (const id of [...RANKED.map(x => 'beach:' + x), ...hikes.map(x => 'hike:' + x), 'tour:napali', 'tour:canyon', 'tour:luau', ...sights.map(x => 'act:' + x), 'event:7']) {
        const n = await D.note(id);
        if (kauai && id.startsWith('hike:') && INFO.H[id.slice(5)]?.status?.k === 'closed') continue;
        ok(n.includes(`A National Weather Service ${ev} is in effect`) && !HEIGHT.test(n) && !/Directions|Best time:|Best of the day|Lowest surf|Book for|Lifeguard:|Tide matters/.test(n) && !(/^Tsunami/.test(ev) && /\b(?:High|Low) (?:tide )?\d+(?::\d+)? ?[ap]m|Tide:/i.test(n)) && D.band().every(l => l === 'skip' || l === 'na'), `${day}: the note on ${id} says "${n.slice(0, 260)}" ${D.band()}`);
      }
      for (const i of [0, 1]) ok(!/Why now|Sunset is/.test(await D.note('house:' + i)), `${day}: the note on the hotel's own offer gives a reason for today`);
      continue;
    }
    if (!kauai) continue;
    for (const t of TABS) ok(D.list(t).rows.length > 1 && D.list(t).rows.every(r => r.level === 'fair'), `${day}: ${t} read ${JSON.stringify(D.list(t).rows)}`);
    ok(D.list('Beaches').rows.every(r => r.sub.startsWith(`${ev} in effect`)) && Object.values(D.wheel()).every(a => a.level === 'fair' && a.text.endsWith(`${ev} in effect`)), `${day}: ${JSON.stringify([D.list('Beaches').rows, D.wheel()])}`);
    for (const id of ['beach:hanalei', 'hike:kalalau_2mi', 'hike:canyon', 'tour:napali', 'tour:canyon', 'tour:garden', 'act:' + sights[0]]) { const n = await D.note(id); ok(n.includes(ev) && !D.band().includes('good') && !/Calm|Best time|Beach day/.test(D.best()), `${day}: the note on ${id} is ${D.band()}, "${D.best()}"`); }
  }

  // one that ends this afternoon: this evening is open again, and the line on top stays
  const one = (event, to) => ({ properties: { event, status: 'Actual', messageType: 'Alert', onset: new Date(hst(7)).toISOString(), ends: to ? new Date(to).toISOString() : null, geocode: { UGC: ['HIC007'] }, description: '' } });
  const D = await open({ alerts: [one('Tsunami Advisory', hst(15))] }), day = 'Tsunami Advisory until 3 PM';
  ok(D.strip()[0].text.includes('is in effect until Sun Dec 27, 3 PM.') && !D.list('Beaches').rows.length, `${day}: ${JSON.stringify(D.strip())}`);
  await D.when('evening'); ok(D.list('Beaches').rows.length === 3 && D.strip()[0].text.startsWith('Tsunami Advisory for Kauaʻi.'), `${day}: this evening reads ${D.list('Beaches').text}`);
  // the check fails afterwards: an alert without an end stays up, beside the line that says so
  const E = await open({ alerts: [one('Tsunami Warning')] }); E.day.alerts = null; await E.pass(60 * 6e4);
  ok(E.strip().length === 2 && E.strip()[0].text.startsWith('Tsunami Warning for') && E.strip()[1].text.startsWith('Surf alerts could not be checked.') && !E.list('Beaches').rows.length, `a check that fails under a Tsunami Warning: ${JSON.stringify(E.strip())}`);
  // the all clear: the next answer no longer holds it
  const F = await open({ alerts: [one('Tsunami Warning')] }); F.day.alerts = []; await F.pass(11 * 6e4);
  ok(!F.strip().length && F.list('Beaches').rows.length === 3, `after the all clear: ${JSON.stringify(F.strip())}`);
}

// ---- 19. flood alerts: the days of tests/nws/flood.json, moved to Dec 27 at the same hour. Which alert speaks of which place is asked of the
// guide's own rule (scripts/nws_flood.inc.js, tested in tests/nws/flood.mjs) with the guide's own records, so a pin or a stream that is missing
// from the Dashboard's tables shows
{
  const NAMES = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' }, FLOOD = /Flood (Warning|Advisory|Watch)/;
  const CALL = { 'Flash Flood Warning': 'Keep away from streams', 'Flood Warning': 'Keep away from streams and low ground', 'Flood Advisory': 'Keep out of streams', 'Flood Watch': 'Be ready for streams to rise' };
  const guide = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const recs = name => { const m = guide.match(new RegExp(`^(?:let|const) ${name}\\s*=\\s*\\[`, 'm')), i = m.index + m[0].length - 1; return vm.runInNewContext('(' + guide.slice(i, guide.indexOf('\n];', i) + 2) + ')', { RULES: new Proxy({}, { get: () => () => () => false }), _roughOut: () => false }); };
  const REC = Object.fromEntries([...recs('B').map(x => ['beach:' + x.id, x]), ...recs('HIKES').map(x => ['hike:' + x.id, x]), ...recs('ACTS').map(x => ['act:' + x.id, x]), ...recs('FMARKETS').map(x => ['market:' + x.id, x])]);
  const TOUR = Object.fromEntries(recs('TOURS_LIBRARY').map(t => [t.id, t])), GID = Object.fromEntries([...TODAY.matchAll(/\{ id:'(\w+)', gid:'(\d+)'/g)].map(m => [m[1], m[2]]));
  const days = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/flood.json'), 'utf8')), midnight = hst(24) - 1;
  ok(days.length === 6 && Object.keys(GID).length === 8, 'the flood days or the kinds of tours are not all here');
  for (const d of days) {
    const by = Date.parse(d.now) - hst(10), back = t => t && new Date(Date.parse(t) - by).toISOString(), at = hst(10);
    const alerts = d.features.map(f => ({ ...f, properties: { ...f.properties, onset: back(f.properties.onset), ends: back(f.properties.ends) } }));
    class Then extends Date { constructor(...a) { a.length ? super(...a) : super(at); } static now() { return at; } }
    const rule = vm.createContext({ Date: Then }); vm.runInContext(fs.readFileSync(path.join(ROOT, 'scripts/nws_surf.inc.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'scripts/nws_flood.inc.js'), 'utf8'), rule);
    const floods = rule.nwsFloods({ features: alerts }), rank = a => (a ? rule.nwsFloodRank(a) : 0);
    // the alert at a place of the guide in those hours. One that is one of our beaches answers as that beach
    const there = (key, t0, t1) => { const r = REC[key], x = r.beach_id ? REC['beach:' + r.beach_id] : r; return rule.nwsFlood(floods, { isl: 'kauai', lat: x.lat, lon: x.lon, km: Math.min(12, Math.max(3, (x.length_mi || 0) * 1.609 / (x.shape === 'one way' ? 1 : 2))), wet: !!x.stream }, t0, t1); };
    const wet = key => { const r = REC[key]; return !!(r.beach_id ? REC['beach:' + r.beach_id] : r).stream; };
    for (const isl of Object.keys(NAMES)) {
      const kauai = isl === 'kauai', big = (d.big || {})[isl], halt = big && !/Watch$/.test(big), day = `${d.name}, ${isl}`;
      const own = floods.filter(a => a.to > at && a.from <= at + 864e5 && rule.nwsFloodAt(a, { isl, wet: 1 })), now = own.filter(a => a.from <= at);
      const D = await open({ at, alerts, slug: kauai ? '' : 'a-hotel', island: isl }), out = await always(D, day), strip = D.strip().filter(s => FLOOD.test(s.text)), home = D.home();
      if (!own.length) { ok(!/Flood/.test(out), `${day}: a flood alert of another island, or one that is over, is named: ${(out.match(/.{40}Flood.{60}/) || [''])[0]}`); if (kauai && !big) ok(D.list('Beaches').rows.length === 3 && D.list('Beaches').rows.every(r => r.level === 'good'), `${day}: ${JSON.stringify(D.list('Beaches').rows)}`); continue; }
      ok(strip.length === own.length && own.every(a => strip.some(s => s.text.startsWith(a.ev) && s.text.includes(`${NAMES[isl]}. ${CALL[a.ev]}. A National Weather Service ${a.ev} ${a.from <= at ? 'is in effect' : 'starts'}`) && s.level === (rank(a) > 1 ? 'skip' : 'fair') && s.text.includes('The latest from the Weather Service: weather.gov/hfo.') && s.text.includes(a.area.length ? (kauai ? 'of Kauaʻi' : 'for part of') : `${a.ev} for ${NAMES[isl]}.`))), `${day}: the top says ${JSON.stringify(strip)}`);
      ok(now.every(a => home.includes(`${a.ev} for ${a.area.length ? 'part of ' : ''}${NAMES[isl]}. ${CALL[a.ev]}. A National Weather Service ${a.ev} is in effect`)) && own.every(a => now.includes(a) || !home.includes(a.ev)) && (/Waves/.test(home) || big || /Surf alert/.test(home)), `${day}: Home says "${home}"`);
      ok(own.every(a => D.day && out.includes(a.ev)), `${day}: the printed card or the tab leaves one out`);
      // a warning stands before high surf, an advisory or a watch after it
      const order = D.strip().map(s => (/^(Tsunami|Hurricane|Tropical)/.test(s.text) ? 0 : /^High Surf/.test(s.text) ? 2 : s.level === 'skip' ? 1 : 3)); ok(order.every((x, i) => !i || order[i - 1] <= x), `${day}: the lines stand as ${order}`);
      if (!kauai || halt) continue;

      // every beach, trail, sight and market of the lists, and its note
      for (const [cat, kind, list] of [['beaches', 'beach', 'Beaches'], ['hikes', 'hike', 'Trails'], ['activities', 'act', TABS[3]]]) for (const { id } of DATA[cat]) {
        if (HAZARD.has(id) && kind === 'beach') continue;
        const key = `${kind}:${id}`, a = there(key, at, kind === 'beach' ? at : midnight), next = there(key, at, at + 864e5), n = await D.note(key), row = D.row(list, id), off = D.list(list).off;
        const shut = rank(a) > 1 && kind !== 'beach' || rank(a) > 0 && wet(key), roof = kind === 'act' && (INFO.P[id].tags || []).some(t => t === 'indoor' || t === 'rain_ok');
        const say = `${day}: ${key} (${a ? a.ev : 'nothing'}${wet(key) ? ', by a stream' : ''})`;
        const rests = kind === 'act' && shutAllDay(INFO.P[id].hours, '2026-12-27');   // a Sunday: such a note has no band of the day
        ok(off.includes(NAME[id]) === (shut || rests), `${say}: the line under the list says "${off}"`);
        // off for the day: a beach and a trail for the rest of it, a sight until the alert is over
        const later = D.band().slice(1).includes('good');
        if (rests) ok(!row && n.includes('Closed on Sundays, by the hours on its card.') && !D.band().length, `${say}: shut on Sundays, and the note says "${n.slice(0, 300)}"`);
        else if (shut) ok(!row && !(kind !== 'act' && later) && (later ? /^(Best time|Indoor)/ : /^Not/).test(D.best()), `${say}: ${JSON.stringify(row)} [${D.band()}] "${D.best()}"`);
        else if (rank(a) && !(kind === 'beach' && rank(a) < 0) && !roof) ok(!row || (row.level === 'fair' && row.sub.includes(`${a.ev} in effect`)), `${say}: ${JSON.stringify(row)}`);
        else if (!next) ok(!FLOOD.test(n) && (!row || !FLOOD.test(row.sub)), `${say}: the note or the row names a flood alert: ${(n.match(/.{60}Flood.{60}/) || [''])[0]}`);
        const named = a || next;
        if (named) ok(n.includes(`A National Weather Service ${named.ev} ${named.from <= at ? 'is in effect' : 'starts'}`) && n.includes(wet(key) ? (kind === 'hike' ? 'A stream crosses this trail or runs by it.' : kind === 'beach' || REC[key].beach_id ? 'A stream reaches the sea here' : 'A stream or a river runs by this place.') : named.area.length ? 'the area it covers, or close to it.' : named.ev), `${say}: the note says "${n.slice(0, 400)}"`);
        ok(kind !== 'beach' || rank(a) < 1 || !/Best time: (6 to 9|9 to 11) am/.test(D.best()), `${say}: the best time is one that is over, or one under the alert: "${D.best()}"`);
      }
      // the tours, as in the guide: where the guests meet, the river the kayaks go up, and for a tour that drives a flood warning anywhere
      for (const [id, gid] of Object.entries(GID)) {
        const t = TOUR[gid], pin = t.stream ? { lat: t.stream[0], lon: t.stream[1], wet: true } : t.lat ? { lat: t.lat, lon: t.lon, wet: false } : null;
        const here = pin && rule.nwsFlood(floods, { isl: 'kauai', km: 3, ...pin }, at, midnight), any = pin || t.category === 'water' ? null : rule.nwsFlood(floods, { isl: 'kauai', wet: 1 }, at, midnight), a = here || (rank(any) > 1 ? any : null);
        const n = await D.note('tour:' + id), row = D.row('Tours', id), off = D.list('Tours').off, no = !!t.stream && rank(a) > 1, say = `${day}: tour ${id} (${a ? a.ev : 'nothing'})`;
        ok(off.includes({ kayak: 'Wailua River kayak' }[id] || '-') === no && (!no || (!row && D.band().every(l => l === 'skip') && D.best() === `Not today. ${a.ev} in effect.`)), `${say}: "${off}" [${D.band()}] "${D.best()}"`);
        ok(!!a === FLOOD.test(n) && (!a || no || (n.includes(`${a.ev} in effect. Ask the operator before you book.`) && (!row || row.level === 'fair'))), `${say}: ${JSON.stringify(row)} "${n.slice(0, 200)}"`);
      }
      const card = await D.print(); ok(own.every(a => card.includes(`Kauaʻi. ${CALL[a.ev]}.`)), `${day}: the printed card says "${card.slice(0, 400)}"`);
    }
  }

  // the first day of the file by name: what is off, what is gold, and the shores
  const move = f => ({ ...f, properties: { ...f.properties, onset: new Date(hst(9.2)).toISOString(), ends: new Date(hst(12.25)).toISOString() } }), day = 'a warning over Hanalei until 12:15';
  const D = await open({ at: hst(10), alerts: [move(days[0].features[0])], events: [{ id: 9, title: 'Hula by the bay', start: '2026-12-27T17:00:00-10:00', end: '2026-12-27T20:00:00-10:00', venue: { name: 'The pier', city: 'Hanalei', lat: 22.21, lon: -159.5 } }, { id: 8, title: 'Slack key', start: '2026-12-27T17:00:00-10:00', end: '2026-12-27T20:00:00-10:00', venue: { name: 'The hall', city: 'Kōloa', lat: 21.905, lon: -159.465 } }] });
  ok(D.strip()[0].text.startsWith('Flash Flood Warning on the north and west sides of Kauaʻi. Keep away from streams.') && D.strip()[0].text.includes('until Sun Dec 27, 12:15 PM.') && D.strip()[0].text.includes('Keep guests away from trails, streams and waterfalls there.'), `${day}: ${JSON.stringify(D.strip())}`);
  ok(D.wheel().North.level === 'fair' && /ft, Flash Flood Warning$/.test(D.wheel().North.text) && D.wheel().South.level === 'good' && !/Flood/.test(D.wheel().South.text), `${day}: ${JSON.stringify(D.wheel())}`);
  ok(D.list('Beaches').off === `Not today: ${NAME.hanalei} (Flash Flood Warning).` && D.list('Beaches').rows.map(r => r.id).join() === 'salt_pond,poipu,kekaha', `${day}: ${D.list('Beaches').text}`);
  ok(!D.row('Trails', 'kalalau_2mi') && D.list('Trails').off.includes(NAME.kalalau_2mi) && D.row('Trails', 'canyon').level === 'good', `${day}: ${D.list('Trails').text}`);
  ok(!D.list('Events').rows.some(r => r.id === '9') && D.list('Events').rows.some(r => r.id === '8'), `${day}: the events are ${JSON.stringify(D.list('Events').rows)}`);
  const lookout = await D.note('act:hanalei_lookout'); ok(D.band().join() === 'good,skip,skip,good,good' && D.best().startsWith('Best time: 2 to 4 pm. Flash Flood Warning for part of the day.') && lookout.includes('Flash Flood Warning. Keep away from streams'), `${day}: the lookout reads [${D.band()}] "${D.best()}"`);
  await D.note('beach:hanalei'); ok(D.band().join() === 'good,skip,skip,skip,skip' && D.best() === 'Not a swim day here. Flash Flood Warning.', `${day}: Hanalei reads [${D.band()}] "${D.best()}"`);
  await D.note('beach:anini'); ok(D.band().join() === 'good,fair,fair,good,good' && D.best().startsWith('Best time: 2 to 4 pm.'), `${day}: ʻAnini reads [${D.band()}] "${D.best()}"`);
  await D.when('evening'); ok(D.row('Trails', 'awaawapuhi') || D.list('Trails').rows.length === 2, `${day}: this evening the trails are ${D.list('Trails').text}`); ok(!/Flash Flood/.test(D.list('Trails').off), `${day}: this evening a trail is off for an alert that is over by then`);
  // the feed is down: the warning stays up until its own end, and the weather feed down says it as well
  await D.when('now'); D.day.alerts = null; await D.pass(60 * 6e4); ok(D.strip().length === 2 && D.strip()[0].text.startsWith('Flash Flood Warning') && D.strip()[1].text.startsWith('Surf alerts could not be checked.'), `${day}, then no answer: ${JSON.stringify(D.strip())}`);
  // sights a hotel put first are at the top of their list on a dry day, and not in green under an advisory
  const own = ['wailua_falls', 'opaekaa_falls', 'wailua_heiau'], level = d => own.map(id => (d.row(TABS[3], id) || {}).level === 'good').join();
  const dry = level(await open({ at: hst(10), feature: own })), wetter = level(await open({ at: hst(10), alerts: [move(days[0].features[1])], feature: own }));
  ok(dry === 'true,true,true' && wetter === 'false,false,false', `sights a hotel put first, in green on a dry day ${dry}, under an advisory over Wailua ${wetter}`);
  const E = await open({ at: hst(10), wx: null, alerts: [move(days[0].features[0])] }); ok(E.strip().length === 1 && E.list('Trails').off.includes(NAME.kalalau_2mi) && E.home().includes('Flash Flood Warning for part of Kauaʻi.'), `${day}, no weather: ${E.list('Trails').text}`);
  // two valleys at the same hours are one line, and a second one of its kind does not say again what to do
  const other = (lon, to) => { const f = structuredClone(days[0].features[1]); f.geometry.coordinates[0] = f.geometry.coordinates[0].map(([x, y]) => [x + lon, y - .1]); f.properties.event = 'Flash Flood Warning'; const m = move(f); m.properties.ends = new Date(to).toISOString(); return m; };
  const T = await open({ at: hst(10), alerts: [move(days[0].features[0]), other(-.08, hst(12.25))] }); ok(T.strip().length === 1 && /^Flash Flood Warning (for Kauaʻi|on the north, .*sides of Kauaʻi)\./.test(T.strip()[0].text), `two valleys: ${JSON.stringify(T.strip())}`);
  const U = await open({ at: hst(10), alerts: [move(days[0].features[0]), other(-.08, hst(14))] }); ok(U.strip().length === 2 && U.strip()[0].text.includes('higher ground') && U.strip()[0].text.includes('until Sun Dec 27, 2 PM.') && !U.strip()[1].text.includes('higher ground') && U.strip()[1].text.includes('until Sun Dec 27, 12:15 PM.'), `two ends: ${JSON.stringify(U.strip())}`);
}

// ---- 20. the best time is one that is still to come. At 3 PM the green morning of a beach is over
{
  const w = weather(), D = await open({ at: hst(15), wx: w }); await D.note('beach:hanalei'); ok(D.best().startsWith('Best time: 2 to 4 pm.'), `at 3 PM Hanalei reads "${D.best()}"`);
  const late = weather(); late.s.hourly.time.forEach((t, i) => { if (+t.slice(11, 13) >= 14) late.s.hourly.wave_height[i] = 14; });
  const E = await open({ at: hst(15), wx: late }); await E.note('beach:hanalei'); ok(E.band()[0] === 'good' && E.band()[4] === 'skip' && E.best() === 'Not a swim day here. Big surf for the rest of the day.', `surf that rises after 2 PM: [${E.band()}] "${E.best()}"`);
  const N = await open({ at: hst(21) }); await N.note('beach:hanalei'); ok(N.best().startsWith('Best time: 6 to 9 am.'), `after dark, with the whole day over: "${N.best()}"`);
}

// ---- 21. the sea off each shore. Until Dec 27 2026 every beach was read at the one point off Līhuʻe, so with 10 feet off the north shore
// and 1 foot there Hanalei read flat. The hours come in an answer of their own. Without it a band counts the shore as it reads now
{
  const sides = (north, south = 1, rest = 1) => ({ 'North Shore': weather({ ft: north, dir: 0, per: 14 }).s, 'South Shore': weather({ ft: south, dir: 180, per: 14 }).s, 'East Side': weather({ ft: rest }).s, 'West Side': weather({ ft: rest, dir: 270 }).s });
  const drops = s => { for (const { hourly: h } of Object.values(s)) h.time.forEach((t, i) => { if (+t.slice(11, 13) >= 14) for (const k of ['wave_height', 'swell_wave_height', 'wind_wave_height']) h[k][i] = 1; }); return s; };   // from 2 PM on 1 foot
  const now = s => ({ ...weather(), sm: Object.fromEntries(Object.entries(s).map(([r, x]) => [r, x.current])) }), byHour = s => ({ at: '', h: Object.fromEntries(Object.entries(s).map(([r, x]) => [r, x.hourly])) });
  const big = drops(sides(10)), all = drops(sides(12, 12, 12));
  const D = await open({ wx: now(big), hours: byHour(big) }), day = '10 feet off the north shore'; await always(D, day);
  ok(D.wheel().North.level === 'skip' && D.wheel().North.text === 'North shore: up to 11.2 ft' && ['South', 'East', 'West'].every(s => D.wheel()[s].level === 'good'), `${day}: the wheel is ${JSON.stringify(D.wheel())}`);
  ok(D.list('Beaches').rows.every(r => r.level === 'good' && EXP[r.id].sh !== 'North Shore'), `${day}: the beaches are ${JSON.stringify(D.list('Beaches').rows)}`);
  const note = await D.note('beach:hanalei'); ok(/Big surf ?, 11\.2 ft on this shore right now/.test(note) && D.band().join() === 'skip,skip,skip,good,good' && D.best().startsWith('Best time: 2 to 4 pm.'), `${day}: Hanalei reads [${D.band()}] "${D.best()}" ${note.slice(0, 160)}`);
  await D.note('beach:kalapaki'); ok(D.band().every(l => l === 'good'), `${day}: Kalapakī reads [${D.band()}]`);
  ok(D.asked.filter(u => u === '/api/wx?k=hours&island=kauai').length === 1, `${day}: asked ${D.asked}`);
  ok(/Waves 1 ft 7s period, off Līhuʻe/.test(D.home()) && /Waves 1 ft 7s period, off Līhuʻe/.test(D.top()) && /Waves 1 ft off Līhuʻe, swell/.test(await D.print()), `${day}: the one reading does not say where it is from: ${D.home()}`);
  const E = await open({ wx: now(big) }); await E.note('beach:hanalei'); ok(E.band().every(l => l === 'skip') && E.best() === 'Not a swim day here. Big surf through the day.', `${day}, no hours: Hanalei reads [${E.band()}] "${E.best()}"`);
  const B = await open({ wx: now(all), hours: byHour(all) }), boat = await B.note('tour:napali'); ok(!/Nā Pali boat and snorkel Good/.test(boat) && B.band()[0] !== 'good' && B.band()[3] === 'good', `12 feet on every side: the boat reads [${B.band()}] ${boat.slice(0, 90)}`);
  // A boat goes by the sides it sails: 951413 in the west and north, 507192 in the east and south, and the kayak by none
  for (const [what, s, want] of [['north', sides(10), 'skip good good'], ['south', sides(1, 10), 'good skip good'], ['west', { ...sides(1), 'West Side': weather({ ft: 10, dir: 270 }).s }, 'skip good good'], ['east', { ...sides(1), 'East Side': weather({ ft: 10, dir: 90 }).s }, 'good skip good'], ['west, 5 feet', { ...sides(1), 'West Side': weather({ ft: 5, dir: 270 }).s }, 'fair good good']]) {
    const T = await open({ at: hst(10), wx: now(s), hours: byHour(s) }), lv = [], band = [];
    for (const [id, n] of [['napali', 'Nā Pali boat and snorkel'], ['sail', 'Sunset sail'], ['kayak', 'Wailua River kayak']]) { const m = new RegExp(`${n} (Good|Maybe|Skip)`).exec(await T.note('tour:' + id)); lv.push({ Good: 'good', Maybe: 'fair', Skip: 'skip' }[m && m[1]]); band.push(T.band().at(-1)); }
    ok(lv.join(' ') === want && band[0] === lv[0] && band[1] === lv[1], `10 feet off the ${what} side: the boats read ${lv.join(' ')}, their last stretch ${band.join(' ')}`);
  }
  // Without a reading no boat is offered, whatever the wave feed left out
  const none = weather(); for (const k of Object.keys(none.s.current)) if (/wave/.test(k)) none.s.current[k] = null; for (const k of Object.keys(none.s.hourly)) if (/wave/.test(k)) none.s.hourly[k] = none.s.hourly[k].map(() => null);
  const N = await open({ at: hst(10), wx: none }); for (const id of ['napali', 'sail']) { const n = await N.note('tour:' + id); ok(!/ Good\b/.test(n.slice(0, 60)) && !N.band().includes('good'), `no surf reading: the boat ${id} reads [${N.band()}] ${n.slice(0, 200)}`); }
  const F = await open({ wx: now(sides(1, 6)) }); ok(F.wheel().South.level === 'skip' && F.wheel().North.level === 'good', `6 feet off the south shore: ${JSON.stringify(F.wheel())}`);
  const G = await open({ slug: 'x', island: 'maui', wx: now(big) }); ok(!G.asked.some(u => /k=hours/.test(u)) && /off Kahului/.test(G.top()), `Maui: asked ${G.asked}, ${G.top().slice(0, 200)}`);
}

// ---- 22. opening hours. Until Dec 28 2026 the tab read the Kauaʻi Museum as good for a rainy Sunday, when it is shut, and called a market open on a
// holiday. A place that its card calls shut on this weekday or holiday, or for the rest of the day, is in no list and in the line under it
{
  const ACTS = TABS[3], at = (day, hour) => Date.parse(`${day}T00:00:00-10:00`) + hour * 36e5, off = (D, id, why) => D.list(ACTS).off.includes(NAME[id]) && new RegExp(`${NAME[id]}[^()]*\\(${why}\\)`).test(D.list(ACTS).off);
  const mus = 'kauai_museum', all = DATA.activities.map(a => a.id), count = { shut: 0, open: 0 };
  // every place on every day of two weeks and on the holidays of a year, by the guide's own rule
  for (const day of ['2026-11-26', ...[...Array(14).keys()].map(i => new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10)), '2027-01-18', '2027-07-04', '2027-07-05', '2027-11-25', '2027-12-24']) {
    const D = await open({ at: at(day, 10) }), line = D.list(ACTS).off;
    for (const id of all) { const shut = shutAllDay(INFO.P[id].hours, day); count[shut ? 'shut' : 'open']++; ok(line.includes(NAME[id]) === shut && !(shut && D.row(ACTS, id)), `${day}: ${id} (${INFO.P[id].hours}) ${JSON.stringify(D.row(ACTS, id))} "${line}"`); }
  }
  ok(count.shut > 45 && count.open > 300, `the days hold ${JSON.stringify(count)}`);
  const sun = await open({ at: at('2026-12-27', 10), wx: weather({ rain: 12, chance: 90 }), feature: [mus] }); ok(off(sun, mus, 'closed on Sundays'), `a rainy Sunday: ${sun.list(ACTS).text}`);
  const say = await sun.note('act:' + mus); ok(/ Closed\b/.test(say.slice(0, 120)) && say.includes('Closed on Sundays, by the hours on its card.') && !/good call in the rain/.test(say), `a rainy Sunday, the note on the museum: "${say.slice(0, 300)}"`);
  const mon = await open({ at: at('2026-12-28', 10), wx: weather({ rain: 12, chance: 90 }), feature: [mus] }); ok(mon.row(ACTS, mus)?.level === 'good', `a rainy Monday: ${mon.list(ACTS).text}`);
  // it shuts at 4 on a weekday and at 2 on a Saturday
  const late = await open({ at: at('2026-12-28', 16.5), feature: [mus] }); ok(off(late, mus, 'closed for the day'), `Monday at 4:30: ${late.list(ACTS).off}`);
  const sat = await open({ at: at('2026-12-26', 13.5), feature: [mus] }); ok(sat.row(ACTS, mus), `Saturday at 1:30: ${sat.list(ACTS).off}`);
  await sat.when('evening'); ok(off(sat, mus, 'closed by then') && !sat.list(ACTS).off.includes(NAME.anaina_hou), `Saturday, this evening: ${sat.list(ACTS).off}`);
  // a holiday that the card names, and one that it does not
  const xmas = await open({ at: at('2026-12-25', 10), feature: [mus, 'kilauea_lighthouse', 'spouting_horn'] });
  ok(off(xmas, 'kilauea_lighthouse', 'closed for the holiday') && xmas.row(ACTS, 'spouting_horn')?.level === 'good', `Christmas Day: ${xmas.list(ACTS).text}`);
  const museum = await xmas.note('act:' + mus); ok(xmas.row(ACTS, mus)?.level !== 'good' && !xmas.list(ACTS).off.includes(NAME[mus]) && museum.includes('Today: It is Christmas Day: check its hours before you send anyone.'), `Christmas Day at the museum: ${JSON.stringify(xmas.row(ACTS, mus))} ${museum.slice(0, 400)}`);
  ok(!(await xmas.note('act:spouting_horn')).includes('Christmas'), 'Christmas Day at Spouting Horn, which is always open: the note speaks of the hours');
  // the markets: Keālia runs on Mondays and Fridays from 3 to 6, and New Year's Day 2027 is a Friday
  const fm = 'market:fm_kealia_farm', row = async (day, hour) => { const D = await open({ at: at(day, hour), feature: ['fm_kealia_farm'] }); return { ...D.row('Farmers&rsquo; markets', 'fm_kealia_farm'), note: await D.note(fm), off: D.list('Farmers&rsquo; markets').off }; };
  for (const hour of [9, 16]) { const m = await row('2027-01-01', hour); ok(m.level === 'fair' && m.label === 'Ask first' && m.note.includes('Monday and Friday, 3 pm to 6 pm. That is today. It is New Year’s Day, and some markets skip a holiday. Ask the market before you send anyone.') && !/Open now/.test(m.note), `New Year's Day at ${hour}: ${JSON.stringify(m).slice(0, 700)}`); }
  const eve = await row('2026-12-31', 9), week = await row('2027-01-08', 16), over = await row('2027-01-01', 19);
  ok(eve.label === 'Fri' && eve.note.includes('Next on Friday. That is New Year’s Day, when some markets stay shut.'), `the day before: ${JSON.stringify(eve).slice(0, 500)}`);
  ok(week.level === 'good' && week.label === 'Open now' && !/holiday|New Year/.test(week.note), `a week later: ${JSON.stringify(week).slice(0, 500)}`);
  ok(!over.level, `New Year's Day at 7 PM: ${JSON.stringify(over).slice(0, 400)}`);
  // "That is today" goes by the day in Hawaiʻi, whatever zone the browser is in: run.mjs in New York reads the same
  ok(week.note.includes('That is today.') && !eve.note.includes('That is today.'), `the note says on which day it is: ${week.note.slice(0, 500)}`);
}

if (fails.length) { console.log(`${fails.length} of ${ran} checks failed`); for (const f of fails) console.log('  ' + f); process.exit(1); }
console.log(`PASS  the Dashboard's Today tab and Home card, ${ran} checks on made up days`);
