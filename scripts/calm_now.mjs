// The "where the water is calmest" answer for the Python page writer. Reads {now, features, islands: {key: D}} on
// stdin and prints {key: {top, list, alert, al, ok}}. features is null when the alerts could not be read. al is the
// short list of surf alerts the page keeps, so a browser that cannot reach the alerts still shows the ones already
// known. A page built from another page's record passes that list back as al, in place of features.
//
//   node scripts/calm_now.mjs --asset   writes assets/calm-now.js, the same functions for the browser
//   node scripts/calm_now.mjs --check   exits 1 when assets/calm-now.js is out of date
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const at = (f) => new URL(f, import.meta.url), src = (f) => readFileSync(at(f), 'utf8');
const both = src('nws_surf.inc.js') + src('calm_now.inc.js');
const { nwsRead, calmNow } = new Function(`${both}; return { nwsRead, calmNow };`)();

const ASSET = at('../assets/calm-now.js');
const asset = '// Written by scripts/calm_now.mjs from scripts/nws_surf.inc.js, calm_now.inc.js and calm_now_live.inc.js. Do not edit here.\n(function(){\n'
  + (both + src('calm_now_live.inc.js')).replace(/^\s*\/\/.*\n/gm, '') + '})();\n';

if (process.argv.includes('--asset')) writeFileSync(ASSET, asset);
else if (process.argv.includes('--check')) {
  if (!existsSync(ASSET) || readFileSync(ASSET, 'utf8') !== asset) { console.log('out of date: assets/calm-now.js. Run node scripts/calm_now.mjs --asset'); process.exit(1); }
} else {
  const q = JSON.parse(readFileSync(0, 'utf8')), now = Date.parse(q.now), list = q.al || (q.features ? nwsRead({ features: q.features }) : null), out = {};
  for (const [k, D] of Object.entries(q.islands)) {
    const zones = new Set(D.b.map((b) => b.z)), al = (list || []).filter((a) => a.to > now && (!a.zones.length || a.zones.some((z) => zones.has(z)))).map((a) => ({ ...a, zones: a.zones.filter((z) => zones.has(z)) }));
    out[k] = { ...calmNow(D, al, list !== null, now), al, ok: list !== null };
  }
  console.log(JSON.stringify(out));
}
