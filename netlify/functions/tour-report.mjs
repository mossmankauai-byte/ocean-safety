// One tour company's guests over the last days or in one calendar month, for Home, Guest activity and QR codes on its
// Store dashboard (assets/store-home.js).
//
// GET /api/tour-report?ref=<slug>&days=7|30|90   or &month=YYYY-MM
//     with the company's own Store session: Authorization: Bearer <token>
//   -> { ok, window, links, prev, beaches, places, hours, codes, series }
//   links and prev: thanks (saw the thank you page), review (tapped a review link), before (opened the link for bookings),
//   guide (opened the guide), opened (opened a place on the map).
//
//   hours: [hour in Hawaii, people]. codes: [the u= tag of a link, people who opened it, those who went on to open a place].
//   series: the line under a number, in equal steps of days, and only when every step has 10 people. The last three are
//   extras: when one cannot be counted it is null and the rest still stands.
//
// Only the owner of the slug gets an answer, and nothing is kept in a shared cache. Totals only: a count under 10 people
// is null and a row under 10 is left out. People are counted on phones only. A review tap is a link opened, never a review: Google and Tripadvisor do not tell us.

import { PROD, BETWEEN, monthWindow, hog } from './os-detail.mjs';

const SB = 'https://arndnljtmjfsnzcpcuen.supabase.co', SB_KEY = 'sb_publishable_riEPrtz2STeoz0vq4HKIdA_3Tu8a3Um';   // the public key, as in p.html
const MIN = 10;
const KEYS = ['thanks', 'review', 'before', 'guide', 'opened'];
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });

export const refOf = (r) => (/^(?!w-)[a-z0-9][a-z0-9-]{1,63}$/.test(r || '') ? r : null);

// The last n days in Hawaii, today included, and the n days before them. step: how many days one point of the line stands for.
const STEP = { 7: 1, 30: 3, 90: 9 };
export function daysWindow(n, now = new Date()) {
  const step = STEP[n]; if (!step) return null;
  const day = (back) => new Date(now.getTime() - 10 * 3600e3 - back * 864e5).toISOString().slice(0, 10);
  return { from: day(n - 1), to: day(0), pFrom: day(2 * n - 1), pTo: day(n), step };
}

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
  const HST = `toTimeZone(timestamp, 'Pacific/Honolulu')`;
  const Q = { links: links(now), prev: links(at(w.pFrom, w.pTo)), beaches: rows('=', now), places: rows('!=', now),
    hours: `SELECT toHour(${HST}) k, count(DISTINCT distinct_id) people FROM events WHERE ${ours(now)} AND ${now} GROUP BY k HAVING people >= ${MIN} ORDER BY k LIMIT 24`,
    codes: `SELECT u, count(DISTINCT d) people, count(DISTINCT if(o > 0, d, NULL)) opened FROM (
        SELECT properties.$session_id s, any(distinct_id) d, max(if(${LINK}, extract(${URL_}, '[?&]u=([a-z0-9-]+)'), '')) u, countIf(event = 'poi_dwell') o
        FROM events WHERE ${ours(now)} AND ${now} GROUP BY s)
      WHERE u != '' GROUP BY u HAVING people >= ${MIN} ORDER BY people DESC LIMIT 30` };
  if (w.step) Q.series = `SELECT intDiv(dateDiff('day', toDate('${w.from}'), toDate(${HST})), ${w.step}) b, ${people(THANKS)} thanks,
      ${people(`${THANKS} AND event = 'review_tap'`)} review, ${people(`${LINK} AND match(${URL_}, '[?&]u=before-tour(&|#|$)')`)} before,
      ${people(LINK)} guide, ${people(`event = 'poi_dwell'`)} opened FROM events WHERE ${ours(now)} AND ${now} GROUP BY b ORDER BY b LIMIT 31`;
  return Q;
}
const EXTRA = ['hours', 'codes', 'series'];

export function shape(r, steps = 0) {
  const few = (row) => Object.fromEntries(KEYS.map((k, i) => { const n = Number((row || [])[i]) || 0; return [k, n >= MIN ? n : null]; }));
  const list = (x) => x.map((y) => [y[0], Number(y[1])]).filter((y) => y[1] >= MIN);
  // A line is drawn only when no step of it is under 10: a gap in it would give a small number away.
  const line = (i) => { const v = Array.from({ length: steps }, (_, b) => Number((r.series.find((x) => Number(x[0]) === b) || [])[i + 1]) || 0); return steps > 1 && v.every((n) => n >= MIN) ? v : null; };
  return { links: few(r.links[0]), prev: few(r.prev[0]), beaches: list(r.beaches), places: list(r.places),
    hours: r.hours ? list(r.hours).map((x) => [Number(x[0]), x[1]]) : null,
    codes: r.codes ? r.codes.filter((x) => Number(x[1]) >= MIN).map((x) => [x[0], Number(x[1]), Number(x[2]) >= MIN ? Number(x[2]) : null]) : null,
    series: r.series ? Object.fromEntries(KEYS.map((k, i) => [k, line(i)])) : null };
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
  const q = new URL(req.url).searchParams, ref = refOf(q.get('ref')), w = q.has('days') ? daysWindow(q.get('days')) : monthWindow(q.get('month'));
  if (!ref || !w) return json({ ok: false, reason: ref ? 'period' : 'ref' }, 400);
  try {
    if (!(await owns(req.headers.get('authorization'), ref))) return json({ ok: false, reason: 'not yours' }, 403);
    const Q = queries(w, ref), k = Object.keys(Q), res = await Promise.all(k.map((x) => (EXTRA.includes(x) ? hog(Q[x]).catch(() => null) : hog(Q[x]))));
    // 7 and 30 and 90 days all divide by their step, so the last step is as long as the others.
    const steps = w.step ? { 1: 7, 3: 10, 9: 10 }[w.step] : 0;
    return json({ ok: true, window: w, ...shape(Object.fromEntries(k.map((x, i) => [x, res[i]])), steps) });
  } catch (e) {
    return json({ ok: false, reason: 'unreachable' }, 502);
  }
};
