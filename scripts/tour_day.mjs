// The boat and helicopter pages in /<island>/tours/: how today and the next six days look. The words are in scripts/tour_day.inc.js.
// The call is the app's own. This takes the functions out of index.html and the rules off the tour cards (TOURS_LIBRARY there, tours in
// data/*.js), so a changed limit on a card changes the page too. tests/tours/day.mjs holds the two together.
//
//   node scripts/tour_day.mjs           reads {now, px: {point: answer of /api/wx?k=live or null}, alerts: {at, features} or null} on stdin
//                                       and prints {page: {html, book, lead}}. A page whose weather was not read is left out
//   node scripts/tour_day.mjs --asset   writes assets/tour-day.js, the answer for the browser
//   node scripts/tour_day.mjs --check   exits 1 when that file is out of date
//   node scripts/tour_day.mjs --pages   prints the pages, their limits and the addresses of their readings, for scripts/build_tour_day_pages.py
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
const at = (f) => new URL('../' + f, import.meta.url), read = (f) => readFileSync(at(f), 'utf8');
const app = read('index.html');
const between = (from, to) => { const i = app.indexOf(from), j = app.indexOf(to, i + from.length); if (i < 0 || j < 0) throw new Error('tour_day: not in index.html: ' + from); return app.slice(i, j); };
const func = (n) => between(`\nfunction ${n}(`, '\n}\n') + '\n}\n';
const line = (n, w = 'function') => { const m = app.match(new RegExp(`^${w} ${n}\\b.*$`, 'm')); if (!m) throw new Error('tour_day: not in index.html: ' + n); return m[0] + '\n'; };

// THE APP'S FUNCTIONS. window, NWS and FORECAST are local names here, so nothing of a page is touched.
const FORECAST_MAP = between('FORECAST = wd.time.slice(_k0, _k0 + 7).map(', '\n      });').replace('FORECAST = ', 'return ') + '\n      });\n';
const CODE = `var window={},ACTIVE={},NWS={list:[],floods:[],ok:false},FORECAST=null,B=[],BEACH_NWS_ZONE={},SNAP={};
function nwsUn(){return NWS.ok?'':'x';}
// j: the answer of /api/wx?k=alerts. An error can carry the last good list (last): its alerts are named, and the check counts as failed.
function tdAlerts(j){
  var fresh=j&&Array.isArray(j.features)&&!(Date.now()-Date.parse(j.at)>27e5),d=fresh?j:j&&j.last||j,l=nwsRead(d),f=nwsFloods(d),left=function(a){return a.to>Date.now();};
  NWS={list:(l||[]).filter(left),floods:(f||[]).filter(left),ok:!!(fresh&&l&&f)};
}
` + read('scripts/nws_surf.inc.js') + read('scripts/nws_flood.inc.js')
  + between('const FEED_CAL = {', '\n};') + '\n};\n' + line('SURF_UNAVAILABLE', 'const') + ['EXPOSURE_FLOOR', 'BEND', 'REEF', 'NWS_AHEAD'].map((n) => {
    const m = app.match(new RegExp(`^const [^\\n]*\\b${n} ?=[^\\n]*$`, 'm')); if (!m) throw new Error('tour_day: no ' + n); return m[0] + '\n'; }).filter((x, i, l) => l.indexOf(x) === i).join('')
  + line('hCal') + line('proj') + ['swellFloor', 'reefFactor', 'eff', 'effShore', 'shoreDay', 'streamQOver', 'hstNow', 'nwsWhen', '_floodP', 'nwsBig', '_nwsDay', 'nwsAhead', 'pcHnow',
    '_tourRuns', '_tourSurf', '_tourFlood', '_tourSea', '_tourAt', '_tourCall', '_matchTour', 'matchTour', 'nwsFloodArea'].map(func).join('')
  + ['nwsHalt', 'nwsStarts', '_nwsB', 'nwsFor', 'nwsFloodFor', '_seaShores', '_tourHour', '_tourDay'].map((n) => line(n)).join('') + between('const RULES = {', '\n};') + '\n};\n'
  + `function tdForecast(_px){
  const wd=_px.w.daily,sd=_px.s&&_px.s.daily,dayNames=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],_k0=wd.time.indexOf(_px.w.current.time.slice(0,10));
  ${FORECAST_MAP}}
`;

// THE TOURS, with each rule as [name, limit, level, reason].
const RULE = new Proxy({}, { get: (_, n) => (...a) => ({ n, a }) });
const lib = { kauai: vm.runInNewContext(`const _roughOut={n:'rough',a:[]};(${between('let TOURS_LIBRARY = [', '\n];').slice('let TOURS_LIBRARY = '.length)}\n])`, { RULES: RULE }) };
for (const k of ['maui', 'oahu', 'hawaii']) {
  const c = { ISLANDS: { [k]: {} }, RULES: RULE }; c.window = c; vm.runInNewContext(read(`data/${k}.js`), c); lib[k] = c.ISLANDS[k].data.tours;
}
const tour = (k, id) => {
  const t = lib[k].find((x) => x.id === id);
  if (!t) throw new Error(`tour_day: tour ${id} is not on ${k}`);
  return { id, category: t.category, title: t.title, place: t.place, lat: t.lat, lon: t.lon, runs: t.runs, sea: t.sea, rules: t.rules.map((r) => [r.if.n, r.if.a, r.level, r.reason]), default: t.default };
};
const row = (k, id, name, short, head, more = {}) => ({ name, short, head, at: k, tour: tour(k, id), ...more });
// A flight goes by the weather where it starts. The Hilo card in the app reads Kona, so its plain day is only a "maybe"; here Hilo is read itself.
const FLY = tour('kauai', '408685').default, fly = (k, id, name, short, head, point) => { const t = tour(k, id); return { name, short, head, at: point, tour: { ...t, default: FLY } }; };
// Kahului and Kona have no helicopter tour of ours. Their rules are those of the other flights, and no tour is offered.
const bare = (name, short, head, point, lat, lon) => ({ name, short, head, at: point, tour: { id: '', category: 'air', title: '', place: '', lat, lon, rules: tour('oahu', '163488').rules, default: FLY } });

// Where the weather is read: the app's own point of the island, and Hilo.
export const POINTS = { kauai: 'k=live&island=kauai', maui: 'k=live&island=maui', oahu: 'k=live&island=oahu', hawaii: 'k=live&island=hawaii', hilo: 'k=live&island=hawaii&lat=19.72&lon=-155.05' };
const NAMED = { kauai: 'Līhuʻe', maui: 'Kahului', oahu: 'Honolulu', hawaii: 'Kailua-Kona', hilo: 'Hilo' };
const page = (isl, kind, what, rows, more = {}) => ({ isl, kind, what, rows, points: Object.fromEntries(rows.map((r) => [r.at, NAMED[r.at]])), ...more });
export const PAGES = {
  '/kauai/tours/na-pali-boat-conditions-today': page('kauai', 'boat', 'a Nā Pali Coast boat trip', [
    row('kauai', '951413', 'Nā Pali Coast from the west side', 'the Nā Pali Coast', 'Nā Pali', { what: 'a Nā Pali Coast boat trip' }),
    row('kauai', '507192', 'Sunset sail from Nāwiliwili, east and south side', 'the sunset sail', 'Sunset sail')], { focus: 1 }),
  '/maui/tours/maui-boat-conditions-today': page('maui', 'boat', 'boat trips on Maui', [
    row('maui', '163839', 'Molokini from Māʻalaea', 'Molokini', 'Molokini'),
    row('maui', '417325', 'Lānaʻi by raft from Lahaina', 'Lānaʻi', 'Lānaʻi'),
    row('maui', '21992', 'Sunset sail off Kāʻanapali', 'the Kāʻanapali sunset sail', 'Sunset sail'),
    row('maui', '194552', 'Kayak at Mākena, South Maui', 'kayaks at Mākena', 'Kayak')], { more: [{ tour: tour('maui', '978873') }] }),
  '/oahu/tours/oahu-boat-conditions-today': page('oahu', 'boat', 'boat trips on Oʻahu', [
    row('oahu', '11476', 'Sunset sail off Waikīkī', 'the Waikīkī sunset sail', 'Waikīkī'),
    row('oahu', '652208', 'Snorkel cruise from Ko Olina', 'Ko Olina', 'Ko Olina'),
    row('oahu', '1323789', 'Kāneʻohe Bay catamaran', 'Kāneʻohe Bay', 'Kāneʻohe'),
    row('oahu', '399303', 'Haleʻiwa and the North Shore', 'the North Shore', 'Haleʻiwa')]),
  '/big-island/tours/kona-boat-conditions-today': page('hawaii', 'boat', 'boat trips off Kona', [
    row('hawaii', '176787', 'Snorkel cruise to Kealakekua Bay', 'the Kealakekua snorkel cruise', 'Snorkel'),
    row('hawaii', '76846', 'Night trip to the manta rays', 'the manta ray trip', 'Manta rays'),
    row('hawaii', '395286', 'Sunset sail', 'the sunset sail', 'Sunset sail'),
    row('hawaii', '76840', 'Whale watch', 'the whale watch', 'Whales')], { more: [{ tour: tour('hawaii', '148256') }] }),
  '/kauai/tours/kauai-helicopter-weather-today': page('kauai', 'air', 'a helicopter flight from Līhuʻe', [fly('kauai', '408685', 'From Līhuʻe', 'flights from Līhuʻe', 'From Līhuʻe', 'kauai')]),
  '/maui/tours/maui-helicopter-weather-today': page('maui', 'air', 'a helicopter flight from Kahului', [bare('From Kahului', 'flights from Kahului', 'From Kahului', 'maui', 20.899, -156.43)]),
  '/oahu/tours/oahu-helicopter-weather-today': page('oahu', 'air', 'a helicopter flight from Honolulu', [fly('oahu', '163488', 'From Honolulu', 'flights from Honolulu', 'From Honolulu', 'oahu')]),
  '/big-island/tours/big-island-helicopter-weather-today': page('hawaii', 'air', 'a helicopter flight from Hilo or Kona', [
    fly('hawaii', '408687', 'From Hilo', 'flights from Hilo', 'From Hilo', 'hilo'),
    bare('From the Kona side', 'flights from the Kona side', 'From Kona', 'hawaii', 19.739, -156.046)]),
};
for (const [u, p] of Object.entries(PAGES)) for (const r of p.rows.concat(p.more || [])) for (const x of r.tour.rules) if (!/^(windAbove|bigSurf|rainActive|rainLikely|cloudAbove|brown)$/.test(x[0])) throw new Error(`tour_day: ${u} has the rule ${x[0]}`);

const whole = CODE + `var POINTS=${JSON.stringify(POINTS)};\nvar PAGES=${JSON.stringify(PAGES)};
` + read('scripts/tour_day.inc.js') + `
Object.keys(PAGES).forEach(function(u){PAGES[u].rows.concat(PAGES[u].more||[]).forEach(function(r){var L=r.lim={},W=r.tour.why={};r.tour.rules.forEach(function(x){W[x[3]]=CAUSE[x[0]];if(typeof x[1][0]==='number'){var l=L[x[0]]=L[x[0]]||[0,0],k=x[2]==='no'?1:0;l[k]=l[k]?Math.min(l[k],x[1][0]):x[1][0];}});r.tour.rules=r.tour.rules.map(function(x){return {if:RULES[x[0]].apply(null,x[1]),level:x[2],reason:x[3]};});});});\n`;
const ASSET = at('assets/tour-day.js');
const asset = '// Written by scripts/tour_day.mjs from index.html, the tour cards, scripts/tour_day.inc.js and tour_day_live.inc.js. Do not edit here.\n(function(){\n'
  + (whole + read('scripts/tour_day_live.inc.js')).replace(/^\s*\/\/.*\n/gm, '').replace(/[ \t]+\/\/ .*$/gm, '').replace(/^\s+/gm, '') + '})();\n';
// The same code for the daily job and the test, with a clock that can be set.
export function engine(now) {
  const ctx = vm.createContext({ console, NOW: now });
  vm.runInContext(`(function(){const D=Date;globalThis.Date=class extends D{constructor(...a){a.length?super(...a):super(NOW);}static now(){return NOW;}};})();\n${whole}\nglobalThis.out={PAGES,tourDay,tdAlerts,tdCall,tdLoad,halt:nwsHalt,big:nwsBig,surf:t=>_tourSurf(_tourAt(t,{day_idx:0})),isl:k=>{window.ACTIVE=ACTIVE={slug:k};}};`, ctx);
  return ctx.out;
}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  if (process.argv.includes('--asset')) writeFileSync(ASSET, asset);
  else if (process.argv.includes('--pages')) console.log(JSON.stringify({ pages: PAGES, points: POINTS }));
  else if (process.argv.includes('--check')) {
    if (!existsSync(ASSET) || readFileSync(ASSET, 'utf8') !== asset) { console.log('out of date: assets/tour-day.js. Run node scripts/tour_day.mjs --asset'); process.exit(1); }
    console.log('assets/tour-day.js is up to date');
  } else {
    const q = JSON.parse(readFileSync(0, 'utf8')), now = Date.parse(q.now), E = engine(now), out = {};
    E.tdAlerts(q.alerts);
    for (const u of Object.keys(PAGES)) { const r = E.tourDay(E.PAGES[u], q.px, now); if (r) out[u] = r; }
    console.log(JSON.stringify(out));
  }
}
