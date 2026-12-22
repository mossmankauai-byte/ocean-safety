// Link previews for shared places.
//
// A link the app shares looks like /?island=kauai&beach=hanalei. The apps that draw link
// previews (Messages, WhatsApp, LINE, Facebook) do not run the app, so every share used to
// show the same generic picture and title. This reads the beach's own page, which the daily
// job keeps current, and copies its picture and its dated reading into the preview tags at
// the top of the app page. Nothing a visitor sees in the app changes.
//
// Safety: a preview is a snapshot that stays in a chat for days. So the reading is used only
// when the beach page was read today in Hawaii, and the date and time it was read come
// first in the title, where a cut off preview still shows them. An NWS surf alert comes
// next. Otherwise the preview names the place and what the link shows. It never states a
// verdict. In a title the word "open" appears only as a page's own dated open days note
// (Hanauma Bay), never as an instruction: next to a place name that reads as the beach
// being open.
//
// A page's own warning: most beach pages follow the dated sentence with one stock line. The
// pages for places that are not swimming beaches say so there, with the reason (Polihale,
// Lumahaʻi), and two say when a gate is open (Queen's Bath, Hanauma Bay). That text is
// standing, with no reading in it, and it is the page's safety message. So the preview keeps
// it as the description, and a place that is not a swimming beach says so in the title,
// ahead of any numbers.
//
// Which page counts: a place page carries, in its structured data (JSON-LD), the name of the
// place and the map link for it (hasMap). A preview is made only when that map link is the
// link being shared, and the name comes from there. Index pages, list pages and anything
// else in the same folders say nothing of the kind and keep the generic preview.
//
// One reading per message: a link the app sends with its ready message (?via=msg, wa or
// line) already has the app's live call and numbers in the text. The beach page's reading is
// taken once a day from the raw feed, so its numbers differ from the app's. For those links
// the preview leaves the reading out: it names the place, keeps the page's own warning, and
// adds an NWS alert or an open days note with its date. A link sent on its own keeps the
// dated reading.
//
// Cost: only the first few KB of the app page are read and changed. The rest of the page
// streams through untouched, and the lookup of the beach page never holds the app page
// longer than LOOKUP_MS. Any failure serves the page as it was.
//
// Byte ranges: Facebook's crawler asks for the first 512 KB with a Range header. A range of
// the stored page no longer lines up once the head is rewritten, so the whole page is asked
// for and sent. If a range that starts at byte 0 comes back anyway, its head is rewritten
// and its Content-Range is corrected by the bytes the head grew.

const ISLAND_DIR = { kauai: '', maui: '/maui', oahu: '/oahu', hawaii: '/big-island' };
const OG_DIR = { kauai: 'kauai', maui: 'maui', oahu: 'oahu', hawaii: 'big-island' };
const ISLAND_NAME = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
// Card kind in the link -> folder of that kind's place pages under /<island>/. Food and stay
// cards have no page of their own (the food folders hold lists), so they keep the generic preview.
const PLACE_DIR = { hike: 'trails', act: 'activities', market: 'markets' };
const KINDS = ['beach'].concat(Object.keys(PLACE_DIR));
const ID_OK = /^[a-z0-9_-]{1,80}$/i;
const HEAD_BYTES = 16384;   // every preview tag sits in the first 5 KB of the app page
const LOOKUP_MS = 1200;
// The ?via= values the app puts on a link that travels with its ready message (shSend in index.html).
const WITH_MESSAGE = ['msg', 'wa', 'line'];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s) => String(s).replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function metaOf(html, prop) {
  const m = html.match(new RegExp('<meta\\s+(?:property|name)="' + prop + '"\\s+content="([^"]*)"', 'i'));
  return m ? unesc(m[1]) : '';
}

// "Dec 21" for today in Hawaii, the same shape the beach pages write.
export function hawaiiToday(now) {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'Pacific/Honolulu', month: 'short', day: 'numeric' }).format(now || new Date());
}

// The dated first sentence of a beach page description, as scripts/prerender_conditions.py
// (desc_lead) writes it:
//   Dec 21: waves near 7.7 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST).
//   Dec 21 (Mon, closed today): waves near 1.2 ft, wind 8 mph, NWS High Surf Advisory (read 5:02 AM HST).
// Returns its parts, or null when the sentence is missing or has another shape.
const LEAD = /^([A-Z][a-z]{2} \d{1,2})(?: \((?:[A-Z][a-z]{2}, )?([^()]{1,80})\))?: (waves near \d+(?:\.\d+)? ft, wind \d+ mph)(?:, (NWS [^()]{1,120}|no NWS surf alert))? \(read (\d{1,2}:\d{2} [AP]M HST)\)/;
export function parseLead(desc) {
  const m = String(desc || '').match(LEAD);
  if (!m) return null;
  return { sentence: m[0], date: m[1], open: m[2] || '', readings: m[3], alert: m[4] && m[4] !== 'no NWS surf alert' ? m[4] : '', time: m[5] };
}

function islandFrom(url) {
  const p = (url.searchParams.get('island') || '').toLowerCase();
  if (ISLAND_DIR[p] !== undefined) return p;
  const m = url.pathname.match(/^\/(?:go\/)?([a-z]+)\/?$/);
  if (m && ISLAND_DIR[m[1]] !== undefined) return m[1];
  return '';
}

function setMeta(html, prop, value) {
  const re = new RegExp('(<meta\\s+(?:property|name)="' + prop.replace(/[.:]/g, '\\$&') + '"\\s+content=")[^"]*(")', 'i');
  return html.replace(re, (_, a, b) => a + esc(value) + b);
}

export function rewrite(html, tags) {
  let out = html;
  for (const [k, v] of Object.entries(tags)) { if (v) out = setMeta(out, k, v); }
  return out;
}

// Rewrites the preview tags in the first HEAD_BYTES of a page and passes the rest through
// byte for byte. Takes the page as a stream and gives back the new stream as body, with
// grew, the number of bytes the rewrite added (negative when the page got shorter).
export async function rewriteHead(body, tags) {
  const reader = body.getReader();
  const chunks = [];
  let size = 0, ended = false;
  while (size < HEAD_BYTES) {
    const { done, value } = await reader.read();
    if (done) { ended = true; break; }
    if (value && value.length) { chunks.push(value); size += value.length; }
  }
  const buf = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { buf.set(c, at); at += c.length; }
  // End the part that gets decoded on ">", so a character is never split in two.
  let cut = Math.min(size, HEAD_BYTES);
  while (cut > 0 && buf[cut - 1] !== 0x3e) cut--;
  const head = new TextEncoder().encode(rewrite(new TextDecoder().decode(buf.subarray(0, cut)), tags));
  const rest = buf.subarray(cut);
  const out = new ReadableStream({
    start(controller) {
      controller.enqueue(head);
      if (rest.length) controller.enqueue(rest);
      if (ended) controller.close();
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) controller.close(); else controller.enqueue(value);
    },
    cancel(reason) { return reader.cancel(reason); }
  });
  return { body: out, grew: head.length - cut };
}

// The link a preview points back to: the place, the language and a partner tag, and nothing
// that only counts a visit. Meta asks for og:url without counters, and building it from
// known parts keeps stray query text out of the page.
export function cleanLink(url) {
  const q = url.searchParams, out = new URLSearchParams();
  const keep = (k) => { const v = q.get(k); if (v && ID_OK.test(v)) out.set(k, v); };
  keep('island');
  const kind = KINDS.find((k) => q.get(k));
  if (kind) keep(kind);
  keep('lang');
  keep('ref');
  return url.origin + url.pathname + '?' + out.toString();
}

// The same request without its byte range, so the whole page comes back.
function wholePage(request) {
  const headers = new Headers(request.headers);
  headers.delete('range');
  headers.delete('if-range');
  return new Request(request, { headers });
}

// Every named thing in a page's JSON-LD that carries a map link for itself, as { name, map }.
const LD_JSON = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
export function placesIn(html) {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (typeof n.name === 'string' && typeof n.hasMap === 'string') out.push({ name: n.name.trim(), map: n.hasMap });
    for (const v of Array.isArray(n) ? n : Object.values(n)) walk(v);
  };
  for (const m of String(html).matchAll(LD_JSON)) {
    try { walk(JSON.parse(m[1])); } catch (e) { /* a block that is not JSON says nothing */ }
  }
  return out;
}

// The page's own name for the place this link opens, or '' when the page is about anything else.
function nameFor(places, isl, kind, id) {
  for (const p of places) {
    let q;
    try { q = new URL(p.map).searchParams; } catch (e) { continue; }
    if (p.name && q.get('island') === isl && q.get(kind) === id) return p.name;
  }
  return '';
}

// What a beach page says of its own after the dated sentence, or '' when that is only the
// stock line every swimming beach carries. Needs the dated sentence to have been read, so
// that a reading in a shape this file does not know can never ride along.
const STOCK_LINE = /^Open for swimming today\?/;
const NO_SWIM = /^[^.?!]{1,120} is not a swimming beach\./;
export function ownWords(desc, lead) {
  if (!lead) return '';
  const rest = String(desc).slice(lead.sentence.length).replace(/^\.\s*/, '').trim();
  return STOCK_LINE.test(rest) ? '' : rest;
}

async function pageTags(origin, path) {
  const r = await fetch(origin + path, { headers: { accept: 'text/html' } });
  if (!r.ok) return null;
  const h = await r.text();
  return { places: placesIn(h), desc: metaOf(h, 'og:description'), image: metaOf(h, 'og:image') };
}

export async function previewFor(url, origin, now) {
  const q = url.searchParams;
  const island = islandFrom(url);
  const beach = q.get('beach');
  if (beach) {
    if (!ID_OK.test(beach)) return null;
    const order = island ? [island] : ['kauai', 'maui', 'oahu', 'hawaii'];
    for (const isl of order) {
      const t = await pageTags(origin, ISLAND_DIR[isl] + '/today/' + beach);
      const name = t ? nameFor(t.places, isl, 'beach', beach) : '';
      if (!name) continue;
      const lead = parseLead(t.desc);
      const fresh = lead && lead.date === hawaiiToday(now);
      const image = t.image || (origin + '/og/beaches/' + OG_DIR[isl] + '/' + beach + '.jpg');
      const own = ownWords(t.desc, lead);
      const noSwim = NO_SWIM.test(own) ? 'not a swimming beach' : '';
      if (fresh && !WITH_MESSAGE.includes(q.get('via'))) {
        return {
          title: name + ', ' + lead.date + ', ' + lead.time + ': ' + [noSwim, lead.open, lead.alert, lead.readings].filter(Boolean).join(', '),
          desc: own ? t.desc : lead.sentence + '. Conditions change through the day. Open the link for the live reading, known hazards and lifeguard hours. Readings, not a safety verdict. Free, no signup.',
          image
        };
      }
      const place = name + ', ' + ISLAND_NAME[isl];
      const note = fresh ? [lead.open, lead.alert].filter(Boolean).join(', ') : '';
      return {
        title: noSwim ? place + ': ' + noSwim + (note ? '. ' + lead.date + ': ' + note : '')
          : place + (note ? ', ' + lead.date + ': ' + note : ': live surf and wind reading'),
        desc: own || 'Live waves, wind, known hazards and lifeguard hours. Readings, not a safety verdict. Free, no signup.',
        image
      };
    }
    return null;
  }
  for (const kind of Object.keys(PLACE_DIR)) {
    const id = q.get(kind);
    if (!id) continue;
    if (!ID_OK.test(id)) return null;
    const isl = island || 'kauai';
    // Place pages use hyphens where the app's ids use underscores.
    const t = await pageTags(origin, '/' + OG_DIR[isl] + '/' + PLACE_DIR[kind] + '/' + id.replace(/_/g, '-'));
    const name = t ? nameFor(t.places, isl, kind, id) : '';
    if (!name) return null;
    return { title: /,/.test(name) ? name : name + ', ' + ISLAND_NAME[isl], desc: t.desc, image: t.image };
  }
  return null;
}

// Resolves to null when the lookup fails or takes longer than ms.
function capped(promise, ms) {
  let timer;
  const cap = new Promise((resolve) => { timer = setTimeout(() => resolve(null), ms); });
  return Promise.race([promise.catch(() => null), cap]).finally(() => clearTimeout(timer));
}

export default async function handler(request, context) {
  try {
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (!KINDS.some((k) => url.searchParams.has(k))) return;
    const lookup = capped(previewFor(url, url.origin), LOOKUP_MS);
    const res = request.headers.has('range') ? await context.next(wholePage(request)) : await context.next();
    const part = res.status === 206 ? /^bytes 0-(\d+)\/(\d+)$/.exec(res.headers.get('content-range') || '') : null;
    if ((res.status !== 200 && !part) || !res.body || !/text\/html/i.test(res.headers.get('content-type') || '')) return res;
    const p = await lookup;
    if (!p) return res;
    const out = await rewriteHead(res.body, {
      'og:title': p.title, 'twitter:title': p.title,
      'og:description': p.desc, 'twitter:description': p.desc,
      'og:image': p.image, 'twitter:image': p.image,
      'og:url': cleanLink(url)
    });
    const headers = new Headers(res.headers);
    headers.delete('content-length');
    headers.delete('etag');
    headers.delete('accept-ranges');
    if (part) headers.set('content-range', 'bytes 0-' + (Number(part[1]) + out.grew) + '/' + (Number(part[2]) + out.grew));
    return new Response(out.body, { status: res.status, headers });
  } catch (e) {
    return;
  }
}

export const config = {
  path: ['/', '/kauai', '/maui', '/oahu', '/hawaii', '/go/*'],
  method: 'GET',
  onError: 'bypass'
};
