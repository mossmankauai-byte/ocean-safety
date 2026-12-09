// KILL SWITCH service worker. Do not deploy this by accident.
//
// Use only when the live sw.js itself is broken (the app will not load, or keeps serving a
// bad build even after a revert). Copy this file over /sw.js, push to main, and every visitor
// whose browser checks for a worker update (each page load, at most every 24 hours) gets this
// one. It clears every cache this site made, removes itself, and reloads open tabs from the
// network. After about 24 hours put the real sw.js back with a NEW, higher CACHE_VERSION.
// Steps: tools/rollback/README.md
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.map((n) => caches.delete(n)));
    await self.registration.unregister();
    const tabs = await self.clients.matchAll({ type: 'window' });
    tabs.forEach((c) => { try { c.navigate(c.url); } catch (e) {} });
  })());
});
