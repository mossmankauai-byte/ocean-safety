#!/usr/bin/env node
/**
 * generate_island_guides.mjs — render /<island>/guide/<slug>.html pages, the
 * /<island>/guide/ index, and the 3 root pillar pages from
 * scripts/data/guide_content_<island>.json, faithful to the Kauaʻi guide template.
 *
 * Usage: node scripts/generate_island_guides.mjs <kauai|maui|oahu|hawaii> [--new-only]
 * --new-only writes only guide pages that do not exist yet, so pages that later
 * scripts have touched (titles, top beaches row) keep their edits. The index is
 * always rebuilt; run scripts/ctr_internal_links.py after to restore its row.
 * Idempotent; also appends any missing URLs to sitemap-<island>.xml.
 * Kauaʻi pages are never touched.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';

const island = process.argv[2];
const NEW_ONLY = process.argv.includes('--new-only');
// slug -> { label, path }. `island` is the ISLANDS.<slug> key used by ?island=; `PATH` is the
// URL directory. They differ for Hawaiʻi Island: the app slug is 'hawaii' but the public tree is
// /big-island/ — /hawaii/ is reserved for a state hub, so it must never be used here.
const ISLAND_META = {
  // Kauaʻi's first guides were written by hand and live at /guide/, not /kauai/guide/. This only adds pages next to them.
  kauai:  { label: 'Kauaʻi',         path: 'kauai', guide: 'guide', today: 'today' },
  maui:   { label: 'Maui',           path: 'maui' },
  oahu:   { label: 'Oʻahu',          path: 'oahu' },
  hawaii: { label: 'Hawaiʻi Island', path: 'big-island' },
};
if (!ISLAND_META[island]) { console.error('usage: generate_island_guides.mjs <kauai|maui|oahu|hawaii>'); process.exit(1); }
const LABEL = ISLAND_META[island].label;
const PATH  = ISLAND_META[island].path;
const GUIDE = ISLAND_META[island].guide || `${PATH}/guide`;
const BEACHES = ISLAND_META[island].today || `${PATH}/today`;
const SITE = 'https://oceansafety.app';
const BUILD_DATE = new Date(Date.now() - 36e6).toISOString().slice(0, 10); // today in Hawaiʻi, 10 hours behind UTC
const PAGES = JSON.parse(readFileSync(`scripts/data/guide_content_${island}.json`, 'utf8'));

const esc = (s) => String(s).replace(/&(?![a-z#0-9]+;)/g, '&amp;').replace(/</g, (m, o, str) => '<'); // body carries limited HTML; only escape stray ampersands
const escAttr = (s) => String(s).replace(/&(?![a-z#0-9]+;)/g, '&amp;').replace(/"/g, '&quot;');
const stripTags = (s) => String(s).replace(/<[^>]+>/g, '');
// Whole sentences from the intro, up to about 160 characters, so a search listing never ends mid sentence.
const descOf = (p) => {
  let out = '';
  for (const s of stripTags(p.intro).split(/(?<=[.!?])\s+/)) {
    if (out && out.length + 1 + s.length > 160) break;
    out = (out + ' ' + s).trim();
  }
  return out;
};

const SET_NAME = { itinerary: 'Plan your trip', seasonal: 'When to go & weather', wildlife: 'Wildlife & nature', logistics: 'Getting around & practical' };
const SET_ORDER = ['itinerary', 'seasonal', 'wildlife', 'logistics'];

const CSS = readFileSync('scripts/data/guide_template_kauai.html', 'utf8').match(/<style>([\s\S]*?)<\/style>/)[1];

function chrome(title, desc, canonical, crumb, bodyInner, jsonld) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#0f4c5c">
<title>${escAttr(title.length > 48 ? title : title + ' | OceanSafe')}</title>
<meta name="description" content="${escAttr(desc)}">
<link rel="canonical" href="${canonical}">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta property="og:type" content="article">
<meta property="og:title" content="${escAttr(title)}">
<meta property="og:description" content="${escAttr(desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE}/icons/og-image.png">
<meta property="og:site_name" content="OceanSafe">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${SITE}/icons/og-image.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<script type="application/ld+json">${JSON.stringify(jsonld)}</script>
<style>${CSS}</style>
<script src="/ph.js" defer></script>
<link rel="stylesheet" href="/assets/brand.css">
</head>
<body>
<div class="wrap">
<header class="top"><a href="/?island=${island}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>${LABEL} Visitor Guide</small></span></a></header>
<nav class="crumb">${crumb}</nav>
${bodyInner}
<footer><p><strong>OceanSafe</strong> is a free, no-login ${LABEL} visitor guide. We score ocean conditions from public data and never certify a beach as safe. Always check posted signs and county lifeguards before you get in the water.</p>
<p style="margin-top:8px"><a href="/${BEACHES}/">Beach conditions</a> &middot; ${existsSync(`${PATH}-travel-guide.html`) ? `<a href="/${PATH}-travel-guide">Travel guide</a> &middot; ` : ''}<a href="/${GUIDE}/">${LABEL} guides</a>${existsSync(`${BEACHES}/dangerous-beaches.html`) ? ` &middot; <a href="/${BEACHES}/dangerous-beaches">Dangerous beaches</a>` : ''} &middot; <a href="/?island=${island}">App</a></p></footer>
</div>
</body>
</html>
`;
}

function jsonldFor(p, canonical, crumbItems) {
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Article', headline: p.title, description: descOf(p), url: canonical,
      datePublished: BUILD_DATE, dateModified: BUILD_DATE,
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
      author: { '@id': SITE + '/#org' }, publisher: { '@id': SITE + '/#org' },
      isPartOf: { '@type': 'WebSite', name: 'OceanSafe', url: SITE + '/' } },
    { '@type': 'Organization', name: 'OceanSafe', url: SITE + '/', '@id': SITE + '/#org',
      logo: { '@type': 'ImageObject', url: SITE + '/icons/og-image.png' } },
    { '@type': 'BreadcrumbList', itemListElement: crumbItems.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) },
  ] };
}

function renderBody(p) {
  const facts = p.keyFacts && p.keyFacts.length ? `<div class="facts"><h2>Quick facts</h2><ul>${p.keyFacts.map(f => `<li>${f}</li>`).join('')}</ul></div>` : '';
  const secs = p.sections.map(s => {
    const body = /<(p|ul|ol)[ >]/.test(s.body) ? s.body : `<p>${s.body}</p>`;
    return `<section class="sec"><h2>${s.h2}</h2>${body}</section>`;
  }).join('');
  const notes = p.cautions && p.cautions.length ? `<div class="notes"><h2>Before you go</h2><ul>${p.cautions.map(c => `<li>${c}</li>`).join('')}</ul></div>` : '';
  const cta = `<a class="cta" href="/?island=${island}">See beach conditions today on the OceanSafe map →<small>Today's ocean conditions for ${/-open-today$/.test(p.slug) ? `the ${LABEL} beaches OceanSafe lists` : `every ${LABEL} beach`}, free and no signup</small></a>`;
  const chips = (p.internalLinks || []).map(l => `<a class="chip" href="${l.href}">${l.label}</a>`).join('');
  const cross = chips ? `<div class="crosslinks"><div class="lbl">Related guides &amp; conditions</div><div class="chips">${chips}</div></div>` : '';
  const srcs = (p.sources || []).filter(s => /^https?:/.test(s));
  const src = srcs.length ? `<details class="src"><summary>Sources</summary><ul>${srcs.map(u => `<li><a href="${u}" target="_blank" rel="noopener nofollow">${u.replace(/^https?:\/\//, '').slice(0, 70)}</a></li>`).join('')}</ul></details>` : '';
  return `<h1>${p.title}</h1>\n<p class="intro">${p.intro}</p>\n${facts}\n${secs}\n${notes}\n${cta}\n${cross}\n${src}`;
}

mkdirSync(`${GUIDE}`, { recursive: true });
const urls = [];
for (const p of PAGES) {
  const isPillar = p.set === 'pillar';
  const canonical = isPillar ? `${SITE}/${p.slug}` : `${SITE}/${GUIDE}/${p.slug}`;
  const crumb = isPillar
    ? `<a href="/?island=${island}">Home</a> &rsaquo; ${stripTags(p.title).split(':')[0]}`
    : `<a href="/?island=${island}">Home</a> &rsaquo; <a href="/${GUIDE}/">${LABEL} Guides</a> &rsaquo; ${stripTags(p.title).split(':')[0]}`;
  const crumbItems = isPillar
    ? [['Home', SITE + '/'], [stripTags(p.title).split(':')[0], canonical]]
    : [['Home', SITE + '/'], [`${LABEL} Guides`, `${SITE}/${GUIDE}/`], [stripTags(p.title).split(':')[0], canonical]];
  const out = isPillar ? `${p.slug}.html` : `${GUIDE}/${p.slug}.html`;
  let body = renderBody(p);
  if (p.slug === `${island}-beaches`) {   // the dated answer under the title is written by scripts/prerender_conditions.py. Keep what is there.
    const was = existsSync(out) ? readFileSync(out, 'utf8').match(/<div id="island-summary">[\s\S]*?<\/div><!--\/island-summary-->/) : null;
    body = body.replace('</h1>\n', () => '</h1>\n' + (was ? was[0] : '<div id="island-summary"></div><!--/island-summary-->') + '\n');
  }
  const html = chrome(p.title, descOf(p), canonical, crumb, body, jsonldFor(p, canonical, crumbItems));
  urls.push(canonical);
  if (NEW_ONLY && existsSync(out)) continue;
  writeFileSync(out, html);
  console.log('wrote', out);
}

if (island === 'kauai') {
  // The hand written index stays. Each new guide gets a row in its group.
  const file = `${GUIDE}/index.html`;
  let ix = readFileSync(file, 'utf8');
  for (const p of PAGES) {
    const href = `/${GUIDE}/${p.slug}`;
    if (ix.includes(`href="${href}"`)) continue;
    const at = ix.indexOf(`<h2>${SET_NAME[p.set].replace('&', '&amp;')}</h2>`);
    const end = ix.indexOf('</div>', at);
    if (at < 0) throw new Error(`no group for ${p.slug} on ${file}`);
    ix = `${ix.slice(0, end)}<a class="row" href="${href}"><span class="nm">${p.title}</span><span class="ar">→</span></a>${ix.slice(end)}`;
  }
  writeFileSync(file, ix);
} else {
// guide index
const guides = PAGES.filter(p => p.set !== 'pillar');
const grps = SET_ORDER.map(set => {
  const rows = guides.filter(p => p.set === set).map(p => `<a class="row" href="/${GUIDE}/${p.slug}"><span class="nm">${p.title}</span><span class="ar">→</span></a>`).join('');
  return rows ? `<div class="grp"><h2>${SET_NAME[set].replace('&', '&amp;')}</h2>${rows}</div>` : '';
}).join('');
const idxTitle = `${LABEL} Travel Guides: Itineraries, Seasons, Wildlife & Logistics`;
const idxDesc = `Plain, honest guides to planning a ${LABEL} trip: itineraries, when to come, wildlife rules, and the practical things nobody tells you. Free, no ads, no signup.`;
const idxCanonical = `${SITE}/${GUIDE}/`;
const idxBody = `<h1>${LABEL} Travel Guides</h1>\n<p class="intro">${idxDesc}</p>\n<style>.grp{margin:0 0 22px}.grp h2{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#0f4c5c;margin:0 0 8px}.row{display:flex;justify-content:space-between;align-items:center;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px 14px;margin-bottom:8px;text-decoration:none}.row .nm{font-size:14.5px;font-weight:600;color:#1c1c1c}.row .ar{color:#0f4c5c}</style>\n${grps}\n<a class="cta" href="/?island=${island}">See beach conditions today on the OceanSafe map →<small>Today's ocean conditions for every ${LABEL} beach, free</small></a>`;
writeFileSync(`${GUIDE}/index.html`, chrome(idxTitle, idxDesc, idxCanonical,
  `<a href="/?island=${island}">Home</a> &rsaquo; ${LABEL} Guides`, idxBody,
  jsonldFor({ title: idxTitle, intro: idxDesc, sections: [] }, idxCanonical, [['Home', SITE + '/'], [`${LABEL} Guides`, idxCanonical]])));
urls.push(idxCanonical);
console.log('wrote', `${GUIDE}/index.html`);
}

// sitemap append (idempotent)
// Maui and Oʻahu have no island sitemap, so their guides go in the main one.
const smFile = existsSync(`sitemap-${PATH}.xml`) ? `sitemap-${PATH}.xml` : 'sitemap.xml';
if (existsSync(smFile)) {
  let sm = readFileSync(smFile, 'utf8');
  let added = 0;
  for (const u of urls) {
    if (!sm.includes(`<loc>${u}</loc>`)) { sm = sm.replace('</urlset>', `<url><loc>${u}</loc><lastmod>${BUILD_DATE}</lastmod></url>\n</urlset>`); added++; }
  }
  writeFileSync(smFile, sm);
  console.log(`${smFile}: +${added} URLs`);
}
console.log(`DONE ${island}: ${PAGES.length} pages + index`);
