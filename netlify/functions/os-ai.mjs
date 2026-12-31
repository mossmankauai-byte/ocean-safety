// How often AI assistants send people to the OceanSafe map, for the /sales rankings section.
//
// GET /api/os-ai?days=7|30|90
//   -> { ok, days, asOf, totals: { aiVisits, aiPeople, aiMapVisits, aiMapPeople, mapVisits, mapNoRef },
//        prev: { same keys, the equal window before }, byAssistant: [[name, visits, mapVisits, people]],
//        (mapVisits and mapNoRef count place links only: the app writes ?island= itself on load)
//        byKind: [[kind, visits]], daily: [[day, aiVisits, aiMapVisits]] }
//
// A "map open" is a visit that landed on a map link (seen within 20 seconds of arriving): the app with ?island=, ?beach=, ?channel=,
// ?hike= or another place parameter, which is what the connector (/mcp) and the beach pages hand
// to assistants. A visit counts as from an assistant when its referrer or utm_source names one,
// or the app tagged it AI / LLM. Many assistant apps send no referrer at all, so those visits land
// in mapNoRef, shown on its own and never added to the assistant count.
//
// Same filters as os-detail and os-growth: production hosts, known robots out (data/robots.mjs), our own ?team=1 browsers out, Hawaii days.
// Same key rule: POSTHOG_API_KEY is server-side only. Aggregates only.

import { NO_ROBOTS } from './data/robots.mjs';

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
  AND ${NO_ROBOTS}
  AND distinct_id NOT IN (SELECT DISTINCT distinct_id FROM events WHERE event = 'team_device')`;
const HDAY = (t) => `toDate(toTimeZone(${t}, 'Pacific/Honolulu'))`;
const CUR = (n) => `${HDAY('timestamp')} >= ${HDAY('now()')} - ${n - 1}`;
const PRI = (n) => `${HDAY('timestamp')} >= ${HDAY('now()')} - ${2 * n - 1} AND ${HDAY('timestamp')} < ${HDAY('now()')} - ${n - 1}`;

const HAY = `lower(concat(coalesce(properties.$referring_domain, ''), ' ', coalesce(properties.utm_source, '')))`;
const AI_RE = 'chatgpt|openai|perplexity|claude\\\\.ai|anthropic|copilot|gemini|bard|meta\\\\.ai|grok|you\\\\.com|poe\\\\.com|phind|mistral';
const ASSISTANT = `multiIf(
  match(${HAY}, 'chatgpt|openai'), 'ChatGPT',
  match(${HAY}, 'perplexity'), 'Perplexity',
  match(${HAY}, 'claude\\\\.ai|anthropic'), 'Claude',
  match(${HAY}, 'copilot'), 'Copilot',
  match(${HAY}, 'gemini|bard'), 'Gemini',
  match(${HAY}, 'meta\\\\.ai'), 'Meta AI',
  match(${HAY}, 'grok'), 'Grok',
  match(${HAY}, '${AI_RE}') OR properties.acquisition_source = 'AI / LLM', 'Other assistant', '')`;
const CU = `coalesce(properties.$current_url, '')`;
const KIND = `multiIf(
  match(${CU}, '[?&]beach='), 'Beach',
  match(${CU}, '[?&]channel='), 'Rip current',
  match(${CU}, '[?&]hike='), 'Trail',
  match(${CU}, '[?&](stay|food|act|market|grocery|gas|craft|poi)='), 'Other place',
  match(${CU}, '[?&]island='), 'Island map', '')`;
const NOREF = `(coalesce(properties.$referring_domain, '') IN ('', '$direct') AND coalesce(properties.utm_source, '') = '')`;

// In app taps also put ?beach= in the address, so only a map link seen within the first
// 20 seconds of the visit counts as where the visit landed.
// One row per visit: which assistant (if any), what kind of map link it landed on (if any).
const visits = (w) => `SELECT properties.$session_id sid, any(distinct_id) who,
    argMinIf(${ASSISTANT}, timestamp, ${ASSISTANT} != '') ai,
    if(dateDiff('second', min(timestamp), minIf(timestamp, ${KIND} != '')) <= 20,
      argMinIf(${KIND}, timestamp, ${KIND} != ''), '') kind,
    max(${NOREF}) noref, min(${HDAY('timestamp')}) d
  FROM events WHERE ${w} AND ${PROD} AND properties.$session_id IS NOT NULL GROUP BY sid`;

const totals = (w) => `SELECT
    countIf(ai != ''), count(DISTINCT if(ai != '', who, NULL)),
    countIf(ai != '' AND kind != ''), count(DISTINCT if(ai != '' AND kind != '', who, NULL)),
    countIf(kind NOT IN ('', 'Island map')), countIf(kind NOT IN ('', 'Island map') AND ai = '' AND noref = 1)
  FROM (${visits(w)})`;
const KEYS = ['aiVisits', 'aiPeople', 'aiMapVisits', 'aiMapPeople', 'mapVisits', 'mapNoRef'];

const QUERIES = (n) => ({
  cur: totals(CUR(n)),
  prev: totals(PRI(n)),
  byAssistant: `SELECT ai, count(), countIf(kind != ''), count(DISTINCT who) FROM (${visits(CUR(n))})
    WHERE ai != '' GROUP BY ai ORDER BY count() DESC LIMIT 12`,
  byKind: `SELECT kind, count() FROM (${visits(CUR(n))}) WHERE ai != '' AND kind != '' GROUP BY kind ORDER BY count() DESC LIMIT 10`,
  daily: `SELECT toString(d), countIf(ai != ''), countIf(ai != '' AND kind != '') FROM (${visits(CUR(n))})
    GROUP BY d ORDER BY d LIMIT 100`,
});

async function hog(query) {
  const r = await fetch(`${HOST}/api/projects/${PID}/query/`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: { kind: 'HogQLQuery', query } }),
  });
  if (!r.ok) throw new Error('posthog_' + r.status);
  return (await r.json())?.results || [];
}

const named = (row) => Object.fromEntries(KEYS.map((k, i) => [k, Number((row || [])[i]) || 0]));

export default async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: HEADERS });
  if (req.method !== 'GET') return json({ ok: false, reason: 'method' }, 405);
  if (!KEY) return json({ ok: false, reason: 'unconfigured' }, 200);
  const asked = Number(new URL(req.url).searchParams.get('days'));
  const days = [7, 30, 90].includes(asked) ? asked : 30;
  try {
    const Q = QUERIES(days);
    const keys = Object.keys(Q);
    const res = await Promise.all(keys.map((k) => hog(Q[k])));
    const r = Object.fromEntries(keys.map((k, i) => [k, res[i]]));
    return json({ ok: true, days, asOf: new Date().toISOString(), totals: named(r.cur[0]), prev: named(r.prev[0]),
      byAssistant: r.byAssistant, byKind: r.byKind, daily: r.daily });
  } catch (e) {
    return json({ ok: false, reason: String(e.message || 'unreachable') }, 502);
  }
};
