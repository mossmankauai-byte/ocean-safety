// OceanSafe growth over time for the /sales-pipeline dashboard Traffic tab.
//
// GET /api/os-growth?by=month|week
//   -> { ok, by, asOf, first, buckets: [ { b, visitors, newVisitors, multiDay,
//        visits, pageviews, opens, pagesPerVisit, medianVisitSec,
//        channels: {..}, where: {..} } ] }
//
// os-traffic answers "how is the last 7, 30 or 90 days going". This answers
// "is it growing", so every row is one calendar bucket since the first event:
// month by month, or the last 26 weeks. Buckets are Hawaii calendar periods.
//
// Every number here is counted, not estimated. Two filters keep it honest:
// production hosts only, and the Boardman, Oregon AWS crawlers are removed
// (they were about one in seven "visitors" in the 90 days to 2026-12-01).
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
  // Monthly and weekly totals move slowly. An hour at the CDN keeps PostHog's
  // HogQL rate limit out of reach however often the tab is opened.
  'Cache-Control': 'public, max-age=3600, stale-while-revalidate=7200',
  'Netlify-CDN-Cache-Control': 'public, max-age=3600, stale-while-revalidate=7200',
};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: HEADERS });

const WHERE = `properties.$host IN ('oceansafety.app', 'ocean-safety.netlify.app')
  AND coalesce(properties.$geoip_city_name, '') != 'Boardman'
  AND distinct_id NOT IN (SELECT DISTINCT distinct_id FROM events WHERE event = 'team_device')`;
// The line above drops our own browsers: each one opened the app once with ?team=1, which sent
// team_device before it stopped counting, so its earlier visits leave every panel too.
const T = `toTimeZone(timestamp, 'Pacific/Honolulu')`;

// QR matches os-traffic: utm_source=qr, utm_medium=qr, or ?qr=<spot> from partner home.
// First touch decides a visitor's channel: the referrer and tags on the first
// event we ever saw from them. Order matters, the first match wins.
const RD = `coalesce(properties.$referring_domain, '')`;
const US = `coalesce(properties.utm_source, '')`;
const CU = `coalesce(properties.$current_url, '')`;
const CHANNEL = `multiIf(
  match(${CU}, 'from=youtube') OR match(${RD}, 'youtu'), 'youtube',
  ${US} = 'qr' OR properties.utm_medium = 'qr' OR match(${CU}, '[?&]qr='), 'qr',
  match(${US}, 'chatgpt') OR match(${RD}, 'chatgpt|perplexity|claude\\\\.ai|gemini|copilot'), 'ai',
  match(${RD}, 'google|bing|yahoo|duckduckgo|ecosia'), 'search',
  match(${RD}, 'facebook|instagram|^t\\\\.co$|reddit|linkedin|threads') OR ${US} IN ('ig', 'fb', 'linkedin'), 'social',
  'direct')`;

const REGION = `multiIf(
  properties.$geoip_subdivision_1_code = 'HI', 'hawaii',
  properties.$geoip_country_code = 'US', 'mainland',
  properties.$geoip_country_code IS NULL, 'unknown',
  'abroad')`;

const buildQueries = (by) => {
  const B = (t) => by === 'week' ? `toStartOfWeek(${t}, 1)` : `toStartOfMonth(${t})`;
  // Weeks: the last 26 only. Months: everything since the first event.
  const SINCE = by === 'week' ? `AND ${T} >= toStartOfWeek(${T.replace('timestamp', 'now()')}, 1) - INTERVAL 25 WEEK` : '';
  return {
    core: `SELECT toString(${B(T)}) b,
        count(DISTINCT distinct_id) visitors,
        count(DISTINCT properties.$session_id) visits,
        countIf(event = '$pageview') pageviews,
        countIf(event = 'poi_dwell') opens
      FROM events WHERE ${WHERE} ${SINCE} GROUP BY b ORDER BY b LIMIT 10000`,

    // Seen on two or more Hawaii calendar days inside the bucket.
    multiDay: `SELECT b, countIf(days > 1) FROM (
        SELECT distinct_id, toString(${B(T)}) b, count(DISTINCT toDate(${T})) days
        FROM events WHERE ${WHERE} ${SINCE} GROUP BY distinct_id, b)
      GROUP BY b ORDER BY b LIMIT 10000`,

    // New = first event ever falls in this bucket. Computed over all time so a
    // weekly view does not call a June visitor "new" in its first week.
    first: `SELECT b, count() n, ch FROM (
        SELECT distinct_id, toString(${B(`min(${T})`)}) b,
          argMin(${CHANNEL}, timestamp) ch
        FROM events WHERE ${WHERE} GROUP BY distinct_id)
      GROUP BY b, ch ORDER BY b LIMIT 10000`,

    // Visit length is first to last event of a session, in seconds.
    visits: `SELECT b, round(avg(pv), 1), quantile(0.5)(dur) FROM (
        SELECT properties.$session_id sid, toString(${B(`min(${T})`)}) b,
          countIf(event = '$pageview') pv,
          dateDiff('second', min(timestamp), max(timestamp)) dur
        FROM events WHERE ${WHERE} ${SINCE} AND properties.$session_id IS NOT NULL
        GROUP BY sid)
      GROUP BY b ORDER BY b LIMIT 10000`,

    // Where every visitor in the bucket is, not just the new ones.
    where: `SELECT toString(${B(T)}) b, ${REGION} rg, count(DISTINCT distinct_id)
      FROM events WHERE ${WHERE} ${SINCE} GROUP BY b, rg ORDER BY b LIMIT 10000`,
  };
};

// HogQL quietly caps results at 100 rows unless a query sets its own LIMIT,
// which cut the weekly first-visit rows off at the oldest weeks. Every query here sets one.
async function hog(query) {
  const r = await fetch(`${HOST}/api/projects/${PID}/query/`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: { kind: 'HogQLQuery', query } }),
  });
  if (!r.ok) throw new Error('posthog_' + r.status);
  return (await r.json())?.results || [];
}

// Pure, so the dashboard preview and a test can run it on raw query rows.
function shape(rows) {
  const map = new Map();
  const get = (b) => {
    if (!map.has(b)) map.set(b, {
      b, visitors: 0, newVisitors: 0, multiDay: 0, visits: 0, pageviews: 0, opens: 0,
      pagesPerVisit: null, medianVisitSec: null,
      channels: { qr: 0, search: 0, ai: 0, social: 0, youtube: 0, direct: 0 },
      where: { hawaii: 0, mainland: 0, abroad: 0, unknown: 0 },
    });
    return map.get(b);
  };
  for (const [b, v, s, pv, o] of rows.core) Object.assign(get(b), { visitors: +v, visits: +s, pageviews: +pv, opens: +o });
  for (const [b, n] of rows.multiDay) get(b).multiDay = +n;
  for (const [b, ppv, med] of rows.visits) Object.assign(get(b), { pagesPerVisit: +ppv, medianVisitSec: Math.round(+med) });
  for (const [b, rg, n] of rows.where) get(b).where[rg] = +n;
  // First-touch rows can predate the weekly window; keep only buckets in view.
  const inView = new Set(rows.core.map((r) => r[0]));
  for (const [b, n, ch] of rows.first) {
    if (!inView.has(b)) continue;
    const x = get(b);
    x.newVisitors += +n;
    x.channels[ch] = (x.channels[ch] || 0) + +n;
  }
  const buckets = [...map.values()].filter((x) => inView.has(x.b)).sort((a, c) => a.b.localeCompare(c.b));
  return { first: buckets[0]?.b || null, buckets };
}

export default async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: HEADERS });
  if (req.method !== 'GET') return json({ ok: false, reason: 'method' }, 405);
  if (!KEY) return json({ ok: false, reason: 'unconfigured' }, 200);

  const by = new URL(req.url).searchParams.get('by') === 'week' ? 'week' : 'month';
  try {
    const Q = buildQueries(by);
    const keys = Object.keys(Q);
    const res = await Promise.all(keys.map((k) => hog(Q[k])));
    const rows = Object.fromEntries(keys.map((k, i) => [k, res[i]]));
    return json({ ok: true, by, asOf: new Date().toISOString(), ...shape(rows) });
  } catch (e) {
    return json({ ok: false, reason: String(e.message || 'unreachable') }, 502);
  }
};

