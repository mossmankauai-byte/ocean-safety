// Link previews for shared places.
//
// A link the app shares looks like /?island=kauai&beach=hanalei. Crawlers that draw link
// previews (Messages, WhatsApp, LINE, Facebook) do not run the app, so every share used to
// show the same generic picture and title. This reads the beach's own page, which the daily
// job keeps current, and copies its picture and its dated reading into the preview tags of
// the app HTML. Nothing a visitor sees in the app changes.
//
// Safety: a preview is a snapshot. The reading is only used when the page says it was read
// today (Hawaii time) and it always carries its read time. Otherwise the preview names the
// place and says the link opens the live reading. It never states a verdict.
//
// Any failure falls through to the untouched page.

const ISLAND_DIR = { kauai: '', maui: '/maui', oahu: '/oahu', hawaii: '/big-island' };
const OG_DIR = { kauai: 'kauai', maui: 'maui', oahu: 'oahu', hawaii: 'big-island' };
const ISLAND_NAME = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
// Card kind in the link -> folder of that kind's place pages under /<island>/.
const PLACE_DIR = { hike: 'trails', act: 'activities', market: 'markets', food: 'food' };
const ID_OK = /^[a-z0-9_-]{1,80}$/i;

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

// Pull "Dec 21: waves near 7.7 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST)" off the
// front of a beach page description. Returns '' unless it is dated today in Hawaii.
export function todaysReading(desc, now) {
  const m = String(desc || '').match(/^([A-Z][a-z]{2} \d{1,2}): ([^()]{4,160}\(read [^()]{3,24}\))/);
  if (!m || m[1] !== hawaiiToday(now)) return '';
  return m[2];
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

async function pageTags(origin, path) {
  const r = await fetch(origin + path, { headers: { accept: 'text/html' } });
  if (!r.ok) return null;
  const h = await r.text();
  return { title: metaOf(h, 'og:title'), desc: metaOf(h, 'og:description'), image: metaOf(h, 'og:image') };
}

export async function previewFor(url, origin, now) {
  const q = url.searchParams;
  const island = islandFrom(url);
  // Host link: beaches near a stay. The stay's name is never echoed into the preview.
  if (/^-?\d{1,2}(\.\d{1,5})?,-?\d{1,3}(\.\d{1,5})?$/.test(q.get('near') || '')) {
    return {
      title: 'Beaches near your stay today: live surf, wind and lifeguard hours',
      desc: 'The beaches closest to where you are staying, each with today\'s surf, wind, known hazards and lifeguard hours on the free Ocean Safe map. Readings, not a safety verdict.',
      image: ''
    };
  }
  const beach = q.get('beach');
  if (beach && ID_OK.test(beach)) {
    const order = island ? [island] : ['kauai', 'maui', 'oahu', 'hawaii'];
    for (const isl of order) {
      const t = await pageTags(origin, ISLAND_DIR[isl] + '/today/' + beach);
      if (!t || !t.title) continue;
      const name = t.title.replace(/\s+Today:.*$/i, '').trim();
      const reading = todaysReading(t.desc, now);
      return {
        title: reading ? name + ', ' + ISLAND_NAME[isl] + ': ' + reading
                       : name + ', ' + ISLAND_NAME[isl] + ': open for today\'s live surf and wind reading',
        desc: (reading ? 'Conditions change through the day. Open the link for the live reading, known hazards and lifeguard hours. '
                       : 'Live waves, wind, known hazards and lifeguard hours. ') + 'Readings, not a safety verdict. Free, no signup.',
        image: t.image || (origin + '/og/beaches/' + OG_DIR[isl] + '/' + beach + '.jpg')
      };
    }
    return null;
  }
  for (const kind of Object.keys(PLACE_DIR)) {
    const id = q.get(kind);
    if (!id || !ID_OK.test(id)) continue;
    const isl = island || 'kauai';
    // Place pages use hyphens where the app's ids use underscores.
    const t = await pageTags(origin, '/' + OG_DIR[isl] + '/' + PLACE_DIR[kind] + '/' + id.replace(/_/g, '-'));
    if (!t || !t.title) return null;
    return { title: t.title, desc: t.desc, image: t.image };
  }
  return null;
}

export default async function handler(request, context) {
  try {
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    const q = url.searchParams;
    if (!(q.has('beach') || q.has('near') || Object.keys(PLACE_DIR).some((k) => q.has(k)))) return;
    const res = await context.next();
    if (!res.ok || !/text\/html/i.test(res.headers.get('content-type') || '')) return res;
    const p = await previewFor(url, url.origin);
    if (!p) return res;
    const html = rewrite(await res.text(), {
      'og:title': p.title, 'twitter:title': p.title,
      'og:description': p.desc, 'twitter:description': p.desc,
      'og:image': p.image, 'twitter:image': p.image,
      'og:url': url.origin + url.pathname + url.search
    });
    const headers = new Headers(res.headers);
    headers.delete('content-length');
    headers.delete('etag');
    return new Response(html, { status: res.status, headers });
  } catch (e) {
    return;
  }
}

export const config = {
  path: ['/', '/kauai', '/maui', '/oahu', '/hawaii', '/go/*'],
  onError: 'bypass'
};
