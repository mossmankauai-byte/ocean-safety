// "Bring your store over" on the Products page of the partner Store: reads the public product list of the shop's old store.
//
// POST /api/store-import with the owner's own Store session (Authorization: Bearer <token>)
//   { do: 'find',  store: 'yourshop.com' }            -> { ok, platform: 'shopify'|'woo', host, name, currency }
//   { do: 'page',  platform, host, page: 1 }          -> { ok, items: [...], more }
//   { do: 'photo', url }                              -> the picture itself, so that the page can keep a copy in the shop's own folder
//
// Nothing is written here. The page shows what was found, and saves the products itself under the owner's own rights.
// Shopify lists a store's products at /products.json and WooCommerce at /wp-json/wc/store/v1/products, both without a key.
//
// This function opens addresses that somebody typed, so it is strict: https and port 443 only, a real host name, never an address inside
// a private network (checked on the address that is really dialed, not on a lookup before it), few redirects, a size and a time limit.

import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import { personOf, hasPartner } from './data/store_owner.mjs';

const MB = 1024 * 1024, PER = 100;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });

const blocked = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) blocked.addSubnet(a, n, 'ipv4');
const open6 = new net.BlockList();
open6.addSubnet('2000::', 3, 'ipv6');                                    // the public part of IPv6. Everything else stays shut,
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) blocked.addSubnet(a, n, 'ipv6');   // and these tunnels too
export const publicIp = (ip) => (net.isIPv4(ip) ? !blocked.check(ip, 'ipv4') : net.isIPv6(ip) ? open6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6') : false);

// An address we may open, or null.
export function okUrl(s) {
  let u;
  try { u = new URL(s); } catch { return null; }
  const h = u.hostname;
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return null;
  if (!/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(h)) return null;   // a name with a dot, never a number
  if (/\.(local|localhost|internal|lan|home|corp|test|invalid|example|onion|arpa)$/.test(h)) return null;
  return u;
}

function lookup(host, opt, cb) {
  dns.lookup(host, { all: true, verbatim: true }, (err, list) => {
    if (err) return cb(err);
    if (!list.length || list.some((x) => !publicIp(x.address))) return cb(new Error('private'));
    return opt.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
  });
}

function dial(u, max, ms) {
  return new Promise((resolve, reject) => {
    const req = https.request(u, { lookup, headers: { 'User-Agent': 'StoreImport/1.0', Accept: '*/*', 'Accept-Encoding': 'identity' } }, (res) => {
      const chunks = []; let n = 0;
      res.on('data', (c) => { n += c.length; if (n > max) { req.destroy(new Error('too_big')); } else chunks.push(c); });
      res.on('end', () => { clearTimeout(t); resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }); });
      res.on('error', reject);
    });
    const t = setTimeout(() => req.destroy(new Error('slow')), ms);
    req.on('error', (e) => { clearTimeout(t); reject(e); });
    req.end();
  });
}

// Every hop of a redirect is checked again.
async function get(url, { max = 12 * MB, ms = 8000, dialer = dial } = {}) {
  let u = okUrl(url);
  for (let hop = 0; u && hop < 4; hop++) {
    const r = await dialer(u, max, ms);
    if (![301, 302, 303, 307, 308].includes(r.status)) return { ...r, url: u };
    let next = null;
    try { next = new URL(r.headers.location || '', u).href; } catch { /* stays null */ }
    u = next && okUrl(next);
  }
  throw new Error('address');
}
async function getJson(url, o) {
  const r = await get(url, o);
  if (r.status !== 200) return { status: r.status, url: r.url, data: null };
  try { return { status: 200, url: r.url, data: JSON.parse(r.body.toString('utf8')) }; } catch { return { status: 200, url: r.url, data: null }; }
}

const text = (v, n = 300) => String(v ?? '').slice(0, n);
const cents = (v) => { const n = Number(v); return v === null || v === '' || v === undefined || !Number.isFinite(n) ? null : Math.round(n * 100); };
const minor = (p) => { const n = Number(p?.price), d = Number(p?.currency_minor_unit ?? 2); return p?.price === '' || !p || !Number.isFinite(n) ? null : Math.round(n * 10 ** (2 - d)); };

// Both stores come out in one shape: { key, title, type, photo, choices: [{ key, name, sku, cents, photo, sold_out }] }
export function fromShopify(data) {
  return (data?.products || []).map((p) => {
    const pics = p.images || [], of = (v) => v.featured_image?.src || pics.find((i) => (i.variant_ids || []).includes(v.id))?.src;
    return {
      key: `shopify:${p.id}`, title: text(p.title), type: text(p.product_type, 80), photo: text(pics[0]?.src, 1000) || null,
      choices: (p.variants || []).map((v) => ({ key: `shopify:v${v.id}`, name: v.title === 'Default Title' ? '' : text(v.title, 120), sku: text(v.sku, 80) || null,
        cents: cents(v.price), photo: text(of(v), 1000) || null, sold_out: v.available === false })),
    };
  });
}
export function fromWoo(list, host, variations = []) {
  return (Array.isArray(list) ? list : []).filter((p) => !['external', 'grouped'].includes(p.type)).map((p) => {
    const mine = variations.filter((v) => v.parent === p.id), range = p.prices?.price_range, flat = !range || range.min_amount === range.max_amount;
    const one = (v, name) => ({ key: `woo:${host}:${v.id}`, name, sku: text(v.sku, 80) || null, cents: minor(v.prices), photo: text(v.images?.[0]?.src, 1000) || null, sold_out: v.is_in_stock === false });
    return {
      key: `woo:${host}:${p.id}`, title: text(p.name), type: text(p.categories?.[0]?.name, 80), photo: text(p.images?.[0]?.src, 1000) || null,
      currency: text(p.prices?.currency_code, 3) || null,
      // "Color: Red, Size: M" reads "Red, M". Choices we could not read come in as one item, and without a price when they differ in it.
      choices: mine.length ? mine.map((v) => one(v, text(v.variation, 120).replace(/(^|,\s*)[^:,]{1,40}:\s*/g, '$1'))) : [{ ...one(p, ''), cents: flat ? minor(p.prices) : null }],
    };
  });
}

// "https://www.yourshop.com/collections/all" and "yourshop" (the first part of yourshop.myshopify.com) both work.
export function hostOf(s) {
  let t = String(s || '').trim().toLowerCase();
  if (/^[a-z0-9][a-z0-9-]{1,60}$/.test(t)) t += '.myshopify.com';
  const u = okUrl(/^https?:\/\//.test(t) ? t.replace(/^http:/, 'https:') : 'https://' + t);
  return u && u.hostname;
}

async function find(store, o) {
  const host = hostOf(store);
  if (!host) return { ok: false, reason: 'address' };
  const quiet = (p) => p.catch((e) => ({ status: 0, data: null, why: e.message }));
  const [s, w] = await Promise.all([quiet(getJson(`https://${host}/products.json?limit=1`, o)), quiet(getJson(`https://${host}/wp-json/wc/store/v1/products?per_page=1`, o))]);
  if (Array.isArray(s.data?.products)) {
    const at = s.url.hostname, meta = (await quiet(getJson(`https://${at}/meta.json`, o))).data, cart = meta?.currency ? null : (await quiet(getJson(`https://${at}/cart.js`, o))).data;
    return { ok: true, platform: 'shopify', host: at, name: text(meta?.name, 120) || at, currency: text(meta?.currency || cart?.currency, 3) || null };
  }
  if (Array.isArray(w.data)) return { ok: true, platform: 'woo', host: w.url.hostname, name: w.url.hostname, currency: text(w.data[0]?.prices?.currency_code, 3) || null };
  // Shopify answers 401 or sends people to /password while a store has its password page on.
  const shut = s.status === 401 || /^\/password/.test(s.url?.pathname || '');
  return { ok: false, reason: shut ? 'password' : !s.status && !w.status ? 'unreachable' : 'unknown' };
}

async function page({ platform, host, page: n }, o) {
  host = okUrl('https://' + host)?.hostname;
  n = Number(n);
  if (!host || !Number.isInteger(n) || n < 1 || n > 20) return { ok: false, reason: 'address' };
  if (platform === 'shopify') {
    const r = await getJson(`https://${host}/products.json?limit=${PER}&page=${n}`, o), got = r.data?.products;
    return Array.isArray(got) ? { ok: true, items: fromShopify(r.data), more: got.length === PER } : { ok: false, reason: 'unreachable' };
  }
  if (platform !== 'woo') return { ok: false, reason: 'unknown' };
  const base = `https://${host}/wp-json/wc/store/v1/products`, r = await getJson(`${base}?per_page=${PER}&page=${n}`, o);
  if (!Array.isArray(r.data)) return { ok: false, reason: 'unreachable' };
  const parents = r.data.filter((p) => p.type === 'variable').map((p) => Number(p.id)).filter(Number.isInteger), vars = [];
  for (let i = 0; i < parents.length; i += 20) {
    const v = await getJson(`${base}?type=variation&parent=${parents.slice(i, i + 20).join(',')}&per_page=100`, o).catch(() => ({}));
    // A full page can have cut somebody's choices off, so those products come in as one item instead of with half of their sizes.
    if (Array.isArray(v.data) && v.data.length < 100) vars.push(...v.data);
  }
  return { ok: true, items: fromWoo(r.data, host, vars), more: r.data.length === PER };
}

const KINDS = [['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8], ['image/png', (b) => b.readUInt32BE(0) === 0x89504e47],
  ['image/gif', (b) => b.toString('latin1', 0, 4) === 'GIF8'], ['image/webp', (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP']];
async function photo(url, o) {
  const u = okUrl(String(url || '').replace(/^\/\//, 'https://').replace(/^http:/, 'https:'));
  if (!u) return json({ ok: false, reason: 'address' }, 400);
  if (/(^|\.)shopify\.com$/.test(u.hostname) || u.pathname.startsWith('/cdn/shop/')) u.searchParams.set('width', '1000');   // Shopify sends a smaller copy
  const r = await get(u.href, { ...o, max: 4 * MB });
  const kind = r.status === 200 && r.body.length > 12 ? KINDS.find(([, is]) => is(r.body)) : null;      // by what it is, not by what it says it is
  if (!kind) return json({ ok: false, reason: 'not a picture' }, 422);
  return new Response(r.body, { headers: { 'Content-Type': kind[0], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' } });
}

export async function answer(req, { dialer, ask } = {}) {
  if (req.method !== 'POST') return json({ ok: false, reason: 'method' }, 405);
  const auth = req.headers.get('authorization'), o = dialer ? { dialer } : {};
  try {
    const id = await personOf(auth, { get: ask });
    if (!id || !(await hasPartner(auth, id, ask))) return json({ ok: false, reason: 'sign in' }, 401);
    const b = await req.json().catch(() => null);
    if (b?.do === 'find') return json(await find(b.store, o));
    if (b?.do === 'page') return json(await page(b, o));
    if (b?.do === 'photo') return await photo(b.url, o);
    return json({ ok: false, reason: 'ask' }, 400);
  } catch (e) {
    return json({ ok: false, reason: ['too_big', 'slow', 'address'].includes(e.message) ? e.message : 'unreachable' }, 502);
  }
}
export default (req) => answer(req);
