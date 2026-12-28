// The surf, tsunami, storm and flood alerts and the State's water advisories on the pages that have no alert line of their own, and
// the page /hawaii/high-surf-warning-today. What is said, and on which page, is in scripts/page_alert.inc.js and page_alert_live.inc.js.
// This puts them together with the matchers (scripts/nws_surf.inc.js, nws_flood.inc.js, state_water.inc.js), a table of our beaches,
// trails and activities, and for Japanese and Hindi the words the app itself uses (data/i18n-ja.js, data/i18n-hi.js).
//
//   node scripts/page_alert.mjs --asset   writes assets/page-alert.js, page-alert-ja.js and page-alert-hi.js for the browser, and
//                                         netlify/functions/data/nws_lines.mjs, the line of one place for the assistant connector
//   node scripts/page_alert.mjs --check   exits 1 when one of them is out of date
//   node scripts/page_alert.mjs --page    reads {now, features} on stdin and prints {html, lead} for the page above: the answer
//                                         and the start of its search description. The daily job puts both into the page. With
//                                         "isl" the same for one island, on its page /hawaii/beach-closures-<island>
//
// Run --asset after a change to a matcher, to a beach, to the name, the pin, the length, `sea`, `stream` or `beach_id` of a trail or an
// activity, or to a word of an alert.
// live-map.js brings the script in on the English pages, scripts/build_lang_pages.py and build_lang_guides.py on the others.
import fs from 'node:fs';
import vm from 'node:vm';
const at = (f) => new URL('../' + f, import.meta.url), read = (f) => fs.readFileSync(at(f), 'utf8');

// THE TABLE. Kauaʻi's records stand in index.html, the other islands' in data/<island>.js.
const app = read('index.html');
function kauai(name) {
  const i = app.indexOf(`let ${name}=[`) + name.length + 5;
  return vm.runInNewContext('(' + app.slice(i, app.indexOf('\n];', i) + 2) + ')');
}
function island(k) {
  if (k === 'kauai') return { beaches: kauai('B'), hikes: kauai('HIKES'), acts: kauai('ACTS') };
  const ctx = { ISLANDS: { [k]: {} }, RULES: new Proxy({}, { get: () => () => null }) };
  ctx.window = ctx;
  vm.runInNewContext(read(`data/${k}.js`), ctx);
  return ctx.ISLANDS[k].data;
}
const ZONE = vm.runInNewContext('(' + /const BEACH_NWS_ZONE=(\{[^}]*\});/.exec(app)[1] + ')');
const slug = (id) => id.replace(/_/g, '-'), short = (s) => s.replace(/\s*\([^)]*\)/g, '').replace(/\s+[\u2012-\u2014]\s+.*/, '').trim();
// What the flood matcher asks of a place: its pin, how far from there it goes, and whether a stream is there (_floodP in index.html).
// Rounded to about 100 m, because every page loads the table: the Weather Service draws its areas to about a kilometer.
const ground = (x) => [+x.lat.toFixed(3), +x.lon.toFixed(3), +Math.min(12, Math.max(3, (x.length_mi || 0) * 1.609 / (x.shape === 'one way' ? 1 : 2))).toFixed(1), +!!x.stream];
const T = {};
for (const k of ['kauai', 'maui', 'oahu', 'hawaii']) {
  const d = island(k), row = T[k] = {};
  for (const b of d.beaches) {
    if (!ZONE[b.id] || !Number.isFinite(b.facing)) throw new Error(`page_alert: ${b.id} has no forecast zone or facing`);
    if (b.id.includes('-')) throw new Error(`page_alert: ${b.id} has a dash, and alertsNow() makes its address from the id`);
    // The app's own test for water behind a reef (nwsWhy in index.html).
    row['b:' + slug(b.id)] = [b.name, ...ground(b), +(!!b.reef && /lagoon|reef/.test(b.morph || '')), ZONE[b.id], b.facing];
  }
  for (const [t, list] of [['t', d.hikes], ['a', d.acts]]) for (const x of list || []) {
    const beach = x.beach_id && 'b:' + slug(x.beach_id);
    if (beach && !row[beach]) throw new Error(`page_alert: ${x.id} names the beach ${x.beach_id}, which is not there`);
    row[`${t}:${slug(x.id)}`] = beach || [x.name, ...ground(x), 0, ...(x.sea || []).flat()];
  }
  // The names without what stands in brackets, except where two would read the same.
  const names = Object.values(row).filter(Array.isArray), seen = {};
  for (const x of names) seen[short(x[0])] = (seen[short(x[0])] || 0) + 1;
  for (const x of names) if (seen[short(x[0])] === 1) x[0] = short(x[0]);
}

// THE WORDS. Every sentence the box can say in Japanese and Hindi comes from the app's dictionaries. The few that only a page needs
// stand here: names, comma, count and isl make the lists of islands, on, due and doh the sentence around one.
const OWN = {
  ja: { names: { kauai: 'カウアイ島', maui: 'マウイ島', oahu: 'オアフ島', hawaii: 'ハワイ島' }, glue: '', comma: '、', isl: '（{l}）', count: '{i}で{m}か所中{n}か所', on: '高波注意報または高波警報が、当サイトのビーチのうち{l}で発令中です。', due: '高波注意報または高波警報が、24時間以内に当サイトのビーチのうち{l}で発令されます。', doh: '州の水質注意報が、当サイトのビーチのうち{l}で発令中です。',
    clock: { A: '午前{h}時', P: '午後{h}時', m: '{m}分' } },
  hi: { names: { kauai: 'काउआʻई', maui: 'माउई', oahu: 'ओʻआहू', hawaii: 'हवाई द्वीप (बिग आइलैंड)' }, glue: ' ', comma: ', ', isl: ' ({l})', count: '{i} के {m} में से {n} बीच', on: 'ऊँची लहरों की एडवाइज़री या गंभीर चेतावनी इन जगहों पर लागू है: {l}।', due: 'ऊँची लहरों की एडवाइज़री या गंभीर चेतावनी 24 घंटे के अंदर यहाँ लागू होगी: {l}।', doh: 'राज्य की पानी की गुणवत्ता की चेतावनी इन जगहों पर लागू है: {l}।' },
};
const match = read('scripts/nws_surf.inc.js') + read('scripts/nws_flood.inc.js') + read('scripts/state_water.inc.js'), page = read('scripts/page_alert.inc.js'), live = read('scripts/page_alert_live.inc.js');
const { NWS_WORDS, NWS_RANK, NWS_FLOOD, NWS_FLOOD_AT, DOH_WORDS, DOH_WIDE, S } = new Function(match + page + '; return { NWS_WORDS, NWS_RANK, NWS_FLOOD, NWS_FLOOD_AT, DOH_WORDS, DOH_WIDE, S };')();
const EVENTS = Object.keys(NWS_RANK), FLOODS = Object.keys(NWS_FLOOD), DAYS = 'Sun Mon Tue Wed Thu Fri Sat'.split(' '), MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const SAID = [...EVENTS, ...FLOODS, ...[NWS_WORDS, NWS_FLOOD].flatMap(Object.values).flatMap((w) => [w.call + '.', w.why, w.act]), ...Object.values(NWS_FLOOD_AT).flatMap(Object.values), ...Object.values(DOH_WORDS).flat(), DOH_WIDE, 'Hawaiʻi Department of Health ↗', ...Object.values(S), ...DAYS, ...MONTHS];
const TIMED = [...EVENTS, ...FLOODS].flatMap((e) => ['A National Weather Service ' + e + ' is in effect.', 'A National Weather Service ' + e + ' is in effect until Mon Dec 28, 6 PM.', 'A National Weather Service ' + e + ' starts Mon Dec 28, 6 PM.'])
  .concat(EVENTS.flatMap((e) => ['A ' + e + ' follows.', 'A ' + e + ' follows until Mon Dec 28, 6 PM.']), ['Posted Dec 28, 2025.', 'Posted Dec 28, 2025 for Hanamaʻulu Beach.', 'Posted Dec 28.', 'Posted Dec 28 for Hanamaʻulu Beach.']);   // with its year first: the pattern without one matches that too
function words(lang) {
  const w = { I18N: {}, I18N_PAT: {} };
  new Function('window', read(`data/i18n-${lang}.js`))(w);
  const D = w.I18N[lang], pats = w.I18N_PAT[lang], d = {}, p = [];
  for (const s of SAID) { if (D[s] == null) throw new Error(`page_alert: no ${lang} for "${s}" in data/i18n-${lang}.js`); d[s] = D[s]; }
  for (const k of Object.keys(D)) if (/^(\d+(:15|:30|:45)?|11:59|12:01) [AP]M$/.test(k)) d[k] = D[k];
  for (const s of TIMED) {
    if (D[s] != null) { d[s] = D[s]; continue; }
    const hit = pats.find((x) => new RegExp('^(?:' + x[0] + ')$').test(s));
    if (!hit) throw new Error(`page_alert: no ${lang} pattern for "${s}" in data/i18n-${lang}.js`);
    if (!p.includes(hit)) p.push(hit);
  }
  return { d, p, ...OWN[lang] };
}

const bare = (s) => s.replace(/^\s*\/\/.*\n/gm, '');
const CSS = [...read('scripts/prerender_conditions.py').matchAll(/\.cn-(?:alert|wait)[ {][^{}]*\{?[^{}]*\}/g)].map((m) => m[0]).filter((r) => /^\.cn-(alert|alert a|wait)\{/.test(r)).join('');
if (!/^\.cn-alert\{.*\.cn-alert a\{.*\.cn-wait\{/.test(CSS)) throw new Error('page_alert: the style of the alert box is not in scripts/prerender_conditions.py any more');
const STYLE = `  if(!document.getElementById('cn-css')){var css=document.createElement('style');css.id='cn-css';css.textContent=${JSON.stringify(CSS + '.cn-alert+.cn-alert{margin-top:8px}')};document.head.appendChild(css);}\n`;
const asset = (lang) => '// Written by scripts/page_alert.mjs from scripts/nws_surf.inc.js, nws_flood.inc.js, state_water.inc.js, page_alert.inc.js and page_alert_live.inc.js. Do not edit here.\n(function(){\n'
  + `  var T=${JSON.stringify(T)},\n    W=${JSON.stringify(lang ? words(lang) : null)};\n` + bare(match + page + live.replace("  if(!title||!window.fetch)return;\n", (s) => s + STYLE)) + '})();\n';

// The functions themselves, for the daily job and for the tests.
export const make = (lang) => new Function('T', 'W', match + page + '; return { pageAlert, alertsNow, nwsRead, nwsFloods, nwsFlood, nwsFloodRank, sorted, beaches, bigOnes, line, mark, list, when, till, floodAt, floodLine, dohRead, dohFor, dohStop, T, NAME, ISLES };')(T, lang ? words(lang) : null);

// What an alert says of one place, as a line, for the assistant connector: the same functions, so an answer and a page never differ.
function lines() {
  const A = make('');
  return '// Written by scripts/page_alert.mjs from scripts/page_alert.inc.js. Do not edit here.\n'
    + "import { nwsFind, nwsNext, nwsSoon } from './nws_surf.mjs';\nconst DAY = 864e5, TZ = 'Pacific/Honolulu';\n"
    + bare([A.list, A.when, A.till, A.mark, A.line, A.floodLine].join('\n').replace(/^  /gm, '')) + '\nexport { list, till, mark, line, floodLine };\n';
}
const FILES = { 'assets/page-alert.js': asset(''), 'assets/page-alert-ja.js': asset('ja'), 'assets/page-alert-hi.js': asset('hi'), 'netlify/functions/data/nws_lines.mjs': lines() };

// "Dec 27: NWS High Surf Warning until Mon Dec 28, 11:59 PM on Kauaʻi and Oʻahu (read 11:47 AM HST). ", or nothing. Google shows its
// copy for about a week, so each alert has its end, a tsunami or a storm alert is left out, and that there is none is never said.
// On the page of one island (one) its name is in the title already.
export function lead(A, al, now, one) {
  const by = {}, B = A.bigOnes(al, A.ISLES, now), t = (o) => new Date(now).toLocaleString('en-US', { timeZone: 'Pacific/Honolulu', ...o }).replace(/\s/g, ' ');
  for (const k of one ? [one] : A.ISLES) { const g = !B.on(k) && A.sorted(al.filter((a) => /^High Surf/.test(a.ev)), A.beaches(k), now)[0]; if (g) (by[g.t] ||= []).push(A.NAME[k]); }
  const said = Object.entries(by).map(([x, isl]) => one ? x : `${x} on ${A.list(isl)}`).join('; ');
  return said && `${t({ month: 'short', day: 'numeric' })}: NWS ${said} (read ${t({ hour: 'numeric', minute: '2-digit' })} HST). `;
}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  if (process.argv.includes('--asset')) for (const [f, text] of Object.entries(FILES)) fs.writeFileSync(at(f), text);
  else if (process.argv.includes('--check')) {
    const old = Object.entries(FILES).filter(([f, text]) => !fs.existsSync(at(f)) || read(f) !== text).map(([f]) => f);
    if (old.length) { console.log(`out of date: ${old.join(', ')}. Run node scripts/page_alert.mjs --asset`); process.exit(1); }
    console.log('the alert scripts of the pages and the connector are up to date');
  } else if (process.argv.includes('--page')) {
    const q = JSON.parse(fs.readFileSync(0, 'utf8')), now = Date.parse(q.now), A = make(''), al = A.nwsRead({ features: q.features }).filter((a) => a.to > now);
    console.log(JSON.stringify({ html: A.alertsNow(al, now, now, false, q.isl), lead: lead(A, al, now, q.isl) }));
  } else { console.log('use --asset, --check or --page'); process.exit(2); }
}
