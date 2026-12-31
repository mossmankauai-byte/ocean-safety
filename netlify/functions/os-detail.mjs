// OceanSafe usage detail for the /sales Company Map, laid out like ParcelSheet's
// usage page: headline tiles, then where people came from, what they opened,
// where they are, and every count by day and by week.
//
// GET /api/os-detail?days=1|7|30|90&part=core|where|what|did|trip|widget|pagemap|share[&ch=..][&isl=..][&dev=..][&rg=..]
//   core  -> { totals, prev, daily, weekly }
//   where -> { channels, partners, referrers, islands, regions, cities, devices, systems, hours }
//   what  -> { beaches, pages, landing, tabs, clicks, events }
//   did   -> { actions }  (Culture, layers, subtabs, islands, outlook, videos, partner taps, by label)
//   widget -> { funnel, sites, card }  (the free /embed/ widget: our page, sites using it, clicks into the full map)
//   pagemap -> { halves, kinds }  (the live map on our own pages: the half of browsers that see it against the half that do not)
//   share -> { totals, fresh, ways, things, pages }  (the Share buttons in the app and on the beach pages: what was
//            sent, how, and the visits that came back)
//   month -> { total, before, beaches, islands, regions, channels, hours, days, wants }  (one calendar month, for the
//            monthly report partners get; needs &month=YYYY-MM and ignores days. Add &dev=Mobile for phones only.)
//   partner -> { links, beaches, wants, days }  (one partner's guests in one calendar month, for its own report: how many opened
//            the thank you page, tapped a review link and used the guide. Needs &ref=slug&month=YYYY-MM. A count under 10 people is null.)
//   trip  -> { planners, island, months }  (before the trip and after landing; ignores the filters below)
//
// Optional filters narrow every number in a part to one slice of visits:
//   ch  = youtube|qr|partner|ai|search|social|other_site|direct  (how the visit arrived)
//   isl = kauai|oahu|maui|hawaii                                  (visit touched that island)
//   dev = Mobile|Desktop|Tablet                                   (device of the event)
//   rg  = hawaii|mainland|abroad|unknown                          (where the person is)
// Channel and island are decided per visit (session), so a whole visit stays in or out.
//
// Three parts so each stays well inside one function's time budget and the page
// can draw each block as soon as it lands. Every number is counted, not
// estimated, and only ever aggregated: no person ids, no full URLs, no IPs.
//
// Filters match os-traffic and os-growth so every panel on /sales agrees:
// production hosts only, and the Boardman, Oregon AWS crawlers removed.
// Windows are Hawaii calendar days, never rolling 24h.
//
// Same key rule as os-users and os-traffic: POSTHOG_API_KEY is server-side only.

const env = (k, d = '') => globalThis.Netlify?.env?.get?.(k) || process.env[k] || d;
const HOST = env('POSTHOG_HOST', 'https://us.posthog.com').replace(/\/+$/, '');
const KEY = env('POSTHOG_API_KEY');
const PID = env('POSTHOG_PROJECT_ID', '482151');

const HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'public, max-age=600, stale-while-revalidate=1800',
  'Netlify-CDN-Cache-Control': 'public, max-age=600, stale-while-revalidate=1800',
};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: HEADERS });

const PROD = `properties.$host IN ('oceansafety.app', 'ocean-safety.netlify.app')
  AND coalesce(properties.$geoip_city_name, '') != 'Boardman'
  AND distinct_id NOT IN (SELECT DISTINCT distinct_id FROM events WHERE event = 'team_device')`;
// The line above drops our own browsers: each one opened the app once with ?team=1, which sent
// team_device before it stopped counting, so its earlier visits leave every panel too.
const HDAY = (t) => `toDate(toTimeZone(${t}, 'Pacific/Honolulu'))`;
const CUR = (n) => `${HDAY('timestamp')} >= ${HDAY('now()')} - ${n - 1}`;
const PRI = (n) => `${HDAY('timestamp')} >= ${HDAY('now()')} - ${2 * n - 1} AND ${HDAY('timestamp')} < ${HDAY('now()')} - ${n - 1}`;

const RD = `coalesce(properties.$referring_domain, '')`;
const US = `lower(coalesce(properties.utm_source, ''))`;
const CU = `coalesce(properties.$current_url, '')`;
const QR = `(${US} = 'qr' OR properties.utm_medium = 'qr' OR match(${CU}, '[?&]qr='))`;
const YT = `(match(${CU}, 'from=youtube') OR match(${RD}, 'youtu') OR ${US} = 'youtube')`;
const AI = `(match(${US}, 'chatgpt|perplexity|claude|gemini|copilot')
  OR match(${RD}, 'chatgpt|openai|perplexity|claude\\\\.ai|gemini|copilot|meta\\\\.ai|grok'))`;
const SEARCH = `match(${RD}, 'google|bing|yahoo|duckduckgo|ecosia|brave|baidu|yandex|startpage')`;
const SOCIAL = `(match(${RD}, 'facebook|instagram|^t\\\\.co$|twitter|reddit|linkedin|threads|tiktok|pinterest')
  OR ${US} IN ('ig', 'fb', 'instagram', 'facebook', 'linkedin', 'tiktok'))`;
// Widget tags (ref=w-...) are our own free map on another site, counted in the widget part, not partners.
const PARTNER = `(match(${CU}, '[?&]ref=') AND NOT match(${CU}, '[?&]ref=w-'))`;
// Same order as os-growth so a visitor lands in the same channel on both panels.
// Partner links sit after QR: a partner QR is a scan first.
const CHANNEL = `multiIf(${YT}, 'youtube', ${QR}, 'qr', ${PARTNER}, 'partner', ${AI}, 'ai',
  ${SEARCH}, 'search', ${SOCIAL}, 'social',
  ${RD} != '' AND ${RD} != '$direct' AND NOT match(${RD}, 'oceansafety|ocean-safety'), 'other_site',
  'direct')`;

const ISLAND = `multiIf(
  ${CU} ILIKE '%island=oahu%' OR properties.$pathname ILIKE '/oahu%' OR properties.$pathname ILIKE '/go/oahu%', 'oahu',
  ${CU} ILIKE '%island=maui%' OR properties.$pathname ILIKE '/maui%' OR properties.$pathname ILIKE '/go/maui%', 'maui',
  ${CU} ILIKE '%island=hawaii%' OR properties.$pathname ILIKE '/hawaii%' OR properties.$pathname ILIKE '/go/hawaii%'
    OR properties.$pathname ILIKE '/big-island%', 'hawaii', 'kauai')`;

const REGION = `multiIf(
  properties.$geoip_subdivision_1_code = 'HI', 'hawaii',
  properties.$geoip_country_code = 'US', 'mainland',
  properties.$geoip_country_code IS NULL, 'unknown', 'abroad')`;

// Before the trip or on island. On island if EITHER the device clock is on Hawaii time or the network is
// in Hawaii: a visitor's phone often keeps a mainland carrier address after landing, but its clock moves.
// Away only when both say so and at least one is known.
const TZ = `coalesce(properties.$timezone, '')`;
const ON = `(${TZ} IN ('Pacific/Honolulu', 'US/Hawaii', 'Pacific/Johnston') OR coalesce(properties.$geoip_subdivision_1_code, '') = 'HI')`;
const AWAY = `(NOT ${ON} AND (${TZ} != '' OR coalesce(properties.$geoip_country_code, '') != ''))`;
const REAL = `(event = 'poi_dwell' OR event = '$pageview')`;
// One row per browser over all time: first seen away (fa), first seen on island (fo), and what it did in each place.
const TRIP = (n) => `SELECT distinct_id d,
    countIf(${AWAY}) na, countIf(${ON}) nh,
    minIf(timestamp, ${AWAY}) fa, minIf(timestamp, ${ON}) fo,
    countIf(${AWAY} AND ${REAL}) ra, countIf(${ON} AND event = 'poi_dwell') oh,
    countIf(${ON} AND ${CUR(n)}) wn,
    count(DISTINCT if(${ON} AND ${CUR(n)}, properties.$session_id, NULL)) wv,
    count(DISTINCT if(${ON} AND ${CUR(n)}, ${HDAY('timestamp')}, NULL)) wd,
    countIf(${ON} AND ${CUR(n)} AND event = 'poi_dwell') wo
  FROM events WHERE timestamp > toDateTime('2026-01-01 00:00:00') AND ${PROD} GROUP BY d`;
// Seen away first. Landed needs four hours between the two, less than any flight here, so a VPN blip is not a trip.
const PLANNED = `(na > 0 AND (nh = 0 OR fa < fo))`;
const LANDED = `(na > 0 AND nh > 0 AND dateDiff('hour', fa, fo) >= 4)`;

const OUT = `event IN ('outbound_click', 'affiliate_click')`;

// Named in-app actions the guest app and the Culture layer send (PR 96 and before), counted by label.
const ACTIONS = ['culture_on', 'culture_off', 'culture_card', 'culture_card_dwell', 'culture_tab', 'culture_species',
  'culture_spotted', 'culture_real_photo', 'culture_voice', 'culture_protocol', 'culture_where', 'culture_path',
  'layer_tap', 'subtab_tap', 'island_switch', 'island_pick', 'outlook_open', 'video_play', 'video_watch',
  'tour_lead', 'promo_tap', 'promo_request', 'amenity_tap', 'amenity_request', 'file_open'];

const FILTERS = {
  ch: ['youtube', 'qr', 'partner', 'ai', 'search', 'social', 'other_site', 'direct'],
  isl: ['kauai', 'oahu', 'maui', 'hawaii'],
  dev: ['Mobile', 'Desktop', 'Tablet'],
  rg: ['hawaii', 'mainland', 'abroad', 'unknown'],
};
// One SQL condition for the picked slice, or '' for everyone. Values are only ever
// taken from the allow lists above, never pasted from the request.
export function filterSql(q, days) {
  const pick = (k) => { const v = q.get(k); return FILTERS[k].includes(v) ? v : null; };
  const ch = pick('ch'), isl = pick('isl'), dev = pick('dev'), rg = pick('rg');
  const back = Math.max(2 * days, 92);   // wide enough for the prior window and the 13 week table
  const win = `timestamp >= now() - INTERVAL ${back + 1} DAY AND ${PROD}`;
  const parts = [];
  if (ch) parts.push(`properties.$session_id IN (SELECT properties.$session_id FROM events WHERE ${win}
      AND properties.$session_id IS NOT NULL GROUP BY properties.$session_id HAVING argMin(${CHANNEL}, timestamp) = '${ch}')`);
  if (isl) parts.push(`properties.$session_id IN (SELECT DISTINCT properties.$session_id FROM events WHERE ${win}
      AND properties.$session_id IS NOT NULL AND ${ISLAND} = '${isl}')`);
  if (dev) parts.push(`properties.$device_type = '${dev}'`);
  if (rg) parts.push(`${REGION} = '${rg}'`);
  return { sql: parts.join(' AND '), used: { ch, isl, dev, rg } };
}

// The headline numbers for one window. Called for the current and the prior one.
const totals = (w) => `SELECT
    count(DISTINCT distinct_id),
    count(DISTINCT properties.$session_id),
    countIf(event = '$pageview'),
    countIf(event = 'poi_dwell'),
    count(DISTINCT if(event = 'poi_dwell', distinct_id, NULL)),
    countIf(event = 'outbound_click'),
    countIf(event = 'affiliate_click'),
    count(DISTINCT if(${QR}, distinct_id, NULL)),
    count(DISTINCT if(${YT}, distinct_id, NULL)),
    count(DISTINCT if(${SEARCH}, distinct_id, NULL)),
    count(DISTINCT if(${AI}, distinct_id, NULL)),
    count(DISTINCT if(${PARTNER}, distinct_id, NULL)),
    count(DISTINCT if(properties.$device_type = 'Mobile', distinct_id, NULL))
  FROM events WHERE ${w} AND ${PROD}`;
const TOTAL_KEYS = ['people', 'visits', 'pageviews', 'opens', 'openers', 'outbound', 'affiliate',
  'qr', 'youtube', 'search', 'ai', 'partner', 'mobile'];

// Visit shape for one window: pages per visit, median length, share of one page visits.
const visitShape = (w) => `SELECT round(avg(pv), 1), quantile(0.5)(dur), round(100 * countIf(pv <= 1) / greatest(count(), 1)) FROM (
    SELECT properties.$session_id sid, countIf(event = '$pageview') pv,
      dateDiff('second', min(timestamp), max(timestamp)) dur
    FROM events WHERE ${w} AND ${PROD} AND properties.$session_id IS NOT NULL GROUP BY sid)`;

// First time versus came back: first event ever (all time) inside the window,
// and people in the window who were seen on two or more Hawaii days in it.
// The all time first day is never sliced; the people counted are those in the (sliced) window.
const fresh = (n) => `SELECT
    countIf(f >= ${HDAY('now()')} - ${n - 1}
      AND distinct_id IN (SELECT distinct_id FROM events WHERE ${CUR(n)} AND ${PROD})),
    countIf(f >= ${HDAY('now()')} - ${2 * n - 1} AND f < ${HDAY('now()')} - ${n - 1}
      AND distinct_id IN (SELECT distinct_id FROM events WHERE ${PRI(n)} AND ${PROD}))
  FROM (SELECT distinct_id, min(${HDAY('timestamp')}) f FROM events WHERE ${PROD} GROUP BY distinct_id)`;
const multiDay = (w) => `SELECT countIf(d > 1) FROM (
    SELECT distinct_id, count(DISTINCT ${HDAY('timestamp')}) d FROM events WHERE ${w} AND ${PROD} GROUP BY distinct_id)`;

// Per bucket rows for the by day and by week tables.
const series = (bucket, w) => `SELECT toString(${bucket}) b,
    count(DISTINCT distinct_id), count(DISTINCT properties.$session_id),
    countIf(event = '$pageview'), countIf(event = 'poi_dwell'),
    countIf(event = 'outbound_click'), countIf(event = 'affiliate_click'),
    count(DISTINCT if(${QR}, distinct_id, NULL)), count(DISTINCT if(${YT}, distinct_id, NULL)),
    count(DISTINCT if(${SEARCH}, distinct_id, NULL)), count(DISTINCT if(${AI}, distinct_id, NULL))
  FROM events WHERE ${w} AND ${PROD} GROUP BY b ORDER BY b DESC LIMIT 400`;
const SERIES_KEYS = ['people', 'visits', 'pageviews', 'opens', 'outbound', 'affiliate', 'qr', 'youtube', 'search', 'ai'];

const WTAG = `coalesce(toString(properties.embed_ref), '')`;
// How a friend sent the link this visit came in on (msg, wa, line, copy). On every event of that visit and no other.
const VIA = `coalesce(toString(properties.arrived_via), '')`;
const FRAMED = `(coalesce(toString(properties.embedded), '') = 'true')`;
// The beach pages and the four island lists, where people from search land. Not the two pages about them.
const PATH = `coalesce(toString(properties.$pathname), '')`;
const TODAY = `(match(${PATH}, '^/((oahu|maui|big-island)/)?today(/|$)') AND NOT match(${PATH}, 'dangerous-beaches|how-we-score'))`;
const EMBED_PV = `(event = '$pageview' AND properties.$pathname IN ('/embed', '/embed/', '/embed/index.html'))`;
const PREV_OPEN = `(event = '$pageview' AND properties.kind = 'beach' AND ${WTAG} = 'w-preview')`;

const PARTS = {
  core: (n) => ({
    cur: totals(CUR(n)),
    prev: totals(PRI(n)),
    shape: visitShape(CUR(n)),
    prevShape: visitShape(PRI(n)),
    fresh: fresh(n),
    multi: multiDay(CUR(n)),
    daily: series(HDAY('timestamp'), CUR(n)),
    // Always the last 13 weeks, whatever range is picked, like ParcelSheet's weekly table.
    weekly: series(`toStartOfWeek(toTimeZone(timestamp, 'Pacific/Honolulu'), 1)`,
      `toTimeZone(timestamp, 'Pacific/Honolulu') >= toStartOfWeek(toTimeZone(now(), 'Pacific/Honolulu'), 1) - INTERVAL 12 WEEK`),
  }),

  where: (n) => ({
    // A person's channel is the first event of theirs in the window.
    channels: `SELECT ch, count() people, sum(s) visits, sum(o) opens, sum(c) clicks FROM (
        SELECT distinct_id, argMin(${CHANNEL}, timestamp) ch, count(DISTINCT properties.$session_id) s,
          countIf(event = 'poi_dwell') o, countIf(${OUT}) c
        FROM events WHERE ${CUR(n)} AND ${PROD} GROUP BY distinct_id)
      GROUP BY ch ORDER BY people DESC LIMIT 20`,
    referrers: `SELECT ${RD} r, count(DISTINCT distinct_id) people, count(DISTINCT properties.$session_id) visits
      FROM events WHERE ${CUR(n)} AND ${PROD} AND ${RD} != '' AND ${RD} != '$direct'
        AND NOT match(${RD}, 'oceansafety|ocean-safety')
      GROUP BY r ORDER BY people DESC LIMIT 15`,
    campaigns: `SELECT ${US} s, coalesce(properties.utm_medium, '') m, coalesce(properties.utm_campaign, '') c,
        count(DISTINCT distinct_id) people
      FROM events WHERE ${CUR(n)} AND ${PROD} AND ${US} != ''
      GROUP BY s, m, c ORDER BY people DESC LIMIT 15`,
    // Which partner tag, by name. A ref is a public label for a hotel, shop, creator or demo, never a person.
    partners: `SELECT extract(${CU}, '[?&]ref=([A-Za-z0-9_-]+)') tag, any(coalesce(properties.$pathname, '')) page,
        count(DISTINCT distinct_id) people, count(DISTINCT properties.$session_id) visits, toString(max(${HDAY('timestamp')})) seen
      FROM events WHERE ${CUR(n)} AND ${PROD} AND ${PARTNER}
      GROUP BY tag ORDER BY people DESC, visits DESC LIMIT 50`,
    islands: `SELECT ${ISLAND} i, count(DISTINCT distinct_id) people, count(DISTINCT properties.$session_id) visits,
        countIf(event = 'poi_dwell') opens, countIf(${OUT}) clicks
      FROM events WHERE ${CUR(n)} AND ${PROD} GROUP BY i ORDER BY people DESC LIMIT 10`,
    regions: `SELECT ${REGION} rg, count(DISTINCT distinct_id) people
      FROM events WHERE ${CUR(n)} AND ${PROD} GROUP BY rg ORDER BY people DESC LIMIT 10`,
    // Top cities only, each with its state or country. Cities under three people are
    // folded away client side; nothing here can point at one person.
    cities: `SELECT coalesce(properties.$geoip_city_name, 'Unknown') c,
        coalesce(properties.$geoip_subdivision_1_code, properties.$geoip_country_code, '') s,
        count(DISTINCT distinct_id) people
      FROM events WHERE ${CUR(n)} AND ${PROD} GROUP BY c, s ORDER BY people DESC LIMIT 20`,
    devices: `SELECT coalesce(nullIf(properties.$device_type, ''), 'Unknown') d, count(DISTINCT distinct_id) people
      FROM events WHERE ${CUR(n)} AND ${PROD} GROUP BY d ORDER BY people DESC LIMIT 6`,
    systems: `SELECT coalesce(nullIf(properties.$os, ''), 'Unknown') o, count(DISTINCT distinct_id) people
      FROM events WHERE ${CUR(n)} AND ${PROD} GROUP BY o ORDER BY people DESC LIMIT 8`,
    hours: `SELECT toHour(toTimeZone(timestamp, 'Pacific/Honolulu')) h, count(DISTINCT distinct_id) people
      FROM events WHERE ${CUR(n)} AND ${PROD} GROUP BY h ORDER BY h LIMIT 24`,
  }),

  what: (n) => ({
    // properties.name is the label the app sends with poi_dwell (beach, hike, stay...).
    beaches: `SELECT coalesce(nullIf(properties.name, ''), nullIf(properties.id, ''), 'Unknown') nm,
        coalesce(properties.kind, '') k, count() opens, count(DISTINCT distinct_id) people,
        quantile(0.5)(toFloat(properties.engaged_seconds)) sec
      FROM events WHERE event = 'poi_dwell' AND ${CUR(n)} AND ${PROD}
      GROUP BY nm, k ORDER BY opens DESC LIMIT 200`,
    pages: `SELECT coalesce(nullIf(properties.$pathname, ''), '/') p, count() views, count(DISTINCT distinct_id) people
      FROM events WHERE event = '$pageview' AND ${CUR(n)} AND ${PROD}
      GROUP BY p ORDER BY views DESC LIMIT 20`,
    tabs: `SELECT coalesce(nullIf(properties.tab, ''), 'Unknown') t, count() views, count(DISTINCT distinct_id) people,
        quantile(0.5)(toFloat(properties.engaged_seconds)) sec
      FROM events WHERE event = 'tab_dwell' AND ${CUR(n)} AND ${PROD}
      GROUP BY t ORDER BY views DESC LIMIT 15`,
    // The first page of each visit: where people land, app or search page.
    landing: `SELECT p, count() visits, count(DISTINCT d) people FROM (
        SELECT properties.$session_id sid, argMin(coalesce(nullIf(properties.$pathname, ''), '/'), timestamp) p,
          any(distinct_id) d
        FROM events WHERE event = '$pageview' AND ${CUR(n)} AND ${PROD} AND properties.$session_id IS NOT NULL GROUP BY sid)
      GROUP BY p ORDER BY visits DESC LIMIT 25`,
    clicks: `SELECT event e, coalesce(nullIf(properties.partner, ''), 'Unknown') pt,
        coalesce(nullIf(properties.context, ''), '') cx, count() n, count(DISTINCT distinct_id) people
      FROM events WHERE ${OUT} AND ${CUR(n)} AND ${PROD}
      GROUP BY e, pt, cx ORDER BY n DESC LIMIT 30`,
    events: `SELECT event e, count() n, count(DISTINCT distinct_id) people
      FROM events WHERE ${CUR(n)} AND ${PROD} GROUP BY e ORDER BY n DESC LIMIT 60`,
  }),

  did: (n) => ({
    actions: `SELECT event e, coalesce(nullIf(toString(properties.label), ''), '') lb, count() n, count(DISTINCT distinct_id) people,
        quantile(0.5)(toFloat(properties.engaged_seconds)) sec
      FROM events WHERE event IN (${ACTIONS.map((a) => `'${a}'`).join(', ')}) AND ${CUR(n)} AND ${PROD}
      GROUP BY e, lb ORDER BY n DESC LIMIT 300`,
  }),

  // embed_ref is the site tag (w-...). w-preview is the live preview on our own /embed/ page and w-page the live map on
  // our own pages (pagemap below), never a real site.
  // embedded is only set inside a frame, so a tagged visit without it is someone who clicked through to the full map.
  widget: (n) => ({
    funnel: `SELECT countIf(${EMBED_PV}), count(DISTINCT if(${EMBED_PV}, distinct_id, NULL)),
        countIf(${PREV_OPEN}), count(DISTINCT if(${PREV_OPEN}, distinct_id, NULL)),
        countIf(event = 'embed_copy' AND properties.label = 'map'), count(DISTINCT if(event = 'embed_copy' AND properties.label = 'map', distinct_id, NULL)),
        countIf(event = 'embed_copy' AND properties.label != 'map'), count(DISTINCT if(event = 'embed_copy' AND properties.label != 'map', distinct_id, NULL)),
        countIf(event = 'embed_email'), count(DISTINCT if(event = 'embed_email', distinct_id, NULL))
      FROM events WHERE ${CUR(n)} AND ${PROD}`,
    sites: `SELECT ${WTAG} tag, max(if(${FRAMED} AND ${RD} != '$direct', ${RD}, '')) site,
        countIf(event = 'embed_loaded') loads, count(DISTINCT if(${FRAMED}, distinct_id, NULL)) people,
        countIf(event = '$pageview' AND properties.kind = 'beach' AND ${FRAMED}) opens,
        count(DISTINCT if(event = '$pageview' AND NOT ${FRAMED}, properties.$session_id, NULL)) + countIf(event = 'embed_open') clicks,
        countIf(event = 'share_tap') shares
      FROM events WHERE ${WTAG} LIKE 'w-%' AND ${WTAG} NOT IN ('w-preview', 'w-card', 'w-page') AND ${CUR(n)} AND ${PROD}
      GROUP BY tag ORDER BY loads DESC, clicks DESC LIMIT 100`,
    // The small card sends nothing from the site it sits on. Only a click through to our page is counted, once
    // per visit: the tag stays in the address, so every beach opened after it is a page view with the tag too.
    card: `SELECT if(${RD} IN ('', '$direct'), 'Unknown', ${RD}) site, count(DISTINCT if(event = '$pageview', properties.$session_id, NULL)) clicks,
        count(DISTINCT distinct_id) people, countIf(event = 'share_tap') shares
      FROM events WHERE event IN ('$pageview', 'share_tap') AND match(${CU}, '[?&]ref=w-card') AND ${CUR(n)} AND ${PROD}
      GROUP BY site ORDER BY clicks DESC LIMIT 50`,
  }),

  // The live map on our own pages (live-map.js). A browser is in half a (the page shows the map) or b (it does not),
  // drawn once at random, so the two rows differ only by the map. Reached the map: tapped it in the page, or opened
  // the full map any way there is. The pages that show it to everyone ('all': /hawaii-map/, trails, activities, markets)
  // stay out of the two rows. kinds is everyone who sees it, by what the page is about.
  pagemap: (n) => ({
    halves: `SELECT half, count() readers, countIf(m > 0) tapped, countIf(o > 0) opened, countIf(m > 0 OR o > 0) reached
      FROM (SELECT distinct_id, max(if(event = 'page_map' AND properties.half IN ('a', 'b'), toString(properties.half), '')) half,
          countIf(event = 'page_map_used' AND properties.half = 'a') m,
          countIf(event = 'open_map_click' OR (event = '$pageview' AND ${PATH} IN ('/', '/index.html') AND NOT ${FRAMED})) o
        FROM events WHERE event IN ('page_map', 'page_map_used', 'open_map_click', '$pageview') AND ${CUR(n)} AND ${PROD}
        GROUP BY distinct_id)
      WHERE half != '' GROUP BY half ORDER BY half LIMIT 2`,
    kinds: `SELECT coalesce(toString(properties.kind), '') k, count(DISTINCT if(event = 'page_map', distinct_id, NULL)) readers,
        count(DISTINCT if(event = 'page_map_used', distinct_id, NULL)) used
      FROM events WHERE event IN ('page_map', 'page_map_used') AND properties.half IN ('a', 'all') AND ${CUR(n)} AND ${PROD}
      GROUP BY k ORDER BY readers DESC LIMIT 15`,
  }),

  // share_menu is the share sheet opening, share_tap a button on it, share_landing a visit that opened a shared
  // link. Who sent it, who got it and what they said is never known here. An address copied by hand is not seen.
  share: (n) => ({
    totals: `SELECT countIf(event = 'share_menu'), countIf(event = 'share_tap'), count(DISTINCT if(event = 'share_tap', distinct_id, NULL)),
        count(DISTINCT if(${VIA} != '', properties.$session_id, NULL)), count(DISTINCT if(${VIA} != '', distinct_id, NULL))
      FROM events WHERE ${CUR(n)} AND ${PROD}`,
    // People whose first event ever came on a shared link, inside the window.
    fresh: `SELECT countIf(v != '' AND f >= ${HDAY('now()')} - ${n - 1}
        AND distinct_id IN (SELECT distinct_id FROM events WHERE ${CUR(n)} AND ${PROD}))
      FROM (SELECT distinct_id, argMin(${VIA}, timestamp) v, min(${HDAY('timestamp')}) f FROM events WHERE ${PROD} GROUP BY distinct_id)`,
    ways: `SELECT if(event = 'share_tap', coalesce(toString(properties.channel), ''), coalesce(toString(properties.via), '')) w,
        countIf(event = 'share_tap') taps, count(DISTINCT if(event = 'share_tap', distinct_id, NULL)) senders,
        countIf(event = 'share_landing') visits, count(DISTINCT if(event = 'share_landing', distinct_id, NULL)) came
      FROM events WHERE event IN ('share_tap', 'share_landing') AND ${CUR(n)} AND ${PROD}
      GROUP BY w ORDER BY taps DESC, visits DESC LIMIT 10`,
    things: `SELECT coalesce(toString(properties.kind), '') k, coalesce(toString(properties.island), '') i, coalesce(toString(properties.id), '') d,
        max(if(event = 'share_tap', coalesce(toString(properties.name), ''), '')) nm,
        countIf(event = 'share_tap') taps, countIf(event = 'share_landing') visits
      FROM events WHERE event IN ('share_tap', 'share_landing') AND ${CUR(n)} AND ${PROD}
      GROUP BY k, i, d ORDER BY taps DESC, visits DESC LIMIT 100`,
    // The beach pages and island lists, from reading one to a friend coming back on it (convert.js). share_sent is
    // the phone's share menu used, or the message copied. A menu that was closed again is a share_tap without one.
    pages: `SELECT if(match(${PATH}, 'today/?$|/index'), 'list', 'beach') k,
        count(DISTINCT if(event = '$pageview', distinct_id, NULL)) readers, count(DISTINCT if(event = 'open_map_click', distinct_id, NULL)) map,
        count(DISTINCT if(event = 'share_tap', distinct_id, NULL)) senders, countIf(event = 'share_tap') taps, countIf(event = 'share_sent') sent,
        count(DISTINCT if(event = 'share_landing', distinct_id, NULL)) came
      FROM events WHERE event IN ('$pageview', 'open_map_click', 'share_tap', 'share_sent', 'share_landing') AND ${TODAY} AND ${CUR(n)} AND ${PROD}
      GROUP BY k ORDER BY k LIMIT 2`,
  }),

  trip: (n) => ({
    // People first seen away inside the window: how many looked at two or more things, how many
    // turned up on island later, how many opened a beach or place there, and the median days between.
    planners: `SELECT count(), countIf(ra >= 2), countIf(${LANDED}), countIf(${LANDED} AND oh > 0),
        quantileIf(0.5)(dateDiff('day', fa, fo), ${LANDED})
      FROM (${TRIP(n)}) WHERE ${PLANNED} AND ${HDAY('fa')} >= ${HDAY('now()')} - ${n - 1}`,
    // People who used it on island inside the window, split by whether we saw them before the trip.
    island: `SELECT if(${LANDED}, 'planned', 'new') k, count(), sum(wv), avg(wv), avg(wd), avg(wo), countIf(wd > 1), countIf(wo > 0)
      FROM (${TRIP(n)}) WHERE wn > 0 GROUP BY k ORDER BY k LIMIT 5`,
    // By the month they first looked, so older months have had time to travel.
    months: `SELECT toString(toStartOfMonth(toTimeZone(fa, 'Pacific/Honolulu'))) m, count(), countIf(ra >= 2), countIf(${LANDED}), countIf(${LANDED} AND oh > 0)
      FROM (${TRIP(n)}) WHERE ${PLANNED} GROUP BY m ORDER BY m DESC LIMIT 12`,
  }),
};

// One Hawaii calendar month, and the same stretch of the month before it. A month still running is
// compared day for day (December 1 to 24 against November 1 to 24), never against a whole month.
// Pure, so a test can run it. Returns null for anything that is not a month that has started.
export function monthWindow(m, now = new Date()) {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(m || '')) return null;
  const [y, mo] = m.split('-').map(Number);
  const iso = (d) => d.toISOString().slice(0, 10);
  const today = iso(new Date(now.getTime() - 10 * 3600 * 1000));   // Hawaii is UTC-10 all year
  const from = `${m}-01`, last = iso(new Date(Date.UTC(y, mo, 0)));
  if (from > today) return null;
  const to = last < today ? last : today;
  const pLast = iso(new Date(Date.UTC(y, mo - 1, 0)));
  const pFrom = `${pLast.slice(0, 7)}-01`;
  const sameDay = `${pLast.slice(0, 7)}-${to.slice(8)}`;
  // A full month is compared with the full month before it, whatever their lengths.
  const pTo = to === last || sameDay > pLast ? pLast : sameDay;
  return { from, to, pFrom, pTo };
}
const BETWEEN = (a, b) => `${HDAY('timestamp')} >= toDate('${a}') AND ${HDAY('timestamp')} <= toDate('${b}')`;
const monthQueries = (w) => {
  const W = `${BETWEEN(w.from, w.to)} AND ${PROD}`;
  const total = (c) => `SELECT count(DISTINCT distinct_id) people, count(DISTINCT properties.$session_id) visits,
      countIf(event = 'poi_dwell') opens FROM events WHERE ${c} AND ${PROD}`;
  const by = (expr, more = '') => `SELECT ${expr} k, count(DISTINCT distinct_id) people, count(DISTINCT properties.$session_id) visits
      FROM events WHERE ${W}${more} GROUP BY k ORDER BY people DESC LIMIT 40`;
  return {
    total: total(BETWEEN(w.from, w.to)),
    before: total(BETWEEN(w.pFrom, w.pTo)),
    beaches: `SELECT coalesce(nullIf(properties.name, ''), 'Unknown') k, count() opens, count(DISTINCT distinct_id) people
      FROM events WHERE event = 'poi_dwell' AND properties.kind = 'beach' AND ${W} GROUP BY k ORDER BY opens DESC LIMIT 15`,
    islands: by(ISLAND),
    regions: by(REGION),
    channels: `SELECT ch, count() people, sum(s) visits FROM (
        SELECT distinct_id, argMin(${CHANNEL}, timestamp) ch, count(DISTINCT properties.$session_id) s
        FROM events WHERE ${W} GROUP BY distinct_id) GROUP BY ch ORDER BY people DESC LIMIT 20`,
    hours: by(`toHour(toTimeZone(timestamp, 'Pacific/Honolulu'))`),
    days: by(`toString(${HDAY('timestamp')})`),
    wants: `SELECT coalesce(toString(properties.tab), '') tb, coalesce(toString(properties.label), '') lb,
        count() taps, count(DISTINCT distinct_id) people
      FROM events WHERE event = 'subtab_tap' AND ${W} GROUP BY tb, lb ORDER BY taps DESC LIMIT 60`,
  };
};

// One partner's guests: every visit that came in on its link (?ref=slug) or its thank you page (/thanks/slug, thanks.html).
// People who tapped a review link are counted, never whether they wrote one: Google and Tripadvisor do not tell us.
export const partnerRef = (r) => (/^(?!w-)[a-z0-9][a-z0-9-]{1,31}$/.test(r || '') ? r : null);
export const partnerQueries = (w, ref) => {
  const W = `${BETWEEN(w.from, w.to)} AND ${PROD}`, W0 = `${BETWEEN(w.pFrom, w.pTo)} AND ${PROD}`;
  const LINK = `match(${CU}, '[?&]ref=${ref}(&|#|$)')`, THANKS = `properties.$pathname IN ('/thanks/${ref}', '/thanks/${ref}/')`;
  const OURS = (c) => `properties.$session_id IN (SELECT DISTINCT properties.$session_id FROM events WHERE (${LINK} OR ${THANKS}) AND ${c})`;
  const ppl = (c) => `count(DISTINCT if(${c}, distinct_id, NULL))`;
  const links = (c) => `SELECT ${ppl(LINK)} guide, ${ppl(THANKS)} thanks,
      ${ppl(`${THANKS} AND event = 'outbound_click' AND match(coalesce(properties.host, ''), 'google|g\\\\.page|goo\\\\.gl|tripadvisor')`)} review,
      ${ppl(`${LINK} AND event = 'poi_dwell'`)} opened FROM events WHERE ${c}`;
  return {
    links: links(W),
    before: links(W0),
    beaches: `SELECT coalesce(nullIf(properties.name, ''), 'Unknown') k, count(DISTINCT distinct_id) people, count() opens
      FROM events WHERE event = 'poi_dwell' AND properties.kind = 'beach' AND ${OURS(W)} AND ${W} GROUP BY k ORDER BY people DESC LIMIT 15`,
    places: `SELECT coalesce(nullIf(properties.name, ''), 'Unknown') k, count(DISTINCT distinct_id) people, count() opens
      FROM events WHERE event = 'poi_dwell' AND properties.kind != 'beach' AND ${OURS(W)} AND ${W} GROUP BY k ORDER BY people DESC LIMIT 15`,
    days: `SELECT toString(${HDAY('timestamp')}) k, count(DISTINCT distinct_id) people
      FROM events WHERE ${OURS(W)} AND ${W} GROUP BY k ORDER BY k LIMIT 31`,
  };
};
const LINK_KEYS = ['guide', 'thanks', 'review', 'opened'];

async function hog(query) {
  const r = await fetch(`${HOST}/api/projects/${PID}/query/`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: { kind: 'HogQLQuery', query } }),
  });
  if (!r.ok) throw new Error('posthog_' + r.status);
  return (await r.json())?.results || [];
}

const num = (v) => (v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));
const named = (row, keys) => Object.fromEntries(keys.map((k, i) => [k, num((row || [])[i])]));

// Pure, so a test can run it on raw rows.
export function shape(part, rows) {
  if (part === 'core') {
    const cur = named(rows.cur[0], TOTAL_KEYS);
    const prev = named(rows.prev[0], TOTAL_KEYS);
    const [ppv, med, one] = rows.shape[0] || [];
    const [pppv, pmed, pone] = rows.prevShape[0] || [];
    Object.assign(cur, { pagesPerVisit: num(ppv), medianVisitSec: num(med) === null ? null : Math.round(med), onePagePct: num(one) });
    Object.assign(prev, { pagesPerVisit: num(pppv), medianVisitSec: num(pmed) === null ? null : Math.round(pmed), onePagePct: num(pone) });
    const [fn, pfn] = rows.fresh[0] || [];
    cur.firstTime = num(fn); prev.firstTime = num(pfn);
    cur.multiDay = num((rows.multi[0] || [])[0]);
    const ser = (r) => Object.assign({ b: r[0] }, named(r.slice(1), SERIES_KEYS));
    return { totals: cur, prev, daily: rows.daily.map(ser), weekly: rows.weekly.map(ser) };
  }
  if (part === 'partner') {
    const few = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v >= 10 ? v : null]));
    const rest = Object.fromEntries(['beaches', 'places', 'days'].map((k) => [k, rows[k].filter((x) => x[1] >= 10)]));
    return { links: few(named(rows.links[0], LINK_KEYS)), before: few(named(rows.before[0], LINK_KEYS)), ...rest };
  }
  const out = {};
  for (const k of Object.keys(rows)) out[k] = rows[k];
  return out;
}

export default async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: HEADERS });
  if (req.method !== 'GET') return json({ ok: false, reason: 'method' }, 405);
  if (!KEY) return json({ ok: false, reason: 'unconfigured' }, 200);

  const q = new URL(req.url).searchParams;
  const asked = Number(q.get('days'));
  const days = [1, 7, 30, 90].includes(asked) ? asked : 30;
  const byMonth = ['month', 'partner'].includes(q.get('part'));
  const month = byMonth ? monthWindow(q.get('month')) : null, ref = partnerRef(q.get('ref'));
  if (byMonth && !month) return json({ ok: false, reason: 'month' }, 400);
  if (q.get('part') === 'partner' && !ref) return json({ ok: false, reason: 'ref' }, 400);
  const part = month ? q.get('part') : PARTS[q.get('part')] ? q.get('part') : 'core';

  try {
    // Two months back is as far as the month part reads from its own start, so older months get a wider slice window.
    const F = filterSql(q, month ? Math.ceil((Date.now() - Date.parse(month.pFrom)) / 86400000) + 2 : days);
    const Q = part === 'partner' ? partnerQueries(month, ref) : month ? monthQueries(month) : PARTS[part](days);
    // Every query in every part is scoped by "AND ${PROD}", so the slice rides along with it.
    // The trip part follows a browser across places and visits, so a slice would cut its story in half.
    if (part === 'trip') { F.sql = ''; F.used = {}; }
    if (F.sql) for (const k of Object.keys(Q)) Q[k] = Q[k].split(`AND ${PROD}`).join(`AND ${PROD} AND ${F.sql}`);
    const keys = Object.keys(Q);
    const res = await Promise.all(keys.map((k) => hog(Q[k])));
    const rows = Object.fromEntries(keys.map((k, i) => [k, res[i]]));
    return json({ ok: true, days: month ? undefined : days, part, ...(month ? { window: month } : {}), filter: F.used, asOf: new Date().toISOString(), ...shape(part, rows) });
  } catch (e) {
    return json({ ok: false, reason: String(e.message || 'unreachable') }, 502);
  }
};
