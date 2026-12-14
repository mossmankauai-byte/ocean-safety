#!/usr/bin/env node
// Builds library/register.csv: one row per OceanSafe asset with its rights fields.
// Rows come from two places:
//   1. Read from the app's own data: beach records, place photos and their credits,
//      species drawings and species photos, culture data files, pages.
//   2. library/manual.csv: assets the code cannot see (videos, brand, translations).
// Run from the repo root:  node tools/library/build_register.mjs
// Rules the register enforces are in library/README.md.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));

export const COLS = ['id', 'type', 'collection', 'title', 'island', 'file_or_url', 'made_by', 'made_on',
  'license', 'credit', 'commercial_ok', 'pass_on_ok', 'white_label_ok', 'share_alike', 'people',
  'cultural_review', 'verify_status', 'checked_on', 'licensed_to', 'notes'];

const rows = [];
const add = (r) => rows.push(Object.fromEntries(COLS.map((c) => [c, r[c] ?? ''])));

// License text as written in a credit line -> the register's fixed values.
function rights(licText) {
  const t = (licText || '').trim().toLowerCase().replace(/-/g, ' ');
  if (!t) return { license: 'unknown', commercial_ok: 'unknown', pass_on_ok: 'unknown', white_label_ok: 'unknown', share_alike: '' };
  if (/\bnc\b|non ?commercial/.test(t)) return { license: licText, commercial_ok: 'no', pass_on_ok: 'no', white_label_ok: 'no', share_alike: /sa\b/.test(t) ? 'yes' : 'no' };
  if (/public domain|^pd$|cc0/.test(t)) return { license: /cc0/.test(t) ? 'CC0' : 'public domain', commercial_ok: 'yes', pass_on_ok: 'yes', white_label_ok: 'yes', share_alike: 'no' };
  if (/cc by/.test(t)) return { license: licText.toUpperCase().replace(/^CC/, 'CC'), commercial_ok: 'yes', pass_on_ok: 'yes', white_label_ok: 'with credit', share_alike: /sa/.test(t) ? 'yes' : 'no' };
  return { license: licText, commercial_ok: 'unknown', pass_on_ok: 'unknown', white_label_ok: 'unknown', share_alike: '' };
}
const ISL_NAME = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi' };

// ---- Kauaʻi beaches live inline in index.html as `let B=[ ... ];`
const html = read('index.html');
const lines = html.split('\n');
const bStart = lines.findIndex((l) => l.startsWith('let B=['));
const bEnd = lines.findIndex((l, i) => i > bStart && l.startsWith('];'));
const kauaiSrc = lines.slice(bStart, bEnd + 1).join('\n');
const kauaiB = vm.runInNewContext('(' + kauaiSrc.replace(/^let B=/, '').replace(/;\s*$/, '') + ')');
// Kauaʻi records added in PR #80 carry the marker in a comment beside the record.
const kauaiVerify = new Set();
for (const m of kauaiSrc.matchAll(/id:'([^']+)'[^\n]*\n?[^\n]*NEEDS-HUMAN-VERIFY/g)) kauaiVerify.add(m[1]);
for (const l of kauaiSrc.split('\n')) if (l.includes('NEEDS-HUMAN-VERIFY')) { const m = l.match(/id:'([^']+)'/); if (m) kauaiVerify.add(m[1]); }

// ---- Other islands: data/<island>.js set ISLANDS.<island>.data
const RULES = new Proxy({}, { get: () => () => () => false });
const ctx = { window: { ISLANDS: { maui: {}, oahu: {}, hawaii: {} } }, console: { warn() {}, log() {} }, RULES };
ctx.ISLANDS = ctx.window.ISLANDS;
const islandData = {};
for (const isl of ['maui', 'oahu', 'hawaii']) {
  vm.runInNewContext(read(`data/${isl}.js`), ctx);
  islandData[isl] = ctx.window.ISLANDS[isl].data;
}

const beachSets = [['kauai', kauaiB], ...['maui', 'oahu', 'hawaii'].map((i) => [i, islandData[i].beaches])];
for (const [isl, list] of beachSets) {
  for (const b of list) {
    const flagged = isl === 'kauai' ? kauaiVerify.has(b.id) : JSON.stringify(b).includes('NEEDS-HUMAN-VERIFY');
    add({
      id: `beach-${isl}-${b.id}`, type: 'beach record', collection: 'beaches', title: b.name, island: ISL_NAME[isl],
      file_or_url: isl === 'kauai' ? 'index.html (B)' : `data/${isl}.js`,
      made_by: 'OceanSafe, from public sources', license: 'own (selection, scoring and wording)',
      commercial_ok: 'yes', pass_on_ok: 'yes', white_label_ok: 'yes', share_alike: 'no',
      verify_status: flagged ? 'needs human verify' : 'not flagged',
      notes: b.warning_only ? 'warning only record' : '',
    });
  }
}

// ---- Place photos: every object with a photo URL, in the island data and in index.html
const seenPhoto = new Set();
function addPhoto(isl, kind, o) {
  if (!o || typeof o.photo !== 'string' || !/^https?:/.test(o.photo)) return;
  const key = o.photo;
  if (seenPhoto.has(key + o.id)) return;
  seenPhoto.add(key + o.id);
  const credit = o.photo_credit || '';
  const lic = credit.includes(' / ') ? credit.split(' / ').pop() : '';
  const r = rights(lic);
  add({
    id: `photo-${isl}-${kind}-${o.id || o.n}`, type: 'photo', collection: 'place photos', title: o.name || o.n || o.id,
    island: ISL_NAME[isl] || '', file_or_url: o.photo, made_by: credit ? credit.split(' / ')[0] : '',
    credit, ...r, notes: credit ? 'hotlinked' : 'no credit in data, hidden by heroPhoto gate',
  });
}
function walk(isl, kind, v) {
  if (Array.isArray(v)) v.forEach((x) => walk(isl, kind, x));
  else if (v && typeof v === 'object') { addPhoto(isl, kind, v); for (const [k, x] of Object.entries(v)) if (typeof x === 'object') walk(isl, k, x); }
}
for (const isl of ['maui', 'oahu', 'hawaii']) for (const [k, v] of Object.entries(islandData[isl])) walk(isl, k, v);
for (const b of kauaiB) addPhoto('kauai', 'beaches', b);
// Remaining Kauaʻi objects in index.html: read photo, credit and id from the source text.
for (const m of html.matchAll(/photo:\s*'(https?:[^']+)'/g)) {
  const before = html.slice(Math.max(0, m.index - 3000), m.index);
  const ids = [...before.matchAll(/\bid:\s*'([^']+)'/g)];
  const id = ids.length ? ids[ids.length - 1][1] : 'unknown';
  const after = html.slice(m.index, m.index + 1500);
  const next = after.indexOf('photo:', 6);
  const win = next > 0 ? after.slice(0, next) : after;
  const cm = win.match(/photo_credit:\s*(['"])(.*?)\1/);
  const nm = before.slice(before.lastIndexOf(`id:'${id}'`)).match(/\b(?:name|n):\s*'([^']+)'/);
  addPhoto('app', 'app', { id, n: nm ? nm[1] : id, photo: m[1], photo_credit: cm ? cm[2] : '' });
}

// ---- Species drawings and species photos (culture layer)
const photos = JSON.parse(read('culture/life/photos.json'));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const drawn = new Set(fs.readdirSync(path.join(ROOT, 'culture/life/art')).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, '')));
for (const f of [...drawn].sort()) {
  add({
    id: `drawing-${f}`, type: 'drawing', collection: 'species drawings', title: f.replace(/-/g, ' '),
    file_or_url: `culture/life/art/${f}.webp`, made_by: 'fal Nano Banana Pro, prompted, cropped and toned by OceanSafe',
    made_on: '2026-12-13', license: 'AI output, likely no US copyright',
    commercial_ok: 'yes', pass_on_ok: 'yes', white_label_ok: 'yes', share_alike: 'no',
    verify_status: 'species form checked by eye only',
    notes: 'usable in the package, cannot be sold as exclusive',
  });
}
for (const [sci, v] of Object.entries(photos)) {
  const [taxon, url, lic, who] = v;
  const r = url ? rights(lic === 'cc0' ? 'CC0' : (lic || '').replace(/^cc-/, 'CC ').replace(/-/g, ' ').toUpperCase().replace('CC BY SA', 'CC BY-SA').replace('CC BY NC', 'CC BY-NC')) : rights('CC BY-NC');
  add({
    id: `species-photo-${slug(sci)}`, type: 'photo', collection: 'species photos', title: sci,
    file_or_url: url || `https://www.inaturalist.org/taxa/${taxon}`, made_by: who || 'iNaturalist observers',
    credit: url ? `${who} / ${r.license} via iNaturalist` : '', ...r,
    notes: url ? 'hotlinked from inaturalist-open-data' + (drawn.has(slug(sci)) ? '' : '; no drawing') : 'only non commercial photos exist, app links out instead',
  });
}

// ---- Culture data files
const cultureFiles = [
  ['culture/ahupuaa', 'ahupuaʻa boundaries', 'State of Hawaiʻi GIS HistoricCultural layer, SHPD corrected', 'government open data', 'yes', 'cite source'],
  ['culture/roads', 'old roads layer', 'State of Hawaiʻi GIS', 'government open data', 'yes', 'cite source'],
  ['culture/sources', 'ahupuaʻa facts (meanings, 1848 Māhele holders, place names, elevation, rain, streams)', 'OceanSafe, from Soehren catalog, USGS 3DEP, Rainfall Atlas, DAR streams', 'mixed: facts free; name meanings quoted from Pukui, Elbert and Mookini (UH Press, in copyright)', 'in app only', 'meanings must be rewritten or permitted before the data is passed on'],
  ['culture/life', 'species lists per ahupuaʻa', 'OceanSafe, from iNaturalist research grade records', 'own selection of public facts', 'yes', ''],
  ['culture/places', 'place cards (protocols, moʻolelo)', 'OceanSafe, each row names an author and review status', 'per row, see author_org and status columns', 'check per row', 'do_not_publish rows never leave the app'],
];
for (const [dir, title, by, lic, ok, note] of cultureFiles) {
  if (!exists(dir)) continue;
  for (const f of fs.readdirSync(path.join(ROOT, dir)).filter((x) => /\.(geojson|json|csv)$/.test(x))) {
    const isl = f.split('.')[0];
    add({
      id: `culture-${path.basename(dir)}-${isl}`, type: 'dataset', collection: 'culture layer', title, island: ISL_NAME[isl] || '',
      file_or_url: `${dir}/${f}`, made_by: by, license: lic, commercial_ok: ok === 'yes' ? 'yes' : ok,
      pass_on_ok: ok === 'yes' ? 'yes' : 'no', white_label_ok: ok === 'yes' ? 'yes' : 'no', share_alike: 'no',
      cultural_review: 'none named', notes: note,
    });
  }
}

// ---- Pages
for (const [dir, title] of [['seasons', 'season page'], ['guide', 'visitor guide page'], ['today', 'today beach page'], ['best', 'best of page']]) {
  if (!exists(dir)) continue;
  const n = fs.readdirSync(path.join(ROOT, dir)).filter((x) => x.endsWith('.html') || fs.statSync(path.join(ROOT, dir, x)).isDirectory()).length;
  add({
    id: `pages-${dir}`, type: 'page set', collection: 'pages', title: `${title}s (${n})`, file_or_url: `${dir}/`,
    made_by: 'OceanSafe', license: 'own', commercial_ok: 'yes', pass_on_ok: 'yes', white_label_ok: 'yes', share_alike: 'no',
    notes: 'photos inside follow their own rows',
  });
}

// ---- Hand kept rows
if (exists('library/manual.csv')) {
  const txt = read('library/manual.csv').trim().split('\n');
  const head = parseCsvLine(txt[0]);
  for (const line of txt.slice(1)) {
    if (!line.trim()) continue;
    const vals = parseCsvLine(line);
    add(Object.fromEntries(head.map((h, i) => [h, vals[i] ?? ''])));
  }
}

function parseCsvLine(s) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"' && s[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out;
}
const esc = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

// Keep hand entered fields (checked_on, licensed_to, cultural_review) from the last run.
const OUT = 'library/register.csv';
if (exists(OUT)) {
  const old = read(OUT).trim().split('\n');
  const head = parseCsvLine(old[0]);
  const prev = new Map(old.slice(1).map((l) => { const v = parseCsvLine(l); return [v[0], Object.fromEntries(head.map((h, i) => [h, v[i]]))]; }));
  for (const r of rows) {
    const p = prev.get(r.id);
    if (!p) continue;
    for (const k of ['checked_on', 'licensed_to']) if (!r[k] && p[k]) r[k] = p[k];
    if (p.cultural_review && p.cultural_review !== 'none named' && (!r.cultural_review || r.cultural_review === 'none named')) r.cultural_review = p.cultural_review;
  }
}

const dup = rows.map((r) => r.id).filter((id, i, a) => a.indexOf(id) !== i);
if (dup.length) { console.error('Duplicate ids:', [...new Set(dup)].slice(0, 10).join(', ')); process.exit(1); }
fs.mkdirSync(path.join(ROOT, 'library'), { recursive: true });
fs.writeFileSync(path.join(ROOT, OUT), [COLS.join(','), ...rows.map((r) => COLS.map((c) => esc(r[c])).join(','))].join('\n') + '\n');

// Summary for the person running it.
const by = (f) => rows.reduce((m, r) => ((m[r[f]] = (m[r[f]] || 0) + 1), m), {});
console.log(`${rows.length} rows written to ${OUT}`);
console.log('by collection:', JSON.stringify(by('collection')));
console.log('commercial_ok:', JSON.stringify(by('commercial_ok')));
console.log('verify_status:', JSON.stringify(by('verify_status')));
