// Link previews for shared places.
//
// A link the app shares looks like /?island=kauai&beach=hanalei. The apps that draw link
// previews (Messages, WhatsApp, LINE, Facebook) do not run the app, so every share used to
// show the same generic picture and title. This reads the beach's own page, which the daily
// job keeps current, and copies its picture, its name for the place and any notice for the
// day into the preview tags at the top of the app page. Nothing a visitor sees in the app
// changes.
//
// Safety: a preview is a snapshot that stays in a chat for days. So it names the place and
// what the link shows, and never states a verdict. A page's open days note is added only
// while the beach page is dated today in Hawaii, behind that date. In a title the word
// "open" appears only as that note (Hanauma Bay), never as an instruction: next to a place
// name that reads as the beach being open.
//
// Alerts: a National Weather Service High Surf Advisory or Warning is named, with its end
// time, on the beaches it covers and no others, and on a trail or an activity by the sea whose
// shore it covers (PLACES in beach_shores.mjs). A tsunami, hurricane or tropical storm alert
// covers a whole island, so it is named on every place there, trails and markets too, with
// today's date when the bulletin gives no end. What it asks of people is left to the app: the
// preview is still in the chat days later. Read from the app's own feed and matched with the
// app's own rule (netlify/functions/data/nws_surf.mjs), so a preview and the card it opens
// always agree. A flood warning or advisory covers a few valleys, so it is named on a beach, a
// trail or an activity in that area or within 3 km of it, by the coordinates in the structured
// data of the place's own page. A trail counts as far as it goes, 12 km at most. A flood watch is
// left to the app: streams may rise, no more. A water advisory of the State's Department of Health
// (brown water, bacteria, a sewage spill) is named on its beach with the day it was read, from
// /api/water and with the rule of our beach pages (state_water.mjs), except beside a tsunami or a
// storm alert. A beach that has a second card on the Family tab is shared under that card's name:
// it gets the preview of the beach, because it has no other page.
// The beach page's dated sentence is not used for this: it is written a few
// times a day, and an alert can start or end in between. With no answer, or one older than the
// app would trust, the preview says nothing about alerts.
//
// A page's own warning: most beach pages follow the dated sentence with one stock line. The
// pages for places that are not swimming beaches say so there, with the reason (Polihale,
// Lumahaʻi), and two say when a gate is open (Queen's Bath, Hanauma Bay). That text is
// standing, with no reading in it, and it is the page's safety message. So the preview keeps
// it as the description, and a place that is not a swimming beach says so in the title,
// right after its name.
//
// Which page counts: a place page carries, in its structured data (JSON-LD), the name of the
// place and the map link for it (hasMap). A preview is made only when that map link is the
// link being shared, and the name comes from there. Index pages, list pages and anything
// else in the same folders say nothing of the kind and keep the generic preview.
//
// No wave or wind numbers: the beach page's dated sentence gives the open water wave height
// at the beach's coordinates, read once a day (scripts/prerender_conditions.py). The app
// gives surf at the beach itself, worked out live from the swell, the way the beach faces it
// and its reef (eff in index.html). For a sheltered beach the two can be several feet apart
// on the same afternoon, so the page's number under a link reads as a second, different
// call on the beach. The numbers stay in the app and in its ready message, where they are
// one measure, and the preview is the same however the link was sent (?via=).
//
// Cost: only the first few KB of the app page are read and changed. The rest of the page
// streams through untouched. The lookup never holds the page longer than FETCHER_MS for an
// app that draws previews, or PERSON_MS for someone opening the link in a browser, who never
// sees these tags. A page asked for by a frame (a partner's embed) is not looked up at all.
// Any failure serves the page as it was.
//
// Paths: every link the site writes to a place is / or /go/<island>. The island pages
// (/kauai and the rest) are pages of their own that forward there.
//
// Byte ranges: Facebook's crawler asks for the first 512 KB with a Range header. A range of
// the stored page no longer lines up once the head is rewritten, so the whole page is asked
// for and sent. If a range that starts at byte 0 comes back anyway, its head is rewritten
// and its Content-Range is corrected by the bytes the head grew.

import { NWS_WORDS, nwsRead, nwsFind, nwsSoon, nwsNext, nwsWatch, nwsFloods, nwsFlood, nwsFloodRank } from '../functions/data/nws_surf.mjs';
import { DOH_WORDS, dohRead, dohFor } from '../functions/data/state_water.mjs';
import { SHORES, PLACES } from '../functions/data/beach_shores.mjs';

const ISLAND_DIR = { kauai: '', maui: '/maui', oahu: '/oahu', hawaii: '/big-island' };
const OG_DIR = { kauai: 'kauai', maui: 'maui', oahu: 'oahu', hawaii: 'big-island' };
const ISLAND_NAME = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
// Card kind in the link -> folder of that kind's place pages under /<island>/. Food and stay
// cards have no page of their own (the food folders hold lists), so they keep the generic preview.
const PLACE_DIR = { hike: 'trails', act: 'activities', market: 'markets' };
const KINDS = ['beach'].concat(Object.keys(PLACE_DIR));
const ID_OK = /^[a-z0-9_-]{1,80}$/i;
const HEAD_BYTES = 16384;   // every preview tag sits in the first 5 KB of the app page
const FETCHER_MS = 2500, PERSON_MS = 300;
const ALERT_MAX_AGE = 45 * 60e3;   // NWS_MAX_AGE in index.html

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
// (dated_lead) writes it on a day with something to say. It never holds a wave or wind number:
//   Dec 26: NWS High Surf Warning until Sun 12:00 PM (read 8:00 AM HST).
//   Dec 26: Sat, open today, entry 6:45 a.m. to 1:30 p.m.; NWS High Surf Advisory until Sun 6:00 PM (read 8:00 AM HST).
//   Dec 28: Mon, closed today (read 8:00 AM HST).
//   Dec 27: NWS High Surf Warning until Mon 6:00 PM; State brown water advisory since Oct 9 (read 5:10 PM HST).
// Returns the sentence, its date and the open days note, or null when it is missing or has another shape.
const LEAD = /^([A-Z][a-z]{2} \d{1,2}): (?:[A-Z][a-z]{2}, ((?:open|closed) today[^();]{0,80})|(?:NWS|State) [^();]{1,120})(?:; (?:NWS|State) [^();]{1,120}){0,4} \(read \d{1,2}:\d{2} [AP]M HST\)/;
export function parseLead(desc) {
  const m = String(desc || '').match(LEAD);
  return m ? { sentence: m[0], date: m[1], open: m[2] || '' } : null;
}

function islandFrom(url) {
  const p = (url.searchParams.get('island') || '').toLowerCase();
  if (ISLAND_DIR[p] !== undefined) return p;
  const m = url.pathname.match(/^\/go\/([a-z]+)\/?$/);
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
// that only counts a visit (a widget's w- tag does). Meta asks for og:url without counters,
// and building it from known parts keeps stray query text out of the page.
export function cleanLink(url) {
  const q = url.searchParams, out = new URLSearchParams();
  const keep = (k) => { const v = q.get(k); if (v && ID_OK.test(v)) out.set(k, v); };
  keep('island');
  const kind = KINDS.find((k) => q.get(k));
  if (kind) keep(kind);
  keep('lang');
  if (!/^w-/i.test(q.get('ref') || '')) keep('ref');
  return url.origin + url.pathname + '?' + out.toString();
}

// The same request without its byte range, so the whole page comes back.
function wholePage(request) {
  const headers = new Headers(request.headers);
  headers.delete('range');
  headers.delete('if-range');
  return new Request(request, { headers });
}

// Every named thing in a page's JSON-LD that carries a map link for itself, as { name, map, at }. at: its coordinates, or null.
// A trail page has them beside that link, a beach page in the block on the beach, whose url is the same link.
const LD_JSON = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
export function placesIn(html) {
  const out = [], spots = {};
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (typeof n.name === 'string' && typeof n.hasMap === 'string') out.push({ name: n.name.trim(), map: n.hasMap });
    if (n.geo && typeof n.geo.latitude === 'number' && typeof n.geo.longitude === 'number') spots[n.hasMap || n.url] = [n.geo.latitude, n.geo.longitude];
    for (const v of Array.isArray(n) ? n : Object.values(n)) walk(v);
  };
  for (const m of String(html).matchAll(LD_JSON)) {
    try { walk(JSON.parse(m[1])); } catch (e) { /* a block that is not JSON says nothing */ }
  }
  for (const p of out) p.at = spots[p.map] || null;
  return out;
}

// The place this link opens as its page has it, or null when the page is about anything else.
function placeFor(places, isl, kind, id) {
  for (const p of places) {
    let q;
    try { q = new URL(p.map).searchParams; } catch (e) { continue; }
    if (p.name && q.get('island') === isl && q.get(kind) === id) return p;
  }
  return null;
}

// What a beach page says of its own after the dated sentence, or '' when that is only the
// stock line every swimming beach carries. A page the daily job had no reading for carries no
// dated sentence: all of it is the page's own, and its warning still has to travel. A text
// that opens with a date or holds a reading in a shape this file does not know is left out
// whole, so a number can never ride along.
const STOCK_LINE = /^Swimming conditions today: /;
const NO_SWIM = /^[^.?!]{1,120} is not a swimming beach\./;
const UNREAD = /^(?:[A-Z][a-z]{2,8} )?\d{1,2}\b|waves near|\d ?(?:ft|mph)\b|\(read /;
export function ownWords(desc, lead) {
  const rest = String(desc || '').slice(lead ? lead.sentence.length : 0).replace(/^\.\s*/, '').trim();
  return STOCK_LINE.test(rest) || (!lead && UNREAD.test(rest)) ? '' : rest;
}

async function pageTags(origin, path) {
  const r = await fetch(origin + path, { headers: { accept: 'text/html' } });
  if (!r.ok) return null;
  const h = await r.text();
  // The dated sentence is read from the search description. A beach page's own preview text leaves the numbers out.
  return { places: placesIn(h), dated: metaOf(h, 'description'), desc: metaOf(h, 'og:description'), image: metaOf(h, 'og:image') };
}

// The surf, storm and flood alerts the app reads, or null when they cannot be read or are too old to repeat.
async function nwsAlerts(origin, now) {
  const r = await fetch(origin + '/api/wx?k=alerts', { headers: { accept: 'application/json' } });
  const j = r.ok ? await r.json() : null;
  return j && now - Date.parse(j.at) <= ALERT_MAX_AGE ? { list: nwsRead(j), floods: nwsFloods(j) || [] } : null;
}

// The State's water advisories, as /api/water gives them for all four islands, or null when they cannot be read.
async function stateWater(origin) {
  const r = await fetch(origin + '/api/water?k=adv', { headers: { accept: 'application/json' } });
  return r.ok ? r.json() : null;
}

// The alert covering this place now or within 24 hours, as "NWS High Surf Warning until Fri Dec 26, 6 AM" (the
// app's own way of writing the time), or ''. One with no end time carries today's date. A storm watch closes no
// beach and is named after the alert that is in effect there. shores: [zone, facing] of a beach, or of each shore a trail or an
// activity by the sea lies on. Without one only the alerts for the whole island count.
// spot: the coordinates of the place, for the area of a flood warning or advisory, or null. km: how far the place goes from there.
// state: what the State says of the water at this beach. It stands last, and not beside a tsunami or a storm alert.
function alertOn(alerts, isl, shores, spot, now, { km = 3, state = '' } = {}) {
  const { list, floods } = alerts || { list: null, floods: [] };
  const here = shores.length ? list : (list || []).filter((x) => NWS_WORDS[x.ev]);
  // Of several shores the one under a Warning speaks, then the first with an alert, as on the card of the place (nwsPlace in index.html).
  const each = (shores.length ? shores : [[]]).map(([zone, facing]) => {
    const at = { zone, facing, isl }, a = nwsFind(here, at, now);
    return { at, a, soon: a ? null : nwsSoon(here, at, now, now + 864e5) };
  });
  const on = each.find((x) => x.a && x.a.warn) || each.find((x) => x.a);
  // One that starts at another shore is named when it is the stronger one, and not when the one that follows here already is.
  const then = on && nwsNext(here, on.a, on.at), said = (x) => then && then.warn && then.from <= x.from;
  const next = each.filter((x) => x.soon && (!on || (x.soon.warn && !on.a.warn && !said(x.soon)))).sort((p, r) => p.soon.from - r.soon.from)[0];
  const { at } = on || next || each[0], a = on ? on.a : null, soon = next ? next.soon : null;
  // Midnight reads as either night: an end there is 11:59 PM of the day before, a start is 12:01 AM, as in the app.
  const when = (t, end) => {
    const say = (o) => new Date(t % 864e5 === 36e6 ? t + (end ? -6e4 : 6e4) : t).toLocaleString('en-US', { timeZone: 'Pacific/Honolulu', ...o });
    return say({ weekday: 'short', month: 'short', day: 'numeric' }).replace(/,/g, '') + ', '
      + say({ hour: 'numeric', minute: '2-digit' }).replace(':00', '').replace(/\s/g, ' ');
  };
  const till = (x) => (x.end ? ' until ' + when(x.to, true) : ''), today = (x) => 'NWS ' + x.ev + (till(x) || ', ' + hawaiiToday(new Date(now)));
  // Beside a tsunami or storm alert only a Hurricane Watch adds to what the alert says, and only to a Tropical Storm Warning.
  let w = nwsWatch(here, at, now), says = '';
  if (w && a && NWS_WORDS[a.ev] && !(w.ev === 'Hurricane Watch' && /^Tropical/.test(a.ev))) w = null;
  if (a && !a.end) says = today(a);
  else if (a) {
    const one = then && then.ev === a.ev;
    says = 'NWS ' + a.ev + till(one ? then : a) + (then && !one ? ', then ' + then.ev.replace('High Surf ', '') + till(then) : '');
  }
  const out = [says, soon ? 'NWS ' + soon.ev + ' from ' + when(soon.from) : '', w ? today(w) : ''], big = a && NWS_WORDS[a.ev];
  const flood = spot && nwsFlood(floods.filter((x) => nwsFloodRank(x) > 0), { isl, lat: spot[0], lon: spot[1], km }, now);
  // As on the card in the app: a flood warning before high surf, an advisory after it, and both after a tsunami or a storm alert.
  if (flood) out.splice(nwsFloodRank(flood) > 1 && !big ? 0 : out.length, 0, today(flood));
  if (!big) out.push(state);
  return out.filter(Boolean).join('. ');
}

export async function previewFor(url, origin, now = new Date(), ms = FETCHER_MS) {
  const q = url.searchParams;
  const island = islandFrom(url);
  const beach = q.get('beach');
  const alerts = capped(nwsAlerts(origin, now), ms - 100);   // late alerts must not cost the rest
  let water;   // the State's list, asked for once and only for a beach
  // "State brown water advisory, Dec 27", with today's date: it runs until the State lifts it, and a preview is kept for a long time.
  const stateOn = async (isl, id) => dohFor(dohRead(await (water ||= capped(stateWater(origin), ms - 100)), isl, now.getTime()), id)
    .map((a) => DOH_WORDS[a.type][0] + (a.wide ? ' for the whole island' : '') + ', ' + hawaiiToday(now)).join('. ');
  const ofBeach = async (isl, id) => {
    const state = stateOn(isl, id), t = await pageTags(origin, ISLAND_DIR[isl] + '/today/' + id);
    const place = t && placeFor(t.places, isl, 'beach', id);
    if (!place) return null;
    const name = place.name;
    const lead = parseLead(t.dated);
    const open = lead && lead.date === hawaiiToday(now) ? lead.open : '';
    const image = t.image || (origin + '/og/beaches/' + OG_DIR[isl] + '/' + id + '.jpg');
    const own = ownWords(t.dated, lead);
    const says = [open, NO_SWIM.test(own) ? 'not a swimming beach' : '', alertOn(await alerts, isl, [SHORES[isl][id]].filter(Boolean), place.at, now.getTime(), { state: await state })].filter(Boolean);
    return {
      title: name + ', ' + ISLAND_NAME[isl] + (open ? ', ' + lead.date : '') + ': ' + (says.join('. ') || 'live surf and wind reading'),
      desc: own || 'Live waves, wind, known hazards and lifeguard hours. Readings, not a safety verdict. Free, no signup.',
      image
    };
  };
  if (beach) {
    if (!ID_OK.test(beach)) return null;
    for (const isl of island ? [island] : Object.keys(ISLAND_DIR)) {
      const tags = await ofBeach(isl, beach);
      if (tags) return tags;
    }
    return null;
  }
  for (const kind of Object.keys(PLACE_DIR)) {
    const id = q.get(kind);
    if (!id) continue;
    if (!ID_OK.test(id)) return null;
    const isl = island || 'kauai', { sea = [], beach: own, same, km } = PLACES[isl][kind + ':' + id] || {};
    if (same) return ofBeach(isl, own);   // a beach on the Family tab: its page is the one of the beach
    const state = own ? stateOn(isl, own) : '';
    // Place pages use hyphens where the app's ids use underscores.
    const t = await pageTags(origin, '/' + OG_DIR[isl] + '/' + PLACE_DIR[kind] + '/' + id.replace(/_/g, '-'));
    const place = t && placeFor(t.places, isl, kind, id);
    if (!place) return null;
    const name = place.name, shores = own ? [SHORES[isl][own]] : sea;
    const says = alertOn(await alerts, isl, shores, kind === 'market' ? null : place.at, now.getTime(), { km, state: await state });
    return { title: (/,/.test(name) ? name : name + ', ' + ISLAND_NAME[isl]) + (says ? ': ' + says : ''), desc: t.desc, image: t.image };
  }
  return null;
}

// Resolves to null when the lookup fails or takes longer than ms.
function capped(promise, ms) {
  let timer;
  const cap = new Promise((resolve) => { timer = setTimeout(() => resolve(null), ms); });
  return Promise.race([promise.catch(() => null), cap]).finally(() => clearTimeout(timer));
}

// Browsers say what a page is for: "document" for a tab, "iframe" for a frame. Apps that draw
// previews do not, except Apple's, which loads the page in a browser and names itself.
function waitFor(request) {
  const dest = request.headers.get('sec-fetch-dest');
  if (dest === 'iframe') return 0;
  return dest === 'document' && !/bot|facebook|preview/i.test(request.headers.get('user-agent') || '') ? PERSON_MS : FETCHER_MS;
}

export default async function handler(request, context) {
  try {
    if (request.method !== 'GET') return;
    const url = new URL(request.url), ms = waitFor(request);
    if (!ms || !KINDS.some((k) => url.searchParams.has(k))) return;
    const lookup = capped(previewFor(url, url.origin, new Date(), ms), ms);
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
  path: ['/', '/go/*'],
  method: 'GET',
  onError: 'bypass'
};
