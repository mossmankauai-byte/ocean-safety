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
process.stdout.write(JSON.stringify(out));
