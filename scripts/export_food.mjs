// Prints the food, drink and food truck records of Maui, Oʻahu and Hawaiʻi Island as JSON,
// for build_food_pages.py, and the shop and gallery records (local_crafts) for
// build_gift_pages.py. Reads data/<island>.js the same way export_places.mjs does.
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
  out[k] = { foods: d.foods || [], drinks: d.drinks || [], trucks: d.food_trucks || [], crafts: d.local_crafts || [] };
}
process.stdout.write(JSON.stringify(out));
