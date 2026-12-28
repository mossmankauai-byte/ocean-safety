#!/usr/bin/env node
// Does a Japanese or Hindi visitor get the beach card in their language?
//
// The app swaps each line of a beach card for the entry with the same English text in
// data/i18n-ja.js and data/i18n-hi.js. A line that was changed in the record and not there
// comes out in English, with no error anywhere. That is how the County's closure of Salt
// Pond Park and 20 lifeguard lines reached those visitors in English until Dec 26 2026.
//
// Fails on a line about danger, a closure or a lifeguard with no entry. A tip or a parking
// line with none is listed and does not fail. When it fails, add the line to both files
// (a new block at the end, as the last ones do it), and for a beach that has a page under
// /ja/ or /hi/ to scripts/data/lang-beach-text.json too.
//
// On the cards of things to do it fails on the price, the hours and the tip as well. Until
// Dec 27 2026 only Kauaʻi's had them, and 93 cards on the other three islands were in English.
//
// It also reads what the app itself says before anyone goes in: the safety notice, the first screen ("Which island are you
// on?"), how to get out of a rip current, what to do under a tsunami or a storm alert, and the notes on jellyfish, reefs, runoff
// and State advisories, and the months of small and big waves. Until December 27, 2026 all of these came out in English. tests/lang/screens.mjs reads every screen as it stands, and needs a browser.
//
// No network. Run from the repo root:  node tests/lang/run.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** The array that starts at `open` in `src`, evaluated. Brackets inside strings and comments do not count. */
function arrayAt(src, open) {
  let depth = 0, quote = '';
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 1; continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '[') depth++;
    else if (c === ']' && !--depth) return vm.runInNewContext(`(${src.slice(open, i + 1)})`, {});
  }
  throw new Error('array not closed');
}
/** One list of an island: Kauaʻi's stand in index.html as `let B=[`, the others in data/<island>.js as `beaches: [`. */
function records(island, own, name) {
  const src = read(island === 'kauai' ? 'index.html' : `data/${island}.js`), mark = island === 'kauai' ? `let ${own}=[` : `${name}: [`;
  const at = src.indexOf(mark);
  if (at < 0) throw new Error(`${island}: "${mark}" not found`);
  return arrayAt(src, at + mark.length - 1);
}

const box = vm.createContext({ window: {} });
for (const lang of ['ja', 'hi']) vm.runInContext(read(`data/i18n-${lang}.js`), box);
const DICT = box.window.I18N;

const MUST = ['caution', 'danger', 'lg_hours'], NICE = ['parking', 'tip'];
const fails = [], notes = [];
let lines = 0;
for (const island of ['kauai', 'maui', 'oahu', 'hawaii']) {
  const list = records(island, 'B', 'beaches');
  if (list.length < 25) fails.push(`${island}: only ${list.length} beaches read`);
  for (const b of list) for (const field of [...MUST, ...NICE]) {
    const text = b[field];
    if (!text) continue;
    lines++;
    for (const lang of ['ja', 'hi']) {
      if (DICT[lang][text]) continue;
      (MUST.includes(field) ? fails : notes).push(`${lang} ${island}/${b.id} ${field}: ${text.slice(0, 110)}`);
    }
  }
}
const APP = read('index.html');
const between = (a, b) => { const s = APP.indexOf(a), e = APP.indexOf(b, s); if (s < 0 || e < 0) throw new Error(`index.html: "${a}" to "${b}" not found`); return APP.slice(s, e); };
// The things to do. A card prints the hours as pcHours in index.html writes them, so that is the text to look up. A price like "$25" needs no words.
const printed = vm.runInNewContext(`${between('const PC_RANGE = ', 'function pcIcon')}; pcHours`, {});
// It writes "to" between two times or two days and nowhere else. Until December 28, 2026 eight cards gave a phone number as "(808) 967 to 7366".
let hours = 0;
for (const island of ['kauai', 'maui', 'oahu', 'hawaii']) for (const name of ['foods', 'food_trucks', 'gas_stations', 'local_crafts', 'groceries', 'drinks', 'fmarkets', 'acts']) {
  for (const p of records(island, name.toUpperCase(), name)) {
    if (!p.hours) continue;
    hours++;
    const keep = p.hours.match(/\(?\d{3}\)?[ .-]?\d{3}-\d{4}|[\w-]+(?:\.[\w-]+)+(?:\/[\w/-]*)?|(?:walk|pop|call|order|pick|take|drive)-\w+/gi) || [], out = printed(p.hours);
    for (const w of keep) if (!out.includes(w)) fails.push(`${island}/${p.id} hours: "${w}" is printed as something else in "${out.slice(0, 110)}"`);
  }
}
if (hours < 600) fails.push(`only ${hours} opening hours read`);
let cards = 0;
for (const island of ['kauai', 'maui', 'oahu', 'hawaii']) {
  const list = records(island, 'ACTS', 'acts');
  if (list.length < 25) fails.push(`${island}: only ${list.length} things to do read`);
  for (const a of list) for (const [field, text] of [['price', a.price], ['hours', a.hours && printed(a.hours)], ['tip', a.tip]]) {
    if (!text || !/[a-z]{2}/i.test(text)) continue;
    cards++;
    for (const lang of ['ja', 'hi']) if (!DICT[lang][text]) fails.push(`${lang} ${island}/${a.id} ${field}: ${text.slice(0, 110)}`);
  }
}
// What the app itself says. Texts with a number or a name in them are read by tests/lang/screens.mjs.
const PAT = Object.fromEntries(['ja', 'hi'].map((l) => [l, (box.window.I18N_PAT[l] || []).map((p) => new RegExp(`^${p[0]}$`))]));
const plain = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/** The texts between the tags of a piece of markup, without comments, drawings and texts put together by code. */
const texts = (html) => html.replace(/<!--[\s\S]*?-->|<svg[\s\S]*?<\/svg>|^\s*\/\/.*$/gm, '').split(/<[a-z!\/][^>]*>|' : '/i).map(plain).filter((s) => /[A-Za-z]{3,}/.test(s) && !/[`{}$]|^['"]| \? | \+ |^\S+\.app\/\w+$/.test(s));
const strings = (o) => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(strings) : []);
const literal = (name, open, close) => { const src = between(`const ${name}`, `\n${close}`); return vm.runInNewContext(`(${src.slice(src.indexOf(open))}\n${close})`, {}); };
const own = {
  'the safety notice': texts(between('<div id="disclaimerModal"', '<div id="loader">')),
  'the first screen': texts(between('<div class="ig-inner">', '<a class="ig-how"')),
  'how to escape a rip current': strings(literal('RIP_ESC_STEPS=', '[', ']').map((s) => s.t)),
  'State advisories': strings(literal('_W_ADV = {', '{', '}')),
  'runoff near one beach': Object.values(literal('WQ_NOTES = {', '{', '}')).flatMap((w) => [w.ww, w.chronic].filter(Boolean)),
  'the notes on a beach card': texts(between('const _bigSurfNotice', '// WATER-QUALITY / BACTERIA note')),
  // The event stands alone, the call with and without its full stop, and each sentence in an element of its own.
  'tsunami and storm alerts': Object.entries(vm.runInNewContext(`${read('scripts/nws_surf.inc.js')}; NWS_WORDS`, {})).flatMap(([ev, w]) => [ev, w.call, `${w.call}.`, w.why, w.act]),
  'the months of the waves': vm.runInNewContext(`${between('const WAVE_MONTHS={', 'let _QA_ANS')}; Object.keys(WAVE_MONTHS).flatMap(waveYear)`, {}),
  'the beaches of the Waikīkī lists': [...APP.matchAll(/\{id:'ws-[^\n]*?cat:'beach'[^\n]*?,tip:('(?:[^'\\]|\\.)*')/g)].map((m) => vm.runInNewContext(m[1], {})),
};
let said = 0;
for (const [where, list] of Object.entries(own)) {
  if (list.length < 3) fails.push(`${where}: only ${list.length} texts read`);
  for (const text of new Set(list)) for (const lang of ['ja', 'hi']) {
    said++;
    if (text === 'OceanSafe' || Object.hasOwn(DICT[lang], text)) continue;
    const hit = PAT[lang].map((p) => text.match(p)).find(Boolean);
    if (!hit) { fails.push(`${lang} ${where}: ${text.slice(0, 160)}`); continue; }
    // What a pattern catches is looked up in the dictionary alone: without an entry of its own "from June to October" stays English in a Japanese sentence.
    for (const part of hit.slice(1)) if (/^[a-z]/.test(part || '') && !Object.hasOwn(DICT[lang], part)) fails.push(`${lang} ${where}: "${part}" stays in English in "${text.slice(0, 120)}"`);
  }
}
if (notes.length) console.log(`${notes.length} tips or parking lines come out in English:\n  ` + notes.join('\n  '));
if (fails.length) {
  console.error(`FAIL: ${fails.length} of the lines that warn, close, name a lifeguard, tell of a thing to do or stand on the app's own screens have no translation or print wrong\n  ` + fails.join('\n  '));
  process.exit(1);
}
console.log(`language check passed: ${hours} opening hours, ${lines} beach card lines, ${cards} on things to do and ${said / 2} texts of the app's own, Japanese and Hindi`);
