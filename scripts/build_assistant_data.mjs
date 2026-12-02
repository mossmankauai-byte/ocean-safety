// Builds netlify/functions/data/beaches.json, the beach list the assistant connector
// (netlify/functions/mcp.mjs) answers from. Same records the app uses:
// Kauaʻi from the B array in index.html, the other islands from data/<island>.js.
// Only plain facts go out: names, places, lifeguard staffing, hazards, the local tip.
// Run after any beach data change:  node scripts/build_assistant_data.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SITE = 'https://oceansafety.app';
const ISLAND = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
const TREE = { kauai: 'today', maui: 'maui/today', oahu: 'oahu/today', hawaii: 'big-island/today' };

function sliceArray(text, start) {
  let depth = 0, i = start, q = null, esc = false;
  for (; i < text.length; i++) {
    const ch = text[i];
    if (esc) { esc = false; continue; }
    if (q) { if (ch === '\\') esc = true; else if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'" || ch === '`') q = ch;
    else if (ch === '[') depth++;
    else if (ch === ']') { depth--; if (depth === 0) return text.slice(start, i + 1); }
  }
  throw new Error('unclosed array');
}
const evalArray = (src) => new Function('return ' + src)();
// House style: no dashes in anything we publish. A dash between two words or times becomes "to"; any other becomes a comma.
const clean = (v) => typeof v !== 'string' ? v
  : v.replace(/(\w)\s*\u2013\s*(\w)/g, '$1 to $2').replace(/\s*[\u2013\u2014]\s*/g, ', ');

function load(island) {
  if (island === 'kauai') {
    const h = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    return evalArray(sliceArray(h, h.indexOf('let B=[') + 6));
  }
  const t = fs.readFileSync(path.join(ROOT, 'data', `${island}.js`), 'utf8');
  return evalArray(sliceArray(t, t.indexOf('beaches: [') + 9));
}

const out = [];
for (const island of Object.keys(ISLAND)) {
  for (const b of load(island)) {
    const page = fs.existsSync(path.join(ROOT, TREE[island], `${b.id}.html`))
      ? `${SITE}/${TREE[island]}/${b.id}`
      : `${SITE}/?island=${island}&beach=${encodeURIComponent(b.id)}`;
    out.push({
      id: b.id, island, island_name: ISLAND[island], name: clean(b.name), side: b.r,
      lat: b.lat, lon: b.lon, facing_deg: b.facing ?? null,
      lifeguard: b.lg || 'none', lifeguard_hours: clean(b.lg_hours || ''),
      hazard_only: !!b.warning_only, hazard: clean(b.danger || ''), caution: clean(b.caution || ''),
      reef: !!b.reef, sandy_entry: !!b.sandy, stream_mouth: !!b.stream,
      good_for: Array.isArray(b.intents) ? b.intents : [], kid_friendly: !!b.kid,
      tip: clean(b.tip || ''), page,
    });
  }
}
const bad = out.filter((b) => /[\u2013\u2014]/.test(JSON.stringify(b)));
const dir = path.join(ROOT, 'netlify/functions/data');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'beaches.json'), JSON.stringify({ built: new Date().toISOString().slice(0, 10), beaches: out }));
console.log(out.length, 'beaches;', Object.fromEntries(Object.keys(ISLAND).map((k) => [k, out.filter((b) => b.island === k).length])), bad.length ? `(${bad.length} records carry dashes from source data)` : '');
