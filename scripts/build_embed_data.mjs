// Builds embed/badge.js, embed/multi.js and embed/beaches.json, the four island beach list for
// the widget cards, and netlify/functions/data/beach_surf.mjs, the surf at each beach for our server. Kauaʻi comes from scripts/data/embed-kauai.json (its data
// lives inside index.html); Maui, Oʻahu and Hawaiʻi Island come from data/<island>.js.
// Only beaches with a /<island>/today/<id> page are listed, so every widget links
// to a real report. Run: node scripts/build_embed_data.mjs
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { pathToFileURL } from 'url';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIRS = { maui: 'maui', oahu: 'oahu', hawaii: 'big-island' };
const SHELTERED = ['lagoon', 'reef_shielded', 'pocket', 'pocket_beach', 'bay'];
const all = { kauai: JSON.parse(fs.readFileSync(path.join(root, 'scripts/data/embed-kauai.json'), 'utf8')) };
// A park its agency has closed (park_closed on the app's record): the cards say so first, with who says it and the
// date of the notice, in the same words as the pages (shut_words in scripts/prerender_conditions.py).
const shutWords = (c) => {
  if (!c) return undefined;
  if (!c.by || !/^\d{4}-\d\d-\d\d$/.test(c.on) || /[<>&"']/.test(c.by)) throw new Error('build_embed_data: park_closed needs by and on (a date), and by is printed as it stands: ' + JSON.stringify(c));
  return c.by + ', ' + new Date(c.on + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
};
// SURF. The cards print the app's own surf number, so the calibration, the exposure floor, the
// reef constants and each beach's facing come from index.html, the one place they are kept.
// If the app's math is reworded this stops, so the cards can never drift from it quietly.
const app = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const need = (re, what) => { const m = app.match(re); if (!m) throw new Error('build_embed_data: cannot find ' + what + ' in index.html. The cards copy the app surf math; update scripts/embed_surf.inc.js to match, then this check.'); return m; };
const SURF = {
  f: +need(/surf:\s*\{\s*factor:\s*([\d.]+)\s*\}/, 'FEED_CAL.surf.factor')[1],
  fl: +need(/exposureFloor:\s*([\d.]+)/, 'FEED_CAL.swellDir.exposureFloor')[1],
  r: JSON.parse(need(/const REEF=(\{[^}]+\});/, 'REEF')[1].replace(/([{,])\s*([A-Za-z0-9]+):/g, '$1"$2":').replace(/:\./g, ':0.')),
};
const BEND = vm.runInNewContext('(' + need(/const BEND=(\{.*\});/, 'BEND')[1] + ')');
SURF.n = Object.fromEntries(['peak', 'T0', 'T1', 'offFull', 'offNone', 'swLo', 'swHi', 'faceLo', 'faceHi'].map(k => [k, BEND[k]]));
// The beaches swellFloor() in index.html covers, for each way they are open that lies between faceLo and faceHi. It leaves out one behind a
// reef, and so does the math here (flr). The mark is on such a beach for the sea outside its reef, which that swell does reach.
const bends = (b) => !!BEND.shores[b.r] && b.morph !== 'lagoon' && [b.facing].concat(b.swell_facing || []).some(f => f >= BEND.faceLo && f <= BEND.faceHi);
for (const src of [
  "  if(!BEND.shores[b.r]||b.reef||b.morph==='lagoon'||b.facing<BEND.faceLo||b.facing>BEND.faceHi)return EXPOSURE_FLOOR;",
  "  if(!Number.isFinite(T)||(dir<BEND.swLo&&dir>BEND.swHi))return EXPOSURE_FLOOR;",
  "  const n=Math.abs((dir-b.facing+540)%360-180),u=x=>Math.max(0,Math.min(1,x));",
  "  return EXPOSURE_FLOOR+(BEND.peak-EXPOSURE_FLOOR)*u((T-BEND.T0)/(BEND.T1-BEND.T0))*u((BEND.offNone-n)/(BEND.offNone-BEND.offFull));",
  "  let v=surf*proj(sd,b,pt?pt.period:null);",
  "function proj(dir,b,T){const a=(dir-b.facing+360)%360,n=a>180?a-360:a;return Math.max(swellFloor(dir,T,b),Math.cos(n*Math.PI/180))*(b.reef?.4:1)}",
  "function hCal(h){return Math.max(h,h*FEED_CAL.surf.factor)}",
  "  if(!(cosOn>0)||!Number.isFinite(T))return REEF.base;",
  "  const u=x=>Math.max(0,Math.min(1,x)),south=dir>=REEF.swLo&&dir<=REEF.swHi&&b.facing>=REEF.faceLo&&b.facing<=REEF.faceHi;",
  "  const r=south?u((T-REEF.T0)/(REEF.T1-REEF.T0)):b.reef_barrier?0:u((T-REEF.long0)/(REEF.long1-REEF.long0))*u(((h||0)*cosOn-REEF.big0)/(REEF.big1-REEF.big0));",
  "      v=Math.max(v,hCal(pt.sw_h)*Math.max(swellFloor(pt.sw_d,pt.sw_t,b),cosS)*reefFactor(pt.sw_d,pt.sw_t,cosS,b,hCal(pt.sw_h)));",
  "      v=Math.max(v,hCal(pt.ww_h)*proj(pt.ww_d,b));",
  "  const sh=D.shores&&D.shores[b.swell_side||b.r];",
  "  const v=(sh&&Number.isFinite(sh.surf))?Math.max(base,eff(sh.surf,sh.swell_dir,b,sh)):base;",
  "  return b.swell_facing==null?v:[].concat(b.swell_facing).reduce((m,f)=>Math.max(m,effShore(D,Object.assign({},b,{facing:f,swell_facing:null}))),v);",
  "surf: surfValid ? +Math.max(s.current.wave_height, s.current.wave_height*FEED_CAL.surf.factor).toFixed(1) : null,",
]) if (!app.includes(src)) throw new Error('build_embed_data: the app surf math changed in index.html (missing: ' + src.trim().slice(0, 60) + '). Update scripts/embed_surf.inc.js to match, then this check.');
// Kauaʻi beach records sit inside index.html. The pin, facing, reef and shore are read from there by id, and the
// other ways the water is open to swell (swell_facing: one, or a list).
for (const [id, b] of Object.entries(all.kauai)) {
  const i = app.indexOf("{id:'" + id + "',");
  // A place the app has no beach record for carries its own pin, facing and reef in embed-kauai.json.
  // Without them its card could only ever print n/a for surf, so the build stops.
  if (i < 0) {
    if (!Number.isFinite(b.facing) || typeof b.reef !== 'boolean' || !b.r) throw new Error('build_embed_data: ' + id + ' is not in index.html. Give it facing, reef and r in scripts/data/embed-kauai.json, or its card shows no surf.');
    continue;
  }
  const j = app.indexOf("{id:'", i + 5), rec = app.slice(i, j < 0 ? i + 3000 : j);
  const fc = rec.match(/[,{\s]facing:(\d+)/), rg = rec.match(/[,{\s]r:'([^']+)'/), at = rec.match(/[,{\s]lat:([\d.]+),\s*lon:(-[\d.]+)/);
  if (!fc || !rg || !at) throw new Error('build_embed_data: no facing, shore or pin for ' + id + ' in index.html');
  b.lat = +(+at[1]).toFixed(4); b.lon = +(+at[2]).toFixed(4); b.facing = +fc[1]; b.reef = /[,{\s]reef:true/.test(rec); b.r = rg[1];
  b.morph = (rec.match(/[,{\s]morph:'([^']+)'/) || [])[1]; b.stream = /[,{\s]stream:true/.test(rec);
  const sf = rec.match(/[,{\s]swell_facing:(\d+|\[[\d,\s]+\])/), side = rec.match(/[,{\s]swell_side:'([^']+)'/);
  if (/swell_(facing|side):/.test(rec) && !sf && !side) throw new Error('build_embed_data: cannot read swell_facing for ' + id + ' in index.html');
  b.swell_facing = sf && JSON.parse(sf[1]); b.swell_side = side && side[1];
  const pc = rec.match(/[,{\s]park_closed:\{by:'([^']+)',on:'([^']+)'/);
  if (/[,{\s]park_closed:/.test(rec) && !pc) throw new Error('build_embed_data: cannot read park_closed for ' + id + ' in index.html');
  b.shut = shutWords(pc && { by: pc[1], on: pc[2] });
}
// Every beach the app has, with or without a card: for our server's own copy of the surf math, further down.
const RECORDS = { kauai: vm.runInNewContext('(' + need(/\nlet B=(\[[\s\S]*?\n\]);/, 'the Kauaʻi beaches')[1] + ')') };
for (const [k, dir] of Object.entries(DIRS)) {
  const ctx = { window: { ISLANDS: { [k]: {} } }, RULES: new Proxy({}, { get: () => () => () => false }), console };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'data', k + '.js'), 'utf8'), ctx);
  RECORDS[k] = ctx.window.ISLANDS[k].data.beaches;
  const out = {};
  for (const b of ctx.window.ISLANDS[k].data.beaches) {
    if (!fs.existsSync(path.join(root, dir, 'today', b.id + '.html'))) continue;
    const sh = SHELTERED.includes(b.morph) || !!b.reef;
    // Some source names carry review notes in brackets; keep the plain name.
    const name = /[;\u2013\u2014]/.test(b.name) ? b.name.split(' (')[0] : b.name;
    out[b.id] = { name, lat: +(+b.lat).toFixed(4), lon: +(+b.lon).toFixed(4), sheltered: sh,
      category: b.warning_only ? ((b.intents || []).includes('swim') ? 'hazard' : 'noswim') : (sh && b.kid ? 'swim' : 'conditional'), r: b.r, facing: b.facing, reef: !!b.reef, reef_barrier: !!b.reef_barrier, harbor: !!b.harbor, morph: b.morph, swell_facing: b.swell_facing, swell_side: b.swell_side, stream: !!b.stream, shut: shutWords(b.park_closed) };
  }
  all[k] = out;
}
const code = { swim: 's', conditional: 'c', noswim: 'n', hazard: 'h' };
// NWS forecast zone per beach, read from the app's own table. The cards match surf alerts by it.
const zoneSrc = app.match(/const BEACH_NWS_ZONE=\{([^}]*)\}/);
if (!zoneSrc) throw new Error('build_embed_data: BEACH_NWS_ZONE is not in index.html');
const ZONES = Object.fromEntries([...zoneSrc[1].matchAll(/(\w+):'(HIZ\d{3})'/g)].map(m => [m[1], m[2]]));
const compact = {};
for (const [k, beaches] of Object.entries(all)) {
  compact[k] = {};
  for (const [id, b] of Object.entries(beaches)) {
    if (!ZONES[id]) throw new Error('build_embed_data: no NWS zone for ' + k + '/' + id + ' in BEACH_NWS_ZONE in index.html');
    if (!Number.isFinite(b.facing) || !b.r) throw new Error('build_embed_data: ' + k + '/' + id + ' has no facing or shore');
    // The side stands here for its sea reading alone, so it is the one whose offshore point the app reads for the beach. A harbor has null
    // for the way it faces: its card gives no surf, because the breakwaters stand between it and the open sea.
    compact[k][id] = [b.name, b.lat, b.lon, b.sheltered ? 1 : 0, code[b.category], b.harbor ? null : b.facing, b.reef ? (b.reef_barrier ? 2 : 1) : 0, b.swell_side || b.r, ZONES[id]];
    if (bends(b) || b.swell_facing || b.stream) compact[k][id].push(bends(b) ? 1 : 0);
    if (b.swell_facing || b.stream) compact[k][id].push(b.swell_facing || 0);
    if (b.stream) compact[k][id].push(1);
  }
}
// island: {beach id: who closed the park and the date of the notice}. Empty when no park is closed.
const SHUT = {};
for (const [k, beaches] of Object.entries(all)) for (const [id, b] of Object.entries(beaches)) if (b.shut) (SHUT[k] = SHUT[k] || {})[id] = b.shut;
const surfFn = fs.readFileSync(path.join(root, 'scripts/embed_surf.inc.js'), 'utf8').replace(/\n$/, '').replace('__SURF__', JSON.stringify(SURF));
// The cards treat an alert copy as too old at the app's own limit.
if (!app.includes('const NWS_MAX_AGE=45*60*1000')) throw new Error('build_embed_data: the app changed how old an alert copy may be. Update scripts/embed_nws_card.inc.js to match.');
const nwsMatch = fs.readFileSync(path.join(root, 'scripts/nws_surf.inc.js'), 'utf8');
if (!app.includes(nwsMatch)) throw new Error('build_embed_data: index.html and scripts/nws_surf.inc.js carry different surf alert matchers');
const floodMatch = fs.readFileSync(path.join(root, 'scripts/nws_flood.inc.js'), 'utf8');
if (!app.includes(floodMatch)) throw new Error('build_embed_data: index.html and scripts/nws_flood.inc.js carry different flood alert matchers');
// The State's water advisories go by the same rule and in the same words as on our pages.
const stateMatch = fs.readFileSync(path.join(root, 'scripts/state_water.inc.js'), 'utf8');
const nwsFn = nwsMatch + floodMatch + stateMatch + fs.readFileSync(path.join(root, 'scripts/embed_nws_card.inc.js'), 'utf8').replace(/\n$/, '');
const feedFn = fs.readFileSync(path.join(root, 'scripts/embed_feed.inc.js'), 'utf8').replace(/\n$/, '');
const tpl = fs.readFileSync(path.join(root, 'scripts/embed_badge.tpl.js'), 'utf8').replace('__FEED_FN__', () => feedFn).replace('__SURF_FN__', () => surfFn).replace('__NWS_FN__', () => nwsFn);
// Plain ASCII output, so the ʻokina and kahakō survive on partner pages that
// do not declare UTF-8.
if (!tpl.includes('__SHUT__')) throw new Error('build_embed_data: scripts/embed_badge.tpl.js has no place for the closed parks');
const js = tpl.replace('__DATA__', JSON.stringify(compact)).replace('__SHUT__', JSON.stringify(SHUT)).replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
fs.writeFileSync(path.join(root, 'embed/badge.js'), js);
// The several beach widget carries the same list, from its own template.
const tplMulti = fs.readFileSync(path.join(root, 'scripts/embed_multi.tpl.js'), 'utf8').replace('__FEED_FN__', () => feedFn).replace('__SURF_FN__', () => surfFn).replace('__NWS_FN__', () => nwsFn);
if (!tplMulti.includes('__SHUT__')) throw new Error('build_embed_data: scripts/embed_multi.tpl.js has no place for the closed parks');
fs.writeFileSync(path.join(root, 'embed/multi.js'), tplMulti.replace('__DATA__', JSON.stringify(compact)).replace('__SHUT__', JSON.stringify(SHUT)).replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')));
const list = {};
for (const [k, beaches] of Object.entries(all)) {
  list[k] = Object.entries(beaches).map(([id, b]) => ({ id, name: b.name, r: b.r || '' }))
    .sort((a, b) => a.r.localeCompare(b.r) || a.name.localeCompare(b.name));
}
fs.writeFileSync(path.join(root, 'embed/beaches.json'), JSON.stringify(list));
// The same math and the same facts of each beach for our server: /api/wx?k=surf and the connector (netlify/functions/mcp.mjs) give this number.
const shape = (b) => ({ fc: b.facing, rf: b.reef ? (b.reef_barrier ? 2 : 1) : undefined, r: b.swell_side || b.r, bn: bends(b) ? 1 : undefined, sf: b.swell_facing || undefined });
// A harbor is left out: its breakwaters stand between it and the open sea, so it has no surf of ours.
const SHAPE = Object.fromEntries(Object.entries(RECORDS).map(([k, list]) => [k, Object.fromEntries(list.filter((b) => !b.harbor).map((b) => {
  if (!Number.isFinite(b.facing) || !b.r) throw new Error('build_embed_data: ' + k + '/' + b.id + ' has no facing or shore');
  const c = compact[k][b.id], s = shape(b);
  // A card reads its beach out of the same record by another road, so the two have to agree.
  if (c && JSON.stringify([s.fc, s.rf || 0, s.r, s.bn || 0, s.sf || 0]) !== JSON.stringify([c[5], c[6], c[7], c[9] || 0, c[10] || 0])) throw new Error('build_embed_data: the card and the record of ' + k + '/' + b.id + ' differ');
  return [b.id, s];
}))]));
fs.writeFileSync(path.join(root, 'netlify/functions/data/beach_surf.mjs'), `// Written by scripts/build_embed_data.mjs. Do not edit: the math is scripts/embed_surf.inc.js, the rest comes from the beach records.
// fc: the way the beach faces. rf: 1 on a reef, 2 behind a barrier reef or a breakwater. r: the side whose offshore point it reads.
// bn: long north swell bends in there, behind a reef (rf) as far as the sea outside it. sf: the other ways the water is open to swell, one or a list.
${surfFn}
export { surfFor, seaPt };
export default {
${Object.entries(SHAPE).map(([k, b]) => `  ${k}: {\n${Object.entries(b).map(([id, x]) => `    ${id}: ${JSON.stringify(x)},`).join('\n')}\n  },`).join('\n')}
};
`);
console.log(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, Object.keys(v).length])));
// Last, so build_card_points.mjs can read the new coordinates from embed/multi.js.
// Every beach needs its reading from the server: /api/wx?k=cards answers from card_points.mjs.
const POINTS = (await import(pathToFileURL(path.join(root, 'netlify/functions/data/card_points.mjs')).href)).default;
for (const [k, beaches] of Object.entries(all)) for (const [id, b] of Object.entries(beaches)) {
  const p = POINTS[k] && POINTS[k].b[id];
  if (!p || p[2] !== b.lat || p[3] !== b.lon) throw new Error('build_embed_data: ' + k + '/' + id + ' is new or moved. Run node scripts/build_card_points.mjs');
}
