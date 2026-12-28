#!/usr/bin/env node
/* Makes the picture files of the maps in scripts/island_maps.py, in a browser, with the fonts of the site.

   It stops when a letter is missing in the fonts, when two texts touch or when a text leaves the sheet, and notes
   in scripts/data/island_maps.json which drawing each file was made from.

   Needs Playwright (PLAYWRIGHT=/path/to/playwright when it is not installed beside the repo).
   Usage: node scripts/draw_island_maps.mjs [name of a drawing ...]    all that changed, or the ones named */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const NOTE = join(ROOT, 'scripts/data/island_maps.json');
// each font in two files: Latin, and the letters with a kahakō (see scripts/data/fonts/LICENSE.txt)
const FONTS = [['Fraunces', 600, 'fraunces-600'], ['DM Sans', 500, 'dm-sans-500'], ['DM Sans', 700, 'dm-sans-700']]
  .flatMap(([family, weight, file]) => [[family, weight, file, 'U+0000-00FF,U+02BB,U+2000-206F'], [family, weight, `${file}-ext`, 'U+0100-02BA,U+1E00-1EFF']]);
const css = FONTS.map(([family, weight, file, letters]) => `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${
  readFileSync(join(ROOT, `scripts/data/fonts/${file}.woff2`)).toString('base64')}) format('woff2');unicode-range:${letters}}`).join('');

const all = JSON.parse(execFileSync('python3', ['-B', join(ROOT, 'scripts/island_maps.py')], { encoding: 'utf8', maxBuffer: 5e7 }));
const note = existsSync(NOTE) ? JSON.parse(readFileSync(NOTE, 'utf8')) : {};
const named = process.argv.slice(2);
for (const n of named) if (!all[n]) throw new Error(`no drawing "${n}": there are ${Object.keys(all).join(', ')}`);
const todo = Object.keys(all).filter((n) => named.length ? named.includes(n)
  : (note[n] || {}).stamp !== all[n].stamp || Object.keys(all[n].files).some((f) => !existsSync(join(ROOT, f))));
if (!todo.length) { console.log('every picture is made from the drawing as it stands'); process.exit(0); }

/* in the page: the letters that no font of ours has. Such a letter is as wide as the font behind ours makes it,
   so its width changes with that font. */
function lacks() {
  const c = document.createElement('canvas').getContext('2d'), out = [];
  for (const t of document.querySelectorAll('svg text, svg tspan')) {
    const s = getComputedStyle(t), first = s.fontFamily.split(',')[0];
    const wide = (letter, behind) => { c.font = `${s.fontWeight} 100px ${first}, ${behind}`; return c.measureText(letter).width; };
    for (const letter of new Set(t.textContent.replace(/\s/g, ''))) {
      if (wide(letter, 'monospace') !== wide(letter, 'serif')) out.push(`${first} ${s.fontWeight} has no "${letter}" (${t.textContent})`);
    }
  }
  return out;
}

/* in the page: what is wrong with the places of the texts */
function faults() {
  const sheet = document.querySelector('svg').getBoundingClientRect(), out = [];
  const rows = [...document.querySelectorAll('svg text')].map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() }));
  for (const { t, r } of rows) if (r.left < 4 || r.top < 0 || r.right > sheet.width - 4 || r.bottom > sheet.height) out.push(`"${t}" leaves the sheet`);
  // the box of a text is taller than its letters: a third of the smaller height may overlap
  rows.forEach((a, i) => rows.slice(i + 1).forEach((b) => {
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 0 && h > Math.min(a.r.height, b.r.height) / 3) out.push(`"${a.t}" touches "${b.t}"`);
  }));
  return out;
}

const browser = await chromium.launch();
let bad = 0;
for (const name of todo) {
  const d = all[name], size = { width: d.width, height: d.height };
  for (const [file, scale] of Object.entries(d.files)) {
    const page = await browser.newPage({ viewport: size, deviceScaleFactor: scale });
    await page.setContent(`<!doctype html><style>${css}html,body{margin:0}svg{display:block}</style>${d.svg}`);
    await page.evaluate(() => Promise.all([...document.fonts].map((f) => f.load())));
    const missing = await page.evaluate(lacks);
    const wrong = [...missing, ...await page.evaluate(faults)];
    if (wrong.length) { bad++; console.error(`${name}: ${wrong.join('\n  ')}`); await page.close(); break; }
    const png = await page.screenshot({ type: 'png' });
    if (file.endsWith('.png')) writeFileSync(join(ROOT, file), png);
    else {
      const webp = await page.evaluate(async (src) => {
        const i = new Image(); i.src = src; await i.decode();
        const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0);
        return c.toDataURL('image/webp', .9).split(',')[1];
      }, `data:image/png;base64,${png.toString('base64')}`);
      writeFileSync(join(ROOT, file), Buffer.from(webp, 'base64'));
    }
    console.log(file, `${Math.round(d.width * scale)}x${Math.round(d.height * scale)}`, Math.round(statSync(join(ROOT, file)).size / 1024), 'KB');
    await page.close();
  }
  if (!bad) note[name] = { stamp: d.stamp, files: Object.keys(d.files) };
}
await browser.close();
if (bad) process.exit(1);
writeFileSync(NOTE, JSON.stringify(note, null, 1) + '\n');
