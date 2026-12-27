// Prints the family activities and farmers markets of all four islands as JSON, for
// build_place_pages.py. Maui, Oʻahu and Hawaiʻi Island come from data/<island>.js;
// Kauaʻi's ACTS and FMARKETS arrays live in index.html.
import fs from 'fs';
import vm from 'vm';
const root = new URL('..', import.meta.url).pathname;
const stub = new Proxy({}, { get: () => () => null });   // tour rules are not needed here
const out = {};
for (const k of ['maui', 'oahu', 'hawaii']) {
  const ctx = { ISLANDS: { [k]: {} }, RULES: stub };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(`${root}data/${k}.js`, 'utf8'), ctx);
  const d = ctx.ISLANDS[k].data || {};
  out[k] = { acts: d.acts || [], markets: d.fmarkets || [] };
}
const ix = fs.readFileSync(`${root}index.html`, 'utf8');
const grab = name => {
  const i = ix.indexOf(`let ${name}=[`);
  const j = ix.indexOf('\n];', i) + 2;
  return vm.runInNewContext('(' + ix.slice(i + name.length + 5, j) + ')');
};
out.kauai = { acts: grab('ACTS'), markets: grab('FMARKETS'), foods: grab('FOODS') };
// A place that is shut for a while and expected back keeps its record: its hours open with the words "Closed for now". Here it is
// marked `shut` and loses its tags, so no rainy day, kids, free or accessible list offers it. The app does the same in _shutNow.
for (const k of Object.keys(out)) out[k].acts = out[k].acts.map((a) => (/^closed for now/i.test(a.hours || '') ? { ...a, shut: true, tags: [] } : a));
process.stdout.write(JSON.stringify(out));
