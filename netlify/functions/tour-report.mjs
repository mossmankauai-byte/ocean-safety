// One tour company's guests in one calendar month, for the Monthly report on its Store dashboard (assets/store-tours.js).
//
// GET /api/tour-report?ref=<slug>&month=YYYY-MM   with the company's own Store session: Authorization: Bearer <token>
//   -> { ok, window, links, prev, beaches, places }
//   links and prev: thanks (saw the thank you page), review (tapped a review link), before (opened the link for bookings),
//   guide (opened the guide), opened (opened a place on the map).
//
// Only the owner of the slug gets an answer, and nothing is kept in a shared cache. Totals only: a count under 10 people
// is null and a row under 10 is left out. People are counted on phones only. A review tap is a link opened, never a review: Google and Tripadvisor do not tell us.

import { PROD, BETWEEN, monthWindow, hog } from './os-detail.mjs';

const SB = 'https://arndnljtmjfsnzcpcuen.supabase.co', SB_KEY = 'sb_publishable_riEPrtz2STeoz0vq4HKIdA_3Tu8a3Um';   // the public key, as in p.html
const MIN = 10;
const KEYS = ['thanks', 'review', 'before', 'guide', 'opened'];
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });

export const refOf = (r) => (/^(?!w-)[a-z0-9][a-z0-9-]{1,63}$/.test(r || '') ? r : null);

export function queries(w, ref) {
  const URL_ = `coalesce(properties.$current_url, '')`;
  const LINK = `match(${URL_}, '[?&]ref=${ref}(&|#|$)')`, THANKS = `properties.$pathname IN ('/thanks/${ref}', '/thanks/${ref}/')`;
  // Phones only: the robots we do not know yet come as desktop browsers, and this number goes to a company outside.
  const at = (a, b) => `${BETWEEN(a, b)} AND ${PROD} AND properties.$device_type = 'Mobile'`;
  // The address in the bar can change while somebody uses the guide, so a visit is theirs from its first page to its last.
  const ours = (c) => `properties.$session_id IN (SELECT DISTINCT properties.$session_id FROM events WHERE (${LINK} OR ${THANKS}) AND ${c})`;
  const people = (c) => `count(DISTINCT if(${c}, distinct_id, NULL))`;
  const links = (c) => `SELECT ${people(THANKS)} thanks, ${people(`${THANKS} AND event = 'review_tap'`)} review,
      ${people(`${LINK} AND match(${URL_}, '[?&]u=before-tour(&|#|$)')`)} before, ${people(LINK)} guide,
      ${people(`event = 'poi_dwell'`)} opened FROM events WHERE ${ours(c)} AND ${c}`;
  const rows = (kind, c) => `SELECT coalesce(nullIf(properties.name, ''), 'Unknown') k, count(DISTINCT distinct_id) people
      FROM events WHERE event = 'poi_dwell' AND properties.kind ${kind} 'beach' AND ${ours(c)} AND ${c}
      GROUP BY k HAVING people >= ${MIN} ORDER BY people DESC LIMIT 15`;
  const now = at(w.from, w.to);
  return { links: links(now), prev: links(at(w.pFrom, w.pTo)), beaches: rows('=', now), places: rows('!=', now) };
}

export function shape(r) {
  const few = (row) => Object.fromEntries(KEYS.map((k, i) => { const n = Number((row || [])[i]) || 0; return [k, n >= MIN ? n : null]; }));
  const list = (x) => x.map((y) => [y[0], Number(y[1])]).filter((y) => y[1] >= MIN);
  return { links: few(r.links[0]), prev: few(r.prev[0]), beaches: list(r.beaches), places: list(r.places) };
}

// Whose session is it, and is the slug theirs? The owner filter matters: a live partner's row can be read by anybody.
export async function owns(auth, ref, get = fetch) {
  if (!/^Bearer [\w.-]{20,4096}$/.test(auth || '')) return false;
  const headers = { apikey: SB_KEY, Authorization: auth };
  const me = await get(`${SB}/auth/v1/user`, { headers });
  const id = me.ok ? (await me.json())?.id : null;
  if (!/^[0-9a-f-]{36}$/.test(id || '')) return false;
  const r = await get(`${SB}/rest/v1/partners?select=slug&slug=eq.${ref}&owner=eq.${id}`, { headers });
  const rows = r.ok ? await r.json() : [];
  return Array.isArray(rows) && rows.length > 0;
}

export default async (req) => {
  if (req.method !== 'GET') return json({ ok: false, reason: 'method' }, 405);
  const q = new URL(req.url).searchParams, ref = refOf(q.get('ref')), w = monthWindow(q.get('month'));
  if (!ref || !w) return json({ ok: false, reason: ref ? 'month' : 'ref' }, 400);
  try {
    if (!(await owns(req.headers.get('authorization'), ref))) return json({ ok: false, reason: 'not yours' }, 403);
    const Q = queries(w, ref), k = Object.keys(Q), res = await Promise.all(k.map((x) => hog(Q[x])));
    return json({ ok: true, window: w, ...shape(Object.fromEntries(k.map((x, i) => [x, res[i]]))) });
  } catch (e) {
    return json({ ok: false, reason: 'unreachable' }, 502);
  }
};
