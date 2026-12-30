// OceanSafe assistant connector: an MCP server (streamable HTTP, stateless, JSON responses)
// that ChatGPT, Claude and other assistants can add by URL: https://oceansafety.app/mcp
//
// Public tier: read only beach facts and live ocean readings. No key, no sign in.
// Nothing here touches deals, billing, leads, partners or guest data. Affiliate offers
// never appear in an answer. Readings only: the connector never calls a beach safe;
// OceanSafe's own rating stays on the beach page each answer links to.
// If live data cannot be read, the answer says so and gives no numbers (fails closed).
//
// Beach records, rip channels, trails, farmers markets and family activities come from data/beaches.json,
// and the in chat card from data/card.json (source: card/beach-card.html). Both are built by
// scripts/build_assistant_data.mjs. Ahupuaʻa and native species come from data/culture.json, built by
// python3 scripts/build_culture_pages.py --assistant. The rules for surf and flood alerts in data/nws_surf.mjs are the
// app's own, copied by scripts/sync_nws_copies.py, and the line they make for one place in data/nws_lines.mjs is the one
// on our pages, written by scripts/page_alert.mjs. The State's water advisories come from our own /api/water, with the
// words and the rule of the app in data/state_water.mjs. No stays, tours or other paid listings are served.
// The card follows the MCP Apps extension (spec 2026-01-26): a ui:// resource the beach tools point to.
// Hosts without card support get the same text and structuredContent as before.

import DATA from './data/beaches.json' with { type: 'json' };
import CARD from './data/card.json' with { type: 'json' };
import { NWS_WORDS, NWS_FLOOD, nwsRank, nwsRead, nwsDirs, nwsCovers, nwsFloods, nwsFlood, nwsFloodAt, nwsFloodRank, nwsFloodSays } from './data/nws_surf.mjs';
import { list as inWords, mark, line, floodLine, till } from './data/nws_lines.mjs';
import { DOH_WORDS, DOH_URL, dohRead, dohFor, dohStop, dohSays, dohLine } from './data/state_water.mjs';
import CULTURE from './data/culture.json' with { type: 'json' };
import WAVES from './data/wave_months.json' with { type: 'json' };
import SURF from './data/surf_lessons.json' with { type: 'json' };

const SITE = 'https://oceansafety.app';
const PROTOCOL = '2025-06-18';
const SERVER = { name: 'oceansafe', title: 'OceanSafe Hawaiʻi beach conditions', version: '1.3.0' };
const ISLANDS = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
const ISLAND_PAGE = { kauai: 'kauai', maui: 'maui', oahu: 'oahu', hawaii: 'big-island' }; // as in the addresses of our pages
const ACTIVITIES = ['swim', 'snorkel', 'surf', 'walk', 'photography', 'tidepools', 'bodyboard', 'kayak', 'sup', 'fishing'];
const ACT_KINDS = ['playground', 'wildlife', 'scenic', 'town', 'cultural', 'museum', 'garden', 'farm', 'hike'];
const SPECIES_GROUPS = { plant: 'P', bird: 'B', fish: 'F', 'shell or snail': 'S', 'insect or spider': 'I', 'sea life': 'O' };
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const LG = { full_time: 'Lifeguard tower, staffed daily', seasonal_active: 'Lifeguard tower, not always staffed', none: 'No lifeguard' };
const SWIM = 'Swim near a lifeguard, and if in doubt, stay out. ';
const NOTE = `Readings and records only, not a safety verdict. Conditions change by the hour. ${SWIM}OceanSafe rates each beach on its page.`;

const INSTRUCTIONS = 'OceanSafe answers questions about Hawaiʻi beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island: '
  + 'which beaches fit an activity, lifeguard staffing, parking, known hazards, mapped rip currents, tide times, '
  + 'box jellyfish days, coastal trails, and live surf, swell, wind, rain and NWS alerts for one beach or several at once. '
  + 'It also answers what else is on the same map: farmers markets by day, things to do with kids and on a rainy day, '
  + 'the ahupuaʻa (traditional land division) a place sits in, and native plants and animals recorded there. '
  + 'When an answer opens with say_first, a National Weather Service alert or a State water advisory is in effect there: say that before anything else. '
  + 'It never says a beach is safe. Pass on its caution text, and give the map link from '
  + 'each answer so the person can open that place on the live OceanSafe map. '
  + 'When the person writes in Japanese or Hindi, pass lang "ja" or "hi" to any tool: every map link then opens the app '
  + 'in that language, and beach page links point to the Japanese or Hindi page. Answer them in their language.';

// In chat card (MCP Apps). The card loads no script and calls no network itself. Its buttons ask the
// chat app to run one of the tools below and show the answer in place, so a next question brings back a map.
// The URI carries a hash of the card, because ChatGPT keeps a card by its URI: a changed card
// needs a new URI or people keep seeing the old one.
const CARD_HASH = [...CARD.html].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7).toString(36);
const CARD_URI = `ui://oceansafe/beach-card-${CARD_HASH}.html`;
const CARD_MIME = 'text/html;profile=mcp-app';
// Map tile images, the drawn icons and logo from our own site, and credited beach photos. Nothing else.
const CARD_LOADS = ['https://server.arcgisonline.com', SITE, 'https://commons.wikimedia.org', 'https://thumb.wikimedia.org', 'https://upload.wikimedia.org'];
const CARD_META = {
  ui: { csp: { connectDomains: [], resourceDomains: CARD_LOADS }, prefersBorder: true },
  // ChatGPT still reads its own keys for these.
  'openai/widgetCSP': { connect_domains: [], resource_domains: CARD_LOADS, redirect_domains: [SITE] },
  'openai/widgetDomain': SITE,
  'openai/widgetPrefersBorder': true,
  'openai/widgetDescription': 'An OceanSafe card: for a beach, its photo, a map the person can pan and open full screen with '
    + 'nearby beaches, mapped rip currents and the swell direction, the latest readings with their time, NWS alerts, lifeguard '
    + 'hours, known hazard and parking, and buttons for a next question that change the card in place; for box jellyfish, a month calendar; for rip currents, trails and tides, a list. '
    + 'The card already shows all of this, so answer in one or two sentences, pass on any alert and the caution, and do not repeat the '
    + 'numbers or draw a calendar or map of your own. Readings only, no verdict.',
};
const CARD_RESOURCE = {
  uri: CARD_URI, name: 'beach_card', title: 'OceanSafe beach card', mimeType: CARD_MIME,
  description: 'Card for one beach: map pin, latest readings with their time, lifeguard hours, known hazard and parking.',
  _meta: CARD_META,
};
// widgetAccessible is ChatGPT's own key for letting the card's buttons run a tool.
const SHOWS_CARD = { ui: { resourceUri: CARD_URI, visibility: ['model', 'app'] }, 'openai/outputTemplate': CARD_URI, 'openai/widgetAccessible': true };
// openWorldHint is true on the tools that read a live public feed. All but the two on culture read the alerts.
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
      + 'live OceanSafe map, and a link to the island map, plus each beach\'s known hazard, any surf alert or State water advisory in effect there, parking and what it is good for, '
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
    annotations: { ...READ_ONLY, openWorldHint: true },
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
    annotations: { ...READ_ONLY, openWorldHint: true },
    _meta: SHOWS_CARD,
  },
  {
    name: 'get_beach_conditions',
    title: 'Live conditions at a beach',
    description: 'Ocean conditions right now at one Hawaiʻi beach, by name or id: the surf at the beach now and its highest '
      + 'today, the open sea and swell beyond it with direction and period, which way the beach faces, wind and gusts, rain in the last day (brown water), UV, '
      + 'active National Weather Service alerts such as high surf advisories, and open State water advisories (brown '
      + 'water, bacteria, a sewage spill), each with its source and time. Also the '
      + 'beach\'s known hazards and a link that opens the beach on the live OceanSafe map with its rating for today. '
      + 'Readings only: it does not say whether to swim. For a question about several beaches today, pass two to six '
      + 'of them in beaches: one call reads them all and the card maps them together, numbered. '
      + 'Answers questions such as: can I swim at Waikīkī today, how big are the waves at Hanalei right now, is there a high surf advisory at Sunset Beach, is the water brown at Kalapakī after the rain, is there a brown water advisory at Hanalei, which of Lydgate and Poʻipū is calmer today. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: {
        beach: { type: 'string', description: 'Beach name or OceanSafe id' },
        beaches: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 6, description: 'Two to six beach names or ids, to read them all in one call' },
      },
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
    annotations: { ...READ_ONLY, openWorldHint: true },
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
    annotations: { ...READ_ONLY, openWorldHint: true },
    _meta: SHOWS_CARD,
  },
  {
    name: 'find_trails',
    title: 'Find Hawaiʻi trails',
    description: 'For visitors picking a hike on Kauaʻi, Maui, Oʻahu or Hawaiʻi Island (Big Island): which trails are easy, '
      + 'moderate or strenuous, how long, how much climbing, where to park, and what to watch for (mud, flash floods, '
      + 'heat, cliff edges). Returns up to 30 trails with any closure notice and its date, any surf alert on a trail by the sea, name, side of the island, difficulty, miles, feet of climb, hours, '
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
    annotations: { ...READ_ONLY, openWorldHint: true },
    _meta: SHOWS_CARD,
  },
  {
    name: 'find_farmers_markets',
    title: 'Farmers markets by day',
    description: 'For visitors asking which farmers markets are open in Hawaiʻi today or on a given day: the markets on '
      + 'Kauaʻi, Maui, Oʻahu or Hawaiʻi Island (Big Island) that OceanSafe has on its map, by day of the week and side of '
      + 'the island. Returns each market with the days it runs, opening and closing time in Hawaiʻi time, address, parking, what to '
      + 'look for, whether it is open today, and a link that opens it on the live OceanSafe map. Days and hours are from '
      + 'OceanSafe records and can change on holidays. '
      + 'Answers questions such as: farmers markets on Kauaʻi today, is there a market in Hanalei on Saturday, where to buy local fruit on Maui tomorrow. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: {
        island: { type: 'string', enum: Object.keys(ISLANDS), description: 'kauai, maui, oahu or hawaii (Big Island)' },
        day: { type: 'string', enum: ['today', 'tomorrow', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], description: 'Leave out for every day of the week' },
        side: { type: 'string', description: 'Part of the island, for example "North Shore" or "Kona"' },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY, openWorldHint: true },
    _meta: SHOWS_CARD,
  },
  {
    name: 'find_things_to_do',
    title: 'Things to do on land',
    description: 'For visitors asking what to do in Hawaiʻi besides the beach, with kids, for free, or when it rains: the '
      + 'playgrounds, gardens, museums, cultural sites, wildlife viewing, lookouts and small towns OceanSafe has on its map '
      + 'for Kauaʻi, Maui, Oʻahu and Hawaiʻi Island (Big Island). Returns up to 20 places with name, kind, side of the '
      + 'island, price, hours, how long a visit takes, which ages it suits, whether it is indoors or fine in rain, the '
      + 'local tip, and a link that opens each on the live OceanSafe map. Prices and hours are from OceanSafe records '
      + 'and can change. No tours or paid listings. '
      + 'Answers questions such as: things to do on Kauaʻi when it rains, free things to do with kids on Oʻahu, playgrounds on Maui, where to see wildlife on the Big Island. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: {
        island: { type: 'string', enum: Object.keys(ISLANDS), description: 'kauai, maui, oahu or hawaii (Big Island)' },
        kind: { type: 'string', enum: ACT_KINDS },
        rainy_day: { type: 'boolean', description: 'Only places that are indoors or fine in rain' },
        free: { type: 'boolean', description: 'Only places with no entry fee' },
        age: { type: 'string', enum: ['toddler', 'little kid', 'school age', 'teen'] },
        side: { type: 'string', description: 'Part of the island, for example "North Shore" or "Kona"' },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY, openWorldHint: true },
    _meta: SHOWS_CARD,
  },
  {
    name: 'get_ahupuaa',
    title: 'Ahupuaʻa of a place',
    description: 'For visitors asking which ahupuaʻa (traditional Hawaiian land division, running from the mountains to '
      + 'the sea) a beach or place is in, or what a named ahupuaʻa is: its moku (district), size, how high it runs, yearly '
      + 'rain, named streams, the beaches inside it, native plants and animals recorded there, its OceanSafe page with '
      + 'sources, and a link that opens the Culture layer on the live OceanSafe map. Covers 618 ahupuaʻa on Kauaʻi, Maui, '
      + 'Oʻahu and Hawaiʻi Island. Boundaries are from the State of Hawaiʻi GIS layer. Sacred and burial places are not listed. '
      + 'Answers questions such as: what ahupuaʻa is Hanalei Bay in, what moku is Waikīkī in, what is an ahupuaʻa, which ahupuaʻa am I in at Poʻipū. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: {
        place: { type: 'string', description: 'An ahupuaʻa name, or a beach name or OceanSafe beach id' },
        island: { type: 'string', enum: Object.keys(ISLANDS), description: 'kauai, maui, oahu or hawaii (Big Island). Needed when a name is used on more than one island' },
      },
      required: ['place'],
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY, openWorldHint: false },
    _meta: SHOWS_CARD,
  },
  {
    name: 'find_native_species',
    title: 'Native plants and animals',
    description: 'For visitors asking which plants, birds, fish and other animals are found only in Hawaiʻi and where they '
      + 'have been recorded: 146 native species on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island, by island, by group, or one by '
      + 'name. Returns each with its Hawaiian, English and scientific name, group, how many research grade sightings '
      + 'are on record, the ahupuaʻa where it has been recorded most, traditional uses and natural history where a named '
      + 'source gives them, its OceanSafe page, and a link that opens the Culture layer on the live OceanSafe map. '
      + 'Sightings are past records from iNaturalist, not a promise of seeing one. '
      + 'Answers questions such as: what native birds can I see on Kauaʻi, where does koa grow, what is a nēnē, native plants on Maui. Free, no sign in.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Hawaiian, English or scientific name, for example "nēnē", "koa" or "Acacia koa"' },
        island: { type: 'string', enum: Object.keys(ISLANDS), description: 'kauai, maui, oahu or hawaii (Big Island)' },
        group: { type: 'string', enum: Object.keys(SPECIES_GROUPS) },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY, openWorldHint: false },
    _meta: SHOWS_CARD,
  },
];

// Every tool takes an optional lang. The app and the beach pages exist in English, Japanese and Hindi.
const LANGS = ['en', 'ja', 'hi'];
for (const t of TOOLS) {
  t.inputSchema.properties.lang = { type: 'string', enum: LANGS, description: 'Language of the person asking: en (default), ja for Japanese, hi for Hindi. Map links open the app in that language.' };
}
// Beach page in Japanese or Hindi: /ja/<island folder>/<id> and /hi/<island folder>/<id> (scripts/build_lang_pages.py).
const LANG_IDS = new Set(DATA.beaches.map((b) => b.id));
function localize(data, lang) {
  if (!LANGS.includes(lang) || lang === 'en' || !data || typeof data !== 'object') return data;
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const o = {};
      for (const [k, x] of Object.entries(v)) o[k] = walk(x);
      // English beach pages live at /today/<id> (Kauaʻi) and /<maui|oahu|big-island>/today/<id>.
      const m = typeof o.page === 'string' && o.page.match(/^https:\/\/oceansafety\.app\/(?:(maui|oahu|big-island)\/)?today\/([a-z0-9_-]+)$/);
      if (m && LANG_IDS.has(m[2])) o.page = `${SITE}/${lang}/${m[1] || 'kauai'}/${m[2]}`;
      return o;
    }
    if (typeof v === 'string' && (v === SITE || v.startsWith(SITE + '/?'))) {
      return v === SITE ? `${SITE}/?lang=${lang}` : `${v}&lang=${lang}`;
    }
    return v;
  };
  return walk(data);
}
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
const placeLink = (kind, x) => `${SITE}/?island=${x.island}&${kind}=${encodeURIComponent(x.id)}`;
const channelsAt = (b) => DATA.channels.filter((c) => c.island === b.island && c.beach_id === b.id);
const channelCard = (c) => ({
  name: c.name, id: c.id, island: c.island_name, kind: c.kind, what_happens: c.what_happens, rule: c.rule, lat: c.lat, lon: c.lon,
  stronger_on_falling_tide: c.stronger_on_falling_tide || undefined, map: placeLink('channel', c),
});

// A park its agency has closed is no kids pick, as in the app (kidOK), whatever the record says in normal times.
const kidPick = (b) => Boolean(b.kid_friendly) && !b.park_closed;
// The standing hazard and the caution, which can hold an agency's closure notice (Polihale, Yokohama Bay). A beach can have both.
const hazardsOf = (b) => [b.hazard, b.caution].filter(Boolean).join(' ');
const longDay = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
function card(b) {
  return {
    name: b.name, id: b.id, island: b.island_name, side: b.side,
    // A closed park: say so first, with who closed it, and give no lifeguard hours nobody has confirmed.
    ...(b.park_closed ? { closed: true, closure_notice: `The park is closed until further notice (${b.park_closed.by}, notice of ${longDay(b.park_closed.on)}).`, closure_source: b.park_closed.url }
      : { lifeguard: LG[b.lifeguard] || b.lifeguard, lifeguard_hours: b.lifeguard_hours || undefined }),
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
function around(b, book) {
  const near = (list, maxKm, n) => list.filter((x) => x.island === b.island && x.id !== b.id && km(b, x) <= maxKm)
    .sort((p, q) => km(b, p) - km(b, q)).slice(0, n);
  return {
    beaches: near(DATA.beaches.filter((x) => !x.hazard_only && !x.park_closed), 12, 8).map((x) => ({ name: x.name, id: x.id, alert: book.at(x), water_advisory: book.water(x), lat: x.lat, lon: x.lon, map: mapLink(x) })),
    rip_channels: [...new Set([...channelsAt(b), ...near(DATA.channels, 4, 6)])].map((c) => ({ name: c.name, lat: c.lat, lon: c.lon, rule: c.rule, map: placeLink('channel', c) })),
  };
}

// Where people learn to surf and at which breaks they do not, in the words of our pages (scripts/surf_schools.py).
const lessons = (b) => ({ surf_lessons: SURF.lessons[b.id], not_for_a_first_surf_lesson: SURF.not_first[b.id] });

function facts(b) {
  return {
    ...card(b),
    hazard: b.hazard || undefined, caution: b.caution || undefined,
    parking: b.parking || undefined,
    rip_channels: channelsAt(b).map((c) => ({ name: c.name, rule: c.rule, map: placeLink('channel', c) })),
    reef: b.reef, sandy_entry: b.sandy_entry, stream_mouth: b.stream_mouth,
    good_for: b.good_for, kid_friendly: kidPick(b), local_tip: b.tip || undefined,
    ...lessons(b), surf_schools: SURF.lessons[b.id] && SURF.schools[b.island],
    faces_deg: b.facing_deg,
    // In which months the waves are smallest and biggest there, as the beach's own page says it.
    waves_by_month: WAVES.beaches[b.id] && { text: WAVES.beaches[b.id], source: WAVES.source, note: 'Past days, no forecast: big swells can come in any month.', every_beach: SITE + '/hawaii/waves-by-month' },
    source: `OceanSafe beach records (updated ${DATA.built})`,
  };
}

const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const dir = (d) => (d == null ? null : COMPASS[Math.round(((d % 360) + 360) % 360 / 45) % 8]);
const ft = (m) => (m == null ? null : Math.round(m * 3.281 * 10) / 10);

async function getJson(url, headers = {}, wait = 8000) {
  const r = await fetch(url, { headers: { 'user-agent': 'oceansafety.app connector', ...headers }, signal: AbortSignal.timeout(wait) });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
}

// Every active NWS alert in Hawaiʻi. Land alerts, High Surf included, are issued for land zones, and many
// beach points sit a few meters into the water, where a lookup by point returns only the marine zone.
// So the statewide list is read too and matched to the zone on the beach record.
// checked is false when the list could not be read. The last good answer then still counts: an alert in it
// that has not ended is shown, never dropped.
let lastAlerts = [], readAt = 0;
async function stateAlerts(wait) {
  try {
    const j = await getJson('https://api.weather.gov/alerts/active?area=HI', { accept: 'application/geo+json' }, wait);
    if (nwsRead(j) === null) throw new Error('unreadable');
    lastAlerts = j.features; readAt = Date.now();
    return { checked: true, features: j.features };
  } catch { return { checked: false, features: lastAlerts }; }
}
// An answer from our records takes a list up to a minute old, and waits 2.5 seconds for a new one, so it stays quick.
const recentAlerts = async () => (Math.abs(Date.now() - readAt) < 6e4 ? { checked: true, features: lastAlerts } : stateAlerts(2500));

// The State's open water advisories (brown water, bacteria, a sewage spill) at our beaches, which netlify/functions/water.mjs reads
// from the Department of Health. A list up to five minutes old is taken as it is. When no new one comes the last one still counts,
// until it is three hours old (dohRead).
let lastWater = null, waterAt = 0;
async function stateWater(wait = 2500) {
  if (!lastWater || Math.abs(Date.now() - waterAt) >= 3e5) {
    try {
      const j = await getJson(`${SITE}/api/water?k=adv`, {}, wait);
      if (j?.adv) { lastWater = j; waterAt = Date.now(); }
    } catch { /* the last list stays */ }
  }
  return lastWater;
}

// The alerts for one beach. A surf alert follows the same rule as the app (scripts/nws_surf.inc.js): the zone, then
// the shores the bulletin names, and anything unclear counts as covered. One that names only other shores is
// kept apart, so the answer never says there is no advisory in the area. A tsunami, hurricane or tropical storm alert
// covers the whole island, whichever of its zones or counties it names. A flood warning names a county and draws its area on the map.
function alertsFor(b, state, point) {
  const here = { zone: b.nws_zone, facing: b.facing_deg, isl: b.island }, seen = new Set(), on = [], other = [], now = Date.now();
  // The same alert usually sits in both lists as two objects, so it is told apart by its id.
  const keyOf = (f) => f.properties.id || JSON.stringify(f.properties), atPoint = new Set(point.map(keyOf));
  const inZone = (f) => { const z = f.properties.geocode?.UGC; return Array.isArray(z) && z.includes(b.nws_zone); };
  const zoned = state.filter(inZone), flood = (f) => (nwsFloods({ features: [f] }) || [])[0], floods = b.id ? state.filter((f) => flood(f) && nwsFloodAt(flood(f), ground(b))) : [];
  for (const f of [...state.filter((x) => nwsRank({ ev: x.properties.event })), ...zoned, ...floods, ...point]) {
    const p = f.properties, key = keyOf(f), wide = NWS_WORDS[p.event];
    // A tsunami, a storm or a flood alert runs until the Weather Service takes it back: expires is only the end of its bulletin.
    const ends = p.ends || (wide || flood(f) ? undefined : p.expires), end = Date.parse(ends || '');
    if (seen.has(key) || (p.status && p.status !== 'Actual') || p.messageType === 'Cancel' || end <= now) continue;
    seen.add(key);
    const a = { event: p.event, headline: p.headline, ends, source: 'National Weather Service' };
    if (wide) a.what_to_do = `${wide.call}. ${wide.why} ${wide.act}`; else if (Date.parse(p.onset) > now) a.starts = p.onset;
    if (flood(f) && b.id) a.what_it_means = nwsFloodSays(flood(f), 'beach', b.stream_mouth).join(' ');
    const surf = (nwsRead({ features: [f] }) || [])[0];
    if (surf) {
      const faces = nwsDirs(surf.tx, b.island);
      if (faces) a.shores = `${[...new Set(faces)].map((d) => COMPASS[d / 45]).join(' and ')} facing shores`;
      if (!nwsCovers(surf, here)) {
        // Another zone's alert says nothing about this beach, unless the lookup by its own point returned it: then it counts.
        if (inZone(f)) other.push({ ...a, note: 'The National Weather Service names other shores in this forecast zone for this alert, not the direction this beach faces. Tell the person about it, and do not say it does not affect this beach.' });
        if (inZone(f) || !atPoint.has(key)) continue;
      }
    }
    on.push(a);
  }
  on.sort((x, y) => !!x.starts - !!y.starts || alertRank(x.event) - alertRank(y.event)); // what is in force before what is to come
  // One call for one place: the strongest alert gives it, and any other adds why and what to do. A Hurricane Watch can be
  // out beside a Tropical Storm Warning, and its own call is the weaker one.
  for (const a of on.filter((x) => x.what_to_do).slice(1)) a.what_to_do = `${NWS_WORDS[a.event].why} ${NWS_WORDS[a.event].act}`;
  return { on, other };
}
// Gravest first, so a short list never hides a warning behind an advisory.
const alertRank = (e) => (/^Tsunami (Warning|Advisory|Watch)$/.test(e) ? 0 : /Warning$/.test(e) ? (/^(Hurricane|Tropical Storm|Typhoon|Storm Surge|Extreme Wind|Tornado|Flash Flood)/.test(e) ? 1 : /^High Surf/.test(e) ? 2 : 3)
  : /Watch$/.test(e) ? 4 : /^High Surf/.test(e) ? 5 : /Advisory$/.test(e) ? 6 : 7);

// A tsunami or a storm alert comes first in an answer, once for all the islands that have it, so it is said before any reading.
// got: [island, the alerts there].
function bigFirst(got) {
  const by = new Map();
  for (const [island, alerts] of got) {
    const a = alerts.find((x) => x.what_to_do), watch = a && /^Tropical/.test(a.event) && alerts.find((x) => x.event === 'Hurricane Watch');
    if (!a) continue;
    const key = a.event + (watch ? ' and a watch' : '');
    if (!by.has(key)) by.set(key, { a, watch, on: new Set() });
    by.get(key).on.add(ISLANDS[island]);
  }
  const all = [...by.values()].sort((x, y) => graver(x.a, y.a)), keepAway = all.filter((x) => nwsRank({ ev: x.a.event }) > 0);
  const said = all.map(({ a, watch, on }) => `A National Weather Service ${a.event} is in effect for ${inWords([...on])}. ${a.what_to_do}`
    + (watch ? ` A Hurricane Watch is in effect there as well. ${watch.what_to_do}` : ''));
  if (keepAway.length) said.push(`Do not suggest a beach, a trail or a tour on ${inWords(keepAway.flatMap((x) => [...x.on]))} until ${keepAway.length > 1 ? 'those alerts end' : 'that alert ends'}. `
    + 'Hours in this answer, lifeguard hours included, are those of a normal day.');
  return said;
}
// The same alerts for the card, each once with the islands that have it.
function bigList(got) {
  const by = new Map();
  for (const [island, alerts] of got) for (const a of alerts.filter((x) => x.what_to_do)) {
    const key = JSON.stringify(a);
    if (!by.has(key)) by.set(key, { ...a, islands: [] });
    const { islands } = by.get(key);
    if (!islands.includes(ISLANDS[island])) islands.push(ISLANDS[island]);
  }
  return by.size ? [...by.values()].sort(graver) : undefined;
}
const graver = (x, y) => nwsRank({ ev: y.event }) - nwsRank({ ev: x.event });

// THE ALERTS IN AN ANSWER FROM OUR RECORDS. A list of beaches or trails sends people to the shore as much as a reading does.
// So the row of each place names the alert there, and places under a surf alert stand behind the others. What the assistant has to
// say about the alerts is in say_first, the first thing it reads. The card does not show that: it has the alerts and the rows.
// A list of alerts that could not be read is said, and never taken for no alert.
// The State's water advisories go the same way: water_advisory on the row of a beach that one closes, water_advisories on one beach.
const BEACHES = new Map(DATA.beaches.map((b) => [b.id, b]));
// The shores of a place as [forecast zone, facing, zone, facing ...]: a beach has one, a rip current that of its beach, a trail those it runs along.
const shores = (x) => (x.nws_zone ? [x.nws_zone, x.facing_deg] : x.beach_id ? shores(BEACHES.get(x.beach_id)) : (x.sea || []).flat());
// The same for the flood matcher: the pin of a place, how far from there it goes, and whether a stream is there (_floodP in index.html).
const ground = (x) => (x.beach_id ? ground(BEACHES.get(x.beach_id))
  : { isl: x.island, lat: x.lat, lon: x.lon, km: Math.min(12, Math.max(3, (x.length_miles || 0) * 1.609 / (x.shape === 'one way' ? 1 : 2))), wet: !!(x.stream || x.stream_mouth) });
const OUT = 'do not suggest getting in the water there until it ends, even if it looks calm', BACK = 'tell people to stay well back from the shore there until it ends, even if the sea looks calm';
const LIFTED = 'do not suggest getting in the water there until the State lifts it, even if it looks clear';
// Our pages with every place on the State's list, ours or not.
const waterPages = (islands) => islands.map((i) => `${SITE}/hawaii/brown-water-advisory-${ISLAND_PAGE[i]}`);
// Under an alert to keep away from the shore the note does not say where to swim, and neither does the answer on a beach to stay out of.
function saying(lines, out) {
  if (out.stay_out || (out.alerts || []).some((a) => a.what_to_do && nwsRank({ ev: a.event }) > 0)) out.note = out.note.replace(SWIM, '');
  return lines.length ? { say_first: `Say this first. ${lines.join(' ')}`, ...out } : out;
}
function bookOf({ checked, features }, water) {
  const now = Date.now(), high = (nwsRead({ features }) || []).filter((a) => /^High Surf/.test(a.ev)), byIsland = {}, byPlace = new Map();
  const wide = (island) => (byIsland[island] ||= alertsFor({ island }, features, []).on.filter((a) => a.what_to_do));
  // The surf alert in force at one place, the one that follows it, or one that starts within 24 hours, in the words of our pages.
  const surf = (x) => {
    if (!byPlace.has(x)) { const s = shores(x), m = s.length ? mark(high, x.island, s, now) : null; byPlace.set(x, m ? line(m) : ''); }
    return byPlace.get(x);
  };
  // The flood alert at one place, by the area it covers: in force, or one that starts within 24 hours.
  const floods = nwsFloods({ features }) || [], wet = new Map();
  const flood = (x) => {
    if (!wet.has(x)) { const p = ground(x); wet.set(x, nwsFlood(floods, p, now) || nwsFlood(floods, p, now, now + 864e5)); }
    return wet.get(x);
  };
  // A Flash Flood Warning leaves people minutes, so it is said first for its island, whatever was asked: [island, the warning].
  const flashIn = (islands) => islands.map((i) => [i, nwsFlood(floods.filter((a) => a.ev === 'Flash Flood Warning'), { isl: i }, now)]).filter(([, a]) => a);
  const advice = (a) => `${NWS_FLOOD[a.ev].why} ${NWS_FLOOD[a.ev].act}`;
  const flashFirst = (islands) => {
    const got = flashIn(islands), w = NWS_FLOOD['Flash Flood Warning'];
    return got.length ? [`A National Weather Service Flash Flood Warning is in effect for ${inWords(got.map(([i, a]) => `${a.area.length ? 'part of ' : ''}${ISLANDS[i]}${till(a)}`))}. ${w.call}. ${advice(got[0][1])} Do not suggest a trail, a beach or a drive in its area until it ends.`] : [];
  };
  const floodOn = (rows, what) => {
    const hit = rows.map(flood).filter(Boolean), top = hit.reduce((p, a) => (p && nwsFloodRank(p) >= nwsFloodRank(a) ? p : a), null);
    return top ? [`A National Weather Service flood alert is in effect, or starts within 24 hours, at ${hit.length} of the ${rows.length} ${what} in this answer. Each has it in its row, under alert. Give it with every one of them you name.`
      + (top.ev === 'Flash Flood Warning' ? '' : ' ' + advice(top))] : [];
  };
  // rows: the records an answer names. what: the word for them. then: what to say of the ones under a surf alert.
  const surfOn = (rows, what, then) => {
    const hit = rows.filter(surf).length;
    return hit ? [`A National Weather Service high surf alert is in effect, or starts within 24 hours, at ${hit} of the ${rows.length} ${what} in this answer. Each has it in its row, under alert. Give it with every one of them you name, and ${then}.`] : [];
  };
  // The State's advisories where people get in the water: at a beach, or at what lies on one. Beside an alert to keep away from
  // the shore they are left out, as in the app. shut: the ones that close the beach. Brown water over a whole island does so only
  // where a stream reaches the sea, and is said once for the island.
  const away = (island) => wide(island).some((a) => nwsRank({ ev: a.event }) > 0), listed = (island) => (away(island) ? [] : dohRead(water, island, now)), readOn = Date.parse(water?.at);
  const shore = (x) => (x.beach_id ? BEACHES.get(x.beach_id) : x.nws_zone ? x : null), posted = (b) => dohFor(listed(b.island), b.id);
  const shut = (x) => { const b = shore(x); return b ? posted(b).filter((a) => dohStop([a], b.stream_mouth)) : []; };
  const kinds = (list) => [...new Set(list.map((a) => DOH_WORDS[a.type][0]))].join(' or '), toDo = (a) => dohSays(a, now)[0];
  const waterOn = (rows, what) => {
    const hit = rows.map(shut).filter((l) => l.length);
    return hit.length ? [`A ${kinds(hit.flat())} is open at ${hit.length} of the ${rows.length} ${what} in this answer. Each has it in its row, under water_advisory. Give it with every one of them you name, and ${LIFTED}.`] : [];
  };
  const wholeIsland = (islands) => islands.flatMap((i) => dohFor(listed(i), '').map((a) => [i, a])); // no beach has the id '', so these are the ones for all of it
  // A list of trails or markets says nothing of the water.
  const bySea = (rows, what) => (rows.length ? rows.some(shore) : what !== 'markets');
  const waterCard = (a, islands) => ({ event: DOH_WORDS[a.type][0], place: a.place || undefined, whole_island: a.wide || undefined, islands, posted: a.posted ? longDay(a.posted) : undefined, what_to_do: toDo(a), source: 'Hawaiʻi Department of Health', source_url: DOH_URL });
  const unread = checked ? '' : ' ' + UNREAD, noWater = (out, islands) => {
    if (islands.every(listed)) return;
    out.unavailable = [...(out.unavailable || []), WATER];
    out.note += ' ' + UNREAD_WATER;
  };
  return {
    wide,
    at: (x) => [...wide(x.island).map((a) => a.event), surf(x), flood(x) && floodLine(flood(x), now)].filter(Boolean).join(', ') || undefined,
    water: (x) => shut(x).map((a) => dohLine(a, readOn)).join('. ') || undefined,
    // Closed places last, and places under a surf alert, a flood alert or a State advisory before them, so a pick never starts with either.
    order(list, closed) { const by = [[], [], []]; for (const x of list) by[closed(x) ? 2 : surf(x) || flood(x) || shut(x).length ? 1 : 0].push(x); return by.flat(); },
    // What to say first about several places, and the alerts for the card. got: [island, its tsunami and storm alerts].
    several(out, got, rows, what, then) {
      const islands = [...new Set(got.map(([i]) => i))], flash = flashIn(islands);
      if (flash.length) out.alerts = [...(out.alerts || []), ...flash.map(([i, a]) => ({ event: a.ev, ends: a.end ? new Date(a.to - 36e6).toISOString().slice(0, 19) + '-10:00' : undefined, source: 'National Weather Service', what_to_do: `${NWS_FLOOD[a.ev].call}. ${advice(a)}`, islands: [ISLANDS[i]], part_of_island: !!a.area.length || undefined }))];
      const whole = bySea(rows, what) ? wholeIsland(islands) : [], where = islands.filter((i) => whole.some(([k]) => k === i) || rows.some((x) => x.island === i && shut(x).length));
      if (whole.length) out.water_advisories = whole.map(([i, a]) => waterCard(a, [ISLANDS[i]]));
      if (where.length) out.water_advisory_pages = waterPages(where);
      return saying([...bigFirst(got), ...flashFirst(islands), ...surfOn(rows, what, then), ...floodOn(rows, what), ...waterOn(rows, what),
        ...whole.map(([i, a]) => `A ${kinds([a])} is open for all of ${ISLANDS[i]}${a.posted ? `, posted ${longDay(a.posted)}` : ''}. ${toDo(a).replace('This covers the whole island. ', '')}`)], out);
    },
    // The answer on several places, on one island or, when none was asked for, on all four.
    onList(out, island, rows = [], what = '', then = '') {
      const got = (island ? [island] : Object.keys(ISLANDS)).map((i) => [i, wide(i)]);
      out.alerts = bigList(got);
      if (!checked) out.unavailable = [...(out.unavailable || []), 'alerts'];
      out.note += unread;
      if (bySea(rows, what)) noWater(out, got.map(([i]) => i));
      return this.several(out, got, rows, what, then);
    },
    // The answer on one beach: its alerts in full, as the live conditions give them.
    onBeach(out, b) {
      const got = alertsFor(b, features, []);
      if (got.on.length) out.alerts = got.on;
      if (got.other.length) out.alerts_for_other_shores = got.other;
      if (!checked) out.unavailable = [...(out.unavailable || []), 'alerts'];
      out.note += unread;
      noWater(out, [b.island]);
      return this.one(out, b, got.on);
    },
    // When the State's list for an island was read, '' when it could not be. Nothing where it is left out.
    waterRead: (island) => (away(island) ? undefined : listed(island) ? new Date(readOn - 36e6).toISOString().slice(0, 16) : ''),
    // What every answer on one beach has: the State's advisories there, whether anything says to stay out of the water, and what to say first.
    one(out, b, alerts) {
      const a = flood(b), on = posted(b);
      if (on.length) Object.assign(out, { water_advisories: on.map((x) => waterCard(x)), water_advisory_pages: waterPages([b.island]) });
      if (surf(b) || shut(b).length || (a && b.stream_mouth && nwsFloodRank(a) > 0)) out.stay_out = true;
      return saying(this.first(b, alerts), out);
    },
    // What to say first about one beach. Where a stream reaches the sea, a flood means brown water.
    first(b, alerts) {
      const said = [...bigFirst([[b.island, alerts]]), ...flashFirst([b.island])], a = flood(b), more = a ? nwsFloodSays(a, 'beach', b.stream_mouth).filter((s) => !said.join(' ').includes(s)) : [];
      return [...said, ...(surf(b) ? [`National Weather Service, for ${b.name}: ${surf(b)}. Give that, and ${OUT}.`] : []),
        ...(a ? [`National Weather Service, for ${b.name}: ${floodLine(a, now)}. ${more.map((s) => s + ' ').join('')}Give that${b.stream_mouth && nwsFloodRank(a) > 0 ? ', and ' + OUT : ''}.`] : []),
        ...posted(b).map((x) => `Hawaiʻi Department of Health, for ${b.name}: ${dohLine(x, readOn)}. ${toDo(x)} Give that${dohStop([x], b.stream_mouth) ? ', and ' + LIFTED : ''}.`)];
    },
  };
}

// The surf at every beach of an island, from our own /api/wx: [surf now, highest today, open sea off its shore, seconds apart, and behind a
// reef the sea outside it], all in feet but the seconds. It is the number the app and our beach pages show. A reading older than two hours is none.
async function islandSurf(island) {
  const j = await getJson(`${SITE}/api/wx?k=surf&island=${island}`);
  if (!j?.b || !(Date.now() - Date.parse(`${j.time}:00-10:00`) <= 72e5)) throw new Error('no surf reading');
  return j;
}

async function conditions(b, statewide = stateAlerts(), advisories = stateWater(8000), island = islandSurf(b.island)) {
  const ll = `latitude=${b.lat}&longitude=${b.lon}`;
  const [surf, marine, wx, point, state, water] = await Promise.allSettled([
    island,
    getJson(`https://marine-api.open-meteo.com/v1/marine?${ll}&current=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period&timezone=Pacific%2FHonolulu`),
    getJson(`https://api.open-meteo.com/v1/forecast?${ll}&current=wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation,uv_index&daily=precipitation_sum&past_days=1&forecast_days=1&wind_speed_unit=mph&timezone=Pacific%2FHonolulu`),
    getJson(`https://api.weather.gov/alerts/active?point=${b.lat},${b.lon}`, { accept: 'application/geo+json' }),
    statewide, advisories,
  ]);
  const out = { beach: card(b), readings: {}, alerts: [], unavailable: [] };
  const [now, most, , , outside] = (surf.status === 'fulfilled' && surf.value.b[b.id]) || [];
  if (now != null) {
    out.readings.surf = {
      surf_height_ft: now, highest_today_ft: most ?? undefined, sea_outside_reef_ft: outside ?? undefined, beach_faces: dir(b.facing_deg),
      note: 'The surf at this beach, the number the OceanSafe app and its page show: the sea off this shore, worked out for the way the beach faces and any reef in front. A wave can stand higher as it breaks.' + (outside >= 3 && now < 3 ? ' The sea outside the reef or breakwater is higher, and currents can run strong at its edge and in the channels, so do not call this beach calm.' : ''),
      time: surf.value.time, source: 'Open-Meteo Marine, worked out by OceanSafe',
    };
  } else if (surf.status === 'fulfilled' && !surf.value.b[b.id]) out.readings.no_surf = 'OceanSafe gives no surf for a harbor: its breakwaters stand between it and the open sea.';
  else out.unavailable.push('surf');
  if (marine.status === 'fulfilled' && marine.value.current) {
    const c = marine.value.current;
    out.readings.open_sea = {
      wave_height_ft: ft(c.wave_height), wave_from: dir(c.wave_direction), wave_period_s: c.wave_period,
      swell_height_ft: ft(c.swell_wave_height), swell_from: dir(c.swell_wave_direction), swell_from_deg: c.swell_wave_direction, swell_period_s: c.swell_wave_period,
      note: 'The open sea beyond the beach. It can stand much higher than the surf on a shore that faces away from it, so never give it as the surf at the beach.',
      time: c.time, source: 'Open-Meteo Marine',
    };
  } else out.unavailable.push('open sea');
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
  const pointOk = point.status === 'fulfilled' && nwsRead(point.value) !== null;
  const mine = alertsFor(b, state.value.features, pointOk ? point.value.features : []), book = bookOf(state.value, water.value);
  out.alerts = mine.on;
  if (mine.other.length) out.alerts_for_other_shores = mine.other;
  // Either lookup missing means an alert could be missing, so the answer says alerts could not be read.
  if (!state.value.checked || !pointOk) out.unavailable.push('alerts');
  // An empty list is an answer to "is there a brown water advisory", so it comes with the time it was read and our page with the whole list.
  const read = book.waterRead(b.island);
  if (read) Object.assign(out, { water_advisories: [], water_advisories_read: read, water_advisory_pages: waterPages([b.island]) }); else if (read === '') out.unavailable.push(WATER);
  if (hazardsOf(b)) out.known_hazards = hazardsOf(b);
  out.parking = b.parking || undefined;
  out.around = around(b, book);
  out.note = liveNote(out.unavailable);
  return book.one(out, b, out.alerts);
}

const UNREAD = 'National Weather Service alerts could not be fully checked, so do not say there are none. Check https://www.weather.gov/hfo/ for current alerts.';
const WATER = 'State water advisories', UNREAD_WATER = `The State's water advisories (brown water, bacteria, sewage) could not be checked, so do not say there are none. The Department of Health lists the open ones at ${DOH_URL}.`;
const liveNote = (gone) => (!gone.length ? NOTE
  : `Some live data could not be read (${gone.join(', ')}). Do not guess the missing readings; check the beach page or the lifeguard on duty.` + (gone.includes('alerts') ? ' ' + UNREAD : '') + (gone.includes(WATER) ? ' ' + UNREAD_WATER : ''));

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

// One short line of readings for a list row. Only what was read; nothing is guessed.
function nowLine(c) {
  const s = c.readings.surf, w = c.readings.weather, out = [];
  if (s) out.push(`Surf ${s.surf_height_ft} ft`);
  if (w && w.wind_mph != null) out.push(`wind ${Math.round(w.wind_mph)} mph`);
  if (w && w.rain_yesterday_mm != null && w.rain_yesterday_mm >= 10) out.push(`${Math.round(w.rain_yesterday_mm)} mm of rain yesterday`);
  // Every tsunami alert, warning and watch is named; the rest up to three, and what is left out is counted.
  const a = [...new Map(c.alerts.map((x) => [x.event + (x.starts ? ' starting later' : ''), alertRank(x.event)]))];
  const top = a.filter(([, r], i) => r <= 4 || i < 3).map(([e]) => e);
  return { now: out.join(', '), alert: top.join(', ') + (a.length > top.length ? `, and ${a.length - top.length} more` : '') };
}

// Several beaches read in one call, so a list question ends on one card that maps them all.
async function conditionsFor(names) {
  const found = [], missing = [];
  for (const n of names.slice(0, 6)) {
    const b = findBeach(n);
    if (b && !found.includes(b)) found.push(b); else if (!b) missing.push(String(n));
  }
  if (!found.length) return { error: `No OceanSafe beach matches ${missing.map((m) => `"${m}"`).join(', ')}. Try full names, or list beaches by island.`, map: SITE };
  const statewide = stateAlerts(), water = stateWater(8000), surf = {}; // one read of each for the whole list, and one of the surf for each island
  const got = await Promise.all(found.map((b) => conditions(b, statewide, water, surf[b.island] ||= islandSurf(b.island)))), book = bookOf(await statewide, await water);
  const unavailable = [...new Set(got.flatMap((c) => c.unavailable))];
  const islands = [...new Set(found.map((b) => b.island))], alerts = got.map((c, i) => [found[i].island, c.alerts]);
  const out = {
    count: found.length, read_today: true,
    beaches: got.map((c, i) => ({
      ...c.beach, ...nowLine(c), water_advisory: book.water(found[i]), readings: c.readings, alerts: c.alerts, alerts_for_other_shores: c.alerts_for_other_shores,
      known_hazards: c.known_hazards, parking: c.parking, kid_friendly: kidPick(found[i]) || undefined,
    })),
    asked: { island: islands.length === 1 ? ISLANDS[islands[0]] : undefined },
    not_found: missing.length ? missing : undefined, alerts: bigList(alerts), unavailable,
    note: liveNote(unavailable),
  };
  out.island_map = islands.length === 1 ? islandMap(islands[0]) : SITE;
  return book.several(out, alerts, found, 'beaches', OUT);
}

const cultureMap = (island) => `${SITE}/?island=${island}&theme=culture`;
const placeAt = (list, args) => {
  if (args.island) list = list.filter((x) => x.island === args.island);
  if (args.side) { const s = fold(args.side); list = list.filter((x) => fold(x.side).includes(s)); }
  return list;
};

// "3:00 PM" as minutes after midnight, or null.
const clockMin = (t) => { const m = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(t || ''); return m ? (+m[1] % 12 + (m[3] === 'PM' ? 12 : 0)) * 60 + +m[2] : null; };
// Thanksgiving, Christmas Day and New Year's Day: some markets skip a holiday, and no record of ours says which. So none is called open then.
const bigHoliday = (d) => ({ '1-1': "New Year's Day", '12-25': 'Christmas Day' })[`${d.getUTCMonth() + 1}-${d.getUTCDate()}`]
  || (d.getUTCMonth() === 10 && d.getUTCDay() === 4 && Math.ceil(d.getUTCDate() / 7) === 4 ? 'Thanksgiving' : undefined);
function markets(args, book, nowMs = Date.now()) {
  const hst = new Date(nowMs - 36e5 * 10), todayIdx = hst.getUTCDay(), nowMin = hst.getUTCHours() * 60 + hst.getUTCMinutes();
  // Where a market stands today by the Hawaiʻi clock, so a market that has shut is never called open.
  const status = (t) => {
    const o = clockMin(t.opens), c = clockMin(t.closes);
    if (c != null && nowMin >= c) return 'closed for today';
    if (bigHoliday(hst)) return 'may skip the holiday';
    if (o != null && nowMin < o) return 'opens later today';
    return c != null ? 'open now' : 'on today';
  };
  let want = null;
  if (args.day === 'today') want = todayIdx;
  else if (args.day === 'tomorrow') want = (todayIdx + 1) % 7;
  else if (args.day) want = WEEK.findIndex((d) => d.toLowerCase() === args.day);
  // A market can run several days, some with hours of their own. Each answer gives one day with its hours, the one asked
  // for or else the next one (0 is today), and `schedule` has them all.
  const asked = want != null && want >= 0;
  const on = (m, d) => m.times.find((t) => t.days.includes(WEEK[d]));
  const list = placeAt(DATA.markets, args).map((m) => {
    const ahead = (asked ? [(want - todayIdx + 7) % 7] : [0, 1, 2, 3, 4, 5, 6]).find((k) => on(m, (todayIdx + k) % 7));
    return ahead == null ? null : { m, ahead, t: on(m, (todayIdx + ahead) % 7) };
  }).filter(Boolean).sort((a, b) => a.ahead - b.ahead || clockMin(a.t.opens) - clockMin(b.t.opens));
  const out = {
    today: WEEK[todayIdx], time_in_hawaii: `${(hst.getUTCHours() % 12) || 12}:${String(hst.getUTCMinutes()).padStart(2, '0')} ${hst.getUTCHours() < 12 ? 'AM' : 'PM'}`, count: list.length,
    markets: list.slice(0, 20).map(({ m, ahead, t }) => ({
      name: m.name, id: m.id, alert: book.at(m), island: m.island_name, side: m.side, lat: m.lat, lon: m.lon,
      day: WEEK[(todayIdx + ahead) % 7], holiday: bigHoliday(new Date(+hst + ahead * 864e5)), opens: t.opens, closes: t.closes || undefined, open_today: on(m, todayIdx) ? bigHoliday(hst) ? undefined : true : false, today_status: ahead ? undefined : status(t),
      schedule: m.times.map((x) => `${x.days.length === 7 ? 'Every day' : x.days.join(', ')}: ${x.opens}${x.closes ? ' to ' + x.closes : ''}`),
      address: m.address || undefined, parking: m.parking || undefined, look_for: m.look_for.length ? m.look_for : undefined,
      local_tip: m.tip || undefined, website: m.website || undefined, map: placeLink('market', m),
    })),
    asked: { island: args.island ? ISLANDS[args.island] : undefined, side: args.side, day: asked ? WEEK[want] : undefined },
    no_longer_run: args.island ? DATA.markets_gone[args.island] : undefined,
    source: `OceanSafe market records (updated ${DATA.built})`,
    note: 'Days and hours are from OceanSafe records. Markets close on some holidays and in bad weather, so check with the market before you drive.',
  };
  const shut = out.markets.filter((m) => m.today_status === 'closed for today').length;
  const big = out.markets.find((m) => m.holiday);
  if (big) out.note = `${big.day} is ${big.holiday}. Some markets skip a holiday, and our records do not say which do. The hours here are those of a regular ${big.day}, so ask the market before you go. ` + out.note;
  if (shut) out.note = `${shut === 1 ? 'One market on this list has' : shut + ' markets on this list have'} already closed for today (see today_status). Say so, and do not call a closed market open. ` + out.note;
  out.island_map = args.island ? islandMap(args.island) : SITE;
  return book.onList(out, args.island, [], 'markets');
}

function thingsToDo(args, book) {
  let list = placeAt(DATA.activities, args);
  if (args.kind) list = list.filter((a) => a.kind === args.kind);
  if (args.rainy_day) list = list.filter((a) => a.rain_ok);
  if (args.free) list = list.filter((a) => a.free);
  if (args.age) list = list.filter((a) => a.ages.includes(args.age));
  list = book.order(list, () => false);
  const shown = list.slice(0, 20), out = {
    count: list.length,
    activities: shown.map((a) => ({
      name: a.name, id: a.id, alert: book.at(a), water_advisory: book.water(a), island: a.island_name, side: a.side, kind: a.kind, lat: a.lat, lon: a.lon,
      price: a.price || undefined, hours: a.hours || undefined, visit_minutes: a.minutes || undefined,
      ages: a.ages.length ? a.ages : undefined, indoors: a.indoor || undefined, fine_in_rain: a.rain_ok || undefined,
      free: a.free || undefined, stroller: a.stroller || undefined,
      local_tip: a.tip || undefined, website: a.website || undefined, map: placeLink('act', a),
    })),
    asked: { island: args.island ? ISLANDS[args.island] : undefined, side: args.side, kind: args.kind, rainy_day: args.rainy_day || undefined, free: args.free || undefined, age: args.age },
    source: `OceanSafe place records (updated ${DATA.built})`,
    note: 'Prices and hours are from OceanSafe records and can change. Check with the place before you go.',
  };
  out.island_map = args.island ? islandMap(args.island) : SITE;
  return book.onList(out, args.island, shown, 'places', BACK);
}

const AHU_SOURCE = 'Boundaries: Hawaiʻi Statewide GIS Program, Ahupuaa layer. Elevation: U.S. Geological Survey. Rain: Rainfall Atlas of Hawaiʻi. '
  + 'Streams: DLNR Division of Aquatic Resources. Species: iNaturalist research grade observations.';
const feet = (n) => (Math.round(n / 10) * 10).toLocaleString('en-US');
function ahupuaa(args) {
  const f = fold(args.place);
  if (!f) return { error: 'Name an ahupuaʻa, or a beach.', map: SITE };
  let all = CULTURE.ahupuaa;
  if (args.island) all = all.filter((a) => a.island === args.island);
  let hits = all.filter((a) => fold(a.name) === f);
  let via = null;
  if (!hits.length) {
    const b = findBeach(args.place);
    if (b && (!args.island || b.island === args.island)) { hits = CULTURE.ahupuaa.filter((a) => a.island === b.island && a.beaches.some((x) => x.id === b.id)); if (hits.length) via = b; }
  }
  // A name match only: the place shares a name with an ahupuaʻa, which does not prove it sits inside it.
  let loose = false;
  if (!hits.length) { hits = all.filter((a) => fold(a.name).includes(f) || f.includes(fold(a.name))).slice(0, 8); loose = hits.length > 0; }
  if (!hits.length) return { error: `No ahupuaʻa in OceanSafe records matches "${args.place}". Try the ahupuaʻa name, a beach name, or add the island.`, map: SITE };
  const one = (a) => ({
    name: a.name, island: ISLANDS[a.island], moku: a.moku, lat: a.lat, lon: a.lon,
    acres: a.acres ? `about ${a.acres}` : undefined,
    runs: a.ft ? (a.ft[0] < 20 ? `from the shore up to about ${feet(a.ft[1])} ft` : `inland, from about ${feet(a.ft[0])} to ${feet(a.ft[1])} ft`) : undefined,
    yearly_rain_inches: a.rain ? (a.rain[0] === a.rain[1] ? `about ${a.rain[0]}` : `${a.rain[0]} to ${a.rain[1]}`) : undefined,
    streams: a.streams.length ? a.streams : undefined,
    beaches: a.beaches.length ? a.beaches.map((x) => ({ name: x.name, map: `${SITE}/?island=${a.island}&beach=${encodeURIComponent(x.id)}` })) : undefined,
    native_species_recorded: a.species.length ? a.species : undefined,
    page: a.page, map: cultureMap(a.island),
  });
  const what = 'An ahupuaʻa is a traditional Hawaiian land division, most often running from the mountains to the sea, inside a larger district called a moku.';
  if (hits.length === 1) {
    return { ahupuaa: one(hits[0]), found_by_beach: via ? via.name : undefined, matched_by: via ? 'beach location' : loose ? 'name only' : 'ahupuaʻa name',
      what_is_an_ahupuaa: what, map: cultureMap(hits[0].island), source: AHU_SOURCE,
      note: (loose ? `Matched on the name only. OceanSafe has no boundary record that places "${args.place}" inside this ahupuaʻa, so say it shares the name, not that it sits there. ` : '')
        + 'Land records only. Sacred and burial places are not listed. Many ahupuaʻa include private land, so stay on public ways.' };
  }
  return { count: hits.length, ahupuaa_list: hits.slice(0, 8).map(one), found_by_beach: via ? via.name : undefined, what_is_an_ahupuaa: what,
    map: args.island ? cultureMap(args.island) : cultureMap(hits[0].island), source: AHU_SOURCE,
    note: 'More than one ahupuaʻa matches. Name the island or the moku to pick one. Sacred and burial places are not listed.' };
}

function nativeSpecies(args) {
  const grp = args.group ? SPECIES_GROUPS[args.group] : null;
  const row = (s) => ({
    name: s.name, hawaiian_name: s.hawaiian || undefined, english_name: s.english || undefined, scientific_name: s.scientific, group: s.group,
    sightings_on_record: s.sightings, islands: Object.keys(s.where).map((k) => ISLANDS[k]), page: s.page,
  });
  const note = 'Past records, not a promise of seeing one. Keep your distance from wildlife, stay on the trail, and take nothing.';
  const source = `Sightings: iNaturalist research grade observations of species found only in Hawaiʻi (read ${CULTURE.fetched}).`;
  if (args.name) {
    const f = fold(args.name);
    const all = CULTURE.species, names = (s) => [s.name, s.hawaiian, s.english, s.scientific].filter(Boolean).map(fold);
    const s = all.find((x) => names(x).includes(f)) || all.find((x) => names(x).some((n) => n.includes(f) || f.includes(n)));
    if (!s) return { error: `No native species in OceanSafe records matches "${args.name}". Try the Hawaiian, English or scientific name.`, map: SITE };
    const where = Object.fromEntries(Object.entries(s.where).filter(([k]) => !args.island || k === args.island).map(([k, v]) => [ISLANDS[k], v]));
    const island = args.island && s.where[args.island] ? args.island : Object.keys(s.where)[0];
    return { species: { ...row(s), recorded_most_in_ahupuaa: where, traditional_uses: s.uses || undefined, natural_history: s.about || undefined,
      notes_source: s.notes_source || undefined, notes_link: s.notes_link || undefined, map: cultureMap(island) },
      map: cultureMap(island), source, note };
  }
  let list = CULTURE.species;
  if (args.island) list = list.filter((s) => s.where[args.island]);
  if (grp) list = list.filter((s) => s.grp === grp);
  list = [...list].sort((a, b) => b.sightings - a.sightings);
  const out = { count: list.length, species_list: list.slice(0, 30).map(row), asked: { island: args.island ? ISLANDS[args.island] : undefined, group: args.group }, source, note };
  out.map = cultureMap(args.island || 'kauai');
  return out;
}

async function callTool(name, args = {}) {
  if (name === 'get_ahupuaa') return ahupuaa(args);
  if (name === 'find_native_species') return nativeSpecies(args);
  if (name === 'get_beach_conditions' && Array.isArray(args.beaches) && args.beaches.length) {
    const names = args.beach ? [args.beach, ...args.beaches] : args.beaches;
    if (names.length > 1) return conditionsFor(names);
    args = { beach: names[0] };
  }
  if (name === 'get_beach_conditions' && !args.beach) return { error: 'Name a beach, or two to six beaches.', map: SITE };
  const b = args.beach ? findBeach(args.beach) : null;
  if (args.beach && !b && !name.startsWith('find_')) return { error: `No OceanSafe beach matches "${args.beach}". Try the beach's full name, or list beaches by island.`, map: SITE };
  if (name === 'get_beach_conditions') return conditions(b);

  // The answers below come from our records, the tide predictions and the moon. The alerts in force go into each of them, and so do
  // the State's water advisories, but for trails and markets.
  if (name === 'get_tides') {
    if (!b && !args.island) return { error: 'Name a beach, or an island: kauai, maui, oahu or hawaii.', map: SITE };
    const island = b ? b.island : args.island, [out, state, water] = await Promise.all([tides(island, b), recentAlerts(), stateWater()]), book = bookOf(state, water);
    // Water that draws back under a tsunami alert is no low tide, so no times go out then, as in the app.
    if (book.wide(island).some((a) => /^Tsunami/.test(a.event))) Object.assign(out, { stations: [], note: 'Tide times are left out while a tsunami alert is in effect, because the predictions do not hold then. ' + NOTE });
    return b ? book.onBeach(out, b) : book.onList(out, island);
  }
  const book = bookOf(...await Promise.all([recentAlerts(), /trails|markets/.test(name) ? null : stateWater()]));
  if (name === 'find_farmers_markets') return markets(args, book);
  if (name === 'find_things_to_do') return thingsToDo(args, book);
  if (name === 'find_beaches') {
    let list = DATA.beaches;
    if (args.island) list = list.filter((b) => b.island === args.island);
    if (args.side) { const s = fold(args.side); list = list.filter((b) => fold(b.side).includes(s)); }
    if (!args.include_hazard_only) list = list.filter((b) => !b.hazard_only);
    if (args.activity) list = list.filter((b) => b.good_for.includes(args.activity) || (args.activity === 'surf' && SURF.lessons[b.id]));
    if (args.kid_friendly) list = list.filter(kidPick);
    if (args.lifeguard_only) list = list.filter((b) => b.lifeguard !== 'none' && !b.park_closed);
    list = book.order(list, (b) => b.park_closed);
    const shown = list.slice(0, 40), out = { count: list.length, beaches: shown.map((b) => ({ ...card(b), alert: book.at(b), water_advisory: book.water(b), good_for: b.good_for, ...(args.activity === 'surf' && lessons(b)), kid_friendly: kidPick(b) || undefined, hazard: b.hazard || undefined, caution: b.caution || undefined, parking: b.parking || undefined })), asked: { island: args.island ? ISLANDS[args.island] : undefined, side: args.side, activity: args.activity, kid_friendly: args.kid_friendly || undefined, lifeguard_only: args.lifeguard_only || undefined }, note: NOTE };
    if (args.island) out.island_map = islandMap(args.island);
    if (args.activity === 'surf') {
      // The schools with their prices and ages are on one page for each island. Lessons are also given at two beaches marked as hazard beaches.
      out.surf_schools = args.island ? SURF.schools[args.island] : SURF.schools;
      const marked = args.include_hazard_only ? [] : DATA.beaches.filter((b) => b.hazard_only && SURF.lessons[b.id] && (!args.island || b.island === args.island));
      if (marked.length) out.surf_lessons_at_a_hazard_beach = marked.map((b) => ({ ...card(b), alert: book.at(b), water_advisory: book.water(b), hazard: b.hazard || undefined, caution: b.caution || undefined, ...lessons(b) }));
    }
    return book.onList(out, args.island, shown, 'beaches', OUT);
  }
  if (name === 'find_trails') {
    let list = DATA.trails;
    if (args.island) list = list.filter((t) => t.island === args.island);
    if (args.side) { const s = fold(args.side); list = list.filter((t) => fold(t.side).includes(s)); }
    if (args.difficulty) list = list.filter((t) => t.difficulty === args.difficulty);
    list = book.order(list, (t) => t.status === 'closed'); // closed by the land manager
    const shown = list.slice(0, 30), out = {
      count: list.length,
      trails: shown.map((t) => ({
        name: t.name, id: t.id, alert: book.at(t), island: t.island_name, side: t.side, difficulty: t.difficulty, lat: t.lat, lon: t.lon,
        closure_notice: t.status_note || undefined, closure_source: t.status_source || undefined, closed: t.status === 'closed' || undefined,
        length_miles: t.length_miles, length_is: t.shape || undefined, climb_feet: t.climb_feet, hours: t.hours, by_a_stream: t.stream,
        also_allowed: t.allowed, at_the_trail: t.at_the_trail,
        warning: t.warning || undefined, parking: t.parking || undefined, local_tip: t.tip || undefined,
        official_site: t.official_site || undefined, map: placeLink('hike', t),
      })),
      source: `OceanSafe trail records (updated ${DATA.built})`,
      note: 'Records only, not a trail report. Weather, mud and closures change by the day. Check the official site or the trailhead signs before you go.',
    };
    if (args.island) out.island_map = islandMap(args.island);
    return book.onList(out, args.island, shown, 'trails', BACK);
  }
  if (name === 'get_box_jellyfish_days') return b ? book.onBeach(jellyDays(b.island, b), b) : book.onList(jellyDays(args.island, null), args.island);
  if (!b && !args.island) return { error: 'Name a beach, or an island: kauai, maui, oahu or hawaii.', map: SITE };
  if (name === 'get_beach') return b ? book.onBeach({ ...facts(b), around: around(b, book), note: NOTE }, b) : { error: 'Name a beach.', map: SITE };
  if (name === 'get_rip_channels' && !b) {
    const list = DATA.channels.filter((c) => c.island === args.island);
    return book.onList({
      island: ISLANDS[args.island], count: list.length,
      channels: list.map((c) => ({ ...channelCard(c), alert: book.at(c), water_advisory: book.water(c), beach: BEACHES.get(c.beach_id).name })),
      island_map: islandMap(args.island),
      note: 'These are the currents OceanSafe has mapped. A beach with none mapped can still have rip currents. ' + NOTE,
    }, args.island, list, 'rip currents', OUT);
  }
  if (name === 'get_rip_channels') {
    const list = channelsAt(b);
    return book.onBeach({
      beach: card(b), count: list.length, channels: list.map(channelCard),
      known_hazards: hazardsOf(b) || undefined,
      note: (list.length ? '' : 'OceanSafe has no mapped rip current for this beach. That does not mean there is none. ')
        + 'Rip currents move with swell and tide. ' + NOTE,
    }, b);
  }
  return null;
}

// Plain lines ahead of the JSON: what to say first when an alert is in effect, and the map link in words an assistant can pass on as is.
function lead(data) {
  if (!data || data.error) return [];
  return [...(data.say_first ? [{ type: 'text', text: data.say_first }] : []), ...mapLine(data)];
}
function mapLine(data) {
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
      const data = localize(await callTool(params.name, params.arguments || {}), (params.arguments || {}).lang);
      const isError = !!(data && data.error);
      console.log(JSON.stringify({ mcp: params.name, beach: params.arguments?.beach || params.arguments?.place || params.arguments?.name || params.arguments?.island || '', isError }));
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
