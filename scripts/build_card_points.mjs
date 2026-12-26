/* Which Open-Meteo points the embed cards need, written to netlify/functions/data/card_points.mjs.
 *
 *   node scripts/build_card_points.mjs           write the file
 *   node scripts/build_card_points.mjs --check   compare the file with Open-Meteo, write nothing
 *
 * Many beaches sit in the same cell of the weather and wave models and always read the same.
 * This asks Open-Meteo for five days of hourly readings at every beach and at each island's
 * overview point, groups the places whose readings are identical in every hour, and keeps one point
 * per group. The server then asks for 114 points instead of 296 and every beach still gets the
 * number it would get if asked for alone. Run it again after adding or moving a beach;
 * build_embed_data.mjs stops when a beach is missing here or has moved.
 * With OPEN_METEO_KEY in the environment it asks the paid hosts, as our server does.
 */
import fs from 'node:fs';
import path from 'node:path';
import { meteo } from '../netlify/functions/data/open_meteo.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const file = path.join(root, 'netlify/functions/data/card_points.mjs');
const src = fs.readFileSync(path.join(root, 'embed/multi.js'), 'utf8'), tpl = fs.readFileSync(path.join(root, 'scripts/embed_multi.tpl.js'), 'utf8');
const pick = (s, re, what) => { const m = s.match(re); if (!m) throw new Error('build_card_points: no ' + what); return JSON.parse(m[1]); };
const DATA = pick(src, /var DATA=(\{.*?\});\n/s, 'DATA in embed/multi.js'), ISL = pick(tpl, /var ISL=(\{.*?\});/, 'ISL in the template');
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('Open-Meteo answered ' + r.status); const j = await r.json(); return Array.isArray(j) ? j : [j]; };
const out = {};
for (const [isl, beaches] of Object.entries(DATA)) {
  const places = [['_island', ISL[isl][2], ISL[isl][3]], ...Object.entries(beaches).map(([id, v]) => [id, v[1], v[2]])];
  const q = `latitude=${places.map((p) => p[1]).join(',')}&longitude=${places.map((p) => p[2]).join(',')}&timezone=Pacific%2FHonolulu&past_days=2&forecast_days=3`;
  const w = await get(meteo('forecast', `${q}&hourly=wind_speed_10m,uv_index&wind_speed_unit=mph`));
  const m = await get(meteo('marine', `${q}&hourly=wave_height&length_unit=imperial`));
  if (w.length !== places.length || m.length !== places.length) throw new Error('build_card_points: short answer for ' + isl);
  const o = out[isl] = { w: [], m: [], b: {} }, seen = { w: new Map(), m: new Map() };
  const slot = (kind, key, p) => { if (!seen[kind].has(key)) { seen[kind].set(key, o[kind].length); o[kind].push([p[1], p[2]]); } return seen[kind].get(key); };
  places.forEach((p, i) => {
    const wh = w[i].hourly, mh = m[i].hourly;
    if (!wh.wind_speed_10m.some(Number.isFinite) || !mh.wave_height.some(Number.isFinite)) throw new Error('build_card_points: no readings for ' + isl + '/' + p[0]);
    o.b[p[0]] = [slot('w', JSON.stringify([wh.wind_speed_10m, wh.uv_index]), p), slot('m', JSON.stringify(mh.wave_height), p), p[1], p[2]];
  });
  console.log(`${isl}: ${places.length} places, ${o.w.length} wind and UV points, ${o.m.length} wave points`);
}
const text = '// Written by scripts/build_card_points.mjs. Do not edit by hand.\n// w and m are the points asked for. b is place: [index in w, index in m, latitude, longitude].\nexport default ' + JSON.stringify(out) + ';\n';
if (process.argv.includes('--check')) {
  const same = fs.readFileSync(file, 'utf8') === text; console.log(same ? 'card_points.mjs matches Open-Meteo' : 'card_points.mjs is out of date'); process.exit(same ? 0 : 1);
}
fs.writeFileSync(file, text);
