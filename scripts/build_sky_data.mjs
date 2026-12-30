// Writes culture/sky/stars.json, the stars behind the night sky of the Culture layer (culture/sky.js).
//   npm pack d3-celestial@0.7.35, unpack it, then: node scripts/build_sky_data.mjs <folder>/package/data
// Star places and brightness come from d3-celestial (BSD 3-Clause, culture/sky/LICENSES.txt). The names and
// the star lines are ours, in culture/sky/names.json, and never come from here.
import fs from 'node:fs';
const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/build_sky_data.mjs <d3-celestial/data>'); process.exit(1); }
const read = f => JSON.parse(fs.readFileSync(dir + '/' + f, 'utf8'));
const N = JSON.parse(fs.readFileSync(new URL('../culture/sky/names.json', import.meta.url), 'utf8'));
const want = new Set(Object.keys(N.stars).map(Number));
N.figures.forEach(f => (f.seg || []).forEach(s => s.forEach(h => want.add(h))));
const west = read('starnames.json'), r = (x, n) => +(+x).toFixed(n), stars = [], names = {};
const ra = x => r((+x + 360) % 360, 3);
const all = read('stars.8.json').features;
for (const f of all) {
  const m = +f.properties.mag, [a, d] = f.geometry.coordinates;
  if (m > 5 && !want.has(f.id)) continue;
  stars.push([f.id, ra(a), r(d, 3), r(m, 1), r(f.properties.bv || 0, 1)]);
  want.delete(f.id);
  // A bright star with no Hawaiian name in our sources still answers a tap, with its western name.
  const w = (N.west[f.id] || {}).as || west[f.id] && west[f.id].name;
  if (m <= 2.6 && w && w !== 'Toliman' && !N.stars[f.id]) names[f.id] = w;
}
if (want.size) { console.error('not in the catalog: ' + [...want].join(' ')); process.exit(1); }
stars.sort((x, y) => x[3] - y[3] || x[0] - y[0]);
const lines = {}, con = read('constellations.lines.json').features;
N.figures.filter(f => f.lines).forEach(f => {
  const g = con.find(c => c.id === f.lines).geometry;
  lines[f.k] = g.coordinates.map(l => l.map(p => [ra(p[0]), r(p[1], 2)]));
});
fs.writeFileSync(new URL('../culture/sky/stars.json', import.meta.url), JSON.stringify({ stars, west: names, lines }) + '\n');
console.log(stars.length + ' stars, ' + Object.keys(names).length + ' with a western name only');
