// The business connector with two made up operators: who gets in, whose numbers come out, and that nothing small or private does.
// node tests/operator-mcp/run.mjs        no network. The database side is tests/connector.sh in oceansafe-store.
import { readFileSync } from 'node:fs';
import { answer, guestQueries, RESOURCE } from '../../netlify/functions/operator-mcp.mjs';

let bad = 0, count = 0;
const is = (name, got, want = true) => { count++; const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) { bad++; console.log(`FAIL ${name}\n  got  ${a}\n  want ${b}`); } };
console.log = ((f) => (s) => (String(s).startsWith('{"operator_mcp"') ? logs.push(s) : f(s)))(console.log.bind(console)); const logs = [];

const ID = { one: '11111111-1111-4111-8111-111111111111', two: '22222222-2222-4222-8222-222222222222', none: '33333333-3333-4333-8333-333333333333' };
const token = (who, app = true) => 'Bearer ' + ['{"alg":"ES256"}', JSON.stringify({ sub: ID[who], ...(app && { client_id: 'chat' }) }), 'sig'].map((x) => Buffer.from(x).toString('base64url')).join('.');
const biz = (slug, name, kind, cents) => ({ slug, name, kind, live: true, from: '2026-12-03', to: '2027-01-01', before_from: '2026-11-03', before_to: '2026-12-02',
  sales: { orders: 3, cents, orders_before: 1, cents_before: 2000, refunded: 0, waiting_pickup: 1, waiting_ship: 0, rentals_late: 0 }, days: [{ day: '2026-12-30', orders: 3, cents }],
  top: [{ title: 'Reef tee', sold: 2, cents: 5600 }], items: { shown: 4, hidden: 1, sold_out: 1, low: 1, counted: 3 }, restock: [{ title: 'Reef tee', left: 0, reorder_at: 2, shown: true }], promotions: [] });
const DB = { one: [biz('your-shop', 'Your Shop', 'retail', 8450), biz('your-kiosk', 'Your Kiosk', 'rental', 100)], two: [biz('your-resort', 'Your Resort', 'hotel', 0)], none: [] };
const whoIs = (auth) => { const c = JSON.parse(Buffer.from(auth.split('.')[1], 'base64url')); return Object.keys(ID).find((k) => ID[k] === c.sub); };
let down = false;
const get = async (u, o) => (down ? new Response('', { status: 503 }) : u.endsWith('/auth/v1/user') ? (o.headers.Authorization.endsWith('bad') ? new Response('{}', { status: 403 }) : Response.json({ id: ID[whoIs(o.headers.Authorization)] }))
  : u.endsWith('/rpc/operator_numbers') ? Response.json(DB[whoIs(o.headers.Authorization)]) : new Response('', { status: 404 }));
let asked = [], people = 42, broken = false;
const ask = async (q) => { asked.push(q); if (broken) throw new Error('x'); return /poi_dwell/.test(q) ? (/!= 'beach'/.test(q) ? [['Small place', 4]] : [['Hanalei Bay', 21], ['Quiet cove', 9]]) : [[people]]; };
const send = (body, auth = token('one'), method = 'POST', clock) => answer(new Request(RESOURCE, { method, headers: auth ? { authorization: auth } : {}, ...(method === 'POST' && { body: JSON.stringify(body) }) }), { get, ask, clock });
const rpc = async (method, params, auth, clock) => (await send({ jsonrpc: '2.0', id: 1, method, params }, auth, 'POST', clock)).json();
const use = async (name, args = {}, auth, clock) => (await rpc('tools/call', { name, arguments: args }, auth, clock)).result;

// ---- the door
for (const [name, auth, method] of [['nobody', '', 'POST'], ['nobody, GET', '', 'GET'], ['a Dashboard session', token('one', false), 'POST'], ['a token that Supabase turns down', token('one') + 'bad', 'POST'], ['nonsense', 'Bearer x', 'POST']]) {
  const r = await send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'my_sales' } }, auth, method);
  is(`${name} is asked to sign in`, [r.status, /resource_metadata="https:\/\/oceansafety\.app\/\.well-known\/oauth-protected-resource\/mcp\/business"/.test(r.headers.get('www-authenticate'))], [401, true]);
}
const meta = JSON.parse(readFileSync(new URL('../../.well-known/oauth-protected-resource/mcp/business', import.meta.url)));
is('the sign in file names this address', meta.resource, RESOURCE);
is('the address is routed', /^\/mcp\/business\s+\/\.netlify\/functions\/operator-mcp\s+200$/m.test(readFileSync(new URL('../../_redirects', import.meta.url), 'utf8')));
down = true; is('sign in server down is not a sign out', (await send({}, token('one'))).status, 503); down = false;

// ---- the protocol
is('initialize', (await rpc('initialize', { protocolVersion: '2025-06-18' })).result.serverInfo.name, 'oceansafe-business');
const tools = (await rpc('tools/list')).result.tools;
is('every tool reads only', tools.map((t) => t.annotations.readOnlyHint), [true, true, true, true]);
is('a notification', (await send({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
is('unknown tool', (await rpc('tools/call', { name: 'refund' })).error.code, -32602);

// ---- whose numbers
const one = JSON.stringify(await use('my_business')), two = JSON.stringify(await use('my_business', {}, token('two')));
is('operator one sees both of their own', /Your Shop/.test(one) && /Your Kiosk/.test(one) && !/Your Resort/.test(one));
is('operator two sees theirs', /Your Resort/.test(two) && !/Your Shop|Your Kiosk/.test(two));
const reach = await use('my_sales', { business: 'Your Shop' }, token('two'));
is('asking for somebody else by name', [reach.isError, JSON.stringify(reach).includes('Your Shop')], [true, false]);
is('no business', (await use('my_business', {}, token('none'))).isError);
is('one of two', (await use('my_sales', { business: 'kiosk' })).structuredContent.businesses.map((b) => b.business), ['Your Kiosk']);
is('dollars', (await use('my_sales', { business: 'your shop' })).structuredContent.businesses[0].sales.dollars, 84.5);
is('stock', (await use('my_stock', { business: 'your shop' })).structuredContent.businesses[0].sold_out_or_low[0].left, 0);

// ---- guests
let t = 3e12; const later = () => (t += 1e6);
is('asked for their own link only', asked.every((q) => /ref=your-(shop|kiosk|resort)\(/.test(q)));
const g = async () => (await use('my_guests', { business: 'your shop' }, token('one'), later)).structuredContent.businesses[0].guests;
let v = await g(); is('people and beaches', [v.people_opened_the_guide, v.beaches_opened_most, v.other_places_opened_most], [42, [{ name: 'Hanalei Bay', people: 21 }], []]);
people = 9; v = await g(); is('nine people', v.people_opened_the_guide, 'fewer than 10');
people = 0; v = await g(); is('nobody', v.people_opened_the_guide, 0);
broken = true; v = await g(); is('a failed count is not zero', /does not mean zero/.test(v.unavailable)); broken = false;
is('a slug cannot carry a query', [guestQueries("x') OR 1=1 --", DB.one[0]), guestQueries('w-widget', DB.one[0])], [null, null]);
is('the log names no business', logs.length > 5 && !/your/i.test(logs.join()));

console.log(bad ? `${bad} of ${count} checks failed` : `All ${count} checks passed`);
process.exit(bad ? 1 : 0);
