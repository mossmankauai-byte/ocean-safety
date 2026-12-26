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
const CACHE_VERSION = 'v562-2026-12-27-tour-cards';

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
    { url: '/index.html',               revision: CACHE_VERSION },
    { url: '/manifest.webmanifest',     revision: CACHE_VERSION },
    { url: '/icons/favicon-32.png',     revision: CACHE_VERSION },
    { url: '/icons/apple-touch-icon.png', revision: CACHE_VERSION },
    { url: '/icons/pwa-192.png',        revision: CACHE_VERSION },
    { url: '/icons/pwa-512.png',        revision: CACHE_VERSION }
  ]);

  // The app is one document: /, /index.html and /go/<island> (the QR code address, which
  // _redirects rewrites to /index.html), each with any query string.
  const isAppPage = (url) => url.origin === self.location.origin &&
    (url.pathname === '/' || url.pathname === '/index.html' || url.pathname.startsWith('/go/'));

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
  workbox.routing.registerRoute(
    ({ request, url }) =>
      url.origin === self.location.origin &&
      ['document', 'script', 'style', 'image', 'font'].includes(request.destination),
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
