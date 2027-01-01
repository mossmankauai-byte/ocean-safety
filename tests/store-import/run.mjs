// Bring your store over: what we read from an address and from a file, what we refuse to open, and what a second run does.
// node tests/store-import/run.mjs        made up shops only, no network, under a second
import '../../assets/store-import.js';
import { answer, okUrl, publicIp, hostOf, fromShopify, fromWoo } from '../../netlify/functions/store-import.mjs';

const S = globalThis.OSStoreImport;
let bad = 0, count = 0;
const is = (name, got, want) => { count++; const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) { bad++; console.log(`FAIL ${name}\n  got  ${a}\n  want ${b}`); } };

// ---- addresses
for (const u of ['http://shop.com', 'https://localhost/x', 'https://127.0.0.1/', 'https://2130706433/', 'https://0x7f000001/', 'https://[::1]/', 'https://shop.com:8443/', 'https://a:b@shop.com/',
  'https://metadata.google.internal/', 'https://printer.local/', 'file:///etc/passwd', 'https://169.254.169.254/latest', 'https://shop', 'nonsense']) is('refuses ' + u, okUrl(u), null);
is('opens a shop', okUrl('https://your-shop.co.uk/a').hostname, 'your-shop.co.uk');
for (const ip of ['10.1.2.3', '127.0.0.1', '169.254.169.254', '172.20.0.1', '192.168.1.1', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', 'x']) is('private ' + ip, publicIp(ip), false);
for (const ip of ['23.227.38.65', '8.8.8.8', '2620:127:f00f:e::']) is('public ' + ip, publicIp(ip), true);
is('full address', hostOf('HTTP://www.YourShop.com/collections/all?x=1'), 'www.yourshop.com');
is('first part of a Shopify address', hostOf('your-shop'), 'your-shop.myshopify.com');

// ---- prices
for (const [v, w] of [['24.99', 2499], ['$1,299.00', 129900], ['24,99', 2499], ['1,299', 129900], ['19', 1900], ['', null], ['€20', null], ['20 CAD', null], ['free', null], ['-5', null], ['10.00 USD', 1000]]) is('price ' + v, S.toCents(v), w);

// ---- the two kinds of store behind an address
const shopify = { products: [
  { id: 1, title: 'Reef tee', product_type: 'Apparel', images: [{ src: 'https://cdn.shopify.com/a.jpg', variant_ids: [] }, { src: 'https://cdn.shopify.com/m.jpg', variant_ids: [12] }],
    variants: [{ id: 11, title: 'S', price: '28.00', sku: 'RT-S', available: true }, { id: 12, title: 'M', price: '28.00', sku: '', available: false }] },
  { id: 2, title: 'Sunscreen', product_type: '', images: [], variants: [{ id: 21, title: 'Default Title', price: '19.00', available: true }] },
  { id: 3, title: 'Gift Card', product_type: '', images: [], variants: [{ id: 31, title: '$10', price: '10.00', available: true }] }] };
const woo = [
  { id: 7, type: 'simple', name: 'Dry bag', sku: 'DB', is_in_stock: true, categories: [{ name: 'Gear' }], images: [{ src: 'https://w.com/d.png' }], prices: { price: '2600', currency_code: 'USD', currency_minor_unit: 2 } },
  { id: 8, type: 'variable', name: 'Hat', images: [], prices: { price: '2000', currency_minor_unit: 2, price_range: { min_amount: '2000', max_amount: '2500' } } },
  { id: 9, type: 'variable', name: 'Towel', images: [], prices: { price: '30', currency_minor_unit: 0, price_range: { min_amount: '30', max_amount: '30' } } },
  { id: 10, type: 'external', name: 'Elsewhere', images: [], prices: { price: '100' } }];
const vars = [{ id: 81, parent: 8, variation: 'Color: Red, Size: M', sku: '', is_in_stock: true, images: [], prices: { price: '2500', currency_minor_unit: 2 } }];
const sh = S.plan(fromShopify(shopify), []);
is('Shopify rows', sh.add.map((a) => [a.import_key, a.title, a.price_cents, a.stock, a.photo]), [['shopify:v11', 'Reef tee, S', 2800, null, 'https://cdn.shopify.com/a.jpg'],
  ['shopify:v12', 'Reef tee, M', 2800, 0, 'https://cdn.shopify.com/m.jpg'], ['shopify:v21', 'Sunscreen', 1900, null, null]]);
is('gift card stays out', sh.left.held, ['Gift Card, $10']);
is('Woo rows', S.plan(fromWoo(woo, 'w.com', vars), []).add.map((a) => [a.import_key, a.title, a.price_cents]), [['woo:w.com:7', 'Dry bag', 2600], ['woo:w.com:81', 'Hat, Red, M', 2500], ['woo:w.com:9', 'Towel', 3000]]);
is('Woo choices that differ in price and could not be read', S.plan(fromWoo(woo, 'w.com'), []).left.noprice, ['Hat']);

// ---- files
const csv = (t, pick) => { const r = S.fromCsv(t, pick); return r.need ? r.need : [S.plan(r.items, []).add.map((a) => [a.title, a.price_cents, a.stock, a.photo]), r.hidden]; };
is('Shopify file', csv(`Handle,Title,Body (HTML),Vendor,Type,Published,Option1 Name,Option1 Value,Variant SKU,Variant Inventory Qty,Variant Price,Image Src,Variant Image,Status
reef-tee,Reef tee,"<p>Soft, and ""light""
two lines</p>",V,Apparel,TRUE,Size,S,A,4,28.00,https://c.com/1.jpg,,active
reef-tee,,,,,,,M,B,0,30.00,https://c.com/2.jpg,https://c.com/m.jpg,
reef-tee,,,,,,,,,,,https://c.com/3.jpg,,
old,Old thing,,V,,TRUE,Title,Default Title,C,1,5.00,,,draft
mug,Mug,,V,,TRUE,Title,Default Title,D,-2,12.00,,,active`), [[['Reef tee, S', 2800, 4, 'https://c.com/1.jpg'], ['Reef tee, M', 3000, 0, 'https://c.com/m.jpg'], ['Mug', 1200, 0, null]], 1]);
is('Woo file', csv(`\uFEFFID,Type,SKU,Name,Published,In stock?,Stock,Sale price,Regular price,Categories,Images,Parent
7,simple,DB,Dry bag,1,1,5,20,26,"Gear > Bags, Sale","https://w.com/d.png, https://w.com/e.png",
8,variable,HAT,Hat,1,1,,,,Hats,,
81,variation,,Hat - Red,1,0,,,25,,,id:8
9,variable,OLD,Old,0,1,,,,,,
91,variation,,Old - Red,1,1,,,25,,,OLD`), [[['Dry bag', 2000, 5, 'https://w.com/d.png'], ['Hat - Red', 2500, 0, null]], 1]);
is('Square file', csv('Token,Item Name,Variation Name,SKU,Category,Price,Current Quantity Main\nX,Water shoes,Regular,WS,Shoes,30.00,3\nY,Mask,Large,MK,Gear,,1'), [[['Water shoes', 3000, 3, null]], 0]);
is('Etsy file', csv('TITLE,DESCRIPTION,PRICE,CURRENCY_CODE,QUANTITY,IMAGE1,SKU\nShell ring,x,45.00,USD,2,https://i.etsystatic.com/1.jpg,R'), [[['Shell ring', 4500, 2, 'https://i.etsystatic.com/1.jpg']], 0]);
is('Squarespace file', csv('Product ID [Non Editable],Title,SKU,Option Name 1,Option Value 1,Price,Sale Price,On Sale,Stock,Visible\np1,Print,S1,Size,A4,20.00,0.00,No,Unlimited,Yes\n,,S2,Size,A3,30.00,25.00,Yes,2,'), [[['Print, A4', 2000, null, null]], 0]);
is('spreadsheet with semicolons', csv('Name;Price\nLei;24,50'), [[['Lei', 2450, null, null]], 0]);
is('unknown columns ask', csv('What;How much\nLei;24,50'), ['What', 'How much']);
is('unknown columns picked', csv('What;How much\nLei;24,50', { title: 0, price: 1 }), [[['Lei', 2450, null, null]], 0]);
is('empty file', csv('Name,Price'), []);

// ---- a second run
const have = [{ id: 'a', title: 'My better name', price_cents: 2500, image_url: 'https://ours/x.jpg', import_key: 'shopify:v11' }, { id: 'b', title: 'sunscreen', price_cents: 1900, image_url: null },
  { id: 'c', title: 'Reef tee, M', price_cents: 1, square_variation_id: 'SQ' }];
const again = S.plan(fromShopify(shopify), have);
is('nothing is added twice', again.add, []);
is('name and photo stay, the price follows', again.update, [{ id: 'a', title: 'My better name', price_cents: 2800, was: 2500, import_key: 'shopify:v11', photo: null }, { id: 'b', title: 'sunscreen', price_cents: 1900, was: 1900, import_key: 'shopify:v21', photo: null }]);
is('Square stays the boss of its items', again.left.square, ['Reef tee, M']);
is('starts hidden', S.rowOf(sh.add[0], 'P').active, false);

// ---- the function: who may ask, and redirects
const token = (c) => 'Bearer ' + ['{"alg":"x"}', JSON.stringify(c), 'sig'].map((x) => Buffer.from(x).toString('base64url')).join('.');
const ID = '11111111-1111-4111-8111-111111111111', owner = token({ sub: ID }), fromChat = token({ sub: ID, client_id: 'chat' });
const ask = (mine) => async (u) => (u.includes('/auth/v1/user') ? Response.json({ id: ID }) : Response.json(mine ? [{ id: 'P' }] : []));
const site = (pages) => async (u) => { const p = pages[u.hostname + u.pathname]; if (!p) return { status: 404, headers: {}, body: Buffer.from('') };
  return { status: p.to ? 301 : 200, headers: p.to ? { location: p.to } : {}, body: Buffer.isBuffer(p) ? p : Buffer.from(JSON.stringify(p)) }; };
const call = async (body, pages = {}, auth = owner, mine = true) => { const r = await answer(new Request('https://x/api', { method: 'POST', headers: { authorization: auth }, body: JSON.stringify(body) }), { dialer: site(pages), ask: ask(mine) });
  return r.headers.get('content-type') === 'application/json' ? [r.status, await r.json()] : [r.status, r.headers.get('content-type')]; };
is('no session', (await call({ do: 'find', store: 'a.com' }, {}, ''))[0], 401);
is('no shop with us', (await call({ do: 'find', store: 'a.com' }, {}, owner, false))[0], 401);
is('a token of ChatGPT', (await call({ do: 'find', store: 'a.com' }, {}, fromChat))[0], 401);
const live = { 'shop.com/products.json': { to: 'https://www.shop.com/products.json?limit=1' }, 'www.shop.com/products.json': shopify, 'www.shop.com/meta.json': { name: 'Your Shop', currency: 'USD' },
  'evil.com/products.json': { to: 'https://169.254.169.254/latest/meta-data' }, 'evil.com/wp-json/wc/store/v1/products': { to: 'http://evil.com/x' }, 'w.com/wp-json/wc/store/v1/products': woo,
  'cdn.shopify.com/a.jpg': Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'cdn.shopify.com/b.jpg': Buffer.from('<svg onload=alert(1)></svg>') };
is('finds Shopify behind a redirect', (await call({ do: 'find', store: 'shop.com' }, live))[1], { ok: true, platform: 'shopify', host: 'www.shop.com', name: 'Your Shop', currency: 'USD' });
is('finds WooCommerce', (await call({ do: 'find', store: 'w.com' }, live))[1].platform, 'woo');
is('a redirect into a private network', (await call({ do: 'find', store: 'evil.com' }, live))[1], { ok: false, reason: 'unreachable' });
is('a page', (await call({ do: 'page', platform: 'shopify', host: 'www.shop.com', page: 1 }, live))[1].items.length, 3);
is('a photo', await call({ do: 'photo', url: 'https://cdn.shopify.com/a.jpg' }, live), [200, 'image/jpeg']);
is('a script that says it is a photo', (await call({ do: 'photo', url: 'https://cdn.shopify.com/b.jpg' }, live))[0], 422);

console.log(bad ? `${bad} of ${count} checks failed` : `All ${count} checks passed`);
process.exit(bad ? 1 : 0);
