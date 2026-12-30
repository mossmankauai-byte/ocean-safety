#!/usr/bin/env node
/**
 * build_island_landing.mjs: render /<path>/index.html, an island's front door.
 *
 * The hand-written version of this page linked 6 of 28 beach pages, 0 of 15 guides and 0 of 3
 * pillars. Every guide the island shipped was orphaned from its own landing page. Generating it
 * from the same sources the rest of the tree uses means the front door cannot fall behind the
 * content again, and it cannot quote a safety line the dataset no longer says.
 *
 * Sources of truth:
 *   data/<slug>.js                          beaches, regions, warning_only, lifeguard, tips
 *   <today hub>/index.html                  Kauaʻi only: its beaches live inline in index.html, so the
 *                                           coast groups are read from the hub the today builder wrote
 *   scripts/data/guide_content_<slug>.json  the guides and pillars
 *   the page trees on disk                  a family (lists, near, food, trails...) is linked only if it exists
 *
 * Chrome, CSS and markup classes are reused verbatim from the existing page, or from
 * big-island/index.html when the island has no landing yet. No new styles.
 *
 * /kauai, /maui and /oahu used to rewrite to the app shell. The map now opens at /go/<slug>.
 * A visit that carries a query string (a partner or deep link) or comes from the installed
 * app is passed straight through to the map, so those links keep working.
 *
 * Usage: node scripts/build_island_landing.mjs <kauai|maui|oahu|hawaii> [--write]
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'fs';

const island = process.argv[2];
const WRITE = process.argv.includes('--write');
const META = {
  kauai:  { label: 'Kauaʻi',         path: 'kauai',      today: 'today',            guide: 'guide', season: 'kauai' },
  maui:   { label: 'Maui',           path: 'maui',       today: 'maui/today',       guide: 'maui/guide', season: 'maui' },
  oahu:   { label: 'Oʻahu',          path: 'oahu',       today: 'oahu/today',       guide: 'oahu/guide', season: 'oahu' },
  hawaii: { label: 'Hawaiʻi Island', path: 'big-island', today: 'big-island/today', guide: 'big-island/guide', season: 'big-island' },
};
if (!META[island]) { console.error('usage: build_island_landing.mjs <kauai|maui|oahu|hawaii> [--write]'); process.exit(1); }
const { label: LABEL, path: PATH, today: TODAY, guide: GUIDE, season: SEASON } = META[island];
const SITE = 'https://oceansafety.app';
const OUT = `${PATH}/index.html`;

// ── data ──────────────────────────────────────────────────────────────────────
const hub = readFileSync(`${TODAY}/index.html`, 'utf8');
let beaches = null;                                   // null on Kauaʻi: no data file to read
if (existsSync(`data/${island}.js`)) {
  const src = readFileSync(`data/${island}.js`, 'utf8');
  const stub = new Proxy({}, { get: () => (() => () => false) });
  const w = { ISLANDS: { [island]: {} } };
  beaches = new Function('window', 'ISLANDS', 'RULES', src + `\nreturn ISLANDS.${island}.data;`)(w, w.ISLANDS, stub).beaches;
  // Count only the beaches that have a today page on disk: the copy says "beach pages".
  beaches = beaches.filter(b => existsSync(`${TODAY}/${b.id}.html`));
}
// The coast groups as the today hub lists them: [heading, number of beach pages].
const hubGroups = [...hub.matchAll(/<div class="grp"><h2>([^<]+)<\/h2>([\s\S]*?)(?=<div class="grp">|<a class="cta"|<footer)/g)]
  .map(m => [m[1], new Set([...m[2].matchAll(new RegExp(`href="/${TODAY}/([a-z0-9_]+)"`, 'g'))].map(x => x[1]).filter(id => existsSync(`${TODAY}/${id}.html`))).size])
  .filter(g => !/lifeguard tower|hazard warning/.test(g[0]) && g[1]);
const pageCount = beaches ? beaches.length : hubGroups.reduce((n, g) => n + g[1], 0);

const gp = `scripts/data/guide_content_${island}.json`;
const pages = existsSync(gp) ? JSON.parse(readFileSync(gp, 'utf8')) : [];
const guides = pages.filter(p => p.set !== 'pillar');
const pillars = pages.filter(p => p.set === 'pillar');

// Region headings must match the ones already on <path>/today/index.html.
// The third field is the coast page under <path>/beaches/, linked when the file exists.
const REGION_HEADS = {
  hawaii: [['Kona', 'Kona (West)', 'kona-beaches'], ['Kohala', 'Kohala (North)', 'kohala-coast-beaches'],
           ['Hilo/Puna', 'Hilo & Puna (East)', 'hilo-puna-beaches'], ['Kaʻū', 'Kaʻū (South)', 'kau-beaches']],
  maui:   [['West Maui', 'West Maui', 'west-maui-beaches'], ['South Maui', 'South Maui', 'south-maui-beaches'],
           ['North Shore', 'North Shore', 'north-shore-maui-beaches'], ['East/Hāna', 'East Maui & Hāna', 'east-maui-hana-beaches']],
  oahu:   [['South Shore', 'South Shore', 'south-shore-oahu-beaches'], ['North Shore', 'North Shore', 'north-shore-oahu-beaches'],
           ['Windward', 'Windward (East)', 'windward-oahu-beaches'], ['Leeward', 'Leeward (West)', 'leeward-oahu-beaches']],
  kauai:  [['North Shore', 'North Shore', 'north-shore-kauai-beaches'], ['East Side', 'East Side', 'east-side-kauai-beaches'],
           ['South Shore', 'South Shore & Poʻipū', 'poipu-south-shore-kauai-beaches'], ['West Side', 'West Side', 'west-side-kauai-beaches']],
};
const SET_NAME = { itinerary: 'Plan your trip', seasonal: 'When to go & weather',
                   wildlife: 'Wildlife & ocean life', logistics: 'Getting around & practical' };
const SET_ORDER = ['itinerary', 'seasonal', 'wildlife', 'logistics'];

const esc = (s) => String(s).replace(/&(?![a-z#0-9]+;)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escA = (s) => esc(s).replace(/"/g, '&quot;');

const row = (href, name, desc, cls = '') =>
  `<a class="row${cls ? ' ' + cls : ''}" href="${href}"><div class="nm">${esc(name)}</div><div class="d">${esc(desc)}</div></a>`;

const warnCount = beaches ? beaches.filter(b => b.warning_only).length : 0;
const guardCount = beaches ? beaches.filter(b => b.lg && b.lg !== 'none').length : 0;

// ── regions ───────────────────────────────────────────────────────────────────
const regionRows = (REGION_HEADS[island] || []).map(([r, head, coast]) => {
  const href = existsSync(`${PATH}/beaches/${coast}.html`) ? `/${PATH}/beaches/${coast}` : `/${TODAY}/`;
  const plural = (n) => `${n} beach page${n === 1 ? '' : 's'}`;
  if (!beaches) {
    const g = hubGroups.find(x => x[0] === r);
    return g ? row(href, head, plural(g[1])) : '';
  }
  const inR = beaches.filter(b => b.r === r);
  if (!inR.length) return '';
  const wo = inR.filter(b => b.warning_only).length;
  const lg = inR.filter(b => b.lg && b.lg !== 'none').length;
  const bits = [plural(inR.length)];
  if (wo) bits.push(`${wo} to watch from shore`);
  bits.push(lg ? `${lg} lifeguarded` : 'no lifeguard on this coast');
  return row(href, head, bits.join(' · '));
}).join('');

// ── page families ─────────────────────────────────────────────────────────────
// Each is linked only when its file is on disk, so the front door never points at a tree
// the island has not shipped.
const has = (f) => existsSync(f);
const h1Of = (f) => { const m = readFileSync(f, 'utf8').match(/<h1[^>]*>([\s\S]*?)<\/h1>/); return m ? m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").trim() : null; };
const listRows = has(`${PATH}/best`) ? readdirSync(`${PATH}/best`).filter(f => f.endsWith('.html') && f !== 'index.html').sort()
  .map(f => row(`/${PATH}/best/${f.replace('.html', '')}`, h1Of(`${PATH}/best/${f}`) || f, '').replace('<div class="d"></div>', '')).join('') : '';
const fam = (file, href, name, desc) => has(file) ? row(href, name, desc).replace('<div class="d"></div>', '') : '';
const seasonRows =
  fam(`${GUIDE}/${SEASON}-weather-month-by-month.html`, `/${GUIDE}/${SEASON}-weather-month-by-month`, `${LABEL} weather, month by month`, 'Rain, wind and water temperature through the year.') +
  fam(`${GUIDE}/${SEASON}-surf-season-when-each-shore-is-calm.html`, `/${GUIDE}/${SEASON}-surf-season-when-each-shore-is-calm`, `${LABEL} surf seasons by shore`, 'Which coast gets swell in which months.') +
  fam(`seasons/${SEASON}-beaches-in-winter.html`, `/seasons/${SEASON}-beaches-in-winter`, `${LABEL} beaches in winter`, '') +
  fam(`seasons/${SEASON}-beaches-in-summer.html`, `/seasons/${SEASON}-beaches-in-summer`, `${LABEL} beaches in summer`, '');
const moreRows =
  fam(`${PATH}/beaches/index.html`, `/${PATH}/beaches/`, `${LABEL} beaches by coast`, 'Each coast, with rip currents and the box jellyfish calendar.') +
  fam(`${PATH}/near/index.html`, `/${PATH}/near/`, `Beaches near where you are staying`, 'By resort area, airport and cruise port.') +
  fam(`${PATH}/trails/index.html`, `/${PATH}/trails/`, `${LABEL} trails`, 'Coastal and inland hikes.') +
  fam(`${PATH}/activities/index.html`, `/${PATH}/activities/`, `${LABEL} activities`, 'Tours and things to book.') +
  fam(`${PATH}/markets/index.html`, `/${PATH}/markets/`, `${LABEL} farmers markets`, 'By day of the week.') +
  fam(`${PATH}/food/index.html`, `/${PATH}/food/`, `${LABEL} food`, 'Where to eat near the beach.');
// What a storm left closed, near the top of its island's page while the guide is there.
const stormRow = island === 'kauai' ? fam('guide/kauai-after-hurricane-lowell.html', '/guide/kauai-after-hurricane-lowell',
  'What is open on Kauaʻi after Hurricane Lowell', 'The beaches, parks, trails and hotels that are still closed, and the one lane road past Hanalei.') : '';
// Statewide pages whose answer changes by the day, plus this island's two tide stations.
const DAILY_SLUG = island === 'hawaii' ? 'big-island' : island;
const tideRows = has('hawaii') ? readdirSync('hawaii').filter(f => f.startsWith('tide-times-') && f.endsWith(`-${DAILY_SLUG}.html`)).sort()
  .map(f => row(`/hawaii/${f.replace('.html', '')}`, h1Of(`hawaii/${f}`) || f, 'High and low tides from the NOAA station.')).join('') : '';
const snorkelRows = has(`${PATH}/beaches`) ? readdirSync(`${PATH}/beaches`).filter(f => f.endsWith('-snorkel-conditions-today.html'))
  .map(f => row(`/${PATH}/beaches/${f.replace('.html', '')}`, `${LABEL} snorkel conditions today`, 'Today\'s waves, wind and rain at the snorkel beaches.')).join('') : '';
const dailyRows = snorkelRows +
  fam(`hawaii/beach-closures-${DAILY_SLUG}.html`, `/hawaii/beach-closures-${DAILY_SLUG}`, `Beach closures today, ${LABEL}`, 'Which beach parks are closed or open only in part, and who says so.') +
  fam('hawaii/open-on-holidays.html', '/hawaii/open-on-holidays', 'Open on holidays: sights, shops and buses', 'New Year\'s Day, Thanksgiving and Christmas Day on all four islands, with the dates of the State holidays.') +
  fam(`${DAILY_SLUG}/beach-map.html`, `/${DAILY_SLUG}/beach-map`, `${island === 'hawaii' ? 'Big Island' : LABEL} beach map to print`, 'Every beach on one page, with the lifeguard towers marked. PDF or picture, free.') +
  fam('hawaii/high-surf-warning-today.html', '/hawaii/high-surf-warning-today', 'High surf warning today: which shores', 'Every alert in effect, the shores it names, when it ends and the beaches it covers.') +
  fam(`hawaii/brown-water-advisory-${DAILY_SLUG}.html`, `/hawaii/brown-water-advisory-${DAILY_SLUG}`, `Brown water advisory, ${LABEL}`, 'Every advisory open on the State\'s list, and the beaches named on it most often.') +
  fam('hawaii/box-jellyfish-calendar.html', '/hawaii/box-jellyfish-calendar', 'Box jellyfish calendar', 'The moon windows for the next 12 months.') +
  tideRows;

// A linked title that claims the whole coastline ("each shore", "every shore")
// is shown by its first half only. The page it links to keeps its own title.
const shortLabel = t => /\b(each|every) shore\b/i.test(t) ? t.split(':')[0].trim() : t;

// ── guides ────────────────────────────────────────────────────────────────────
const guideBlocks = SET_ORDER.map(set => {
  const inSet = guides.filter(p => p.set === set);
  if (!inSet.length) return '';
  return `<h2 class="sh">${esc(SET_NAME[set])}</h2>` +
    inSet.map(p => row(`/${GUIDE}/${p.slug}`, shortLabel(p.title), p.targetQuery ? '' : '')
      .replace('<div class="d"></div>', '')).join('');
}).join('');

const pillarRows = pillars.map(p =>
  row(`/${p.slug}`, p.title.split(':')[0], shortLabel(p.title) === p.title ? p.title.split(':').slice(1).join(':').trim() : '')
    .replace('<div class="d"></div>', '')).join('');

const desc = `Today's surf, wind and lifeguard information on ${pageCount} ${LABEL} beach pages: readings by coast, the beaches to watch from shore, beach lists and trip guides.`;
const FULL = `${LABEL} Beaches Today: Conditions, Lifeguards & Guides`;
const TITLE = FULL.length > 60 ? FULL.replace(' & ', ', ') : FULL;   // 60 characters at most (scripts/check_onpage.py)

const MODIFIED = ((existsSync(OUT) ? readFileSync(OUT, 'utf8') : '').match(/"dateModified":"([0-9-]{10})"/) || [])[1] || new Date(Date.now() - 36e6).toISOString().slice(0, 10); // today in Hawaiʻi, 10 hours behind UTC

const jsonld = {
  '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', name: TITLE, url: `${SITE}/${PATH}/`, dateModified: MODIFIED,
      description: desc, isPartOf: { '@type': 'WebSite', name: 'OceanSafe', url: SITE + '/' },
      about: { '@type': 'Place', name: LABEL } },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' },
      { '@type': 'ListItem', position: 2, name: LABEL, item: `${SITE}/${PATH}/` }] },
  ],
};

// CSS + head are lifted verbatim from the page being replaced, so nothing about the brand moves.
const prev = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
const CSS = (prev || readFileSync('big-island/index.html', 'utf8')).match(/<style>([\s\S]*?)<\/style>/)[1];
// The dated island summary is written by scripts/prerender_conditions.py each morning. Keep what is there.
const SUMMARY = (prev.match(/<div id="island-summary">[\s\S]*?<\/div><!--\/island-summary-->/) || ['<div id="island-summary"></div><!--/island-summary-->'])[0];

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#0f4c5c">
<title>${escA(TITLE)}</title>
<meta name="description" content="${escA(desc)}">
<link rel="canonical" href="${SITE}/${PATH}/">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta property="og:title" content="${escA(TITLE)} | OceanSafe">
<meta property="og:description" content="${escA(desc)}">
<meta property="og:url" content="${SITE}/${PATH}/">
<meta property="og:image" content="${SITE}/icons/og-image.png">
<meta property="og:site_name" content="OceanSafe">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<script type="application/ld+json">${JSON.stringify(jsonld)}</script>
<script>(function(){try{var q=location.search,a=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone;if(q||a)location.replace('/go/${island}'+q+location.hash)}catch(e){}})();</script>
<script src="/ph.js" defer></script>
<style>${CSS}</style>
<link rel="stylesheet" href="/assets/brand.css">
</head>
<body><div class="wrap"><header class="top"><a href="/${PATH}/"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>${esc(LABEL)} Beaches</small></span></a></header><nav class="crumb"><a href="/">Home</a> &rsaquo; ${esc(LABEL)}</nav><h1>${esc(LABEL)} beaches and ocean conditions today</h1><p class="intro">A free, no-login guide to ${esc(LABEL)}'s ocean: today's readings and ${pageCount} beach pages.${guardCount ? ` ${guardCount} have a lifeguard tower.` : ''} We report conditions and facts. We do not call a beach safe.</p>${SUMMARY}<a class="cta" href="/go/${island}">Open the live ${esc(LABEL)} map →</a><h2 class="sh">Know before you go</h2>${row(`/${TODAY}/`, `${LABEL} beach conditions today`, `Wave height, wind and lifeguard hours, by beach and by coast.`)}${row(`/${TODAY}/dangerous-beaches`, `${LABEL} beaches to watch from shore`, `The beaches that carry a warning, and why.`, 'warn')}${stormRow}<h2 class="sh">By coast</h2>${regionRows}${listRows ? `<h2 class="sh">Beach lists</h2>${listRows}` : ''}${dailyRows ? `<h2 class="sh">Check today</h2>${dailyRows}` : ''}${seasonRows ? `<h2 class="sh">By season</h2>${seasonRows}` : ''}${moreRows ? `<h2 class="sh">More on ${esc(LABEL)}</h2>${moreRows}` : ''}${guideBlocks}${pillarRows ? `<h2 class="sh">Start here</h2>${pillarRows}` : ''}<footer><p><strong>OceanSafe</strong>: a free ocean conditions guide. We never certify a beach as safe.</p><p style="margin-top:8px"><a href="/${TODAY}/">Conditions</a> &middot; <a href="/${TODAY}/dangerous-beaches">Watch from shore</a>${has(`${GUIDE}/index.html`) ? ` &middot; <a href="/${GUIDE}/">${esc(LABEL)} guides</a>` : ''} &middot; <a href="/go/${island}">Map</a> &middot; <a href="/kauai/">Kauaʻi</a> &middot; <a href="/oahu/">Oʻahu</a> &middot; <a href="/maui/">Maui</a> &middot; <a href="/big-island/">Hawaiʻi Island</a></p><p style="margin-top:8px"><a href="/embed/">Free widget for your site</a> &middot; <a href="/assistant">Ask in ChatGPT or Claude</a> &middot; <a href="/rentals">Kauaʻi gear rentals</a> &middot; <a href="/hi/">हिन्दी</a> &middot; <a href="/press">Press</a></p></footer></div></body>
</html>
`;

const changed = html !== prev;
console.log(`  ${OUT}: ${changed ? 'CHANGED' : 'unchanged'}  ${prev.length} -> ${html.length} bytes`);
console.log(`  beaches ${pageCount} (${warnCount} watch-from-shore, ${guardCount} guarded)` +
  ` · regions ${(REGION_HEADS[island] || []).length} · guides ${guides.length} · pillars ${pillars.length}`);
if (WRITE) { writeFileSync(OUT, html); console.log(`  WROTE ${OUT}`); }
else console.log('  dry-run: pass --write to apply');
