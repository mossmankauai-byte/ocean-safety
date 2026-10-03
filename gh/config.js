/* GoHawaii backend switch. Empty = review build: posts, places and sign-in stay in each browser,
 * and nothing is counted. Set api to the deployed gohawaii-api Worker (backend-gohawaii/README.md)
 * and the Dashboard signs staff in, every browser shares posts and place changes, and the app sends
 * visit totals. One line; nothing else changes. */
// Review mode for now (Nick, 2026-09-23): no sign-in, posts stay in each browser, nothing counted. The backend stays
// deployed; put its address back here (https://gohawaii-api.oceansafe-hi.workers.dev) to turn live data on again.
// find = the place search behind "Find" on the Dashboard's Places view (OpenStreetMap's Nominatim; its policy asks that
// we can switch it at any time without a software update). Empty hides Find; tapping the map still sets a pin.
// ask = the Ask chat on the Dashboard: the gohawaii-api Worker's /gh/chat route, which holds the model key. It works in the
// review build too (no sign-in); empty turns Ask off and the panel says so.
window.GH_CONFIG = { api: '', find: 'https://nominatim.openstreetmap.org/search', ask: 'https://gohawaii-api.oceansafe-hi.workers.dev/gh/chat' };
