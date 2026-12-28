/* The copies of the guide's Kauaʻi records on other pages of ours, refreshed from the records: the Dashboard, the pick list of the creator
 * page and the two older copies of the app.
 *
 *   node scripts/build_dashboard_places.mjs           write dashboard.html, creator-pois.json, steward.html and p/demo.html
 *   node scripts/build_dashboard_places.mjs --check   say whether the copies are current, write nothing
 *
 * dashboard.html carries three one line tables copied from index.html: EXP and INFO, which the Today
 * tab prints for the front desk (lifeguard hours, parking, what to watch for, opening hours), and DATA,
 * the list on the Places tab. Typed or pasted copies went stale: on Dec 26 2026 ten of 21 beaches had old
 * lifeguard hours. This writes every value again from the record with the same id. A place the map no
 * longer has comes out of all three. The tables list a part of the guide: a new place is added by hand,
 * its id alone is enough ({"id":"x"} in DATA, "x":{"k":"food"} in INFO.P), and this fills in the rest.
 * A park the County closed (park_closed), a trail the State closed (status) and the Weather Service zone of each
 * beach (z) come along, and the desk reads them before the weather: node tests/dashboard/run.mjs. So do the stream
 * a flood alert is about (stream) and, in TOUR_AT, where the guests of each kind of tour meet and which shores a boat runs along.
 * creator-pois.json, the pick list of creator-dash.html on three islands, is kept the same way.
 *
 * steward.html and p/demo.html are older copies of the app that partners are shown. Their Kauaʻi lists are the map's own, word for word, and so
 * are the tour rules (which day a tour runs, what an alert does to it). Until Dec 27 2026 they were typed in once: a park the County had closed
 * was a stop of a day plan there, and five farmers markets that had stopped were on the map. What the older code does with a closed park, trail
 * or shop is in scripts/nws_surf_copies.inc.js. node tests/nws/copies.mjs opens every card.
 * Run it after any change to a Kauaʻi record. scripts/test_pins.py runs the check.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const file = path.join(root, 'dashboard.html');
const app = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const before = fs.readFileSync(file, 'utf8');

const list = (name) => {
  const m = app.match(new RegExp(`^(?:let|const) ${name}\\s*=\\s*\\[`, 'm'));
  if (!m) throw new Error('build_dashboard_places: no ' + name + ' in index.html');
  const from = m.index + m[0].length - 1, to = app.indexOf('\n];', from) + 2;
  return vm.runInNewContext('(' + app.slice(from, to) + ')', { RULES: new Proxy({}, { get: () => () => () => false }), _roughOut: () => false });
};
const by = (...names) => Object.fromEntries(names.flatMap(list).map((r) => [r.id, r]));
// north swell bending onto a west beach: the beaches swellFloor() in index.html covers, by any way their water is open to swell
const BEND = vm.runInNewContext('(' + app.match(/const BEND=(\{.*\});/)[1] + ')');
const bends = (b) => !!BEND.shores[b.r] && !b.reef && b.morph !== 'lagoon' && [b.facing].concat(b.swell_facing ?? []).some((f) => f >= BEND.faceLo && f <= BEND.faceHi);
// the Weather Service forecast zone of each beach, and the zones of each island
const NWS_ZONE = vm.runInNewContext('(' + app.match(/^const BEACH_NWS_ZONE=(\{.*\});/m)[1] + ')');
const ISLAND_ZONES = vm.runInNewContext('(' + app.match(/^var GATE_ZONES = (\{.*?\});/m)[1] + ')');
const BEACH = by('B'), TRAIL = by('HIKES'), RIP = by('CHANNELS'), TOUR = by('TOURS_LIBRARY');
const PLACE = by('ACTS', 'FMARKETS', 'FOODS', 'FOOD_TRUCKS', 'DRINKS', 'GAS_STATIONS', 'LOCAL_CRAFTS', 'GROCERIES', 'VENUES');
// a park that is one of our beaches lies by the stream of that beach
for (const p of Object.values(PLACE)) if (p.beach_id && BEACH[p.beach_id].stream) p.stream = true;

// one table: the line that starts with `var NAME = ` and holds nothing else
const table = (html, name) => {
  const m = html.match(new RegExp(`^  var ${name} = (\\{.*\\});$`, 'm'));
  if (!m) throw new Error('build_dashboard_places: no line "var ' + name + '" in dashboard.html');
  return m;
};
const has = (v) => v !== undefined && v !== null && v !== '' && v !== false;
const small = (v) => (v === true ? 1 : v);
const copy = (rec, fields, first) => {
  const out = { ...first };
  for (const f of fields) if (has(rec[f])) out[f] = small(rec[f]);
  return out;
};

const INFO_BEACH = ['park_closed', 'caution', 'tip', 'parking', 'lg_hours', 'photo', 'photo_credit', 'depth', 'water_temp', 'lat', 'lon', 'sandy', 'name'];
const INFO_TRAIL = ['status', 'stream', 'shape', 'difficulty', 'tip', 'warning', 'parking', 'photo', 'photo_credit', 'length_mi', 'elevation_ft', 'duration_hr', 'lat', 'lon', 'name'];
const INFO_PLACE = ['park_closed', 'stream', 'beach_id', 'name', 'r', 'type', 'day', 'days', 'start_min', 'end_min', 'also', 'hours', 'address', 'parking', 'tip', 'phone', 'lat', 'lon'];

let html = before;
const gone = [];
const swap = (name, value) => { const m = table(html, name); html = html.slice(0, m.index) + `  var ${name} = ${value};` + html.slice(m.index + m[0].length); };

swap('ZONES', JSON.stringify(ISLAND_ZONES));

// EXP: what the desk works out a beach's call from
const exp = vm.runInNewContext('(' + table(html, 'EXP')[1] + ')');
swap('EXP', '{' + Object.keys(exp).filter((id) => BEACH[id] || (gone.push('beach ' + id), false)).map((id) => {
  const b = BEACH[id], on = (k, v) => (v ? `,${k}:1` : ''), good = (b.intents || []).join(',');
  if (!NWS_ZONE[id]) throw new Error('build_dashboard_places: no Weather Service zone for ' + id);
  return `${id}:{f:${b.facing}${b.swell_facing == null ? '' : `,sf:${JSON.stringify(b.swell_facing)}`},sh:'${b.swell_side || b.r}',z:'${NWS_ZONE[id]}'${on('reef', b.reef)}${on('stream', b.stream)},rmm:${b.rain_mm}${on('kid', b.kid)}${on('tidal', b.tidal)}${on('west', b.west)}${on('bend', bends(b))},lg:'${b.lg}'${good ? `,i:'${good}'` : ''}}`;
}).join(',') + '}');

// INFO: what the desk prints
const info = JSON.parse(table(html, 'INFO')[1]);
const fresh = (old, recs, fields, kind) => Object.fromEntries(Object.keys(old)
  .filter((id) => recs[id] || (gone.push(kind + ' ' + id), false))
  .map((id) => [id, copy(recs[id], old[id].k === 'act' ? [...fields, 'tags'] : fields, old[id].k ? { k: old[id].k } : {})]));
swap('INFO', JSON.stringify({
  B: fresh(info.B, BEACH, INFO_BEACH, 'beach'), H: fresh(info.H, TRAIL, INFO_TRAIL, 'trail'), P: fresh(info.P, PLACE, INFO_PLACE, 'place'),
}));

// TOUR_AT: of each tour the desk has a kind for its pin, or the river it goes up, for the flood alerts, and the shores a boat runs along
swap('TOUR_AT', JSON.stringify(Object.fromEntries([...html.matchAll(/^    \{ id:'\w+', gid:'(\d+)'/gm)].map(([, gid]) => {
  if (!TOUR[gid]) throw new Error('build_dashboard_places: no tour ' + gid + ' in index.html');
  return [gid, copy(TOUR[gid], ['category', 'lat', 'lon', 'stream', 'sea'])];
}))));

// DATA: the Places tab. h and why are the Dashboard's own (a hazard the host may not recommend); the rest is the record's
const data = JSON.parse(table(html, 'DATA')[1]);
const SRC = { beaches: BEACH, hikes: TRAIL, channels: RIP };
swap('DATA', JSON.stringify(Object.fromEntries(Object.entries(data).map(([key, rows]) => [key, key === 'stays' ? rows : rows
  .filter((r) => (SRC[key] || PLACE)[r.id] || (gone.push(key + ' ' + r.id), false))
  .map((r) => {
    const rec = (SRC[key] || PLACE)[r.id], out = { id: r.id, n: rec.name };
    if (rec.r) out.r = rec.r;
    if (key === 'beaches' && rec.lg !== 'none') out.lg = rec.lg;
    for (const k of Object.keys(r)) if (!(k in out) && k !== 'r' && k !== 'lg') out[k] = r[k];
    return out;
  })]))));

// creator-pois.json: id, name and region of the places a creator can pick
const pickFile = path.join(root, 'creator-pois.json'), picksBefore = fs.readFileSync(pickFile, 'utf8');
const KIND = { beaches: 'beaches', hikes: 'hikes', acts: 'acts', foods: 'foods', crafts: 'local_crafts' };
const records = (isl) => {
  if (isl === 'kauai') return { beaches: BEACH, hikes: TRAIL, acts: by('ACTS'), foods: by('FOODS', 'DRINKS', 'FOOD_TRUCKS'), local_crafts: by('LOCAL_CRAFTS') };
  const ctx = { window: { ISLANDS: { [isl]: {} } }, RULES: new Proxy({}, { get: () => () => () => false }), console };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'data', isl + '.js'), 'utf8'), ctx);
  const d = ctx.window.ISLANDS[isl].data, ids = (...k) => Object.fromEntries(k.flatMap((x) => d[x] || []).map((r) => [r.id, r]));
  return { beaches: ids('beaches'), hikes: ids('hikes'), acts: ids('acts'), foods: ids('foods', 'drinks', 'food_trucks'), local_crafts: ids('local_crafts') };
};
const picks = JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(picksBefore)).map(([isl, kinds]) => {
  const recs = records(isl);
  return [isl, Object.fromEntries(Object.entries(kinds).map(([k, rows]) => [k, rows
    .filter((r) => recs[KIND[k]][r.id] || (gone.push(isl + ' ' + k + ' ' + r.id), false))
    .map((r) => ({ id: r.id, name: recs[KIND[k]][r.id].name, region: recs[KIND[k]][r.id].r }))]))];
}))) + (picksBefore.endsWith('\n') ? '\n' : '');

// The older copies of the app: a list, or the tours with the rules in front of them, from its first line to its last
const LISTS = ['B', 'P', 'CHANNELS', 'HIKES', 'ACTS', 'FMARKETS', 'FOODS', 'GAS_STATIONS', 'LOCAL_CRAFTS', 'GROCERIES', 'DRINKS', 'WALKS', 'PLAN_BIKE'];
const span = (text, name, first = name) => {
  const m = text.match(new RegExp(`^(let|const) ${first}\\s*=\\s*(?=[[{])`, 'm')), list = m && text.slice(m.index).match(new RegExp(`^(?:let|const) ${name}\\s*=\\s*([[{])`, 'm'));
  if (!list) return null;
  const from = m.index + m[0].length;
  return { from, to: text.indexOf(list[1] === '[' ? '\n];' : '\n};', m.index + list.index) + 3 };
};
// how the days and hours of a market are read, which stands right before the markets are drawn
const markets = (text) => { const to = text.indexOf('let mktMkrs={};'), from = text.indexOf('// WHEN A MARKET RUNS.'); return { from: from < 0 ? to : from, to }; };
const copies = ['steward.html', 'p/demo.html'].map((name) => {
  const old = fs.readFileSync(path.join(root, name), 'utf8'); let text = old;
  for (const args of [...LISTS.map((n) => [n]), ['TOURS_LIBRARY', 'RULES']]) {
    const here = span(text, ...args), map = span(app, ...args);
    if (!map || (!here && !['WALKS', 'PLAN_BIKE'].includes(args[0]))) throw new Error('build_dashboard_places: no ' + args[0] + ' in ' + (map ? name : 'index.html'));
    if (here) text = text.slice(0, here.from) + app.slice(map.from, map.to) + text.slice(here.to);
  }
  const here = markets(text), map = markets(app);
  text = text.slice(0, here.from) + app.slice(map.from, map.to) + text.slice(here.to);
  return { name, text, same: text === old };
});

const stale = [...(html === before ? [] : ['dashboard.html']), ...(picks === picksBefore ? [] : ['creator-pois.json']), ...copies.filter((c) => !c.same).map((c) => c.name)];
const out = [...new Set(gone)].join(', ');
if (process.argv.includes('--check')) {
  console.log(!stale.length ? 'dashboard.html, creator-pois.json, steward.html and p/demo.html match the records' : stale.join(', ') + ': old copies of the records. Run node scripts/build_dashboard_places.mjs' + (out ? '. No longer on the map: ' + out : ''));
  process.exit(stale.length ? 1 : 0);
}
fs.writeFileSync(file, html);
fs.writeFileSync(pickFile, picks);
for (const c of copies) fs.writeFileSync(path.join(root, c.name), c.text);
console.log(!stale.length ? 'dashboard.html, creator-pois.json, steward.html and p/demo.html were current' : 'written: ' + stale.join(', ') + (out ? '. Taken out: ' + out : ''));
