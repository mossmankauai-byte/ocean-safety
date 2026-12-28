// The State's water advisories for the daily job and for the four pages /hawaii/brown-water-advisory-<island>. The rule and the words are
// in scripts/state_water.inc.js, the answer of those pages in scripts/water_now.inc.js.
//
//   node scripts/water_now.mjs           reads {now, water: {island: answer of /api/water?island=, or null}} on stdin and prints
//                                        {pages: {island: {html, lead}}, beaches: {"/today/hanalei": {line, said, out}}}. An island that was
//                                        not read is in neither. line: the sentence for the box at the top of the beach page. said: the same
//                                        for its search description. out: the advisory closes the beach for swimming
//   node scripts/water_now.mjs --asset   writes assets/water-now.js, the answer for the browser
//   node scripts/water_now.mjs --check   exits 1 when assets/water-now.js is out of date
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const at = (f) => new URL('../' + f, import.meta.url), read = (f) => readFileSync(at(f), 'utf8');
const BEACHES = JSON.parse(read('netlify/functions/data/beaches.json')).beaches;
const ISLE = { kauai: ['Kauaʻi', '/today/'], maui: ['Maui', '/maui/today/'], oahu: ['Oʻahu', '/oahu/today/'], hawaii: ['Hawaiʻi Island', '/big-island/today/'] };
const NAMES = Object.fromEntries(Object.keys(ISLE).map((k) => [k, Object.fromEntries(BEACHES.filter((b) => b.island === k).map((b) => [b.id, b.name]))]));

const both = read('scripts/state_water.inc.js') + read('scripts/water_now.inc.js');
const ASSET = at('assets/water-now.js');
const asset = '// Written by scripts/water_now.mjs from scripts/state_water.inc.js, water_now.inc.js and water_now_live.inc.js. Do not edit here.\n(function(){\n'
  + `  var ISLE=${JSON.stringify(ISLE)},\n    NAMES=${JSON.stringify(NAMES)};\n` + (both + read('scripts/water_now_live.inc.js')).replace(/^\s*\/\/.*\n/gm, '') + '})();\n';
export const { waterNow, dohRead, dohFor, dohStop, dohDay, dohLine, dohSays, DOH_WORDS } = new Function('ISLE', 'NAMES', both + '; return { waterNow, dohRead, dohFor, dohStop, dohDay, dohLine, dohSays, DOH_WORDS };')(ISLE, NAMES);

// "Dec 27: State brown water advisory at Hanamaʻulu Beach and Niumalu Beach Park, Kauaʻi (read 4:36 PM HST). ", or nothing. Google shows
// its copy for about a week, so it has its date, only brown water is in it, and that there is none is never said.
export function lead(d, now) {
  const l = (dohRead(d, d.island, now) || []).concat(d.more || []).filter((a) => a.type === 'brown').sort((p, q) => ((p.posted || '') < (q.posted || '') ? 1 : -1));
  const t = (o) => new Date(Date.parse(d.at)).toLocaleString('en-US', { timeZone: 'Pacific/Honolulu', ...o }).replace(/\s/g, ' ');
  const wide = l.find((a) => a.wide), names = [...new Set(l.map((a) => a.place).filter(Boolean))], more = names.length > 4 ? names.length - 3 : 0;
  const where = wide ? `for all of ${ISLE[d.island][0]}${wide.posted ? ', posted ' + dohDay(wide.posted, now) : ''}`
    : `at ${more ? names.slice(0, 3).join(', ') + ` and ${more} more places` : names.join(', ').replace(/, ([^,]*)$/, ' and $1')}, ${ISLE[d.island][0]}`;
  return l.length && (wide || names.length) ? `${t({ month: 'short', day: 'numeric' })}: State brown water advisory ${where} (read ${t({ hour: 'numeric', minute: '2-digit' })} HST). ` : '';
}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  if (process.argv.includes('--asset')) writeFileSync(ASSET, asset);
  else if (process.argv.includes('--check')) {
    if (!existsSync(ASSET) || readFileSync(ASSET, 'utf8') !== asset) { console.log('out of date: assets/water-now.js. Run node scripts/water_now.mjs --asset'); process.exit(1); }
    console.log('assets/water-now.js is up to date');
  } else {
    const q = JSON.parse(readFileSync(0, 'utf8')), now = Date.parse(q.now), out = { pages: {}, beaches: {} };
    for (const [k, d] of Object.entries(q.water)) {
      const l = d && d.island === k && dohRead(d, k, now);
      if (!l) continue;
      out.pages[k] = { html: waterNow(d, now, false), lead: lead(d, now) };
      for (const b of BEACHES.filter((x) => x.island === k)) {
        const adv = dohFor(l, b.id);
        if (adv.length) out.beaches[ISLE[k][1] + b.id] = { line: adv.map((a) => dohLine(a, Date.parse(d.at))), said: adv.map((a) => DOH_WORDS[a.type][0] + (a.posted ? ' since ' + dohDay(a.posted, now) : '')), out: !!dohStop(adv, b.stream_mouth) };
      }
    }
    console.log(JSON.stringify(out));
  }
}
