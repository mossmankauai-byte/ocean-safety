// Builds scripts/data/embed-zones.json: the NWS public forecast zone (HIZxxx) each widget beach
// sits in. The cards use it to tell whether an active High Surf Advisory or Warning covers a beach.
// A beach is placed by the zone shapes NWS publishes: the zone that contains its point, or, since a
// beach point often falls just off the mapped shoreline, the zone whose edge is nearest within 5 km.
// A beach with no zone inside 5 km is left out, and the cards then treat any surf alert that names
// its island as covering it.
// Run after node scripts/build_embed_data.mjs, when the beach list or the NWS zones change:
//   node scripts/build_embed_zones.mjs
import fs from 'fs';
import path from 'path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const js = fs.readFileSync(path.join(root, 'embed/badge.js'), 'utf8');
const D = JSON.parse(js.split('\n').find(l => l.trim().startsWith('var DATA=')).trim().slice(9, -1));
const H = { 'user-agent': 'beach-card-build', accept: 'application/geo+json' };
async function get(u) {
  for (let t = 0; t < 4; t++) {
    try { const r = await fetch(u, { headers: H }); if (r.ok) return await r.json(); } catch (e) {}
    await new Promise(r => setTimeout(r, 900 * (t + 1)));
  }
  throw new Error('build_embed_zones: no answer from ' + u);
}
const list = (await get('https://api.weather.gov/zones?area=HI&type=land')).features.map(f => f.properties.id).filter(id => /^HIZ\d{3}$/.test(id));
const zones = [];
for (const id of list) {
  const f = await get('https://api.weather.gov/zones/forecast/' + id), g = f.geometry;
  if (!g) throw new Error('build_embed_zones: no shape for ' + id);
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates
    : (g.geometries || []).flatMap(x => x.type === 'Polygon' ? [x.coordinates] : x.coordinates);
  zones.push({ id, name: f.properties.name, polys });
}
const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
// Distance in km from a point to a ring's nearest edge, on a flat local grid.
const ringKm = (x, y, r) => {
  const kx = 111.32 * Math.cos(y * Math.PI / 180), ky = 110.57; let best = Infinity;
  for (let i = 0; i < r.length - 1; i++) {
    const ax = (r[i][0] - x) * kx, ay = (r[i][1] - y) * ky, bx = (r[i + 1][0] - x) * kx, by = (r[i + 1][1] - y) * ky;
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
};
const out = {}, how = { inside: 0, near: 0, none: [] }, far = [];
for (const [k, beaches] of Object.entries(D)) {
  out[k] = {};
  for (const id of Object.keys(beaches).sort()) {
    const [, lat, lon] = beaches[id]; let hit = null, best = null;
    for (const z of zones) for (const p of z.polys) {
      if (inRing(lon, lat, p[0]) && !p.slice(1).some(h => inRing(lon, lat, h))) hit = z;
      const d = ringKm(lon, lat, p[0]); if (!best || d < best.d) best = { z, d };
    }
    if (hit) { out[k][id] = hit.id; how.inside++; }
    else if (best && best.d <= 5) { out[k][id] = best.z.id; how.near++; if (best.d > 1) far.push(k + '/' + id + ' ' + best.z.id + ' ' + best.d.toFixed(1) + ' km'); }
    else how.none.push(k + '/' + id);
  }
}
fs.mkdirSync(path.join(root, 'scripts/data'), { recursive: true });
fs.writeFileSync(path.join(root, 'scripts/data/embed-zones.json'), JSON.stringify(out, null, 1) + '\n');
console.log('zones: ' + zones.length + ', beaches inside a zone: ' + how.inside + ', placed by nearest edge: ' + how.near + ', no zone: ' + (how.none.join(', ') || 'none'));
if (far.length) console.log('nearest edge over 1 km: ' + far.join('; '));
