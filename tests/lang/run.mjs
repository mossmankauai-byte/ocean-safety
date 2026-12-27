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
function beaches(island) {
  const src = read(island === 'kauai' ? 'index.html' : `data/${island}.js`), mark = island === 'kauai' ? 'let B=[' : 'beaches: [';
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
  const list = beaches(island);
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
if (notes.length) console.log(`${notes.length} tips or parking lines come out in English:\n  ` + notes.join('\n  '));
if (fails.length) {
  console.error(`FAIL: ${fails.length} of the lines that warn, close or name a lifeguard have no translation\n  ` + fails.join('\n  '));
  process.exit(1);
}
console.log(`language check passed: ${lines} beach card lines, Japanese and Hindi`);
