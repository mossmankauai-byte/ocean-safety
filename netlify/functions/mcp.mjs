// OceanSafe assistant connector: an MCP server (streamable HTTP, stateless, JSON responses)
// that ChatGPT, Claude and other assistants can add by URL: https://oceansafety.app/mcp
//
// Public tier: read only beach facts and live ocean readings. No key, no sign in.
// Nothing here touches deals, billing, leads, partners or guest data. Affiliate offers
// never appear in an answer. Readings only: the connector never calls a beach safe;
// OceanSafe's own rating stays on the beach page each answer links to.
// If live data cannot be read, the answer says so and gives no numbers (fails closed).
//
// Beach records come from data/beaches.json, built by scripts/build_assistant_data.mjs.

import DATA from './data/beaches.json' with { type: 'json' };

const SITE = 'https://oceansafety.app';
const PROTOCOL = '2025-06-18';
const SERVER = { name: 'oceansafe', title: 'OceanSafe Hawaiʻi beach conditions', version: '1.1.0' };
const ISLANDS = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
const ACTIVITIES = ['swim', 'snorkel', 'surf', 'walk', 'photography', 'tidepools', 'bodyboard', 'kayak', 'sup', 'fishing'];
const LG = { full_time: 'Lifeguard tower, staffed daily', seasonal_active: 'Lifeguard tower, seasonal', none: 'No lifeguard' };
const NOTE = 'Readings and records only, not a safety verdict. Conditions change by the hour. '
  + 'Swim near a lifeguard, and if in doubt, stay out. OceanSafe rates each beach on its page.';

const INSTRUCTIONS = 'OceanSafe answers questions about Hawaiʻi beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island: '
  + 'which beaches fit an activity, lifeguard staffing, known hazards, and live surf, swell, wind, rain and NWS '
  + 'alerts for one beach. It never says a beach is safe. Pass on its caution text, and give the map link from '
  + 'each answer so the person can open that beach on the live OceanSafe map.';

const TOOLS = [
  {
    name: 'find_beaches',
    title: 'Find Hawaiʻi beaches',
    description: 'For visitors planning a beach day in Hawaiʻi: which beaches on Kauaʻi, Maui, Oʻahu or Hawaiʻi Island '
      + '(Big Island) are good for swimming, snorkeling, surfing, tide pools, kayaking or a walk, which are kid friendly, '
      + 'which have a lifeguard tower, and which are on a given side of the island (North Shore, South Maui, West Side). '
      + 'Returns up to 40 beaches with name, id, island, side, lifeguard staffing, a link that opens each beach on the '
      + 'live OceanSafe map, and a link to the island map. Hazard only beaches (no swimming) are left out unless asked. '
      + 'Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: {
        island: { type: 'string', enum: Object.keys(ISLANDS), description: 'kauai, maui, oahu or hawaii (Big Island)' },
        side: { type: 'string', description: 'Part of the island, for example "North Shore", "South Maui", "West Side"' },
        activity: { type: 'string', enum: ACTIVITIES },
        kid_friendly: { type: 'boolean' },
        lifeguard_only: { type: 'boolean', description: 'Only beaches with a lifeguard tower' },
        include_hazard_only: { type: 'boolean', description: 'Also list beaches OceanSafe marks as hazard only (no swimming)' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_beach',
    title: 'Beach facts',
    description: 'Facts for one Hawaiʻi beach by name or id: is there a lifeguard and what hours, known hazards and '
      + 'cautions (rip currents, shorebreak, reef, stream mouth runoff), sandy or rocky entry, what it is good for, '
      + 'whether it suits kids, which way it faces, the local tip, and a link that opens the beach on the live OceanSafe '
      + 'map. Records cover 154 beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: { beach: { type: 'string', description: 'Beach name or OceanSafe id, for example "Hanauma Bay" or "poipu"' } },
      required: ['beach'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_beach_conditions',
    title: 'Live conditions at a beach',
    description: 'Ocean conditions right now at one Hawaiʻi beach, by name or id: wave height, swell height, '
      + 'direction and period, which way the beach faces, wind and gusts, rain in the last day (brown water), UV, and '
      + 'active National Weather Service alerts such as high surf advisories, each with its source and time. Also the '
      + 'beach\'s known hazards and a link that opens the beach on the live OceanSafe map with its rating for today. '
      + 'Readings only: it does not say whether to swim. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: { beach: { type: 'string', description: 'Beach name or OceanSafe id' } },
      required: ['beach'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
];

const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯʻ‘’']/g, '').toLowerCase().trim();

function findBeach(q) {
  const f = fold(q);
  if (!f) return null;
  const all = DATA.beaches;
  return all.find((b) => b.id === f)
    || all.find((b) => fold(b.name) === f)
    || all.find((b) => fold(b.name).startsWith(f) || fold(b.name).includes(f))
    || all.find((b) => f.includes(fold(b.name).replace(/ (beach|beach park|bay|state park)$/, '')))
    || null;
}

// Opens the guest app on the beach's island with that beach's card open (applyRouteFromURL in index.html).
// No utm_source on purpose: the app reads utm_source as a partner slug. Visits still count as AI by referrer.
const mapLink = (b) => `${SITE}/?island=${b.island}&beach=${encodeURIComponent(b.id)}`;
const islandMap = (island) => `${SITE}/?island=${island}`;

function card(b) {
  return {
    name: b.name, id: b.id, island: b.island_name, side: b.side,
    lifeguard: LG[b.lifeguard] || b.lifeguard, lifeguard_hours: b.lifeguard_hours || undefined,
    hazard_only: b.hazard_only || undefined,
    map: mapLink(b), page: b.page,
  };
}

function facts(b) {
  return {
    ...card(b),
    hazard: b.hazard || undefined, caution: b.caution || undefined,
    reef: b.reef, sandy_entry: b.sandy_entry, stream_mouth: b.stream_mouth,
    good_for: b.good_for, kid_friendly: b.kid_friendly, local_tip: b.tip || undefined,
    lat: b.lat, lon: b.lon, faces_deg: b.facing_deg,
    source: `OceanSafe beach records (updated ${DATA.built})`,
  };
}

const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const dir = (d) => (d == null ? null : COMPASS[Math.round(((d % 360) + 360) % 360 / 45) % 8]);
const ft = (m) => (m == null ? null : Math.round(m * 3.281 * 10) / 10);

async function getJson(url, headers = {}) {
  const r = await fetch(url, { headers: { 'user-agent': 'oceansafety.app connector', ...headers }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
}

async function conditions(b) {
  const ll = `latitude=${b.lat}&longitude=${b.lon}`;
  const [marine, wx, alerts] = await Promise.allSettled([
    getJson(`https://marine-api.open-meteo.com/v1/marine?${ll}&current=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period&timezone=Pacific%2FHonolulu`),
    getJson(`https://api.open-meteo.com/v1/forecast?${ll}&current=wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation,uv_index&daily=precipitation_sum&past_days=1&forecast_days=1&wind_speed_unit=mph&timezone=Pacific%2FHonolulu`),
    getJson(`https://api.weather.gov/alerts/active?point=${b.lat},${b.lon}`, { accept: 'application/geo+json' }),
  ]);
  const out = { beach: card(b), readings: {}, alerts: [], unavailable: [] };
  if (marine.status === 'fulfilled' && marine.value.current) {
    const c = marine.value.current;
    out.readings.surf = {
      wave_height_ft: ft(c.wave_height), wave_from: dir(c.wave_direction), wave_period_s: c.wave_period,
      swell_height_ft: ft(c.swell_wave_height), swell_from: dir(c.swell_wave_direction), swell_period_s: c.swell_wave_period,
      beach_faces: dir(b.facing_deg),
      note: 'Open ocean model readings near the beach. Swell from the direction the beach faces hits it hardest.',
      time: c.time, source: 'Open-Meteo Marine',
    };
  } else out.unavailable.push('surf');
  if (wx.status === 'fulfilled' && wx.value.current) {
    const c = wx.value.current, d = wx.value.daily || {};
    out.readings.weather = {
      wind_mph: c.wind_speed_10m, gusts_mph: c.wind_gusts_10m, wind_from: dir(c.wind_direction_10m),
      rain_now_mm: c.precipitation,
      rain_yesterday_mm: d.precipitation_sum ? d.precipitation_sum[0] : null,
      rain_today_so_far_mm: d.precipitation_sum ? d.precipitation_sum[1] : null,
      uv_index: c.uv_index, time: c.time, source: 'Open-Meteo',
    };
    if (b.stream_mouth) out.readings.weather.brown_water_note = 'This beach sits by a stream mouth. Heavy rain carries runoff here; the State advises staying out of brown water.';
  } else out.unavailable.push('weather');
  if (alerts.status === 'fulfilled') {
    out.alerts = (alerts.value.features || []).map((f) => ({
      event: f.properties.event, headline: f.properties.headline, ends: f.properties.ends || f.properties.expires,
      source: 'National Weather Service',
    }));
  } else out.unavailable.push('alerts');
  if (b.hazard || b.caution) out.known_hazards = b.hazard || b.caution;
  out.note = out.unavailable.length
    ? `Some live data could not be read (${out.unavailable.join(', ')}). Do not guess the missing readings; check the beach page or the lifeguard on duty.`
    : NOTE;
  return out;
}

async function callTool(name, args = {}) {
  if (name === 'find_beaches') {
    let list = DATA.beaches;
    if (args.island) list = list.filter((b) => b.island === args.island);
    if (args.side) { const s = fold(args.side); list = list.filter((b) => fold(b.side).includes(s)); }
    if (!args.include_hazard_only) list = list.filter((b) => !b.hazard_only);
    if (args.activity) list = list.filter((b) => b.good_for.includes(args.activity));
    if (args.kid_friendly) list = list.filter((b) => b.kid_friendly);
    if (args.lifeguard_only) list = list.filter((b) => b.lifeguard !== 'none');
    const out = { count: list.length, beaches: list.slice(0, 40).map(card), note: NOTE };
    if (args.island) out.island_map = islandMap(args.island);
    return out;
  }
  const b = findBeach(args.beach);
  if (!b) return { error: `No OceanSafe beach matches "${args.beach}". Try the beach's full name, or list beaches by island.`, map: SITE };
  if (name === 'get_beach') return { ...facts(b), note: NOTE };
  if (name === 'get_beach_conditions') return conditions(b);
  return null;
}

// One plain line ahead of the JSON so an assistant has the map link in words it can pass on as is.
function lead(data) {
  if (!data || data.error) return [];
  const b = data.beach || (data.id ? data : null);
  if (b && b.map) return [{ type: 'text', text: `Open ${b.name} on the OceanSafe map: ${b.map}` }];
  if (data.island_map) return [{ type: 'text', text: `Open these beaches on the OceanSafe map: ${data.island_map}` }];
  return [];
}

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, mcp-protocol-version, mcp-session-id, authorization',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
  'cache-control': 'no-store',
};
const reply = (body, status = 200) => new Response(body == null ? null : JSON.stringify(body), { status, headers: HEADERS });
const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

async function handle(msg) {
  const { id, method, params = {} } = msg || {};
  if (id === undefined) return null; // notification, nothing to answer
  if (method === 'initialize') {
    return ok(id, {
      protocolVersion: params.protocolVersion || PROTOCOL,
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER,
      instructions: INSTRUCTIONS,
    });
  }
  if (method === 'ping') return ok(id, {});
  if (method === 'tools/list') return ok(id, { tools: TOOLS });
  if (method === 'tools/call') {
    if (!TOOLS.some((t) => t.name === params.name)) return fail(id, -32602, `Unknown tool: ${params.name}`);
    try {
      const data = await callTool(params.name, params.arguments || {});
      const isError = !!(data && data.error);
      console.log(JSON.stringify({ mcp: params.name, beach: params.arguments?.beach || params.arguments?.island || '', isError }));
      return ok(id, { content: [...lead(data), { type: 'text', text: JSON.stringify(data) }], structuredContent: data, isError });
    } catch (e) {
      return ok(id, { content: [{ type: 'text', text: 'OceanSafe could not answer just now. Check ' + SITE }], isError: true });
    }
  }
  return fail(id, -32601, `Method not found: ${method}`);
}

export default async (req) => {
  if (req.method === 'OPTIONS') return reply(null, 204);
  if (req.method === 'GET') {
    return reply({ ...SERVER, about: INSTRUCTIONS, endpoint: `${SITE}/mcp`, transport: 'streamable-http (POST JSON-RPC)', tools: TOOLS.map((t) => t.name) });
  }
  if (req.method !== 'POST') return reply(fail(null, -32600, 'Use POST'), 405);
  let body;
  try { body = await req.json(); } catch { return reply(fail(null, -32700, 'Parse error'), 400); }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(handle))).filter(Boolean);
    return out.length ? reply(out) : reply(null, 202);
  }
  const out = await handle(body);
  return out ? reply(out) : reply(null, 202);
};
