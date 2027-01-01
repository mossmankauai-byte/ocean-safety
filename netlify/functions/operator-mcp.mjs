// OceanSafe for business: an operator asks ChatGPT or Claude for the numbers of their own business.
//
// https://oceansafety.app/mcp/business   (streamable HTTP, POST JSON-RPC, no session kept)
//
// This is NOT the public connector (mcp.mjs, /mcp), which knows visitors' questions only and never a partner. Here every call needs a
// sign in, and every answer is about the businesses of the person who signed in. Hotels, rentals, shops, cars and tours are all rows of
// the same table, so one connector serves every Dashboard.
//
// How private it is:
//   Sign in   Supabase is the sign in server (the same account as the Dashboard). Its address is in
//             /.well-known/oauth-protected-resource/mcp/business, and the operator says yes on portal-shop/connect.html.
//   Token     Only one that Supabase gave to a connected app gets in (it carries a client_id), and Supabase checks it on each call.
//   Numbers   The database function operator_numbers (migration 0040 in oceansafe-store) picks the businesses by the token. No name or
//             id that an assistant sends can reach another business: `business` only narrows the caller's own list.
//   Guests    PostHog, for the slugs that the line above returned. A count under 10 people is never given, as in the monthly report.
//   Read only There is no tool that changes anything, and the same migration keeps such a token off every table.
// No customer, order number, email or note is in any answer. We log the name of the tool and nothing about the business.

import { PROD, BETWEEN, hog } from './os-detail.mjs';
import { SB, SB_KEY, personOf } from './data/store_owner.mjs';

const SITE = 'https://oceansafety.app', RESOURCE = `${SITE}/mcp/business`;
const META = `${SITE}/.well-known/oauth-protected-resource/mcp/business`;
const SERVER = { name: 'oceansafe-business', title: 'OceanSafe for business', version: '1.0.0', websiteUrl: `${SITE}/portal-shop/ask.html` };
const PROTOCOL = '2025-06-18', MIN = 10;

const INSTRUCTIONS = 'Numbers of the signed in person\'s own business on OceanSafe, the Hawaiʻi ocean safety guide: sales in their OceanSafe shop, '
  + 'stock, and how many guests opened their guide. Read only. Each answer names its days, in Hawaiʻi time. Sales are the ones made through OceanSafe, '
  + 'not the whole business. "Fewer than 10" stands for a count too small to give. Do not turn it into a number, and do not guess one that is missing.';

const WHEN = { days: { type: 'integer', minimum: 1, maximum: 90, description: 'How many days back from today, today included. 30 when left out.' } };
const WHICH = { business: { type: 'string', maxLength: 100, description: 'Name of one of the person\'s businesses, for somebody who has more than one. All of them when left out.' } };
const tool = (name, title, description, props) => ({
  name, title, description, inputSchema: { type: 'object', properties: props, additionalProperties: false },
  annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  securitySchemes: [{ type: 'oauth2', scopes: ['email'] }],
});
const TOOLS = [
  tool('my_business', 'How is my business doing', 'The signed in person\'s business at a glance: sales and orders against the days before, orders waiting to go out, items that run low, promotions that are on, and how many guests opened the guide.', { ...WHICH, ...WHEN }),
  tool('my_sales', 'My sales', 'Sales made through the signed in person\'s OceanSafe shop: orders and dollars for the days asked and for the days before, by day, refunds, and the ten items that sold most.', { ...WHICH, ...WHEN }),
  tool('my_stock', 'My stock', 'Items in the signed in person\'s OceanSafe shop that are sold out or at their reorder number, and how many items are shown, hidden and counted.', { ...WHICH }),
  tool('my_guests', 'My guests', 'How many people opened the guide through the signed in person\'s own OceanSafe link or code, against the days before, and the beaches and places they opened most. Totals only.', { ...WHICH, ...WHEN }),
];

// ---- numbers ----
async function numbers(auth, days, get) {
  const r = await get(`${SB}/rest/v1/rpc/operator_numbers`, { method: 'POST', headers: { apikey: SB_KEY, Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_days: days }) });
  if (!r.ok) throw new Error('numbers_' + r.status);
  const rows = await r.json();
  return Array.isArray(rows) ? rows : [];
}

export function guestQueries(ref, w) {
  if (!/^(?!w-)[a-z0-9][a-z0-9-]{0,63}$/.test(ref)) return null;             // it goes into a query, and w- is the free widget
  const link = `match(coalesce(properties.$current_url, ''), '[?&]ref=${ref}(&|#|$)')`, at = (a, b) => `${BETWEEN(a, b)} AND ${PROD}`;
  // The address in the bar can change while somebody uses the guide, so a visit is theirs from its first page to its last.
  const ours = (c) => `properties.$session_id IN (SELECT DISTINCT properties.$session_id FROM events WHERE ${link} AND ${c})`;
  const people = (c) => `SELECT count(DISTINCT distinct_id) people FROM events WHERE ${link} AND ${c}`;
  const opened = (is, c) => `SELECT coalesce(nullIf(properties.name, ''), 'Unknown') k, count(DISTINCT distinct_id) people FROM events
    WHERE event = 'poi_dwell' AND properties.kind ${is} 'beach' AND ${ours(c)} AND ${c} GROUP BY k HAVING people >= ${MIN} ORDER BY people DESC LIMIT 10`;
  const now = at(w.from, w.to);
  return [people(now), people(at(w.before_from, w.before_to)), opened('=', now), opened('!=', now)];
}
const KEEP = new Map();                                                       // one answer for five minutes: an assistant often asks twice
async function guests(b, ask, clock) {
  const key = [b.slug, b.from, b.to].join(), hit = KEEP.get(key);
  if (hit && clock() - hit.at < 300000) return hit.v;
  const Q = DAY(b.from) && DAY(b.to) && DAY(b.before_from) && DAY(b.before_to) && guestQueries(b.slug, b);
  if (!Q) return { unavailable: 'This business has no guest link of its own.' };
  try {
    const [now, before, beaches, places] = await Promise.all(Q.map((q) => ask(q)));
    const few = (r) => { const n = Number(r?.[0]?.[0]) || 0; return n >= MIN ? n : n ? 'fewer than 10' : 0; };
    const list = (r) => r.filter((x) => Number(x[1]) >= MIN).map((x) => ({ name: x[0], people: Number(x[1]) }));
    const v = { people_opened_the_guide: few(now), same_number_of_days_before: few(before), beaches_opened_most: list(beaches), other_places_opened_most: list(places), note: 'Places that fewer than 10 people opened are left out.' };
    if (KEEP.size > 500) KEEP.clear();
    KEEP.set(key, { at: clock(), v });
    return v;
  } catch { return { unavailable: 'The guest count could not be read just now. That does not mean zero.' }; }
}
const DAY = (d) => /^20\d\d-\d\d-\d\d$/.test(d || '');

const usd = (c) => Math.round(Number(c) || 0) / 100;
const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036fʻ'’]/g, '').toLowerCase().trim();
const KIND = { hotel: 'hotel', pm: 'vacation rentals', timeshare: 'timeshare', rental: 'rental shop', retail: 'shop', town_ad: 'town listing', online_shop: 'online shop', cars: 'car rental', tours: 'tour company' };
const head = (b) => ({ business: b.name, kind: KIND[b.kind] || undefined, guide_is_live: b.live, days: { from: b.from, to: b.to, compared_with: { from: b.before_from, to: b.before_to } } });
const sales = (b) => ({ orders: b.sales.orders, dollars: usd(b.sales.cents), orders_before: b.sales.orders_before, dollars_before: usd(b.sales.cents_before), refunded_orders: b.sales.refunded });
const open = (b) => ({ for_pickup: b.sales.waiting_pickup, to_ship: b.sales.waiting_ship, rentals_past_their_return_time: b.sales.rentals_late });
const dash = { open_your_dashboard: `${SITE}/portal-shop/` };

async function call(name, args, rows, d) {
  let mine = rows;
  if (!mine.length) return { error: 'This sign in has no business on OceanSafe yet. Sign in with the email that your Dashboard uses.', ...dash };
  if (args.business) {
    const q = fold(args.business);
    mine = rows.filter((b) => fold(b.name) === q || b.slug === q);
    if (!mine.length) mine = rows.filter((b) => fold(b.name).includes(q));
    if (!mine.length) return { error: 'None of your businesses has that name.', your_businesses: rows.map((b) => b.name) };
  }
  const list = await Promise.all(mine.slice(0, 10).map(async (b) => {
    if (name === 'my_sales') return { ...head(b), sales: sales(b), by_day: b.days.map((x) => ({ day: x.day, orders: x.orders, dollars: usd(x.cents) })), sold_most: b.top.map((t) => ({ item: t.title, sold: t.sold, dollars: usd(t.cents) })), waiting: open(b) };
    if (name === 'my_stock') return { business: b.name, items: b.items, sold_out_or_low: b.restock.map((x) => ({ item: x.title, left: x.left, reorder_at: x.reorder_at ?? undefined, shown_to_guests: x.shown })), note: 'Items without a count are always available and are not in the list.' };
    if (name === 'my_guests') return { ...head(b), guests: await guests(b, d.ask, d.clock) };
    return { ...head(b), sales: sales(b), waiting: open(b), sold_out: b.items.sold_out, running_low: b.items.low, promotions_on: b.promotions, guests: await guests(b, d.ask, d.clock) };
  }));
  return { businesses: list, ...(mine.length > 10 && { not_shown: mine.slice(10).map((b) => b.name) }), source: 'Your OceanSafe Dashboard records. Sales are the ones made through OceanSafe.', ...dash };
}

// ---- protocol ----
const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, mcp-protocol-version, mcp-session-id, authorization', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-expose-headers': 'www-authenticate' };
const reply = (body, status = 200, more = {}) => new Response(body == null ? null : JSON.stringify(body), { status, headers: { ...HEADERS, ...more } });
const ok = (id, result) => ({ jsonrpc: '2.0', id, result }), fail = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

async function handle(msg, auth, d) {
  const { id, method, params = {} } = msg || {};
  if (id === undefined) return null;                                          // a notification, nothing to answer
  if (method === 'initialize') return ok(id, { protocolVersion: params.protocolVersion || PROTOCOL, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER, instructions: INSTRUCTIONS });
  if (method === 'ping') return ok(id, {});
  if (method === 'tools/list') return ok(id, { tools: TOOLS });
  if (method !== 'tools/call') return fail(id, -32601, `Method not found: ${method}`);
  if (!TOOLS.some((t) => t.name === params.name)) return fail(id, -32602, `Unknown tool: ${params.name}`);
  const a = params.arguments || {}, days = Number.isInteger(a.days) ? Math.min(90, Math.max(1, a.days)) : 30;
  let data;
  try { data = await call(params.name, { business: typeof a.business === 'string' ? a.business.slice(0, 100) : '' }, await numbers(auth, days, d.get), d); } catch { data = { error: 'The numbers could not be read just now. Try again in a minute, or open your Dashboard.', ...dash }; }
  console.log(JSON.stringify({ operator_mcp: params.name, error: !!data.error }));
  return ok(id, { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data, isError: !!data.error });
}

export async function answer(req, { get = fetch, ask = hog, clock = Date.now } = {}) {
  if (req.method === 'OPTIONS') return reply(null, 204);
  const auth = req.headers.get('authorization') || '';
  let who = null;
  try { who = await personOf(auth, { app: true, get }); } catch { return reply(fail(null, -32603, 'Sign in could not be checked just now.'), 503); }
  // The answer that makes ChatGPT and Claude open the sign in page.
  if (!who) return reply(fail(null, -32001, 'Sign in to your OceanSafe account.'), 401, { 'www-authenticate': `Bearer resource_metadata="${META}", scope="email"${auth ? ', error="invalid_token"' : ''}` });
  if (req.method !== 'POST') return reply(fail(null, -32600, 'Use POST'), 405, { allow: 'POST' });
  let body;
  try { body = await req.json(); } catch { return reply(fail(null, -32700, 'Parse error'), 400); }
  const list = Array.isArray(body) ? body : [body];
  if (list.length > 10) return reply(fail(null, -32600, 'Too many calls at once'), 400);
  const out = (await Promise.all(list.map((m) => handle(m, auth, { get, ask, clock })))).filter(Boolean);
  return out.length ? reply(Array.isArray(body) ? out : out[0]) : reply(null, 202);
}
export default (req) => answer(req);
export { RESOURCE };
