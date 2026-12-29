// OceanSafe conditions proxy + cache.
// Collapses every visitor's direct open-meteo + NOAA calls into one cached
// server-side fetch per ~1km grid cell (live) or per fixed region set (side),
// so a busy hotel lobby behind one IP can't throttle the upstream free APIs
// and the safety data never goes blank under load.
//
// Endpoints (via /api/wx redirect):
//   /api/wx?k=live&lat=21.98&lon=-159.37&island=kauai  -> { w, s, td, q, sm, smd }  (forecast, marine, tides, USGS discharge, marine per shore now, marine per shore by day)
//   /api/wx?k=side&lats=a,b,c&lons=d,e,f                -> open-meteo multi-point forecast
//   /api/wx?k=alerts                                    -> { at, features } (NWS high surf, tsunami, hurricane, tropical storm and flood alerts for Hawaii;
//                                                          while they cannot be read a 502 with { error, last }, the newest list we have)
//   /api/wx?k=cards&island=maui                         -> { at, b: { <beach id>: [wind mph, UV, open ocean wave ft] } } (the embed cards)
//   /api/wx?k=beaches&island=maui                       -> { at, time, b: { <beach id>: { wave, wind, ... } } } (our beach and island pages, and the daily job that writes them)
//   /api/wx?k=rain&island=maui                          -> [{ utc_offset_seconds, hourly }] (the app's rain layer, one per grid point)
//   /api/wx?k=plan                                      -> { f: [daily], m: [daily] } (the day planner, eight days at three Kauaʻi shores)
//   /api/wx?k=hours&island=kauai                        -> { at, h: { <region name>: hourly marine block } } (today by the hour per shore, for the day bands of the Dashboard)
//
// Hosts are hardcoded; only validated numeric coords are injected (no SSRF). The ?island=
// param only ever indexes the fixed in-code ISLAND_WX map (unknown -> kauai), and USGS gauge
// ids come from that map too — never from user input.
// Netlify durable CDN cache: 10 min fresh, serve-stale up to 1h while revalidating.

import CARD_POINTS from './data/card_points.mjs';
import { meteo, meteoPlan } from './data/open_meteo.mjs';
import LAST_ALERTS from './data/last_alerts.json' with { type: 'json' };
import { nwsRank, NWS_FLOOD } from './data/nws_surf.mjs';

const TZ = 'Pacific%2FHonolulu';

// Per-island weather config — bbox clamp, sea-level default coord, NOAA tide station, and
// the USGS brown-water gauges keyed by the island's shore taxonomy. Selected by ?island=;
// DEFAULTS to kauai when absent so existing callers / cached URLs never break.
//   usgs:null on an island = no river-discharge leg yet -> q:null -> the client uses the
//   precipitation leg alone for brown water (never a false all-clear, never a false high).
//   Kauaʻi gauges: 16103000 Hanalei + 16108000 Wainiha -> North Shore (dual-gauge max);
//   16060000 SF Wailua -> East Side.
const ISLAND_WX = {
  kauai:  { latMin: 21.7,  latMax: 22.4,  lonMin: -160.1,  lonMax: -159.2,  dLat: 21.9788, dLon: -159.3672, tide: '1611400', usgs: { north: ['16103000', '16108000'], east: ['16060000'] } },
  maui:   { latMin: 20.5,  latMax: 21.05, lonMin: -156.7,  lonMax: -155.98, dLat: 20.89,   dLon: -156.47,   tide: '1615680', usgs: null },
  oahu:   { latMin: 21.2,  latMax: 21.75, lonMin: -158.32, lonMax: -157.55, dLat: 21.28,   dLon: -157.83,   tide: '1612340', usgs: null },
  hawaii: { latMin: 18.85, latMax: 20.30, lonMin: -156.15, lonMax: -154.75, dLat: 19.64,   dLon: -155.99,   tide: '1617433', usgs: null },
};
// One offshore marine point per shore, keyed by the region names the beach records use
// (b.r in index.html and data/<island>.js). Before this, every beach on an island read the
// single point above (the visitor's spot, else the island default), so Hilo read Kona's sea.
// The client takes the LARGER of the shore point and the single point for each beach, so a
// shore point can only raise a reading, never lower one. Points sit a few km offshore so the
// marine model returns an ocean cell; checked live 2026-12-09 (all 18 returned data).
const NORTH_MAUI = [20.97, -156.38];
const SHORE_PTS = {
  kauai:  { 'North Shore': [22.25, -159.50], 'South Shore': [21.86, -159.46], 'East Side': [22.07, -159.28], 'West Side': [21.95, -159.78] },
  maui:   { 'West Maui': [20.93, -156.72], 'South Maui': [20.70, -156.47], 'North Shore': NORTH_MAUI, 'East/Hāna': [20.75, -155.95],
            'Central Maui': NORTH_MAUI, 'Central Maui / Kahului': NORTH_MAUI, 'Central Maui / Kahului-Wailuku': NORTH_MAUI },
  oahu:   { 'North Shore': [21.66, -158.10], 'South Shore': [21.24, -157.85], 'Honolulu': [21.27, -157.88], 'Windward': [21.42, -157.70], 'Leeward': [21.42, -158.22] },
  hawaii: { 'Kona': [19.62, -156.05], 'Kohala': [19.95, -155.90], 'Kaʻū': [19.13, -155.50], 'Hilo/Puna': [19.76, -154.98], 'Puna': [19.40, -154.88] },
};
const tidesUrl = (st) => 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter'
  + `?date=today&station=${st}&product=predictions&datum=MLLW&time_zone=lst_ldt&interval=h&units=english&format=json`;
const usgsUrl = (sites) => 'https://waterservices.usgs.gov/nwis/iv/'
  + `?format=json&sites=${sites.join(',')}&parameterCd=00060&period=P2D`;

const LIVE_CUR = 'temperature_2m,relative_humidity_2m,precipitation,cloud_cover,wind_speed_10m,wind_direction_10m,uv_index';
// Hourly for the desk's day band (Today tab): rain stays first so older readers of the array are untouched.
const LIVE_HRLY = 'precipitation,precipitation_probability,temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m,uv_index,weather_code';
const LIVE_DAILY = 'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,uv_index_max,cloud_cover_mean,weather_code,sunrise,sunset';
// SOUTH-SWELL FIX: forward the sea-state PARTITIONS (swell + wind-wave), not just the
// collapsed total/dominant. The client's eff() needs the head-on swell partition to credit a
// south-facing beach (the dominant total direction is the transverse trade wind-wave in summer).
// Legacy total fields stay FIRST/unchanged; absent partitions are fail-safe on the client.
const MAR_CUR = 'wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_period,swell_wave_direction,wind_wave_height,wind_wave_period,wind_wave_direction';
const MAR_HRLY = 'wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_period,swell_wave_direction,wind_wave_height,wind_wave_direction';
const MAR_DAILY = 'wave_height_max,wave_direction_dominant,wave_period_max,swell_wave_height_max,swell_wave_period_max,swell_wave_direction_dominant,wind_wave_height_max,wind_wave_period_max,wind_wave_direction_dominant';
const SIDE_CUR = 'temperature_2m,wind_speed_10m,uv_index';
const SIDE_DAILY = 'precipitation_probability_max';

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'cache-control': 'public, max-age=120',
  // Netlify edge: fresh 10 min, then serve stale up to 1h while it revalidates in the background.
  'netlify-cdn-cache-control': 'public, durable, s-maxage=600, stale-while-revalidate=3600',
};
// An error from a service behind this function is never kept, by a browser or by the CDN. With the headers
// above a phone held the 502 for two minutes: a reload asked nobody, and the first ask after the service was
// back still got the error. A request this function refuses (400) may be kept: the same question, the same answer.
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: status >= 500 ? { ...HEADERS, 'cache-control': 'no-store', 'netlify-cdn-cache-control': 'no-store' } : HEADERS });
// An answer with a sea reading missing is kept for one minute only. At the full 10 minutes plus an
// hour stale, one missed call to the wave model left every card and visitor on the island with no surf.
const BRIEF = { ...HEADERS, 'cache-control': 'no-store', 'netlify-cdn-cache-control': 'public, durable, s-maxage=60' };

// numeric coord lists only — blocks anything that isn't lat/lon
const coordsOk = (v) => typeof v === 'string' && v.length < 200 && /^-?\d{1,3}(\.\d+)?(,-?\d{1,3}(\.\d+)?)*$/.test(v);
// and only a few points, all in Hawaiʻi: the app asks for one per shore, and each point is a call we may pay for
const inHawaii = (lats, lons) => {
  const la = lats.split(',').map(Number), lo = lons.split(',').map(Number);
  return la.length === lo.length && la.length <= 8 && la.every((v) => v >= 18.8 && v <= 22.4) && lo.every((v) => v >= -160.3 && v <= -154.7);
};

// National Weather Service alerts for Hawaii, trimmed to the kinds the app reads (High Surf, tsunami,
// hurricane and tropical storm: NWS_RANK in scripts/nws_surf.inc.js, floods: NWS_FLOOD in
// scripts/nws_flood.inc.js) and to the fields it reads. A flood alert keeps the area the Weather Service
// has drawn (geometry), which can be a few valleys: a watch has none and goes by its codes. `at`
// is when this copy was read from the Weather Service, so the app can tell an old cached copy from a
// fresh one. An answer we cannot read is an error and is never cached, because the app must not take
// "we could not look" for "there is no alert". The text of a bulletin is sent for High Surf only,
// which needs it to tell the shores apart: a storm bulletin can be pages long.
const NWS_URL = 'https://api.weather.gov/alerts/active?area=HI';
const NWS_FIELDS = ['event', 'status', 'messageType', 'onset', 'effective', 'ends', 'expires'];
export function trimAlerts(d, at = new Date().toISOString()) {
  if (!d || !Array.isArray(d.features) || !d.features.every((f) => f && f.properties && typeof f.properties.event === 'string')) return null;
  const flood = (p) => NWS_FLOOD.hasOwnProperty(p.event);
  const features = d.features.filter((f) => nwsRank({ ev: f.properties.event }) || flood(f.properties)).map(({ properties: p, geometry }) => {
    const properties = { geocode: { UGC: (p.geocode && Array.isArray(p.geocode.UGC)) ? p.geocode.UGC : [] } };
    for (const k of NWS_FIELDS) properties[k] = p[k] ?? null;
    properties.description = /^High Surf/.test(p.event) ? p.description ?? null : null;
    return flood(p) ? { geometry: geometry ?? null, properties } : { properties };
  });
  return { at, features };
}
// The newest list we have. The feed of the Weather Service was down for half an hour on Dec 28 2026, in the middle of a High
// Surf Warning, and a phone that opened the app for the first time was told only that the alerts could not be checked. So the
// error now carries that list as `last`, for a day at most, with its own `at`. It stays an error: the app, the Dashboard and
// the partner cards name an alert that is on it, say that the check failed and when the last good one was, and call nothing
// calm. A copy of this function that has just started takes the list the daily job wrote (scripts/last_alerts.mjs).
let last = LAST_ALERTS;
async function alerts() {
  const out = trimAlerts(await getJSON(NWS_URL, 5000, { accept: 'application/geo+json', 'user-agent': 'beach conditions proxy' }));
  if (out) last = out;
  const known = Date.now() - Date.parse(last.at) < 864e5;
  return new Response(JSON.stringify(out || { error: 'upstream', ...(known && { last }) }), {
    status: out ? 200 : 502,
    headers: { ...HEADERS, 'cache-control': 'no-store',
      'netlify-cdn-cache-control': out ? 'public, durable, s-maxage=60, stale-while-revalidate=60' : 'no-store' },
  });
}

// Wind, UV and the open ocean wave at every beach on one island, for the embed cards. Before this,
// a visitor's browser asked Open-Meteo itself, so Open-Meteo saw the visitor's address. Now only
// this server asks. The answer is the whole island, so the request does not say which beach a card
// shows. Only the exact request the cards send is answered. The cache keeps a copy per address, so
// this holds it to four copies in all, however many cards are out there. The points are
// in-code (scripts/build_card_points.mjs), never from the request. `at` is when this copy was read,
// so a card can refuse an old one. A reading we did not get is null, never zero. The waves are asked for a second time when
// the first try misses, as in the app's feed. When any reading is still missing, even one, the copy is kept for five minutes only. When neither does, b is null, which
// a card reads as no answer, and that is kept for five minutes too, so an outage cannot turn every
// card view into a new request to Open-Meteo.
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const LONG = 'public, durable, s-maxage=1800, stale-while-revalidate=1800', SHORT = 'public, durable, s-maxage=300';
const answer = (body, status, edge) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'x-weather-plan': meteoPlan(), 'cache-control': edge ? HEADERS['cache-control'] : 'no-store', 'netlify-cdn-cache-control': edge || 'no-store' } });
const q = (l) => `latitude=${l.map((p) => p[0]).join(',')}&longitude=${l.map((p) => p[1]).join(',')}&timezone=${TZ}`;
export function cardReadings(pts, w, m, at = new Date().toISOString()) {
  const list = (d, n) => { const l = Array.isArray(d) ? d : (d ? [d] : []); return l.length === n ? l.map((x) => (x && x.current) || {}) : null; };
  const W = list(w, pts.w.length), M = list(m, pts.m.length);
  if (!W && !M) return null;
  const b = {};
  for (const [id, [wi, mi]] of Object.entries(pts.b)) b[id] = [num(W && W[wi].wind_speed_10m), num(W && W[wi].uv_index), num(M && M[mi].wave_height)];
  return { at, b, whole: Object.values(b).every((r) => r.every((v) => v !== null)) };
}
// Waves at these points. A beach that shares a point (card_points.mjs) is asked for at its own pin when that point has
// no waves while others do. On Dec 27 2026 one had lost them, and two beaches with waves of their own read "n/a".
// Gives back the points and the answer together, since such a beach then stands on a row of its own.
async function waves(pts, fields) {
  const read = (l, ...time) => getSea(meteo('marine', `${q(l)}${fields}&length_unit=imperial`), ...time);
  const m = await read(pts.m), rows = [].concat(m || []), pin = (id) => pts.b[id].slice(2);
  if (rows.length !== pts.m.length || !hasSea(rows)) return [pts, m];
  const lost = Object.keys(pts.b).filter((id) => !hasSea(rows[pts.b[id][1]]) && String(pin(id)) !== String(pts.m[pts.b[id][1]]));
  const own = lost.length ? [].concat(await read(lost.map(pin), 2500, 1200) || []) : [];
  if (!lost.length || own.length !== lost.length) return [pts, m];
  const b = { ...pts.b, ...Object.fromEntries(lost.map((id, i) => [id, [pts.b[id][0], rows.length + i, ...pin(id)]])) };
  return [{ ...pts, m: [...pts.m, ...lost.map(pin)], b }, [...rows, ...own]];
}
async function cards(url) {
  const island = url.searchParams.get('island') || '';
  const pts = Object.hasOwn(CARD_POINTS, island) && url.search === '?k=cards&island=' + island ? CARD_POINTS[island] : null;
  if (!pts) return answer({ error: 'bad request' }, 400);
  const [w, [at, m]] = await Promise.all([
    getJSON(meteo('forecast', `${q(pts.w)}&current=wind_speed_10m,uv_index&wind_speed_unit=mph`), 6000),
    waves(pts, '&current=wave_height'),
  ]);
  const out = cardReadings(at, w, m);
  if (!out) return answer({ at: new Date().toISOString(), b: null }, 200, SHORT);
  return answer({ at: out.at, b: out.b }, 200, out.whole ? LONG : SHORT);
}

// Readings at every beach that has a page, for those pages, the island pages and the daily job that writes them.
// One answer for the whole island, so opening a page sends nothing to Open-Meteo and costs no call of its own.
// Answered, kept and refused as the cards are above. The points are the cards' own, plus the beaches that have a
// page and no card. Beaches that share a card point read the same and lie within 4 km of it, so only the air
// temperature could differ between them, by the height of the land, and these are all beaches.
// `time` is when the readings are for, Hawaiʻi time: the older of the two feeds, so no page calls one newer than it is.
const PAGE_ONLY = {
  kauai: { anahola: [22.146, -159.301], baby_beach_kapaa: [22.0685, -159.3171], baby_beach_poipu: [21.8796, -159.4716], haena: [22.2198, -159.5661],
           hanamaulu: [21.9927, -159.3411], hideaways: [22.2233, -159.4954], kapaa_beach_park: [22.0743, -159.3175], lawai_beach: [21.8818, -159.4778],
           moloaa: [22.1945, -159.3339], wainiha: [22.2139, -159.5399], waipouli: [22.0608, -159.3199] },
};
export const PAGE_POINTS = Object.fromEntries(Object.entries(CARD_POINTS).map(([isl, c]) => {
  const more = Object.entries(PAGE_ONLY[isl] || {}), at = more.map(([, p]) => p), { _island, ...b } = c.b;
  // The overview has no page. A point of its own comes last in the file, so it falls off here.
  const [w, m] = [c.w, c.m].map((l, k) => l.slice(0, Math.max(...Object.values(b).map((v) => v[k])) + 1));
  more.forEach(([id, p], i) => { b[id] = [w.length + i, m.length + i, ...p]; });
  return [isl, { w: [...w, ...at], m: [...m, ...at], b }];
}));
const BEACH_W = { current: { air: 'temperature_2m', rain: 'precipitation', wind: 'wind_speed_10m', gust: 'wind_gusts_10m', dir: 'wind_direction_10m', uv: 'uv_index' },
                  daily: { wind_max: 'wind_speed_10m_max', gust_max: 'wind_gusts_10m_max', uv_max: 'uv_index_max', rain_sum: 'precipitation_sum' } };
const BEACH_M = { current: { wave: 'wave_height', period: 'wave_period' }, daily: { wave_max: 'wave_height_max' } };
const ask = (F) => `&current=${Object.values(F.current)}&daily=${Object.values(F.daily)}&forecast_days=1`;
export function pageReadings(pts, w, m, at = new Date().toISOString()) {
  const list = (d, n) => { const l = Array.isArray(d) ? d : (d ? [d] : []); return l.length === n ? l : null; };
  const W = list(w, pts.w.length), M = list(m, pts.m.length);
  if (!W && !M) return null;
  const take = (F, p) => {
    const o = {};
    for (const [k, f] of Object.entries(F.current)) o[k] = num(p && p.current && p.current[f]);
    for (const [k, f] of Object.entries(F.daily)) o[k] = num(p && p.daily && Array.isArray(p.daily[f]) ? p.daily[f][0] : null);
    return o;
  };
  const time = [W, M].map((l) => l && l[0] && l[0].current && l[0].current.time).filter(Boolean).sort()[0] || null;
  const b = {};
  for (const [id, [wi, mi]] of Object.entries(pts.b)) b[id] = { ...take(BEACH_M, M && M[mi]), ...take(BEACH_W, W && W[wi]) };
  return { at, time, b, whole: !!time && Object.values(b).every((r) => r.wave !== null && r.wind !== null) };
}
async function beaches(url) {
  const island = url.searchParams.get('island') || '';
  const pts = Object.hasOwn(PAGE_POINTS, island) && url.search === '?k=beaches&island=' + island ? PAGE_POINTS[island] : null;
  if (!pts) return answer({ error: 'bad request' }, 400);
  const [w, [at, m]] = await Promise.all([
    getJSON(meteo('forecast', `${q(pts.w)}${ask(BEACH_W)}&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch`), 6000),
    waves(pts, ask(BEACH_M)),
  ]);
  const out = pageReadings(at, w, m);
  if (!out) return answer({ at: new Date().toISOString(), time: null, b: null }, 200, SHORT);
  return answer({ at: out.at, time: out.time, b: out.b }, 200, out.whole ? LONG : SHORT);
}

// The rain layer: hourly rain for today and tomorrow on a grid of 4 by 5 points over one island, the grid the app
// draws (_FC_GRID in index.html; tests/nws/pages_feed.mjs holds the two together). Only the first point carries the
// hours, which are the same for all.
export const RAIN_GRID = {
  kauai:  [[21.9, 21.99, 22.08, 22.17], [-159.76, -159.64, -159.52, -159.4, -159.28]],
  maui:   [[20.61, 20.74, 20.86, 20.99], [-156.64, -156.49, -156.34, -156.19, -156.04]],
  oahu:   [[21.27, 21.41, 21.54, 21.68], [-158.23, -158.08, -157.94, -157.79, -157.64]],
  hawaii: [[19.02, 19.39, 19.76, 20.13], [-155.98, -155.72, -155.45, -155.18, -154.92]],
};
async function rain(url) {
  const island = url.searchParams.get('island') || '';
  if (!Object.hasOwn(RAIN_GRID, island) || url.search !== '?k=rain&island=' + island) return answer({ error: 'bad request' }, 400);
  const [la, lo] = RAIN_GRID[island], pts = la.flatMap((a) => lo.map((o) => [a, o]));
  const d = await getJSON(meteo('forecast', `${q(pts)}&hourly=precipitation&forecast_days=2&cell_selection=nearest`), 6000);
  if (!Array.isArray(d) || d.length !== pts.length || !d.every((p) => p && p.hourly && Array.isArray(p.hourly.precipitation) && Array.isArray(p.hourly.time))) return answer({ error: 'upstream' }, 502);
  return answer(d.map((p, i) => ({ utc_offset_seconds: p.utc_offset_seconds, hourly: { ...(i ? {} : { time: p.hourly.time }), precipitation: p.hourly.precipitation } })), 200, LONG);
}

// The day planner (plan.html): eight days at its three Kauaʻi shores, south, east and north. It shows seven, from
// today's date, so an answer kept over midnight still holds them all.
const PLAN_PTS = [[21.875, -159.455], [22.05, -159.32], [22.21, -159.5]];
async function plan(url) {
  if (url.search !== '?k=plan') return answer({ error: 'bad request' }, 400);
  const [f, m] = await Promise.all([
    getJSON(meteo('forecast', `${q(PLAN_PTS)}&daily=wind_speed_10m_max,precipitation_sum,precipitation_probability_max&wind_speed_unit=mph&forecast_days=8`), 6000),
    getJSON(meteo('marine', `${q(PLAN_PTS)}&daily=wave_height_max&length_unit=imperial&forecast_days=8`), 6000),
  ]);
  const days = (l) => (Array.isArray(l) && l.length === PLAN_PTS.length && l.every((p) => p && p.daily && Array.isArray(p.daily.time)) ? l.map((p) => p.daily) : null);
  const F = days(f), M = days(m);
  return F && M ? answer({ f: F, m: M }, 200, LONG) : answer({ error: 'upstream' }, 502);
}

// The sea off each shore of one island for every hour of today, for the day bands in the Dashboard's desk notes. k=live has a
// shore's reading now and its highest of the day, and hours at the island's one point alone: on Dec 27 2026 that point read
// 6.9 feet with 10 off the north shore. Four small readings, asked for once in 10 minutes however many desks are open. Only the
// exact request is answered, as for the cards. A shore without hours is left out, and the desk then counts its reading now.
async function hours(url) {
  const island = url.searchParams.get('island') || '';
  const shores = Object.hasOwn(SHORE_PTS, island) && url.search === '?k=hours&island=' + island ? SHORE_PTS[island] : null;
  if (!shores) return json({ error: 'bad request' }, 400);
  const pts = [...new Set(Object.values(shores).map(String))];
  const [, m] = await waves({ m: pts.map((p) => p.split(',')), b: {} }, `&current=wave_height&hourly=${MAR_HRLY}&forecast_days=1`);
  const list = [].concat(m || []), h = {};
  for (const [region, p] of Object.entries(shores)) {
    const r = list[pts.indexOf(String(p))];
    if (r && r.hourly && Array.isArray(r.hourly.time) && Array.isArray(r.hourly.wave_height)) h[region] = r.hourly;
  }
  const body = { at: new Date().toISOString(), h };
  return Object.keys(h).length === Object.keys(shores).length ? json(body) : new Response(JSON.stringify(body), { status: 200, headers: BRIEF });
}

async function getJSON(url, timeoutMs = 8000, headers) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try { const r = await fetch(url, { signal: ctrl.signal, headers }); return r.ok ? await r.json() : null; }
  catch { return null; }
  finally { clearTimeout(t); }
}

// A sea reading is only useful with a wave height in it. When the first call fails, comes back
// without one, or is still out after 3 s, one more is sent. The first good answer wins, and the
// total stays inside the app's 8 s window.
const hasSea = (d) => !!d && [].concat(d).some((p) => p && p.current && Number.isFinite(p.current.wave_height));
function getSea(url, totalMs = 6500, hedgeMs = 3000) {
  return new Promise((done) => {
    const start = Date.now(); let sent = 1, back = 0, kept = null;
    const second = () => { if (sent === 1) { sent = 2; clearTimeout(timer); getJSON(url, Math.max(500, totalMs - (Date.now() - start))).then(got); } };
    const got = (d) => {
      back++; kept = kept || d;
      if (hasSea(d)) { clearTimeout(timer); sent = 2; return done(d); }
      if (sent === 1) second(); else if (back === 2) done(kept);
    };
    const timer = setTimeout(second, hedgeMs);
    getJSON(url, totalMs).then(got);
  });
}

export default async (req) => {
  const url = new URL(req.url);
  const k = url.searchParams.get('k') || 'live';

  if (k === 'alerts') return alerts();
  if (k === 'cards') return cards(url);
  if (k === 'beaches') return beaches(url);
  if (k === 'rain') return rain(url);
  if (k === 'plan') return plan(url);
  if (k === 'hours') return hours(url);

  if (k === 'side') {
    const lats = url.searchParams.get('lats'), lons = url.searchParams.get('lons');
    if (!coordsOk(lats) || !coordsOk(lons) || !inHawaii(lats, lons)) return json({ error: 'bad coords' }, 400);
    const u = meteo('forecast', `latitude=${lats}&longitude=${lons}&current=${SIDE_CUR}&daily=${SIDE_DAILY}&wind_speed_unit=mph&temperature_unit=fahrenheit&timezone=${TZ}`);
    const data = await getJSON(u);
    if (!data) return json({ error: 'upstream' }, 502);
    return json(data);
  }

  // k === 'live'
  const islKey = ISLAND_WX[url.searchParams.get('island')] ? url.searchParams.get('island') : 'kauai';
  const isl = ISLAND_WX[islKey];
  let lat = parseFloat(url.searchParams.get('lat'));
  let lon = parseFloat(url.searchParams.get('lon'));
  // default to the island's sea-level coord if missing/off-island; snap to ~1km grid for cache sharing
  if (!Number.isFinite(lat) || lat < isl.latMin || lat > isl.latMax) lat = isl.dLat;
  if (!Number.isFinite(lon) || lon < isl.lonMin || lon > isl.lonMax) lon = isl.dLon;
  lat = +lat.toFixed(2); lon = +lon.toFixed(2);

  const fUrl = meteo('forecast', `latitude=${lat}&longitude=${lon}&current=${LIVE_CUR}&hourly=${LIVE_HRLY}&daily=${LIVE_DAILY}&past_days=3&wind_speed_unit=mph&temperature_unit=fahrenheit&timezone=${TZ}`);
  const sUrl = meteo('marine', `latitude=${lat}&longitude=${lon}&current=${MAR_CUR}&hourly=${MAR_HRLY}&daily=${MAR_DAILY}&models=best_match&length_unit=imperial&timezone=${TZ}`);
  // USGS gauges are per-island (or absent). Sites come from the in-code map -> SSRF-safe.
  const sites = isl.usgs ? Object.values(isl.usgs).flat() : null;

  // Shore points: distinct coords only, one multi-point marine call. Coords come from the
  // in-code SHORE_PTS map, never from the request.
  const shores = SHORE_PTS[islKey];
  const pts = [...new Set(Object.values(shores).map((p) => p.join(',')))];
  const smUrl = meteo('marine', `latitude=${pts.map((p) => p.split(',')[0]).join(',')}&longitude=${pts.map((p) => p.split(',')[1]).join(',')}`
    + `&current=${MAR_CUR}&daily=${MAR_DAILY}&models=best_match&length_unit=imperial&timezone=${TZ}`);

  // The app gives this whole call 8 s. USGS can stall for 10 s or more (seen 2026-12-15), and
  // waiting on it made the Kauaʻi call miss that window, so visitors got snapshot conditions.
  // The optional legs get short timeouts; a slow one comes back null and the app fail-safes.
  const legs = [
    getJSON(fUrl, 6000), getSea(sUrl), getJSON(tidesUrl(isl.tide), 4000),
    sites ? getJSON(usgsUrl(sites), 3000) : Promise.resolve(null),
    getSea(smUrl),
  ];
  // Without the forecast the answer is this same error whatever the other legs bring, so it goes out
  // as soon as the forecast has failed. It used to wait for the slowest of the others first.
  if (!(await legs[0])) return json({ error: 'upstream' }, 502); // forecast is required; marine/tides/usgs may be null (app fail-safes)
  const [w, s, td, usgs, smRaw] = await Promise.all(legs);
  // Parse USGS daily-MAX discharge per shore into q (e.g. Kauaʻi { north, east }); null when
  // this island has no gauges or none reported. The client treats a null q (no gauges, USGS
  // down, or an old cached response without q) as "no extra fire" so the precip leg governs
  // alone — never a false all-clear, never a false high.
  const q = parseUsgsQ(usgs, isl.usgs);
  // sm: { <region name>: <marine current block> }. Null when the call failed; a region whose
  // point came back without a finite wave height is left out. The client falls back to the
  // single point for any region not in sm.
  // smd: { <region name>: <marine daily block, with its own time array> } for the Plan tab's later
  // days. Same rule: a region without a daily block is left out.
  let sm = null, smd = null;
  const smList = Array.isArray(smRaw) ? smRaw : (smRaw ? [smRaw] : []);
  for (const [region, p] of Object.entries(shores)) {
    const r = smList[pts.indexOf(p.join(','))];
    if (r && r.current && Number.isFinite(r.current.wave_height)) (sm = sm || {})[region] = r.current;
    if (r && r.daily && Array.isArray(r.daily.time) && Array.isArray(r.daily.wave_height_max)) (smd = smd || {})[region] = r.daily;
  }
  const body = { w, s, td, q, sm, smd };
  return hasSea(s) && sm ? json(body) : new Response(JSON.stringify(body), { status: 200, headers: BRIEF });
};

// Parse USGS NWIS iv JSON to per-shore daily-MAX discharge, keyed off the island's gauge map
// (e.g. { north:['16103000','16108000'], east:['16060000'] }). Each shore = max of its gauges'
// daily-max. Returns null when there are no gauges or no gauge yields a finite reading, so the
// client's window._streamQ stays null and streamQOver()/bw() add no fire.
function parseUsgsQ(usgs, gauges) {
  if (!usgs || !gauges || !usgs.value || !Array.isArray(usgs.value.timeSeries)) return null;
  const dailyMax = {};
  for (const ts of usgs.value.timeSeries) {
    const site = ts.sourceInfo && ts.sourceInfo.siteCode && ts.sourceInfo.siteCode[0] && ts.sourceInfo.siteCode[0].value;
    const vals = ts.values && ts.values[0] && ts.values[0].value;
    if (!site || !Array.isArray(vals)) continue;
    let mx = null;
    for (const v of vals) {
      const x = parseFloat(v && v.value);
      if (!Number.isFinite(x) || x < 0 || x === -999999) continue; // skip junk / sentinels
      if (mx === null || x > mx) mx = x;
    }
    if (mx !== null) dailyMax[site] = mx;
  }
  const q = {};
  let any = false;
  for (const shore of Object.keys(gauges)) {
    const vals = (gauges[shore] || []).map((s) => dailyMax[s]).filter((v) => Number.isFinite(v));
    q[shore] = vals.length ? Math.max.apply(null, vals) : null; // dual/multi-gauge max
    if (q[shore] !== null) any = true;
  }
  return any ? q : null;
}
