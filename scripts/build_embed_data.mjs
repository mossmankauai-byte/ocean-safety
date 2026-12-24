// Builds embed/badge.js, embed/multi.js and embed/beaches.json, the four island beach list for
// the partner widget. Kauaʻi comes from scripts/data/embed-kauai.json (its data
// lives inside index.html); Maui, Oʻahu and Hawaiʻi Island come from data/<island>.js.
// Only beaches with a /<island>/today/<id> page are listed, so every widget links
// to a real report. Run: node scripts/build_embed_data.mjs
import fs from 'fs';
import path from 'path';
import vm from 'vm';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIRS = { maui: 'maui', oahu: 'oahu', hawaii: 'big-island' };
const SHELTERED = ['lagoon', 'reef_shielded', 'pocket', 'pocket_beach', 'bay'];
const all = { kauai: JSON.parse(fs.readFileSync(path.join(root, 'scripts/data/embed-kauai.json'), 'utf8')) };
for (const [k, dir] of Object.entries(DIRS)) {
  const ctx = { window: { ISLANDS: { [k]: {} } }, RULES: new Proxy({}, { get: () => () => () => false }), console };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'data', k + '.js'), 'utf8'), ctx);
  const out = {};
  for (const b of ctx.window.ISLANDS[k].data.beaches) {
    if (!fs.existsSync(path.join(root, dir, 'today', b.id + '.html'))) continue;
    const sh = SHELTERED.includes(b.morph) || !!b.reef;
    // Some source names carry review notes in brackets; keep the plain name.
    const name = /[;\u2013\u2014]/.test(b.name) ? b.name.split(' (')[0] : b.name;
    out[b.id] = { name, lat: +(+b.lat).toFixed(4), lon: +(+b.lon).toFixed(4), sheltered: sh,
      category: b.warning_only ? ((b.intents || []).includes('swim') ? 'hazard' : 'noswim') : (sh && b.kid ? 'swim' : 'conditional'), r: b.r };
  }
  all[k] = out;
}
const code = { swim: 's', conditional: 'c', noswim: 'n', hazard: 'h' };
const compact = {};
for (const [k, beaches] of Object.entries(all)) {
  compact[k] = {};
  for (const [id, b] of Object.entries(beaches)) compact[k][id] = [b.name, b.lat, b.lon, b.sheltered ? 1 : 0, code[b.category]];
}
const tpl = fs.readFileSync(path.join(root, 'scripts/embed_badge.tpl.js'), 'utf8');
// Plain ASCII output, so the ʻokina and kahakō survive on partner pages that
// do not declare UTF-8.
const js = tpl.replace('__DATA__', JSON.stringify(compact)).replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
fs.writeFileSync(path.join(root, 'embed/badge.js'), js);
// The several beach widget carries the same list, from its own template.
const tplMulti = fs.readFileSync(path.join(root, 'scripts/embed_multi.tpl.js'), 'utf8');
fs.writeFileSync(path.join(root, 'embed/multi.js'), tplMulti.replace('__DATA__', JSON.stringify(compact)).replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')));
const list = {};
for (const [k, beaches] of Object.entries(all)) {
  list[k] = Object.entries(beaches).map(([id, b]) => ({ id, name: b.name, r: b.r || '' }))
    .sort((a, b) => a.r.localeCompare(b.r) || a.name.localeCompare(b.name));
}
fs.writeFileSync(path.join(root, 'embed/beaches.json'), JSON.stringify(list));
console.log(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, Object.keys(v).length])));
