#!/usr/bin/env node
// Lists register rows that may not go into a paid OceanSafe package yet, grouped by collection.
// A row is clear only when commercial_ok is yes and pass_on_ok is yes.
// Run from the repo root:  node tools/library/bundle_check.mjs [--list]
import fs from 'node:fs';

const txt = fs.readFileSync('library/register.csv', 'utf8').trim().split('\n');
const parse = (s) => {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"' && s[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out;
};
const head = parse(txt[0]);
const rows = txt.slice(1).map((l) => Object.fromEntries(parse(l).map((v, i) => [head[i], v])));
const blocked = rows.filter((r) => r.commercial_ok !== 'yes' || r.pass_on_ok !== 'yes');
const by = {};
for (const r of blocked) (by[r.collection] ||= []).push(r);
console.log(`${rows.length - blocked.length} of ${rows.length} rows clear for a package, ${blocked.length} held`);
for (const [c, list] of Object.entries(by)) {
  const why = {};
  for (const r of list) { const k = `commercial ${r.commercial_ok}, pass on ${r.pass_on_ok}`; why[k] = (why[k] || 0) + 1; }
  console.log(`  ${c}: ${list.length} (${Object.entries(why).map(([k, v]) => `${v} ${k}`).join('; ')})`);
  if (process.argv.includes('--list')) for (const r of list) console.log(`    ${r.id}`);
}
