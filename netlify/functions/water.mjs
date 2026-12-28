// OceanSafe water quality feed: river levels, State advisories and State bacteria tests, per beach.
//
//   /api/water?island=oahu -> { at, island, rivers, adv, more, tests }
//     rivers: { <beach id>: { name, high, now, avg, cfs, t } }
//     adv:    [ { type, place, posted, wide, beaches: [ids] } ]
//     more:   [ { type, place, posted } ], open at places on the island that are none of our beaches
//     tests:  { <beach id>: { d, place, v, lim, over } } or { d, place, old: true }
//   /api/water?k=adv -> { at, adv: { kauai: [...], maui: [...], oahu: [...], hawaii: [...] } }
//     The advisories alone, for the pages, the partner cards and link previews. Read by scripts/state_water.inc.js.
//
// Each part is null when its source could not be read. Null is never "all clear": the app then says
// nothing new and its rain rule runs alone. Everything here can only add caution.
//
// Sources
//   USGS river gauges: api.waterdata.usgs.gov (the replacement for waterservices.usgs.gov, which
//     USGS says it will shut down in early 2027). Works without a key; set USGS_API_KEY for a
//     higher request limit.
//   Hawaii Department of Health, Clean Water Branch: eha-cloud.doh.hawaii.gov/cwb. Its answers
//     carry staff names and emails. Only the fields named below are ever passed on.
//
// Hosts, gauge numbers and island ids are all in this file. The request only picks an island.

import DATA from './data/beaches.json' with { type: 'json' };
import STATIONS from './data/water-stations.json' with { type: 'json' };

const USGS = 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items';
const CWB = 'https://eha-cloud.doh.hawaii.gov/cwb/api';
const STATE_ISLAND = { kauai: 2, oahu: 3, maui: 6, hawaii: 8 };

// Which gauge speaks for which beach. cfs is the flow that 95 of 100 days since 2017 stayed
// under (USGS daily means, 2017 to Dec 2026). Checked against State brown water advisories for
// the same years: days over it were 2 to 5 times more likely to fall inside an advisory.
// Left out on purpose: Haleiwa (no gauge on the Anahulu River), Wahikuli (the Kahoma gauge did
// not track advisories), Waialae, Waialea, Pololu, Punaluu and Honuapo (no working gauge on
// their streams). Those keep the rain rule alone.
// A list of gauges means any one of them can raise the flag, so one broken gauge does not blind it.
const HANALEI = { site: '16103000', name: 'Hanalei River', cfs: 885 };
const WAINIHA = { site: '16108000', name: 'Wainiha River', cfs: 469 };
const WAILUA = { site: '16068000', name: 'Wailua River, north fork', cfs: 126 };
const ALA_WAI = { site: '16247100', name: 'Mānoa and Pālolo canal, which feeds the Ala Wai', cfs: 61 };
const HONOKOHAU = { site: '16620000', name: 'Honokōhau Stream', cfs: 110 };
export const GAUGES = {
  kauai: {
    hanalei: [HANALEI], kalihiwai: [HANALEI], lumahai: [WAINIHA], wainiha: [WAINIHA],
    wailua: [WAILUA], lydgate: [WAILUA], kapaa_beach_park: [WAILUA], anahola: [WAILUA],
    moloaa: [WAILUA], hanamaulu: [WAILUA],
  },
  oahu: {
    waimea_bay: [{ site: '16330000', name: 'Waimea River', cfs: 63 }],
    kailua_beach_park: [{ site: '16254000', name: 'Makawao Stream above Kailua', cfs: 11 }],
    bellows: [{ site: '16249000', name: 'Waimānalo Stream', cfs: 9 }],
    waikiki: [ALA_WAI], ala_moana: [ALA_WAI], duke_kahanamoku: [ALA_WAI],
    fort_derussy: [ALA_WAI], grays_beach: [ALA_WAI], kuhio_beach: [ALA_WAI],
  },
  maui: {
    honolua_bay: [HONOKOHAU], dt_fleming: [HONOKOHAU],
    kahului_harbor: [{ site: '16604500', name: 'Wailuku River', cfs: 153 }],
  },
  hawaii: {
    honolii: [{ site: '16717000', name: 'Honoliʻi Stream', cfs: 437 }, { site: '16704000', name: 'Wailuku River', cfs: 832 }],
  },
};

const HOUR = 3600e3;
const RIVER_STALE = 6 * HOUR;   // gauges report about hourly; an older last reading is not "now"
const ADV_KM = 0.5;
const TEST_DAYS = 30;           // an older test says nothing about the water now, so no number
const BACTERIA_LIMIT = 130;     // State Beach Action Value, enterococci per 100 mL

async function getJSON(url, headers = {}, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json', ...headers } });
    return r.ok ? await r.json() : null;
  } catch { return null; } finally { clearTimeout(t); }
}

const hstDay = (ms) => new Date(ms - 10 * HOUR).toISOString().slice(0, 10);
// State times are UTC with no zone mark ("2026-12-01T02:13:02.3500000").
const stateMs = (s) => Date.parse(String(s).slice(0, 19) + 'Z');

export function readRivers(j, gauges, now) {
  if (!j || !Array.isArray(j.features)) return null;
  const by = {};
  for (const f of j.features) {
    const p = (f && f.properties) || {};
    // A gauge that is out reports null. Number(null) is 0, so check the raw value first.
    if (p.value === null || p.value === undefined || p.value === '') continue;
    const v = Number(p.value), t = Date.parse(p.time);
    if (!Number.isFinite(v) || v < 0 || !Number.isFinite(t)) continue;
    const site = String(p.monitoring_location_id).replace('USGS-', '');
    (by[site] = by[site] || []).push([t, v]);
  }
  const read = {};
  for (const [site, a] of Object.entries(by)) {
    a.sort((x, y) => x[0] - y[0]);
    const last = a[a.length - 1];
    if (now - last[0] > RIVER_STALE) continue;
    const span = last[0] - a[0][0];
    read[site] = { t: last[0], now: last[1], avg: span >= 12 * HOUR ? a.reduce((s, x) => s + x[1], 0) / a.length : null };
  }
  const out = {};
  for (const [id, list] of Object.entries(gauges)) {
    const got = list.filter((g) => read[g.site]).map((g) => {
      const r = read[g.site];
      // High on the day's average (what the test above used) or right now, so a river that has
      // just come up does not wait for its average to catch up.
      return { name: g.name, high: r.now >= g.cfs || (r.avg !== null && r.avg >= g.cfs),
        now: +r.now.toFixed(1), avg: r.avg === null ? null : +r.avg.toFixed(1), cfs: g.cfs, t: new Date(r.t).toISOString() };
    });
    if (got.length) out[id] = got.find((g) => g.high) || got[0];
  }
  return out;
}

// Distance in km from a point to a WKT POINT or POLYGON. 0 inside a polygon.
export function wktKm(wkt, lat, lon) {
  const n = (String(wkt).match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  const kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.57;
  const pts = [];
  for (let i = 0; i + 1 < n.length; i += 2) pts.push([(n[i] - lon) * kx, (n[i + 1] - lat) * ky]);
  if (!pts.length) return Infinity;
  if (!/^\s*(MULTI)?POLYGON/i.test(wkt)) return Math.min(...pts.map((p) => Math.hypot(p[0], p[1])));
  let best = Infinity, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [x1, y1] = pts[j], [x2, y2] = pts[i], dx = x2 - x1, dy = y2 - y1;
    const u = dx || dy ? Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / (dx * dx + dy * dy))) : 0;
    best = Math.min(best, Math.hypot(x1 + u * dx, y1 + u * dy));
    if ((y1 > 0) !== (y2 > 0) && 0 < ((x2 - x1) * (0 - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside ? 0 : best;
}

// State advisory types that tell people to stay out, and the short name the app uses for each.
const ADV_TYPES = {
  'Brown Water Advisory': 'brown', 'Beach Advisory': 'bacteria', 'Beach Notification': 'bacteria', 'Sewage Spill': 'sewage',
};
// The State writes some names with a plain apostrophe or a quotation mark: "Hanama'ulu Beach". The one in "Gillin's" stays.
// Names go into our pages, so nothing that could be read as markup leaves here.
const named = (s) => okina(s.replace(/<[^>]*>|[<>]/g, ' ').replace(/\s+/g, ' ').trim());
const okina = (s) => s.replace(/(^|[\s(])['\u2018\u2019`](?=\p{L})/gu, '$1ʻ').replace(/(\p{L})['\u2018\u2019`](?=\p{L})(?!s\b)/gu, '$1ʻ');
// Every advisory open on an island, also at a place that is none of our beaches (beaches is empty then).
function openAdvisories(j, island, beaches) {
  if (!j || !Array.isArray(j.list)) return null;
  const out = [];
  for (const e of j.list) {
    const type = ADV_TYPES[e.type];
    if (!type || e.status !== 'Open') continue;
    if (!e.isStatewide && e.islandId !== STATE_ISLAND[island]) continue;
    const wide = !!(e.isStatewide || e.isIslandWide);
    const locs = (e.locations || []).filter((l) => l && l.geometry);
    const ids = wide ? [] : beaches.filter((b) => locs.some((l) => wktKm(l.geometry, b.lat, b.lon) <= ADV_KM)).map((b) => b.id);
    const ms = stateMs(e.postedDate);
    const place = e.locationName || ((/ at (.+?),[^,]*$/.exec(e.title || '') || [])[1]) || '';
    out.push({ type, place: wide ? '' : named(place), posted: Number.isFinite(ms) ? hstDay(ms) : null, wide, beaches: ids });
  }
  return out;
}
const ours = (a) => a.wide || a.beaches.length > 0;
export const readAdvisories = (j, island, beaches) => { const all = openAdvisories(j, island, beaches); return all && all.filter(ours); };
export const readOthers = (j, island, beaches) => { const all = openAdvisories(j, island, beaches); return all && all.filter((a) => !ours(a)).map(({ type, place, posted }) => ({ type, place, posted })); };

export function readTests(j, stationsFor, stations, now) {
  if (!j || !Array.isArray(j.list)) return null;
  const latest = {};
  for (const r of j.list) {
    const s = r.sampleTest && r.sampleTest.sample;
    if (!s || !Number.isFinite(r.amount) || !/^\d{4}-\d\d-\d\d/.test(s.sampleDate || '')) continue;
    const d = s.sampleDate.slice(0, 10), cur = latest[s.stationId];
    // Same day, two samples: keep the higher one.
    if (!cur || d > cur.d || (d === cur.d && r.amount > cur.v)) latest[s.stationId] = { d, v: r.amount };
  }
  const cut = hstDay(now - TEST_DAYS * 24 * HOUR), out = {};
  for (const [id, sts] of Object.entries(stationsFor)) {
    const all = sts.map((s) => ({ place: stations[s].name, ...(latest[s] || { d: stations[s].last }) }));
    const fresh = all.filter((x) => x.v !== undefined && x.d >= cut);
    if (fresh.length) {
      // Newest test near the beach; on the same day the higher number.
      const x = fresh.sort((a, b) => (a.d === b.d ? b.v - a.v : a.d < b.d ? 1 : -1))[0];
      out[id] = { d: x.d, place: x.place, v: x.v, lim: BACTERIA_LIMIT, over: x.v > BACTERIA_LIMIT };
    } else {
      const x = all.sort((a, b) => (a.d < b.d ? 1 : -1))[0];
      out[id] = { d: x.d, place: x.place, old: true };
    }
  }
  return out;
}

const on = (island) => DATA.beaches.filter((b) => b.island === island);
const OPEN = `${CWB}/events?expand=locations&statuses=Open`;

export default async (req) => {
  const p = new URL(req.url).searchParams, q = p.get('island');
  const island = STATE_ISLAND[q] ? q : 'kauai';
  const now = Date.now();
  if (p.get('k') === 'adv') {
    const j = await getJSON(OPEN), adv = j && Array.isArray(j.list) ? Object.fromEntries(Object.keys(STATE_ISLAND).map((k) => [k, readAdvisories(j, k, on(k))])) : null;
    return answer({ at: new Date(now).toISOString(), adv }, adv);
  }
  const beaches = on(island);
  const ids = new Set(beaches.map((b) => b.id));
  const stationsFor = Object.fromEntries(Object.entries(STATIONS.beaches).filter(([id]) => ids.has(id)));
  const gauges = GAUGES[island];
  const sites = [...new Set(Object.values(gauges).flat().map((g) => 'USGS-' + g.site))];
  const key = process.env.USGS_API_KEY;

  const [rj, aj, tj] = await Promise.all([
    getJSON(`${USGS}?f=json&parameter_code=00060&skipGeometry=true&properties=monitoring_location_id,time,value&limit=5000&time=P1D&monitoring_location_id=${sites.join(',')}`,
      key ? { 'X-Api-Key': key } : {}),
    getJSON(OPEN),
    getJSON(`${CWB}/sample-test-results?contaminantId=9&islandId=${STATE_ISLAND[island]}&sampleDateAfter=${hstDay(now - (TEST_DAYS + 1) * 24 * HOUR)}`),
  ]);
  const body = {
    at: new Date(now).toISOString(), island,
    rivers: readRivers(rj, gauges, now),
    adv: readAdvisories(aj, island, beaches),
    more: readOthers(aj, island, beaches),
    tests: readTests(tj, stationsFor, STATIONS.stations, now),
  };
  return answer(body, body.rivers && body.adv && body.tests);
};

function answer(body, whole) {
  return new Response(JSON.stringify(body), { headers: {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'cache-control': 'public, max-age=120',
    // One shared copy per island. A partial answer is kept for a minute only, then tried again.
    'netlify-cdn-cache-control': whole ? 'public, durable, s-maxage=900, stale-while-revalidate=1800' : 'public, s-maxage=60',
    'netlify-vary': 'query=island|k',
  } });
}
