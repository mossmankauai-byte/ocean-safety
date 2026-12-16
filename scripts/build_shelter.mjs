// Builds SHELTER_ARCS in index.html: for every beach on all four islands, the compass bearings
// along which open water runs at least RANGE metres from the beach without crossing land.
// eff() uses these windows to cut swell that has to wrap around a headland or into a bay.
//
// Land comes from the ahupuaʻa polygons in culture/ahupuaa/<island>.geojson (their union is the
// island). Other islands are left out on purpose: a distant island's shadow fills in with
// distance, so counting it would under-read. Beaches whose point sits more than SNAP_MAX inside
// the outline get no entry, which means no shelter cut (the app keeps the open ocean reading).
//
// Run: node scripts/build_shelter.mjs   (rewrites the SHELTER_ARCS line in index.html)
import fs from 'fs'; import vm from 'vm';
const ROOT = new URL('..', import.meta.url).pathname;
const CELL = 30, STEP = 2, RANGE = 12000, SNAP_MAX = 300;
const BOX = { kauai: [-160.0, 21.70, -159.15, 22.40], maui: [-156.75, 20.45, -155.90, 21.10],
              oahu: [-158.40, 21.15, -157.55, 21.80], hawaii: [-156.20, 18.85, -154.75, 20.35] };

function loadBeaches() {
  const src = fs.readFileSync(ROOT + 'index.html', 'utf8');
  const i = src.indexOf('let B=['); let d = 0, j = i + 6;
  for (; j < src.length; j++) { const c = src[j]; if (c === '[') d++; else if (c === ']' && --d === 0) break; }
  const out = { kauai: vm.runInNewContext('(' + src.slice(i + 6, j + 1) + ')') };
  const any = new Proxy(() => any, { get: () => any, apply: () => any });
  for (const isl of ['maui', 'oahu', 'hawaii']) {
    const ctx = { window: { ISLANDS: { [isl]: {} } }, console, RULES: any };
    ctx.ISLANDS = ctx.window.ISLANDS;
    vm.runInNewContext(fs.readFileSync(ROOT + `data/${isl}.js`, 'utf8'), ctx);
    out[isl] = ctx.window.ISLANDS[isl].data.beaches;
  }
  return out;
}

function landMask(isl) {
  const g = JSON.parse(fs.readFileSync(ROOT + `culture/ahupuaa/${isl}.geojson`, 'utf8'));
  const polys = [];
  for (const f of g.features) { const t = f.geometry; for (const p of (t.type === 'MultiPolygon' ? t.coordinates : [t.coordinates])) polys.push(p); }
  const box = BOX[isl], lat0 = (box[1] + box[3]) / 2;
  const dLat = CELL / 111320, dLon = CELL / (111320 * Math.cos(lat0 * Math.PI / 180));
  const W = Math.ceil((box[2] - box[0]) / dLon), H = Math.ceil((box[3] - box[1]) / dLat), M = new Uint8Array(W * H);
  for (const poly of polys) {
    let lo = Infinity, hi = -Infinity; for (const [, y] of poly[0]) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    for (let r = Math.max(0, Math.floor((lo - box[1]) / dLat)); r <= Math.min(H - 1, Math.ceil((hi - box[1]) / dLat)); r++) {
      const y = box[1] + (r + .5) * dLat, xs = [];
      for (const ring of poly) for (let k = 0; k < ring.length; k++) {
        const [x1, y1] = ring[k], [x2, y2] = ring[(k + 1) % ring.length];
        if ((y1 <= y) !== (y2 <= y)) xs.push(x1 + (y - y1) / (y2 - y1) * (x2 - x1));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let c = Math.max(0, Math.ceil((xs[k] - box[0]) / dLon - .5)); c <= Math.min(W - 1, Math.floor((xs[k + 1] - box[0]) / dLon - .5)); c++) M[r * W + c] = 1;
    }
  }
  return (lat, lon) => { const c = Math.floor((lon - box[0]) / dLon), r = Math.floor((lat - box[1]) / dLat); return (c < 0 || r < 0 || c >= W || r >= H) ? 0 : M[r * W + c]; };
}

function arcs(b, land) {
  const ky = 111320, kx = 111320 * Math.cos(b.lat * Math.PI / 180);
  // Start from open water: the beach point itself, or the nearest water within SNAP_MAX in the
  // half plane the beach faces, then 90 m further out so the first metres of sand do not block.
  let o = null, a = b.facing * Math.PI / 180;
  if (!land(b.lat, b.lon)) o = [b.lat, b.lon];
  else for (let r = CELL; r <= SNAP_MAX && !o; r += CELL / 2) for (let d = -90; d <= 90; d += 3) {
    const t = (b.facing + d) * Math.PI / 180, la = b.lat + Math.cos(t) * r / ky, lo = b.lon + Math.sin(t) * r / kx;
    if (!land(la, lo)) { o = [la, lo]; a = t; break; }
  }
  if (!o) return null;
  const la = o[0] + Math.cos(a) * 90 / ky, lo = o[1] + Math.sin(a) * 90 / kx;
  if (!land(la, lo)) o = [la, lo];
  const open = [];
  for (let brg = 0; brg < 360; brg += STEP) {
    const ux = Math.sin(brg * Math.PI / 180), uy = Math.cos(brg * Math.PI / 180);
    let run = 0, blocked = false;   // three land samples in a row (45 m) block; single specks do not
    for (let s = CELL; s <= RANGE && !blocked; s += CELL / 2) {
      if (land(o[0] + uy * s / ky, o[1] + ux * s / kx)) { if (++run >= 3) blocked = true; } else run = 0;
    }
    open.push(!blocked);
  }
  const out = [];
  for (let i = 0; i < open.length; i++) if (open[i] && !open[(i + open.length - 1) % open.length]) {
    let j = i; while (open[(j + 1) % open.length] && j - i < open.length - 1) j++;
    out.push(`${i * STEP}-${(j * STEP) % 360}`);
  }
  if (open.every(Boolean)) return '0-358';
  return out.join(' ');
}

const all = loadBeaches(), table = {}, skipped = [];
for (const isl of Object.keys(BOX)) {
  const land = landMask(isl);
  for (const b of all[isl]) { const w = arcs(b, land); if (w === null) skipped.push(b.id); else table[b.id] = w; }
}
const line = 'const SHELTER_ARCS=' + JSON.stringify(table).replace(/"([a-z0-9_]+)":/g, '$1:').replace(/"/g, "'") + ';';
const html = fs.readFileSync(ROOT + 'index.html', 'utf8');
const re = /^const SHELTER_ARCS=.*;$/m;
if (!re.test(html)) { console.error('SHELTER_ARCS line not found in index.html'); process.exit(1); }
fs.writeFileSync(ROOT + 'index.html', html.replace(re, line));
console.log(`SHELTER_ARCS: ${Object.keys(table).length} beaches, no entry for ${skipped.length}: ${skipped.join(', ')}`);
