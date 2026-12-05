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
window.GH_CONFIG = { api: '', find: 'https://nominatim.openstreetmap.org/search', ask: 'https://gohawaii-api.oceansafe-hi.workers.dev/gh/chat', demoApi: 'https://gohawaii-demo.oceansafe-hi.workers.dev' };
// ChatGPT demo (backend-gohawaii/demo-setup.sh): ?backend=demo points this tab at the demo backend, which
// holds made up staff and test advisories only. ?backend=review goes back. Real staff never use it.
(function(c){
  try {
    var q = new URLSearchParams(location.search).get('backend');
    if(q === 'demo') sessionStorage.setItem('gh_backend', 'demo');
    if(q === 'review') sessionStorage.removeItem('gh_backend');
    if(!c.api && c.demoApi && sessionStorage.getItem('gh_backend') === 'demo'){ c.api = c.demoApi; c.demo = true; }
  } catch(e){}
})(window.GH_CONFIG);
