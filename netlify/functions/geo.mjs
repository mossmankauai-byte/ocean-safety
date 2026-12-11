// Which island is this visitor on, from the network location Netlify already resolves
// for every request (context.geo). Used once, on a bare visit to "/" from a phone set to
// Hawaiʻi time, to open the app on the visitor's own island instead of the picker.
//
//   GET /api/geo  ->  { hi: true|false, island: 'kauai'|'oahu'|'maui'|'hawaii'|null }
//
// Nothing is stored or logged here, and the response carries no coordinates, city or
// country: only the yes or no the app needs. island is null when the visitor is not in
// Hawaiʻi or the lookup lands between islands (Molokaʻi, Lānaʻi, open water); the app
// then shows the picker, so a miss costs one tap, never a wrong guess.
//
// Network location is coarse. Some neighbor island mobile networks resolve to Honolulu,
// so the app always shows a "Change island" note on a guessed open.

// Same boxes as ISLAND_WX in wx.mjs.
const BOXES = {
  kauai:  { latMin: 21.7,  latMax: 22.4,  lonMin: -160.1,  lonMax: -159.2 },
  oahu:   { latMin: 21.2,  latMax: 21.75, lonMin: -158.32, lonMax: -157.55 },
  maui:   { latMin: 20.5,  latMax: 21.05, lonMin: -156.7,  lonMax: -155.98 },
  hawaii: { latMin: 18.85, latMax: 20.30, lonMin: -156.15, lonMax: -154.75 },
};

export default async (req, context) => {
  const g = (context && context.geo) || {};
  const country = g.country && g.country.code;
  const region = g.subdivision && g.subdivision.code;
  const hi = country === 'US' && region === 'HI';
  let island = null;
  const lat = Number(g.latitude), lon = Number(g.longitude);
  if (hi && Number.isFinite(lat) && Number.isFinite(lon)) {
    for (const [slug, b] of Object.entries(BOXES)) {
      if (lat >= b.latMin && lat <= b.latMax && lon >= b.lonMin && lon <= b.lonMax) { island = slug; break; }
    }
  }
  return new Response(JSON.stringify({ hi, island }), {
    headers: {
      'content-type': 'application/json',
      // Per visitor: never let a CDN or browser hand one person's answer to another.
      'cache-control': 'private, no-store',
    },
  });
};
