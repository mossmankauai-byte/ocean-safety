// OceanSafe assistant connector: an MCP server (streamable HTTP, stateless, JSON responses)
// that ChatGPT, Claude and other assistants can add by URL: https://oceansafety.app/mcp
//
// Public tier: read only beach facts and live ocean readings. No key, no sign in.
// Nothing here touches deals, billing, leads, partners or guest data. Affiliate offers
// never appear in an answer. Readings only: the connector never calls a beach safe;
// OceanSafe's own rating stays on the beach page each answer links to.
// If live data cannot be read, the answer says so and gives no numbers (fails closed).
//
// Beach records, rip channels and trails come from data/beaches.json, and the in chat card from
// data/card.json (source: card/beach-card.html). Both are built by scripts/build_assistant_data.mjs.
// The card follows the MCP Apps extension (spec 2026-01-26): a ui:// resource the beach tools point to.
// Hosts without card support get the same text and structuredContent as before.

import DATA from './data/beaches.json' with { type: 'json' };
import CARD from './data/card.json' with { type: 'json' };

const SITE = 'https://oceansafety.app';
const PROTOCOL = '2025-06-18';
const SERVER = { name: 'oceansafe', title: 'OceanSafe Hawaiʻi beach conditions', version: '1.2.0' };
const ISLANDS = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
const ACTIVITIES = ['swim', 'snorkel', 'surf', 'walk', 'photography', 'tidepools', 'bodyboard', 'kayak', 'sup', 'fishing'];
const LG = { full_time: 'Lifeguard tower, staffed daily', seasonal_active: 'Lifeguard tower, seasonal', none: 'No lifeguard' };
const NOTE = 'Readings and records only, not a safety verdict. Conditions change by the hour. '
  + 'Swim near a lifeguard, and if in doubt, stay out. OceanSafe rates each beach on its page.';

const INSTRUCTIONS = 'OceanSafe answers questions about Hawaiʻi beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island: '
  + 'which beaches fit an activity, lifeguard staffing, parking, known hazards, mapped rip currents, tide times, '
  + 'box jellyfish days, coastal trails, and live surf, swell, wind, rain and NWS alerts for one beach. '
  + 'It never says a beach is safe. Pass on its caution text, and give the map link from '
  + 'each answer so the person can open that place on the live OceanSafe map.';

// In chat card (MCP Apps). The card loads no script and calls no network; the map tiles are its only outside load.
// The URI carries a hash of the card, because ChatGPT keeps a card by its URI: a changed card
// needs a new URI or people keep seeing the old one.
const CARD_HASH = [...CARD.html].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7).toString(36);
const CARD_URI = `ui://oceansafe/beach-card-${CARD_HASH}.html`;
const CARD_MIME = 'text/html;profile=mcp-app';
// Map tile images, the drawn icons and logo from our own site, and credited beach photos. Nothing else.
const CARD_LOADS = ['https://server.arcgisonline.com', SITE, 'https://commons.wikimedia.org', 'https://thumb.wikimedia.org', 'https://upload.wikimedia.org'];
const CARD_META = {
  // frameDomains: full screen opens the live OceanSafe app itself (our own site, nothing else).
  ui: { csp: { connectDomains: [], resourceDomains: CARD_LOADS, frameDomains: [SITE] }, prefersBorder: true },
  // ChatGPT still reads its own keys for these.
  'openai/widgetCSP': { connect_domains: [], resource_domains: CARD_LOADS, frame_domains: [SITE], redirect_domains: [SITE] },
  'openai/widgetDomain': SITE,
  'openai/widgetPrefersBorder': true,
  'openai/widgetDescription': 'An OceanSafe card: for a beach, its photo, a map the person can pan and open full screen with '
    + 'nearby beaches, mapped rip currents and the swell direction, the latest readings with their time, NWS alerts, lifeguard '
    + 'hours, known hazard and parking; for box jellyfish, a month calendar; for rip currents, trails and tides, a list. '
    + 'The card already shows all of this, so answer in one or two sentences, pass on the caution, and do not repeat the '
    + 'numbers or draw a calendar or map of your own. Readings only, no verdict.',
};
const CARD_RESOURCE = {
  uri: CARD_URI, name: 'beach_card', title: 'OceanSafe beach card', mimeType: CARD_MIME,
  description: 'Card for one beach: map pin, latest readings with their time, lifeguard hours, known hazard and parking.',
  _meta: CARD_META,
};
const SHOWS_CARD = { ui: { resourceUri: CARD_URI }, 'openai/outputTemplate': CARD_URI };
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true };

// NOAA tide prediction stations. Same stations the app uses, plus Hilo for the east side of Hawaiʻi Island.
const TIDE = {
  kauai: [{ id: '1611400', name: 'Nāwiliwili', covers: 'Kauaʻi' }],
  maui: [{ id: '1615680', name: 'Kahului', covers: 'Maui' }],
  oahu: [{ id: '1612340', name: 'Honolulu', covers: 'Oʻahu' }],
  hawaii: [{ id: '1617433', name: 'Kawaihae', covers: 'Kona, Kohala and Kaʻū side' }, { id: '1617760', name: 'Hilo', covers: 'Hilo and Puna side' }],
};
// Sides where box jellyfish come in after a full moon. Same list as JELLY.regions in index.html.
const JELLY_SIDES = ['South Shore', 'West Side', 'Honolulu', 'Leeward', 'South Maui', 'West Maui', 'Kona', 'Kohala', 'Kaʻū'];

const TOOLS = [
  {
    name: 'find_beaches',
    title: 'Find Hawaiʻi beaches',
    description: 'For visitors planning a beach day in Hawaiʻi: which beaches on Kauaʻi, Maui, Oʻahu or Hawaiʻi Island '
      + '(Big Island) are good for swimming, snorkeling, surfing, tide pools, kayaking or a walk, which are kid friendly, '
      + 'which have a lifeguard tower, and which are on a given side of the island (North Shore, South Maui, West Side). '
      + 'Returns up to 40 beaches with name, id, island, side, lifeguard staffing, a link that opens each beach on the '
      + 'live OceanSafe map, and a link to the island map, plus each beach\'s known hazard, parking and what it is good for, '
      + 'so one call answers a list question and the card maps every beach, with no need to look up each beach one by one. '
      + 'Hazard only beaches (no swimming) are left out unless asked. '
      + 'Answers questions such as: best snorkel beaches on Maui, kid friendly beaches on Oʻahu, which Kauaʻi beaches have a lifeguard, where to swim on the Big Island in winter, calm beaches on the North Shore. Free, no sign in.',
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
    annotations: { ...READ_ONLY, openWorldHint: false },
    _meta: SHOWS_CARD,
  },
  {
    name: 'get_beach',
    title: 'Beach facts',
    description: 'Facts for one Hawaiʻi beach by name or id: is there a lifeguard and what hours, known hazards and '
      + 'cautions (rip currents, shorebreak, reef, stream mouth runoff), where to park, sandy or rocky entry, what it is '
      + 'good for, whether it suits kids, which way it faces, mapped rip currents, the local tip, and a link that opens '
      + 'the beach on the live OceanSafe map. Records cover 154 beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island. '
      + 'Answers questions such as: is there a lifeguard at Hanauma Bay, where do I park for Kapalua Bay, is Poʻipū good for kids, what should I watch out for at Hanalei. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: { beach: { type: 'string', description: 'Beach name or OceanSafe id, for example "Hanauma Bay" or "poipu"' } },
      required: ['beach'],
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY, openWorldHint: false },
    _meta: SHOWS_CARD,
  },
  {
    name: 'get_beach_conditions',
    title: 'Live conditions at a beach',
    description: 'Ocean conditions right now at one Hawaiʻi beach, by name or id: wave height, swell height, '
      + 'direction and period, which way the beach faces, wind and gusts, rain in the last day (brown water), UV, and '
      + 'active National Weather Service alerts such as high surf advisories, each with its source and time. Also the '
      + 'beach\'s known hazards and a link that opens the beach on the live OceanSafe map with its rating for today. '
      + 'Readings only: it does not say whether to swim. Answers questions such as: can I swim at Waikīkī today, how big are the waves at Hanalei right now, is there a high surf advisory at Sunset Beach, is the water brown at Kalapakī after the rain. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: { beach: { type: 'string', description: 'Beach name or OceanSafe id' } },
      required: ['beach'],
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY, openWorldHint: true },
    _meta: SHOWS_CARD,
  },
  {
    name: 'get_tides',
    title: 'Tide times today',
    description: 'For visitors timing a snorkel, tide pool walk or reef entry in Hawaiʻi: when are high and low tide today '
      + 'and tomorrow, and how high? Returns NOAA tide predictions in Hawaiʻi time for the station nearest a beach, or for '
      + 'an island (Kauaʻi, Maui, Oʻahu, Hawaiʻi Island), with the station name, each high and low with its height in '
      + 'feet, and a link to the live OceanSafe map. Predictions for the station, not a measurement at the beach. '
      + 'Answers questions such as: when is low tide at Queen\'s Bath, best time to snorkel at Two Step today, tide times on Maui tomorrow. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: {
        beach: { type: 'string', description: 'Beach name or OceanSafe id' },
        island: { type: 'string', enum: Object.keys(ISLANDS), description: 'kauai, maui, oahu or hawaii (Big Island). Not needed when a beach is given' },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY, openWorldHint: true },
    _meta: SHOWS_CARD,
  },
  {
    name: 'get_rip_channels',
    title: 'Mapped rip currents',
    description: 'For visitors asking where the rip currents are at a Hawaiʻi beach: the rip currents, reef exit channels '
      + 'and point currents OceanSafe has mapped, for one beach or a whole island. Returns each one with its name, kind, '
      + 'what the water does there, the rule locals follow, and a link that opens it on the live OceanSafe map. A beach '
      + 'with none mapped can still have currents. Answers questions such as: are there rip currents at Lumahaʻi, where is the rip at Hanalei, how do I avoid rips on Kauaʻi. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: {
        beach: { type: 'string', description: 'Beach name or OceanSafe id' },
        island: { type: 'string', enum: Object.keys(ISLANDS), description: 'kauai, maui, oahu or hawaii (Big Island). Not needed when a beach is given' },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY, openWorldHint: false },
    _meta: SHOWS_CARD,
  },
  {
    name: 'get_box_jellyfish_days',
    title: 'Box jellyfish days',
    description: 'For visitors asking when box jellyfish show up in Hawaiʻi (Waikīkī, Ala Moana, Hanauma Bay, Kona, south '
      + 'Maui): the dates they usually arrive, 8 to 12 days after each full moon, on south and leeward shores. Returns '
      + 'the next three full moons in Hawaiʻi time, the date range after each, the 8 to 10 day peak, whether today falls '
      + 'inside a range, and which sides of the island the pattern covers. A moon pattern, not a forecast or a sighting. '
      + 'Answers questions such as: when are box jellyfish at Waikīkī this month, are there jellyfish at Hanauma Bay now, jellyfish calendar for Kona. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: {
        island: { type: 'string', enum: Object.keys(ISLANDS), description: 'kauai, maui, oahu or hawaii (Big Island)' },
        beach: { type: 'string', description: 'Beach name or OceanSafe id, to learn whether its side is one the pattern covers' },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY, openWorldHint: false },
    _meta: SHOWS_CARD,
  },
  {
    name: 'find_trails',
    title: 'Find Hawaiʻi trails',
    description: 'For visitors picking a hike on Kauaʻi, Maui, Oʻahu or Hawaiʻi Island (Big Island): which trails are easy, '
      + 'moderate or strenuous, how long, how much climbing, where to park, and what to watch for (mud, flash floods, '
      + 'heat, cliff edges). Returns up to 20 trails with name, side of the island, difficulty, miles, feet of climb, hours, '
      + 'the warning, parking, the local tip, and a link that opens each trail on the live OceanSafe map. '
      + 'Answers questions such as: easy hikes on Kauaʻi, is the Kalalau Trail hard, best short hike on Maui with kids, where to park for Mānoa Falls. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: {
        island: { type: 'string', enum: Object.keys(ISLANDS), description: 'kauai, maui, oahu or hawaii (Big Island)' },
        difficulty: { type: 'string', enum: ['easy', 'moderate', 'strenuous'] },
        side: { type: 'string', description: 'Part of the island, for example "North Shore" or "Kona"' },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY, openWorldHint: false },
    _meta: SHOWS_CARD,
  },
];
// The Claude directory reads the display name from annotations.title.
for (const t of TOOLS) t.annotations = { title: t.title, ...t.annotations };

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
// Same router, other card kinds: &channel=<id> opens a rip current, &hike=<id> a trail.
// One map link per side of the island, opened on the app's beach filter for what was asked.
const SIDE_KEY = {
  kauai: { 'North Shore': 'north', 'East Side': 'east', 'South Shore': 'south', 'West Side': 'west' },
  maui: { 'West Maui': 'west', 'South Maui': 'south', 'North Shore': 'north', 'East/Hāna': 'east' },
  oahu: { 'North Shore': 'north', Windward: 'windward', 'South Shore': 'south', Leeward: 'leeward' },
  hawaii: { Kona: 'kona', Kohala: 'kohala', 'Hilo/Puna': 'hilo', 'Kaʻū': 'kau' },
};
const SHOW = ['swim', 'snorkel', 'walk', 'photography', 'tidepools', 'surf'];
const sideMap = (island, side, activity, kids) => {
  const k = (SIDE_KEY[island] || {})[side]; if (!k) return undefined;
  const show = kids ? 'family' : SHOW.includes(activity) ? activity : 'all';
  return `${SITE}/?island=${island}&show=${show}&side=${k}`;
};
const placeLink = (kind, x) => `${SITE}/?island=${x.island}&${kind}=${encodeURIComponent(x.id)}`;
const channelsAt = (b) => DATA.channels.filter((c) => c.island === b.island && c.beach_id === b.id);
const channelCard = (c) => ({
  name: c.name, id: c.id, island: c.island_name, kind: c.kind, what_happens: c.what_happens, rule: c.rule, lat: c.lat, lon: c.lon,
  stronger_on_falling_tide: c.stronger_on_falling_tide || undefined, map: placeLink('channel', c),
});

function card(b) {
  return {
    name: b.name, id: b.id, island: b.island_name, side: b.side,
    lifeguard: LG[b.lifeguard] || b.lifeguard, lifeguard_hours: b.lifeguard_hours || undefined,
    hazard_only: b.hazard_only || undefined,
    lat: b.lat, lon: b.lon,
    map: mapLink(b), page: b.page,
    photo: b.photo || undefined, photo_credit: b.photo_credit || undefined,
  };
}

// What the card draws around a beach: other beaches and mapped rip currents close by, same island.
const km = (a, b) => {
  const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};
function around(b) {
  const near = (list, maxKm, n) => list.filter((x) => x.island === b.island && x.id !== b.id && km(b, x) <= maxKm)
    .sort((p, q) => km(b, p) - km(b, q)).slice(0, n);
  return {
    beaches: near(DATA.beaches.filter((x) => !x.hazard_only), 12, 8).map((x) => ({ name: x.name, id: x.id, lat: x.lat, lon: x.lon, map: mapLink(x) })),
    rip_channels: [...new Set([...channelsAt(b), ...near(DATA.channels, 4, 6)])].map((c) => ({ name: c.name, lat: c.lat, lon: c.lon, rule: c.rule, map: placeLink('channel', c) })),
  };
}

function facts(b) {
  return {
    ...card(b),
    hazard: b.hazard || undefined, caution: b.caution || undefined,
    parking: b.parking || undefined,
    rip_channels: channelsAt(b).map((c) => ({ name: c.name, rule: c.rule, map: placeLink('channel', c) })),
    reef: b.reef, sandy_entry: b.sandy_entry, stream_mouth: b.stream_mouth,
    good_for: b.good_for, kid_friendly: b.kid_friendly, local_tip: b.tip || undefined,
    faces_deg: b.facing_deg,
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
      swell_height_ft: ft(c.swell_wave_height), swell_from: dir(c.swell_wave_direction), swell_from_deg: c.swell_wave_direction, swell_period_s: c.swell_wave_period,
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
  out.parking = b.parking || undefined;
  out.around = around(b); out.side_map = sideMap(b.island, b.side);
  out.note = out.unavailable.length
    ? `Some live data could not be read (${out.unavailable.join(', ')}). Do not guess the missing readings; check the beach page or the lifeguard on duty.`
    : NOTE;
  return out;
}

// Today's date in Hawaiʻi (UTC minus 10, no daylight saving).
const hstDay = (ms = Date.now()) => new Date(ms - 36e5 * 10).toISOString().slice(0, 10);
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

async function tides(island, b) {
  const east = b && /Hilo|Puna/.test(b.side);
  const stations = island === 'hawaii' && b ? [TIDE.hawaii[east ? 1 : 0]] : TIDE[island];
  const out = { island: ISLANDS[island], stations: [], unavailable: [], map: b ? mapLink(b) : islandMap(island) };
  if (b) out.beach = card(b);
  const got = await Promise.allSettled(stations.map((s) => getJson(
    `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&application=oceansafety.app`
    + `&begin_date=${hstDay().replace(/-/g, '')}&range=48&datum=MLLW&station=${s.id}&time_zone=lst&units=english&interval=hilo&format=json`)));
  stations.forEach((s, i) => {
    const p = got[i].status === 'fulfilled' ? got[i].value.predictions : null;
    if (!Array.isArray(p) || !p.length) { out.unavailable.push(`tides at ${s.name}`); return; }
    out.stations.push({
      station: s.name, station_id: s.id, covers: s.covers,
      tides: p.map((x) => ({ time: x.t, kind: x.type === 'H' ? 'high' : 'low', height_ft: Math.round(parseFloat(x.v) * 10) / 10 })),
      time_zone: 'Hawaiʻi Standard Time', height_above: 'mean lower low water',
      source: 'NOAA tide predictions',
    });
  });
  out.note = out.unavailable.length
    ? `Tide times could not be read (${out.unavailable.join(', ')}). Do not guess them; check tidesandcurrents.noaa.gov or the lifeguard on duty.`
    : 'Predicted tides for the station, not a measurement at the beach. Times at a beach can differ by some minutes. ' + NOTE;
  return out;
}

// Full moon times from Meeus, Astronomical Algorithms, chapter 49 (good to a few minutes).
function fullMoonMs(k) {
  const T = k / 1236.85, rad = Math.PI / 180;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = (2.5534 + 29.1053567 * k - 0.0000014 * T * T) * rad;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T * T) * rad;
  const F = (160.7108 + 390.67050284 * k - 0.0016118 * T * T) * rad;
  const Om = (124.7746 - 1.56375588 * k + 0.0020672 * T * T) * rad;
  const jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T
    - 0.40614 * Math.sin(Mp) + 0.17302 * E * Math.sin(M) + 0.01614 * Math.sin(2 * Mp) + 0.01043 * Math.sin(2 * F)
    + 0.00734 * E * Math.sin(Mp - M) - 0.00515 * E * Math.sin(Mp + M) + 0.00209 * E * E * Math.sin(2 * M)
    - 0.00111 * Math.sin(Mp - 2 * F) - 0.00057 * Math.sin(Mp + 2 * F) + 0.00056 * E * Math.sin(2 * Mp + M)
    - 0.00042 * Math.sin(3 * Mp) + 0.00042 * E * Math.sin(M + 2 * F) + 0.00038 * E * Math.sin(M - 2 * F)
    - 0.00024 * E * Math.sin(2 * Mp - M) - 0.00017 * Math.sin(Om);
  return (jde - 2440587.5) * 864e5 - 72e3; // Julian day to Unix time, less about 72 s between clock time and ephemeris time
}

function jellyDays(island, b, nowMs = Date.now()) {
  const today = hstDay(nowMs);
  const k0 = Math.floor((nowMs / 864e5 + 2440587.5 - 2451550.09766) / 29.530588861) - 1.5;
  const windows = [];
  for (let k = k0; windows.length < 3; k++) {
    const moon = hstDay(fullMoonMs(k));
    const w = { full_moon: moon, likely_from: addDays(moon, 8), likely_to: addDays(moon, 12), peak_from: addDays(moon, 8), peak_to: addDays(moon, 10) };
    if (w.likely_to >= today) windows.push({ ...w, today_is_inside: today >= w.likely_from && today <= w.likely_to });
  }
  const sides = (i) => [...new Set(DATA.beaches.filter((x) => x.island === i && JELLY_SIDES.includes(x.side)).map((x) => x.side))];
  const out = {
    today, windows,
    pattern: 'Box jellyfish usually come to south and leeward shores 8 to 12 days after a full moon, most often days 8 to 10. '
      + 'Dates are in Hawaiʻi time. This is a moon pattern, not a forecast or a sighting: they can come a day early or late, '
      + 'or on other days. Look for posted signs and ask the lifeguard.',
    sides_covered: island ? { [ISLANDS[island]]: sides(island) } : Object.fromEntries(Object.keys(ISLANDS).map((i) => [ISLANDS[i], sides(i)])),
    source: 'OceanSafe, from full moon times. The Waikīkī Aquarium publishes a calendar on the same pattern.',
    map: b ? mapLink(b) : island ? islandMap(island) : SITE,
    note: NOTE,
  };
  if (b) { out.beach = card(b); out.beach_side_is_covered = JELLY_SIDES.includes(b.side); }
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
    const out = { count: list.length, beaches: list.slice(0, 40).map((b) => ({ ...card(b), good_for: b.good_for, kid_friendly: b.kid_friendly || undefined, hazard: b.hazard || undefined, caution: b.caution || undefined, parking: b.parking || undefined })), asked: { island: args.island ? ISLANDS[args.island] : undefined, side: args.side, activity: args.activity, kid_friendly: args.kid_friendly || undefined, lifeguard_only: args.lifeguard_only || undefined }, note: NOTE };
    if (args.island) out.island_map = islandMap(args.island);
    const sides = [...new Set(list.map((b) => b.island + '|' + b.side))];
    out.side_maps = sides.map((x) => { const [isl, side] = x.split('|'); return { side, map: sideMap(isl, side, args.activity, args.kid_friendly) }; }).filter((x) => x.map);
    return out;
  }
  if (name === 'find_trails') {
    let list = DATA.trails;
    if (args.island) list = list.filter((t) => t.island === args.island);
    if (args.side) { const s = fold(args.side); list = list.filter((t) => fold(t.side).includes(s)); }
    if (args.difficulty) list = list.filter((t) => t.difficulty === args.difficulty);
    const out = {
      count: list.length,
      trails: list.slice(0, 20).map((t) => ({
        name: t.name, id: t.id, island: t.island_name, side: t.side, difficulty: t.difficulty, lat: t.lat, lon: t.lon,
        length_miles: t.length_miles, climb_feet: t.climb_feet, hours: t.hours,
        warning: t.warning || undefined, parking: t.parking || undefined, local_tip: t.tip || undefined,
        official_site: t.official_site || undefined, map: placeLink('hike', t),
      })),
      source: `OceanSafe trail records (updated ${DATA.built})`,
      note: 'Records only, not a trail report. Weather, mud and closures change by the day. Check the official site or the trailhead signs before you go.',
    };
    if (args.island) out.island_map = islandMap(args.island);
    return out;
  }
  if (!args.beach && (name === 'get_tides' || name === 'get_rip_channels' || name === 'get_box_jellyfish_days')) {
    if (name === 'get_box_jellyfish_days') return jellyDays(args.island, null);
    if (!args.island) return { error: 'Name a beach, or an island: kauai, maui, oahu or hawaii.', map: SITE };
    if (name === 'get_tides') return tides(args.island, null);
    const list = DATA.channels.filter((c) => c.island === args.island);
    return {
      island: ISLANDS[args.island], count: list.length,
      channels: list.map((c) => ({ ...channelCard(c), beach: DATA.beaches.find((x) => x.island === c.island && x.id === c.beach_id)?.name })),
      island_map: islandMap(args.island),
      note: 'These are the currents OceanSafe has mapped. A beach with none mapped can still have rip currents. ' + NOTE,
    };
  }
  const b = findBeach(args.beach);
  if (!b) return { error: `No OceanSafe beach matches "${args.beach}". Try the beach's full name, or list beaches by island.`, map: SITE };
  if (name === 'get_beach') return { ...facts(b), around: around(b), side_map: sideMap(b.island, b.side), note: NOTE };
  if (name === 'get_beach_conditions') return conditions(b);
  if (name === 'get_tides') return tides(b.island, b);
  if (name === 'get_box_jellyfish_days') return jellyDays(b.island, b);
  if (name === 'get_rip_channels') {
    const list = channelsAt(b);
    return {
      beach: card(b), count: list.length, channels: list.map(channelCard),
      known_hazards: b.hazard || b.caution || undefined,
      note: (list.length ? '' : 'OceanSafe has no mapped rip current for this beach. That does not mean there is none. ')
        + 'Rip currents move with swell and tide. ' + NOTE,
    };
  }
  return null;
}

// One plain line ahead of the JSON so an assistant has the map link in words it can pass on as is.
function lead(data) {
  if (!data || data.error) return [];
  const b = data.beach || (data.id ? data : null);
  if (b && b.map) return [{ type: 'text', text: `Open ${b.name} on the OceanSafe map: ${b.map}` }];
  if (data.island_map) return [{ type: 'text', text: `Open these on the OceanSafe map: ${data.island_map}` }];
  if (data.map) return [{ type: 'text', text: `Open the OceanSafe map: ${data.map}` }];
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
      capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
      serverInfo: SERVER,
      instructions: INSTRUCTIONS,
    });
  }
  if (method === 'ping') return ok(id, {});
  if (method === 'tools/list') return ok(id, { tools: TOOLS });
  if (method === 'resources/list') return ok(id, { resources: [CARD_RESOURCE] });
  if (method === 'resources/templates/list') return ok(id, { resourceTemplates: [] });
  if (method === 'resources/read') {
    // Older chats ask for an older card URI; they get today's card.
    if (!/^ui:\/\/oceansafe\/beach-card(-[a-z0-9]+)?\.html$/.test(String(params.uri))) return fail(id, -32002, `Resource not found: ${params.uri}`);
    return ok(id, { contents: [{ uri: params.uri, mimeType: CARD_MIME, text: CARD.html, _meta: CARD_META }] });
  }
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
