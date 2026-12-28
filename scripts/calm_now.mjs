// The "where the water is calmest" answer for the Python page writer. Reads {now, features, islands: {key: D}} on
// stdin and prints {key: {top, list, alert, box, ev, al, ok}}. features is null when the alerts could not be read. al is the
// short list of surf alerts the page keeps, so a browser that cannot reach the alerts still shows the ones already
// known. A page built from another page's record passes that list back as al, in place of features.
//
//   node scripts/calm_now.mjs --asset   writes assets/calm-now.js, the same functions for the browser
//   node scripts/calm_now.mjs --check   exits 1 when assets/calm-now.js is out of date
//   node scripts/calm_now.mjs --pages   writes the answer on the eight pages again from the record each one holds, and the
//                                       new address of the script. The daily job does the same with new readings
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const at = (f) => new URL(f, import.meta.url), src = (f) => readFileSync(at(f), 'utf8');
const both = ['nws_surf', 'nws_flood', 'state_water', 'calm_now'].map((f) => src(`${f}.inc.js`)).join('');
const { NWS_WORDS, nwsOnIsland, nwsRead, calmNow } = new Function(`${both}; return { NWS_WORDS, nwsOnIsland, nwsRead, calmNow };`)();

const ASSET = at('../assets/calm-now.js');
const asset = '// Written by scripts/calm_now.mjs from scripts/nws_surf.inc.js, nws_flood.inc.js, state_water.inc.js, calm_now.inc.js and calm_now_live.inc.js. Do not edit here.\n(function(){\n'
  + (both + src('calm_now_live.inc.js')).replace(/^\s*\/\/.*\n/gm, '') + '})();\n';

if (process.argv.includes('--asset')) writeFileSync(ASSET, asset);
else if (process.argv.includes('--check')) {
  if (!existsSync(ASSET) || readFileSync(ASSET, 'utf8') !== asset) { console.log('out of date: assets/calm-now.js. Run node scripts/calm_now.mjs --asset'); process.exit(1); }
} else if (process.argv.includes('--pages')) {
  const v = createHash('sha256').update(readFileSync(ASSET)).digest('hex').slice(0, 10), DIRS = { today: 'kauai', 'maui/today': 'maui', 'oahu/today': 'oahu', 'big-island/today': 'big-island' };
  for (const f of Object.entries(DIRS).flatMap(([d, k]) => [`${d}/index.html`, `${k}/beaches/${k}-snorkel-conditions-today.html`])) {
    const page = at('../' + f), h = readFileSync(page, 'utf8'), D = JSON.parse(/<script type="application\/json" id="calm-data">([\s\S]*?)<\/script>/.exec(h)[1]), r = calmNow(D, D.al, D.ok, D.t);
    const put = (id, words) => (s) => s.replace(new RegExp(`(<section id="${id}">)[\\s\\S]*?(</section><!--/${id}-->)`), (m, a, b) => a + words + b);
    const out = put('calm-list', r.list)(put('calm-now', r.top)(h)).replace(/(\/assets\/calm-now\.js\?v=)[0-9a-f]{10}/, (m, a) => a + v);
    if (out !== h) writeFileSync(page, out);
    console.log(`${out === h ? 'same   ' : 'written'} ${f}`);
  }
} else {
  const q = JSON.parse(readFileSync(0, 'utf8')), now = Date.parse(q.now), list = q.al || (q.features ? nwsRead({ features: q.features }) : null), out = {};
  for (const [k, D] of Object.entries(q.islands)) {
    // Of its zones an alert keeps the ones of the beaches listed. One that goes by island keeps the ones of the island.
    const zones = new Set(D.b.map((b) => b.z)), mine = (a) => (z) => NWS_WORDS[a.ev] ? nwsOnIsland({ zones: [z] }, D.k) : zones.has(z);
    const al = (list || []).filter((a) => a.to > now && (!a.zones.length || a.zones.some(mine(a)))).map((a) => ({ ...a, zones: a.zones.filter(mine(a)) }));
    // One island that fails must not take the answer off the other three.
    try { out[k] = { ...calmNow(D, al, list !== null, now), al, ok: list !== null }; } catch (e) { console.error(`no answer for ${k}: ${e.stack}`); }
  }
  console.log(JSON.stringify(out));
}
