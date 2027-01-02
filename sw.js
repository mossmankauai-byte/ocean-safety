// Service worker for OceanSafe.
// Powered by Workbox v7 (loaded from Google's CDN: no build step required).
//
// Strategy summary:
//   - OpenStreetMap tiles      → CacheFirst (30 days)       : tiles never change
//   - Open-Meteo weather       → StaleWhileRevalidate (1 hr): keep fresh, fall back to cached when offline
//   - NOAA tides               → StaleWhileRevalidate (6 hr): same idea, slower-changing data
//   - GetYourGuide & affiliate widgets → NetworkFirst (3s)  : get fresh listings, cache if offline
//   - HTML / JS / CSS / icons  → StaleWhileRevalidate        : fast loads, deploys land within minutes
//
// CACHE NAMING (important): runtime caches use STABLE names with NO version suffix,
// so a deploy does NOT wipe cached map tiles, beach photos, fonts, or weather.
// Returning visitors stay fast instead of re-downloading everything on every publish
// (that was the cause of the Largest-Contentful-Paint spikes on deploy days).
// Only the precached app shell (HTML + icons) is keyed to CACHE_VERSION: so bumping
// it still ships new code on next launch; every other cache self-expires on its timer.

// Both the price scrub and the dashboard merge claimed v285 on the same day.
// Resolved forward, never backward: a backward bump is the stale-build trap.
// v289 was claimed twice on the same day. Forward, never backward.
const CACHE_VERSION = 'v601-2027-01-01-tour-setup';   // The dashboard of a tour company has Settings and a first time setup (store-setup.js), and its guests see items for sale beside the gear to rent, on top of v600. v600: A link of a tour company with nt=1 shows no other company's tours from the first moment, on top of v599. v599: The dashboard of a tour company: its thank you page at /thanks/<slug>, gear to rent for the guests of its own link, and no other company's tours for them, on top of v595. v596 and v597 were drafts of it. v595: The lūʻau at Smith's costs $170 since January 1, 2027, and the card of the Tantalus lookout no longer names the early closing of December 31, on top of v594. v594: Every star card in the Hawaiian night sky has its culture, science and wayfinding parts, on top of v593. v593: The Hawaiian night sky in the Culture layer (culture/sky.js), on top of v587. v588 is held by PR 244. v587: A long swell that comes straight in counts in full at a reef beach, where 60 percent of it was cut away, on top of v585. v586 is held by PR 244. v585: Share sends the place card itself, as a picture that the phone draws (share-card.js), on top of v584 (PR 303). v584: While the Weather Service's feed is down the app names the surf alerts of the last list our server has read, and says when that was, on top of v583 (PR 302). v582 is taken by PR 244. v583: Hanalei, Poʻipū, Kalapakī, Kahaluʻu, White Plains and Cove Park carry the mark for surfing, because surf schools teach there, and the card of White Plains says not to count on a lifeguard, on top of v581 (PR 301). v581: The lifeguard days and hours on Hawaiʻi Island go by the County's own pages: four towers are not staffed every day, three beaches the map called unguarded have one, and a tower that can be empty is no place to send somebody with a question, on top of v579 (PR 299). v580 is held by PR 244.

importScripts('https://storage.googleapis.com/workbox-cdn/releases/7.4.1/workbox-sw.js');

if (workbox) {
  workbox.setConfig({ debug: false });
  // Stable prefix only: NO version suffix, so runtime caches survive deploys.
  workbox.core.setCacheNameDetails({ prefix: 'os' });

  // ---- Precache the app shell so first-visit-offline shows the app ----
  // Keyed to CACHE_VERSION: bumping it ships new HTML/icons on next launch.
  // The document is listed once, as /index.html. Workbox answers / from that entry by itself
  // (directoryIndex), so a second entry for / only made every phone download the same
  // 500 KB document twice on a first visit and twice again on every version bump.
  // og-image.png is not listed: it is the picture for link previews, which the apps that draw
  // previews fetch for themselves. Nothing in the app shows it.
  workbox.precaching.cleanupOutdatedCaches();
  workbox.precaching.precacheAndRoute([
    { url: '/manifest.webmanifest',     revision: CACHE_VERSION },
    { url: '/icons/favicon-32.png',     revision: CACHE_VERSION },
    { url: '/icons/apple-touch-icon.png', revision: CACHE_VERSION },
    { url: '/icons/pwa-192.png',        revision: CACHE_VERSION },
    { url: '/icons/pwa-512.png',        revision: CACHE_VERSION },
    // Last, on purpose: Workbox installs these one at a time, in this order. After a deploy a
    // returning visitor's page may still be fetching the new document for its own address when
    // the install starts. Going last gives that fetch time to land, so the check below finds it.
    { url: '/index.html',               revision: CACHE_VERSION }
  ]);

  // The app is one document: /, /index.html and /go/<island> (the QR code address, which
  // _redirects rewrites to /index.html), each with any query string.
  const isAppPage = (url) => url.origin === self.location.origin &&
    (url.pathname === '/' || url.pathname === '/index.html' || url.pathname.startsWith('/go/'));

  // ---- Install without downloading again what this phone already holds ----
  // Workbox downloads every entry above in full (cache: 'reload') each time CACHE_VERSION
  // changes: the document and every icon, changed or not. On a first visit that was the
  // 500 KB document a second time, moments after the page itself had loaded it.
  //
  // So when an entry is missing at install, ask the host for the entry's headers alone
  // (HEAD, no file): the ETag in its answer names the file it serves now. Then look for
  // that file where this phone may already hold it, the cheapest place first:
  //   the copy the previous version precached (a version bump), then
  //   the browser's own cache: the same file, or, for the document, the page that is open
  //   right now (isAppPage: they are all this one file).
  // The first copy that carries that ETag is the file, and its body goes into the precache
  // under the headers the host has just sent. With no such copy Workbox downloads the file
  // as it always did. Either way the precache ends up with exactly what the host serves at
  // install time, body and headers, which is what cache: 'reload' gave. A file this phone
  // holds already is not downloaded again.
  //
  // The look into the browser's own cache is cache: 'only-if-cached', which by the standard
  // never goes to the network. Not every browser keeps to that: WebKit on Linux downloads
  // the file instead (measured Dec 27 2026, when every address was asked before one was
  // chosen: two documents per install). So the entry's own address is asked first and the
  // search stops at the first copy that is the file: in such a browser that first answer is
  // the file, one download, which is what Workbox would have made. An answer that is not
  // the file, and that the host made no earlier than its answer to the HEAD, did not come
  // out of a cache either (a deploy landed in between). The search stops there too, so a
  // browser like that downloads at most once here before Workbox does. Chrome keeps the
  // page of a visitor who came by a link on another site apart from what a worker may read:
  // nothing is found then, and the document is downloaded once, as an icon the page never
  // showed is.
  //
  // HEAD and not If-None-Match: the host's 304 carries none of the values that _headers
  // sets, the content security policy among them. A copy kept on a 304 would go on being
  // served under the headers of the day it was first downloaded, so a policy corrected in
  // _headers would not reach a phone until index.html itself changed. The HEAD gets eight
  // seconds: on a network that never answers one, the plain download still installs the app.
  //
  // This cannot put a different document in the precache: a copy is used only when it
  // carries the ETag the host has just given for /index.html. A shared place link whose
  // preview tags are rewritten on the way out (netlify/edge-functions/share-preview.js) is
  // sent with no ETag and nothing else a browser could check it by, and is never used. One
  // that the function passes on untouched is the plain file. The body is read whole before
  // it is stored: an empty one, or one that is not as long as the host says the file is,
  // is not used. No ETag from the host, no copy with it, a redirect, or any error: nothing
  // is returned, and Workbox downloads the file exactly as it did before.
  const isFile = (r, etag) => !!r && r.status === 200 && !r.redirected && r.headers.get('etag') === etag;
  const madeAt = (r) => Date.parse(r.headers.get('date') || '');
  async function headersNow(href) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 8000);
    try {
      return await fetch(href, { method: 'HEAD', cache: 'no-store', signal: stop.signal });
    } finally {
      clearTimeout(timer);
    }
  }
  async function heldCopy(precache, entryUrl, now, etag) {
    for (const key of await precache.keys()) {
      if (new URL(key.url).pathname !== entryUrl.pathname) continue;
      const copy = await precache.match(key);
      if (isFile(copy, etag)) return copy;
    }
    const held = [entryUrl.href];
    if (entryUrl.pathname === '/index.html') {
      for (const client of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) {
        const at = new URL(client.url);
        at.hash = '';
        if (isAppPage(at) && !held.includes(at.href)) held.push(at.href);
      }
    }
    let others = 0;
    for (const href of held) {
      const copy = await fetch(href, { cache: 'only-if-cached', mode: 'same-origin' }).catch(() => null);
      if (isFile(copy, etag)) return copy;
      if (!copy) continue;
      // Not the file: an older copy, or a place link. Let go of it. Made no earlier than the
      // HEAD's answer (or with no date to tell by), it was a download: stop. Four of them: stop.
      if (copy.body) copy.body.cancel().catch(() => {});
      if (!(madeAt(copy) < madeAt(now)) || ++others === 4) break;
    }
    return null;
  }
  workbox.precaching.addPlugins([{
    cachedResponseWillBeUsed: async ({ cacheName, request, cachedResponse, event }) => {
      if (cachedResponse || !event || event.type !== 'install') return cachedResponse;
      try {
        const entryUrl = new URL(request.url);
        entryUrl.search = '';
        const now = await headersNow(entryUrl.href);
        const etag = now.status === 200 && !now.redirected && now.headers.get('etag');
        if (!etag) return cachedResponse;
        const precache = await caches.open(cacheName);
        const copy = await heldCopy(precache, entryUrl, now, etag);
        if (!copy) return cachedResponse;
        const bytes = await copy.arrayBuffer();
        // content-length is the file's own length only when the host sends it as it is
        const length = !now.headers.get('content-encoding') && Number(now.headers.get('content-length'));
        if (!bytes.byteLength || (length && bytes.byteLength !== length)) return cachedResponse;
        const keep = new Response(bytes, { status: 200, headers: now.headers });
        await precache.put(request, keep.clone());
        return keep;
      } catch (e) {
        return cachedResponse;
      }
    }
  }]);

  // ---- Map tiles (OpenStreetMap + variants) ----
  workbox.routing.registerRoute(
    /^https:\/\/[a-c]\.tile\.openstreetmap\.org\//,
    new workbox.strategies.CacheFirst({
      cacheName: 'osm-tiles',
      plugins: [
        new workbox.cacheableResponse.CacheableResponsePlugin({ statuses: [0, 200] }),
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 800,
          maxAgeSeconds: 30 * 24 * 60 * 60,
          purgeOnQuotaError: true
        })
      ]
    })
  );

  // CartoDB / Esri / other tile providers (defensive, catches future tile swaps)
  workbox.routing.registerRoute(
    /^https:\/\/([a-d]?\.?(basemaps\.cartocdn|tile\.openstreetmap|tiles\.stadiamaps)\.[a-z]+|server\.arcgisonline\.com)\//,
    new workbox.strategies.CacheFirst({
      cacheName: 'map-tiles',
      plugins: [
        new workbox.cacheableResponse.CacheableResponsePlugin({ statuses: [0, 200] }),
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 800,
          maxAgeSeconds: 30 * 24 * 60 * 60,
          purgeOnQuotaError: true
        })
      ]
    })
  );

  // ---- Open-Meteo weather/forecast ----
  // NetworkFirst, NOT StaleWhileRevalidate. SWR answers from cache first, so a cold launch
  // was served the PREVIOUS payload: days old if the app hadn't been opened: while the app
  // stamped it as a fresh fetch. That is how every pin turned night-grey in daylight (the
  // sunrise/sunset in that payload was 3 days stale) and how old surf could read as current.
  // NetworkFirst with a short timeout keeps the offline story intact (cache is still the
  // fallback, and fetchLive already has its own 8s abort + SNAP path) while guaranteeing that
  // any usable connection yields today's conditions. Conditions are safety data: a slow
  // correct answer beats an instant stale one.
  workbox.routing.registerRoute(
    /^https:\/\/api\.open-meteo\.com\//,
    new workbox.strategies.NetworkFirst({
      networkTimeoutSeconds: 5,
      cacheName: 'open-meteo',
      plugins: [
        new workbox.cacheableResponse.CacheableResponsePlugin({ statuses: [0, 200] }),
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 50,
          maxAgeSeconds: 60 * 60
        })
      ]
    })
  );

  // ---- NOAA tides & currents ----
  workbox.routing.registerRoute(
    /^https:\/\/api\.tidesandcurrents\.noaa\.gov\//,
    new workbox.strategies.StaleWhileRevalidate({
      cacheName: 'noaa-tides',
      plugins: [
        new workbox.cacheableResponse.CacheableResponsePlugin({ statuses: [0, 200] }),
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 20,
          maxAgeSeconds: 6 * 60 * 60
        })
      ]
    })
  );

  // ---- Wikimedia images (beach photos) ----
  workbox.routing.registerRoute(
    /^https:\/\/upload\.wikimedia\.org\//,
    new workbox.strategies.CacheFirst({
      cacheName: 'wikimedia',
      plugins: [
        new workbox.cacheableResponse.CacheableResponsePlugin({ statuses: [0, 200] }),
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 200,
          maxAgeSeconds: 30 * 24 * 60 * 60,
          purgeOnQuotaError: true
        })
      ]
    })
  );

  // ---- Affiliate widgets (GetYourGuide, Viator): network-first so listings stay current ----
  workbox.routing.registerRoute(
    /^https:\/\/(widget\.getyourguide|www\.viator)\.com\//,
    new workbox.strategies.NetworkFirst({
      cacheName: 'affiliate',
      networkTimeoutSeconds: 3,
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 50,
          maxAgeSeconds: 24 * 60 * 60
        })
      ]
    })
  );

  // ---- Google Fonts (Fraunces + Inter) ----
  workbox.routing.registerRoute(
    /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
    new workbox.strategies.CacheFirst({
      cacheName: 'google-fonts',
      plugins: [
        new workbox.cacheableResponse.CacheableResponsePlugin({ statuses: [0, 200] }),
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 30,
          maxAgeSeconds: 365 * 24 * 60 * 60
        })
      ]
    })
  );

  // NOTE: /partner-config/*.json deliberately has NO route here: a fetch()
  // for JSON has request.destination "" so the app-shell route below never
  // matches, and it must stay that way: a stale partner config means stale
  // promos/affiliate IDs for a hotel. If a same-origin catch-all is ever
  // added, exclude /partner-config/ explicitly.
  // ---- Sales tools, signup pages + partner dashboards: always fresh ----
  // /jade*.html, /sales.html, and the /hotel-signup & /timeshare-signup pages change often
  // and must never render a stale build for Jade, Nick, or a prospect: NetworkFirst
  // (fetch fresh online, fall back to cache offline) instead of the StaleWhileRevalidate below.
  //
  // /d/<token> is matched by PREFIX, not by the .html alternation: _redirects rewrites
  // /d/* -> /d.html with a 200, so the pathname the SW actually sees is /d/<token> and a
  // "\.html$" pattern never fires. A partner's dashboard shows their QR codes, their plan and
  // their prices: a stale one hands them last week's artwork and last week's pricing.
  //
  // The creator surfaces are matched by PREFIX for the same reason as /d/, and it is not
  // hypothetical: _redirects maps /creator -> /creator-dash.html and /creator-print ->
  // /creator-print.html, so the pathname the SW sees is /creator and /creator-print. The
  // "creator-dash\.html$" alternation below only ever fired for someone who typed the .html
  // URL directly: every creator arriving at the canonical /creator was being served by the
  // app-shell SWR, i.e. the previous build. /^\/creator/ covers /creator, /creator-print,
  // /creators(.html) and /creator-terms in one.
  //
  // creator-kit.js is named explicitly because it is a `script`, and the app-shell route
  // below catches scripts too: a creator on a stale copy of the kit gets last week's QR
  // and artwork geometry with no visible sign anything is wrong.
  workbox.routing.registerRoute(
    ({ url }) => url.origin === self.location.origin && (
      /^\/d\//.test(url.pathname) ||
      /^\/creator/.test(url.pathname) ||
      url.pathname === '/join' || url.pathname === '/join.html' ||
      // CLEAN routes: _redirects rewrites these to .html, but the request URL the service
      // worker sees is the clean path, so the \.html$ list below never matches them. /join
      // was already fixed for exactly this reason; these are the same trap.
      /^\/(set-password|partner-terms|hotel|rental|fleet|townad|timeshare|concierge)$/.test(url.pathname) ||
      // OD-19, fifth recurrence of the same trap. These clean routes rewrite to .html
      // with a 200, so the pathname the SW sees has no .html and the alternation below
      // never fires. /demo/dashboard is the URL demoed on a live call; /p/ is a
      // partner's own co-brand page; /plan and /onboard are prospect-facing; /review is
      // the internal notes surface. All five were served from the app-shell cache.
      /^\/(plan|onboard|review)$/.test(url.pathname) ||
      // OD-19, sixth recurrence. /sales and /jade-sales rewrite to .html with a 200, so the
      // pathname here has no .html and the alternation below never fired. Worse than stale
      // for these two: their SALT/IV live in the wrapper and their ciphertext in a separate
      // .bin that carries no SW route, so a stale wrapper makes the password itself look wrong.
      /^\/(sales|sales-pipeline|jade-sales)$/.test(url.pathname) ||
      /^\/p\//.test(url.pathname) ||
      // /thanks/<slug>, the review pop up of a tour company, and the script of its dashboard: a stale one
      // would show last week's review link.
      /^\/thanks\//.test(url.pathname) || /^\/assets\/(store-tours|store-rentals|store-flow|store-home|store-notices|store-setup|store-import|rentals)\.js$/.test(url.pathname) ||
      // /@* rewrites to /at.html with a 200, so the pathname the worker sees is /@<handle>
      // and no \.html$ pattern fires. It is a creator's public page: stale means last
      // week's QR and artwork. Found by clean-route-freshness once it started probing
      // implicit clean URLs rather than only _redirects entries.
      /^\/@/.test(url.pathname) ||
      url.pathname === '/demo/dashboard' || /^\/demo\/dashboard\//.test(url.pathname) ||
      url.pathname === '/assets/creator-kit.js' ||
      // The Traffic strip on /sales. A stale copy would draw last deploy's layout
      // over this deploy's numbers, so it goes network first like the page.
      url.pathname === '/assets/sales-traffic.js' ||
      // Growth panels on /sales and the /sales-pipeline Traffic tab. Same reason as the pages above.
      url.pathname === '/assets/sales-growth.js' ||
      // Usage detail on /sales, laid out like ParcelSheet's usage page. Same reason as the pages above.
      url.pathname === '/assets/sales-detail.js' ||
      // Search, AI and rivals rankings on /sales and their snapshot. Same reason as the pages above.
      url.pathname === '/assets/sales-rankings.js' ||
      url.pathname === '/assets/sales-search.json' ||
      // Motion layer and hover previews on /sales. Same reason as the pages above.
      url.pathname === '/assets/sales-flow.js' ||
      (/^\/(jade[a-z-]*|sales|sales-pipeline|hotel-signup|car-signup|stay-close-signup|timeshare-signup|dashboard|setup|townad-demo|set-password|creators|creator-dash|creator-print)\.html$/.test(url.pathname)
       // OD-12: operators are given the CLEAN routes, whose pathname has no .html,
       // so they used to fall through to the stale-while-revalidate catch-all.
       || /^\/(hotel|timeshare|rental|concierge|fleet)$/.test(url.pathname))),
    new workbox.strategies.NetworkFirst({
      cacheName: "jade-pages",
      networkTimeoutSeconds: 4,
      plugins: [ new workbox.cacheableResponse.CacheableResponsePlugin({ statuses: [0, 200] }) ]
    })
  );

  // ---- Seller portal (/portal/ + /portal-demo/): always fresh ----
  // Same reasoning as the sales tools above. The portal is what a shop owner runs
  // their store from and what Jade demos to a prospect, so a stale app.js means
  // wrong prices, wrong plan gating, or wrong payout percentages on screen. The
  // app-shell StaleWhileRevalidate below would otherwise serve the previous build
  // on the first visit after every deploy.
  workbox.routing.registerRoute(
    ({ url }) => url.origin === self.location.origin && /^\/portal(-demo)?\//.test(url.pathname),
    new workbox.strategies.NetworkFirst({
      cacheName: "portal-pages",
      networkTimeoutSeconds: 4,
      plugins: [ new workbox.cacheableResponse.CacheableResponsePlugin({ statuses: [0, 200] }) ]
    })
  );

  // ---- Per-island data (/data/<slug>.js): runtime SWR, NOT precached ----
  // Deliberately kept out of the precache list so Kauaʻi-only visitors never download other
  // islands. Registered BEFORE the app-shell route (whose 'script' matcher would otherwise
  // catch these). STABLE cache name (no -vNN-date suffix) so the activate-time LEGACY_CACHE
  // purge does not delete it every deploy.
  workbox.routing.registerRoute(
    ({ url }) => url.origin === self.location.origin && /^\/data\/[a-z0-9_-]+\.js$/.test(url.pathname),
    new workbox.strategies.StaleWhileRevalidate({
      cacheName: 'island-data',
      plugins: [
        new workbox.cacheableResponse.CacheableResponsePlugin({ statuses: [0, 200] }),
        new workbox.expiration.ExpirationPlugin({ maxEntries: 8, maxAgeSeconds: 30 * 24 * 60 * 60 })
      ]
    })
  );

  // ---- App shell: same-origin HTML / JS / CSS / images / SVG ----
  // StaleWhileRevalidate so repeat opens are instant; a fresh deploy lands on next navigation.
  // Stable cache name: a deploy revalidates changed files in the background instead of
  // dumping the whole shell and forcing a cold re-download.
  //
  // WARM UP, first visit only. The page loads before this worker is in control, so the
  // pictures it already shows never passed through this route and were missing with no
  // signal: 18 broken icons on the first reopen. Once the worker takes control the page
  // sends the list of pictures and fonts it loaded from this site (index.html, next to
  // serviceWorker.register) as the CACHE_URLS message that Workbox's router listens for.
  // The router runs each address through the routes in this file, in order, as if the page
  // had asked for it. A request the router builds from an address has no destination, so in
  // that message, and only there, this route knows its files by their ending. The browser
  // already holds each one: the host answers 304 with no body.
  // Pictures and fonts only. Not a page, not a script, not island data, not /api/: nothing
  // that feeds a verdict gets into a cache any sooner than it did before.
  const WARM_FILE = /\.(?:webp|png|jpe?g|gif|svg|avif|ico|woff2?)$/;
  workbox.routing.registerRoute(
    ({ request, url, event }) =>
      url.origin === self.location.origin &&
      (['document', 'script', 'style', 'image', 'font'].includes(request.destination) ||
        (!!event && event.type === 'message' && request.destination === '' && WARM_FILE.test(url.pathname))),
    new workbox.strategies.StaleWhileRevalidate({
      cacheName: 'app-shell',
      plugins: [
        new workbox.cacheableResponse.CacheableResponsePlugin({ statuses: [0, 200] }),
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 60,
          maxAgeSeconds: 14 * 24 * 60 * 60
        }),
        // No signal, and this exact address was never cached: a QR code opened once is
        // /go/<island>, a shared link is /?island=..., and the first visit loaded before this
        // worker was in control. The app is one document for every island and every place
        // (isAppPage), so answer with the precached copy instead of the browser's error page.
        // Only then: this runs when the cache had nothing AND the network failed. With a
        // connection, or with a cached copy, this route answers exactly as it did before.
        {
          handlerDidError: async ({ request }) =>
            (request.mode === 'navigate' && isAppPage(new URL(request.url))
              ? workbox.precaching.matchPrecache('/index.html')
              : undefined)
        }
      ]
    })
  );
}

// Take control immediately on update: so a deploy doesn't require closing all tabs.
self.addEventListener('install', () => self.skipWaiting());

// One-time cleanup: reclaim space from OLD version-suffixed caches left by earlier
// deploys (e.g. "osm-tiles-v24-2026-06-21", "os-precache-v25-2026-06-22"). The dated
// -vNN-YYYY-MM-DD suffix is unique to the old scheme, so this never matches the new
// stable caches or Workbox's own precache.
const LEGACY_CACHE = /-v\d+-20\d\d-\d\d-\d\d$/;
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names.filter((n) => LEGACY_CACHE.test(n)).map((n) => caches.delete(n))
    );
    await self.clients.claim();
  })());
});
