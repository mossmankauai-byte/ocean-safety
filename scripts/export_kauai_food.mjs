// Prints the Kauaʻi restaurants, food trucks and bars as JSON by id, for build_kauai_lists.py. Each carries `open`: for every
// weekday (0 is Sunday) the half hours from 5 am on at which it is open for an hour more. They come from the app's own reader of
// a card's hours (_readHours and _openAt in index.html), so a list never calls a place open that the day plan calls shut.
import fs from 'fs';
import vm from 'vm';
const ix = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const grab = name => {
  const i = ix.indexOf(`let ${name}=[`);
  const j = ix.indexOf('\n];', i) + 2;
  return vm.runInNewContext('(' + ix.slice(i + name.length + 5, j) + ')');
};
const start = ix.indexOf('var _DOW=');
const end = ix.indexOf('\n}', ix.indexOf('function _openAt(', start)) + 2;
const openAt = vm.runInNewContext(ix.slice(start, end) + ';_openAt');
const HALF_HOURS = Array.from({ length: 42 }, (_, i) => 5 + i / 2);
const out = {};
for (const p of ['FOODS', 'FOOD_TRUCKS', 'DRINKS'].flatMap(grab)) {
  out[p.id] = { ...p, open: [0, 1, 2, 3, 4, 5, 6].map(d => (p.hours ? HALF_HOURS.filter(t => openAt(p.hours, d, t)) : [])) };
}
process.stdout.write(JSON.stringify(out));
