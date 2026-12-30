#!/usr/bin/env node
// Local test for the link preview edge function (netlify/edge-functions/share-preview.js).
// No network: the place pages it reads are mocked first, then every real beach, trail,
// activity and market page in the repo is run through it. The app page is the real index.html.
// Run from the repo root:  node tests/share-preview/run.mjs
//
// It fails when a preview could mislead or the function could hurt the app page:
// a wave or wind number in a preview, an open days note shown on another day than the page's
// own, a surf alert named on a beach the app does not mark for it (tests/nws/expected.json,
// fourteen past days on every beach) or left out where it does, one that starts within 24 hours or
// follows the one in force left out, a flood warning or advisory named at a place outside the area
// it covers or left out inside it (six made up days in tests/nws/flood.json), a State water advisory (brown water, bacteria, sewage)
// named at a beach it is not for or left out where it is, a trail or an activity by the sea without the surf alert its card in the
// app names, a beach shared from the Family tab without the preview of its own page, a midnight written "12 AM", a preview that changes with
// how the link was sent, the word "safe" as a verdict, "open" written as anything but a dated
// open days note, a dash character, text from the link echoed into the page, any byte of the
// app page changed outside the preview tags, or a slow or failing lookup holding the page back.
// It also fails when the pages the preview reads change shape: the daily job's dated
// sentence (scripts/prerender_conditions.py, desc_lead), or the name and map link each
// place page gives for itself in its JSON-LD.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SITE = 'https://oceansafety.app';
const NOW = new Date('2026-12-22T00:30:00Z');   // 2:30 PM on Dec 21 in Hawaii

const failures = [];
let checks = 0;
function check(ok, where, msg) { checks++; if (!ok) failures.push(`${where}: ${msg}`); return ok; }

const { default: handler, previewFor, parseLead, placesIn, ownWords, hawaiiToday, rewrite, rewriteHead, cleanLink, config } =
  await import(path.join(ROOT, 'netlify/edge-functions/share-preview.js'));

// ── mocked beach and place pages, in the shape the real ones have ──
// place is [name, map link query] as the page's JSON-LD gives them. A page about no single
// place (an index, a list) has none.
const ldOf = (place) => place ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage', name: 'A page name that is not the place', about: { '@type': 'Place', name: place[0], hasMap: `${SITE}/?${place[1]}` } }, { '@type': 'WebPage', name: 'National Weather Service Honolulu', url: 'https://www.weather.gov/hfo/' }] })}</script>` : '';
const attr = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
// The dated sentence sits in the search description. The page's own preview text goes without it here, so a
// reading or an open day that turns up in a preview can only have come from the search description.
const cutLead = (t) => t.replace(/^[A-Z][a-z]{2} \d{1,2}[ :(].*? HST\)\. /, '');
const page = (title, desc, image, place) => `<!DOCTYPE html><html><head><title>${attr(title)}</title>
<meta name="description" content="${attr(desc)}">
<meta property="og:title" content="${attr(title)}">
<meta property="og:description" content="${attr(cutLead(desc))}">
<meta property="og:image" content="${image}">
${ldOf(place)}</head><body></body></html>`;
// What real pages say after the dated sentence. Swimming beaches all carry the stock line.
const TAIL = 'Swimming conditions today: live waves, wind, known hazards and lifeguard hours, checked against NWS alerts. Readings, not a safety verdict.';
const HANAUMA_SAYS = "Is Hanauma Bay open today? Open Wednesday to Sunday, entry 6:45 a.m. to 1:30 p.m.; closed Mondays, Tuesdays, Christmas and New Year's Day (City and County of Honolulu). Live waves, wind and lifeguard hours, South Shore, Oʻahu. Readings, not a safety verdict.";
const QUEENS_SAYS = "Is Queen's Bath open today? The County of Kauaʻi locks the access gate through winter and on high surf days, and a locked gate means stay out. Live waves, wind and NWS alerts for this lava ledge in Princeville, North Shore, Kauaʻi. Readings, not a safety verdict.";
const POLIHALE_SAYS = "Polihale State Park is not a swimming beach. Brutal shorebreak, no lifeguard, no easy rescue, and multiple deaths. Sunset and stargazing only. Stay out of the water entirely. See today's live conditions, our score, and a calmer beach nearby.";
const LUMAHAI_SAYS = "Lumahaʻi Beach is not a swimming beach. Strong shorebreak and currents with no safe entry and multiple drownings. It's a place to photograph from the sand, not to swim. See today's live conditions, our score, and a calmer beach nearby.";
const PAGES = {
  '/today/hanalei': page('Hanalei Bay Today: Live Surf and Swim Conditions, Kauaʻi', `${TAIL}`, `${SITE}/og/beaches/kauai/hanalei.jpg`, ['Hanalei Bay', 'island=kauai&beach=hanalei']),
  '/today/kee': page('Keʻe Beach Today: Live Surf and Swim Conditions, Kauaʻi', `Dec 21: NWS High Surf Warning until Wed 6:00 AM (read 5:02 AM HST). ${TAIL}`, `${SITE}/og/beaches/kauai/kee.jpg`, ['Keʻe Beach', 'island=kauai&beach=kee']),
  '/today/poipu': page('Poʻipū Beach Park Today: Live Surf and Swim Conditions, Kauaʻi', `Dec 20: NWS High Surf Advisory until Mon 6:00 AM (read 5:04 AM HST). ${TAIL}`, `${SITE}/og/beaches/kauai/poipu.jpg`, ['Poʻipū Beach Park', 'island=kauai&beach=poipu']),
  '/today/anini': page('ʻAnini Beach Today: Live Surf and Swim Conditions, Kauaʻi', `${TAIL}`, '', ['ʻAnini Beach', 'island=kauai&beach=anini']),
  '/today/lydgate': page('Lydgate Beach Park Today: Live Surf and Swim Conditions, Kauaʻi', TAIL, `${SITE}/og/beaches/kauai/lydgate.jpg`, ['Lydgate Beach Park', 'island=kauai&beach=lydgate']),
  // Two real pages carry a question as their search title. The preview must still say the place name.
  '/oahu/today/hanauma_bay': page('Is Hanauma Bay Open Today? Hours, Surf and Swim Conditions', `Dec 21: Mon, closed today (read 12:15 PM HST). ${HANAUMA_SAYS}`, `${SITE}/og/beaches/oahu/hanauma_bay.jpg`, ['Hanauma Bay', 'island=oahu&beach=hanauma_bay']),
  '/today/queens_bath': page("Is Queen's Bath Open Today? Gate, Surf and Hazard Check", `${QUEENS_SAYS}`, `${SITE}/og/beaches/kauai/queens_bath.jpg`, ["Queen's Bath", 'island=kauai&beach=queens_bath']),
  // Places that are not swimming beaches say so, and why, where the others carry the stock line.
  '/today/polihale': page('Polihale State Park Today: Live Surf and Hazard Check, Kauaʻi', `${POLIHALE_SAYS}`, `${SITE}/og/beaches/kauai/polihale.jpg`, ['Polihale State Park', 'island=kauai&beach=polihale']),
  '/today/lumahai': page('Lumahaʻi Beach Today: Live Surf and Hazard Check, Kauaʻi', `Dec 21: NWS High Surf Warning until Wed 6:00 AM (read 5:02 AM HST). ${LUMAHAI_SAYS}`, `${SITE}/og/beaches/kauai/lumahai.jpg`, ['Lumahaʻi Beach', 'island=kauai&beach=lumahai']),
  // A dated sentence in a shape the function does not know, ahead of a warning.
  '/today/odd': page('Odd Beach Today: Live Surf and Hazard Check, Kauaʻi', '21 Dec: surf 7.7 ft, wind 9 mph (read 12:15 PM HST). Odd Beach is not a swimming beach. Stay out.', '', ['Odd Beach', 'island=kauai&beach=odd']),
  '/maui/today/kapalua': page('Kapalua Bay Today: Live Surf and Swim Conditions, Maui', `${TAIL}`, `${SITE}/og/beaches/maui/kapalua.jpg`, ['Kapalua Bay', 'island=maui&beach=kapalua']),
  '/maui/today/mokapu_ulua': page('Mokapu & Ulua Beach Today: Live Surf and Swim Conditions, Maui', `${TAIL}`, `${SITE}/og/beaches/maui/mokapu_ulua.jpg`, ['Mokapu & Ulua Beach', 'island=maui&beach=mokapu_ulua']),
  '/big-island/today/hapuna': page('Hāpuna Beach Today: Live Surf and Swim Conditions, Hawaiʻi Island', `${TAIL}`, `${SITE}/og/beaches/big-island/hapuna.jpg`, ['Hāpuna Beach', 'island=hawaii&beach=hapuna']),
  '/kauai/trails/sleeping-giant': page('Sleeping Giant (Nounou East)', 'Length, climb, parking and a trail map.', `${SITE}/icons/og-image.png`, ['Sleeping Giant (Nounou East)', 'island=kauai&hike=sleeping_giant']),
  '/kauai/markets/fm-hanalei-sat': page('Hanalei Farmers Market', 'Saturday morning market.', `${SITE}/icons/og-image.png`, ['Hanalei Farmers Market', 'island=kauai&market=fm_hanalei_sat']),
  '/oahu/activities/tantalus': page('Puʻu ʻUalakaʻa State Wayside (Tantalus Lookout), Honolulu', 'Lookout over Honolulu.', `${SITE}/icons/og-image.png`, ['Puʻu ʻUalakaʻa State Wayside (Tantalus Lookout), Honolulu', 'island=oahu&act=tantalus']),
  // Pages in the same folders that are about no single place.
  '/today/index': page('Kauaʻi Beach Conditions Today: Live Surf and Swim Conditions', `${TAIL}`, `${SITE}/icons/og-image.png`),
  '/today/dangerous-beaches': page('Most Dangerous Beaches on Kauaʻi, and Where to Swim Instead', 'A list.', `${SITE}/icons/og-image.png`),
  '/kauai/trails/index': page('Kauaʻi trails', 'Every trail.', `${SITE}/icons/og-image.png`),
  '/maui/food/cheap-eats-maui': page('Cheap eats on Maui: 9 Places, Hours and Prices', 'A list.', `${SITE}/icons/og-image.png`),
  // Pages whose own map link is another place, or the same place on another island.
  '/today/twin': page('Twin Beach Today: Live Surf and Swim Conditions, Kauaʻi', `Dec 21: NWS High Surf Advisory until Tue 6:00 AM (read 12:15 PM HST). ${TAIL}`, '', ['Hanalei Bay', 'island=kauai&beach=hanalei']),
  '/maui/today/strayed': page('Strayed Beach Today: Live Surf and Swim Conditions, Maui', `Dec 21: NWS High Surf Advisory until Tue 6:00 AM (read 12:15 PM HST). ${TAIL}`, '', ['Strayed Beach', 'island=kauai&beach=strayed']),
  '/kauai/trails/kind-mix': page('Kind Mix', 'A trail page that points at a beach.', '', ['Kind Mix', 'island=kauai&beach=kind_mix']),
  // Structured data that cannot be read, alone and ahead of a block that can.
  '/today/broken': `<!DOCTYPE html><html><head><meta property="og:title" content="Broken Beach Today: Live Surf and Swim Conditions"><script type="application/ld+json">{"@graph": [</script></head></html>`,
  '/today/mended': `<!DOCTYPE html><html><head><meta name="description" content="Dec 21: NWS High Surf Advisory until Tue 6:00 AM (read 12:15 PM HST). ${TAIL}"><script type="application/ld+json">{oops</script><script type='application/ld+json' id="x">[{"@type":"Place","hasMap":"${SITE}/?island=kauai&beach=mended","name":" Mended Beach "}]</script></head></html>`,
};
// A page as the repo holds it: /today/hanalei is today/hanalei.html, the way Netlify serves it.
const pageText = new Map();
const realPage = (p) => { if (!pageText.has(p)) pageText.set(p, readPage(p)); return pageText.get(p); };
const readPage = (p) => { const f = path.join(ROOT, p + '.html'); return /^\/[a-z0-9_\/-]+$/i.test(p) && fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };
let asked = [];
let feed = 'up';   // up | down | slow | never | real
// The alerts feed, as /api/wx?k=alerts answers. none() is a good answer with no surf alert.
const cases = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/cases.json'), 'utf8'));
const alertsAt = (at, features) => () => new Response(JSON.stringify({ at: new Date(at).toISOString(), features }), { status: 200, headers: { 'content-type': 'application/json' } });
let alerts = null, alertsAsked = 0;   // null: read just now, no surf alert
let state = null, stateAsked = 0;     // the State's water advisories, as /api/water?k=adv answers. null: read just now, none open
const stateAt = (at, adv) => () => new Response(JSON.stringify({ at: new Date(at).toISOString(), adv: { kauai: [], maui: [], oahu: [], hawaii: [], ...adv } }));
globalThis.fetch = async (url) => {
  const p = new URL(url).pathname;
  if (p === '/api/wx') { check(new URL(url).search === '?k=alerts', 'alerts', `asked ${url}`); alertsAsked++; if (!alerts) return new Response(JSON.stringify({ at: new Date(clock).toISOString(), features: [] })); return alerts(); }
  if (p === '/api/water') { check(new URL(url).search === '?k=adv', 'State', `asked ${url}`); stateAsked++; return (state || stateAt(clock, {}))(); }
  asked.push(p);
  if (feed === 'down') throw new Error('page fetch failed');
  if (feed === 'slow') await new Promise((r) => setTimeout(r, 1700));
  if (feed === 'never') await new Promise(() => {});
  const body = feed === 'real' ? realPage(p) : PAGES[p];
  return body ? new Response(body, { status: 200, headers: { 'content-type': 'text/html' } }) : new Response('Not found', { status: 404 });
};
let clock = NOW;   // the time a preview is drawn, which a fresh alerts answer carries too
const pv = (link, now = NOW) => { asked = []; alertsAsked = 0; stateAsked = 0; clock = now; return previewFor(new URL(SITE + link), SITE, now); };
// What the function says of a beach whose page has no words of its own.
const GENERIC = 'Live waves, wind, known hazards and lifeguard hours. Readings, not a safety verdict. Free, no signup.';
// A wave or wind reading, in the shapes the beach pages write one.
const READING = /waves near|surf near|\d ?(?:ft|mph)\b|\(read /;
const noReading = (p) => !!p && !READING.test(p.title + ' ' + p.desc);

// ── the date in Hawaii ──
check(hawaiiToday(new Date('2026-12-22T05:00:00Z')) === 'Dec 21', 'date', '7 PM on Dec 21 in Hawaii must read Dec 21');
check(hawaiiToday(new Date('2026-12-22T10:30:00Z')) === 'Dec 22', 'date', '12:30 AM on Dec 22 in Hawaii must read Dec 22');
check(hawaiiToday(new Date('2027-01-05T20:00:00Z')) === 'Jan 5', 'date', 'a one digit day is written without a zero, as the beach pages write it');

// ── the dated sentence ──
const L1 = parseLead('Dec 21: NWS High Surf Warning until Wed 6:00 AM (read 12:15 PM HST). More text.');
check(L1 && L1.date === 'Dec 21' && L1.open === '' && L1.sentence.endsWith('(read 12:15 PM HST)'), 'lead', 'a sentence that names an alert not read');
const L2 = parseLead('Dec 23: Wed, open today, entry 6:45 a.m. to 1:30 p.m. (read 12:15 PM HST). ');
check(L2 && L2.date === 'Dec 23' && L2.open === 'open today, entry 6:45 a.m. to 1:30 p.m.', 'lead', 'open days note not read');
const L3 = parseLead('Dec 21: Mon, closed today; NWS High Surf Advisory from Mon 6:00 PM (read 5:02 AM HST). More.');
const L4 = parseLead('Dec 27: NWS High Surf Advisory until Sun 11:59 PM, then Warning until Mon 11:59 PM (read 8:00 AM HST). More.');
check(L4 && L4.date === 'Dec 27' && L4.open === '' && L4.sentence.endsWith('(read 8:00 AM HST)'), 'lead', 'an alert that another one follows must be read as the dated sentence');
check(L3 && L3.open === 'closed today' && L3.sentence.endsWith('(read 5:02 AM HST)'), 'lead', 'a closed day with an alert not read');
for (const bad of ['', 'Swimming conditions today: live waves', 'Dec 21: calm and lovely (read 5 AM HST).', 'Dec 21: NWS High Surf Warning until Wed 6:00 AM.', 'Dec 21: (read 5:02 AM HST).', 'Dec 21: waves near 7.7 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST).', null])
  check(parseLead(bad) === null, 'lead', `"${bad}" must not be read as a dated sentence`);

// ── what a preview says ──
const say = [];
const fresh = await pv('/?island=kauai&beach=hanalei&via=copy');
say.push(fresh);
check(fresh && fresh.title === 'Hanalei Bay, Kauaʻi: live surf and wind reading', 'plain', `title was "${fresh && fresh.title}"`);
check(fresh && fresh.image === `${SITE}/og/beaches/kauai/hanalei.jpg`, 'plain', 'picture is not the beach page picture');
check(fresh && fresh.desc === GENERIC, 'plain', `description was "${fresh && fresh.desc}"`);
check(asked.length === 1 && asked[0] === '/today/hanalei', 'plain', `read ${asked.join(', ')}`);

// The page's own sentence names every alert on the island, once a day. The preview reads the
// app's feed instead, so with no alert there it names none, whatever the page says.
const quiet = await pv('/?island=kauai&beach=kee');
say.push(quiet);
check(quiet && quiet.title === 'Keʻe Beach, Kauaʻi: live surf and wind reading' && alertsAsked === 1, 'alert', `an alert was taken from the page: "${quiet && quiet.title}"`);

const shut = await pv('/?island=oahu&beach=hanauma_bay');
say.push(shut);
check(shut && shut.title === 'Hanauma Bay, Oʻahu, Dec 21: closed today', 'closed', `title was "${shut && shut.title}"`);
check(shut && shut.desc === HANAUMA_SAYS, 'own words', `the open days must stay as the description, was "${shut && shut.desc}"`);
const ledge = await pv('/?island=kauai&beach=queens_bath');
say.push(ledge);
check(ledge && ledge.title === "Queen's Bath, Kauaʻi: live surf and wind reading", 'name', `a page titled with a question must still give the place name, was "${ledge && ledge.title}"`);
check(ledge && ledge.desc === QUEENS_SAYS, 'own words', `the page's own gate warning must stay, description was "${ledge && ledge.desc}"`);

// A place that is not a swimming beach says so in the title, right after its name, on any day
// and however the link was sent.
for (const [link, when, why] of [['/?island=kauai&beach=polihale', NOW, 'on its own'], ['/?island=kauai&beach=polihale&via=wa', NOW, 'sent with the message'], ['/?island=kauai&beach=polihale', new Date('2026-12-22T10:30:00Z'), 'a day later'], ['/?island=kauai&beach=polihale&via=line', new Date('2026-12-22T10:30:00Z'), 'a day later, with the message']]) {
  const r = await pv(link, when);
  say.push(r);
  check(r && r.title === 'Polihale State Park, Kauaʻi: not a swimming beach' && r.desc === POLIHALE_SAYS, 'not a swimming beach', `${why}: "${r && r.title}" / "${r && r.desc}"`);
}
// On a run with no reading for an island the page has no dated sentence. Its warning must still travel.
const polihale = PAGES['/today/polihale'];
PAGES['/today/polihale'] = page('Polihale State Park Today: Live Surf and Hazard Check, Kauaʻi', POLIHALE_SAYS, `${SITE}/og/beaches/kauai/polihale.jpg`, ['Polihale State Park', 'island=kauai&beach=polihale']);
const noRead = await pv('/?island=kauai&beach=polihale');
say.push(noRead);
check(noRead && noRead.title === 'Polihale State Park, Kauaʻi: not a swimming beach' && noRead.desc === POLIHALE_SAYS, 'not a swimming beach', `with no reading that day: "${noRead && noRead.title}" / "${noRead && noRead.desc}"`);
PAGES['/today/polihale'] = polihale;
// A reading written in a shape this file does not know can never ride along with the page's own words.
const odd = await pv('/?island=kauai&beach=odd');
say.push(odd);
check(odd && odd.title === 'Odd Beach, Kauaʻi: live surf and wind reading' && !/\d/.test(odd.desc), 'own words', `a reading in an unknown shape got through: "${odd && odd.title}" / "${odd && odd.desc}"`);
check(ownWords('Dec 21: Mon, closed today (read 5:02 AM HST).', parseLead('Dec 21: Mon, closed today (read 5:02 AM HST).')) === '', 'own words', 'nothing after the dated sentence means no words of its own');
check(ownWords(POLIHALE_SAYS, null) === POLIHALE_SAYS && ownWords(TAIL, null) === '' && ownWords('', null) === '', 'own words', 'with no dated sentence the text is all the page\'s own, and the stock line is none');
for (const bad of ['Dec 21: calm and lovely (read 5 AM HST). Stay out.', 'Dec 21: waves near 7.7 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST). Odd Beach is not a swimming beach.', 'December 21, calm. Stay out.', '21 Dec, calm. Stay out.', 'Odd Beach is not a swimming beach. Waves run 7.7 ft today.', 'Odd Beach is not a swimming beach. Wind 9 mph.', 'Odd Beach: waves near seven feet.', 'Odd Beach: surf near seven feet.'])
  check(ownWords(bad, null) === '', 'own words', `"${bad}" must be left out whole`);

const amp = await pv('/?island=maui&beach=mokapu_ulua&via=msg');
say.push(amp);
check(amp && amp.title === 'Mokapu & Ulua Beach, Maui: live surf and wind reading', 'name', `title was "${amp && amp.title}"`);

// The beach page's wave number is the open water height, another measure than the app's surf
// at the beach. So no preview carries it, and a link previews the same however it was sent:
// with the app's ready message (msg, wa, line), on its own (copy, none), or with a tag the
// app never writes.
for (const [isl, beach] of [['kauai', 'hanalei'], ['kauai', 'kee'], ['kauai', 'anini'], ['kauai', 'queens_bath'], ['kauai', 'polihale'], ['kauai', 'lumahai'], ['oahu', 'hanauma_bay'], ['maui', 'mokapu_ulua']]) {
  const bare = await pv(`/?island=${isl}&beach=${beach}`);
  check(noReading(bare), 'no numbers', `${beach}: "${bare && bare.title}" / "${bare && bare.desc}"`);
  for (const via of ['msg', 'wa', 'line', 'copy', 'qr', 'MSG']) {
    const sent = await pv(`/?island=${isl}&beach=${beach}&via=${via}`);
    check(bare && sent && sent.title === bare.title && sent.desc === bare.desc && sent.image === bare.image, 'however sent', `${beach} via=${via}: "${sent && sent.title}" is not "${bare && bare.title}"`);
  }
}
check(fresh && !/\d/.test(fresh.title + fresh.desc), 'no numbers', `a number sits in the plain preview: "${fresh && fresh.title}" / "${fresh && fresh.desc}"`);

// An open days note is true for the page's own date only.
const closedDay = PAGES['/oahu/today/hanauma_bay'];
PAGES['/oahu/today/hanauma_bay'] = closedDay.replace(/Dec 21: Mon, closed today/g, 'Dec 23: Wed, open today, entry 6:45 a.m. to 1:30 p.m.');
const DEC23 = new Date('2026-12-24T00:30:00Z'), DEC24 = new Date('2026-12-25T00:30:00Z');
for (const via of ['', 'wa']) {
  const openDay = await pv('/?island=oahu&beach=hanauma_bay' + (via ? '&via=' + via : ''), DEC23);
  say.push(openDay);
  check(openDay && openDay.title === 'Hanauma Bay, Oʻahu, Dec 23: open today, entry 6:45 a.m. to 1:30 p.m.', 'open day', `via=${via || 'none'}: title was "${openDay && openDay.title}"`);
}
for (const via of ['copy', 'wa']) {
  const dayAfter = await pv('/?island=oahu&beach=hanauma_bay&via=' + via, DEC24);
  say.push(dayAfter);
  check(dayAfter && dayAfter.title === 'Hanauma Bay, Oʻahu: live surf and wind reading', 'open day', `via=${via}: yesterday's "open today" must drop out, was "${dayAfter && dayAfter.title}"`);
}
PAGES['/oahu/today/hanauma_bay'] = closedDay;

const stale = await pv('/?island=kauai&beach=poipu');
say.push(stale);
check(stale && stale.title === 'Poʻipū Beach Park, Kauaʻi: live surf and wind reading' && stale.desc === GENERIC, 'another day', `a page dated yesterday gave "${stale && stale.title}" / "${stale && stale.desc}"`);

const undated = await pv('/?island=kauai&beach=lydgate');
say.push(undated);
check(undated && undated.title === 'Lydgate Beach Park, Kauaʻi: live surf and wind reading' && undated.desc === GENERIC, 'undated', `a page with no dated sentence gave "${undated && undated.title}" / "${undated && undated.desc}"`);
const noPic = await pv('/?island=kauai&beach=anini');
check(noPic && noPic.image === `${SITE}/og/beaches/kauai/anini.jpg` && noPic.title === 'ʻAnini Beach, Kauaʻi: live surf and wind reading', 'no picture', 'falls back to the picture for that beach');

// ── surf alerts ──
const when = (h) => new Date(NOW.getTime() + h * 36e5).toISOString();
const oneAlert = (ev, zone, where, ends = when(39.5)) => [{ properties: { event: ev, status: 'Actual', messageType: 'Alert', onset: when(-2), ends, geocode: { UGC: [zone] }, description: `* WHAT...Large surf. * WHERE...${where}. * WHEN...Now.` } }];
const northern = oneAlert('High Surf Warning', 'HIZ029', 'North facing shores of Kauai');   // ends Dec 23, 6 AM in Hawaii
alerts = alertsAt(NOW, northern);
const alert = await pv('/?island=kauai&beach=kee');
say.push(alert);
check(alert && alert.title === 'Keʻe Beach, Kauaʻi: NWS High Surf Warning until Wed Dec 23, 6 AM', 'alert', `title was "${alert && alert.title}"`);
check(alert && alert.desc === GENERIC, 'alert', `description was "${alert && alert.desc}"`);
const across = await pv('/?island=kauai&beach=poipu');
check(across && across.title === 'Poʻipū Beach Park, Kauaʻi: live surf and wind reading', 'alert', `an alert for another shore was named: "${across && across.title}"`);
const noSwimAlert = await pv('/?island=kauai&beach=lumahai&via=copy');
say.push(noSwimAlert);
check(noSwimAlert && noSwimAlert.title === 'Lumahaʻi Beach, Kauaʻi: not a swimming beach. NWS High Surf Warning until Wed Dec 23, 6 AM' && noSwimAlert.desc === LUMAHAI_SAYS, 'not a swimming beach', `on an alert day: "${noSwimAlert && noSwimAlert.title}" / "${noSwimAlert && noSwimAlert.desc}"`);
// One that starts within 24 hours is named with its start, one further off is not. Midnight can be read as either night,
// so an end there is said as 11:59 PM and a start as 12:01 AM. Two of one kind in a row read as one.
const fromTo = (ev, a, b) => { const [f] = oneAlert(ev, 'HIZ029', 'North facing shores of Kauai', when(b)); f.properties.onset = when(a); return f; };
for (const [why, list, says] of [
  ['starts in 23.5 hours', [fromTo('High Surf Advisory', 23.5, 60)], 'NWS High Surf Advisory from Tue Dec 22, 2 PM'],
  ['starts in 25.5 hours', [fromTo('High Surf Advisory', 25.5, 60)], 'live surf and wind reading'],
  ['starts at midnight', [fromTo('High Surf Warning', 9.5, 60)], 'NWS High Surf Warning from Tue Dec 22, 12:01 AM'],
  ['ends at midnight', [fromTo('High Surf Warning', -2, 9.5)], 'NWS High Surf Warning until Mon Dec 21, 11:59 PM'],
  ['another kind follows', [fromTo('High Surf Advisory', -2, 9.5), fromTo('High Surf Warning', 9.5, 33.5)], 'NWS High Surf Advisory until Mon Dec 21, 11:59 PM, then Warning until Tue Dec 22, 11:59 PM'],
  ['the same kind follows', [fromTo('High Surf Advisory', -2, 9.5), fromTo('High Surf Advisory', 9.5, 33.5)], 'NWS High Surf Advisory until Tue Dec 22, 11:59 PM'],
  ['another one, after a day without', [fromTo('High Surf Advisory', -2, 3.5), fromTo('High Surf Warning', 40, 60)], 'NWS High Surf Advisory until Mon Dec 21, 6 PM'],
]) {
  alerts = alertsAt(NOW, list);
  const r = await pv('/?island=kauai&beach=kee');
  say.push(r);
  check(r && r.title === `Keʻe Beach, Kauaʻi: ${says}`, 'alert', `${why}: title was "${r && r.title}"`);
}
alerts = alertsAt(NOW, oneAlert('High Surf Advisory', 'HIZ032', 'South facing shores of Oahu', when(6.25)));
const shutAlert = await pv('/?island=oahu&beach=hanauma_bay');
say.push(shutAlert);
check(shutAlert && shutAlert.title === 'Hanauma Bay, Oʻahu, Dec 21: closed today. NWS High Surf Advisory until Mon Dec 21, 8:45 PM', 'alert', `beside an open days note the title was "${shutAlert && shutAlert.title}"`);
alerts = alertsAt(NOW, oneAlert('High Surf Warning', 'HIZ029', 'North facing shores of Kauai', null));
const noEnd = await pv('/?island=kauai&beach=kee');
say.push(noEnd);
check(noEnd && noEnd.title === 'Keʻe Beach, Kauaʻi: NWS High Surf Warning, Dec 21', 'alert', `an alert with no end time must carry the day, was "${noEnd && noEnd.title}"`);
// A tsunami, hurricane or tropical storm alert covers a whole island: beaches on every shore, trails, activities and
// markets. Without an end it carries the day. A storm watch is named after the alert in effect at the place. No preview
// says what the alert asks of people: it is still in the chat days later.
const wide = (ev, zones, ends = null, from = -2) => { const [f] = oneAlert(ev, '', '', ends); Object.assign(f.properties, { onset: when(from), geocode: { UGC: zones }, description: `A ${ev} is in effect.` }); return f; };
const K = ['HIZ029', 'HIZ030'], M = ['HIZ017', 'HIZ022'], O = ['HIC003'];
for (const [why, list, link, title] of [
  ['a tsunami warning on a south shore', [wide('Tsunami Warning', [...K, ...O])], 'island=kauai&beach=poipu', 'Poʻipū Beach Park, Kauaʻi: NWS Tsunami Warning, Dec 21'],
  ['one whose first wave is due in three hours', [wide('Tsunami Warning', K, null, 3)], 'island=kauai&beach=poipu', 'Poʻipū Beach Park, Kauaʻi: NWS Tsunami Warning, Dec 21'],
  ['a trail', [wide('Tsunami Warning', K)], 'island=kauai&hike=sleeping_giant', 'Sleeping Giant (Nounou East), Kauaʻi: NWS Tsunami Warning, Dec 21'],
  ['a market', [wide('Tropical Storm Warning', K)], 'island=kauai&market=fm_hanalei_sat', 'Hanalei Farmers Market, Kauaʻi: NWS Tropical Storm Warning, Dec 21'],
  ['an activity, by county code', [wide('Hurricane Warning', O)], 'island=oahu&act=tantalus', 'Puʻu ʻUalakaʻa State Wayside (Tantalus Lookout), Honolulu: NWS Hurricane Warning, Dec 21'],
  ['a trail under high surf only', northern, 'island=kauai&hike=sleeping_giant', 'Sleeping Giant (Nounou East), Kauaʻi'],
  ['another island', [wide('Tsunami Warning', M)], 'island=kauai&beach=poipu', 'Poʻipū Beach Park, Kauaʻi: live surf and wind reading'],
  ['a trail on another island', [wide('Tsunami Warning', M)], 'island=kauai&hike=sleeping_giant', 'Sleeping Giant (Nounou East), Kauaʻi'],
  ['an end', [wide('Tsunami Advisory', K, when(3.5))], 'island=kauai&beach=anini', 'ʻAnini Beach, Kauaʻi: NWS Tsunami Advisory until Mon Dec 21, 6 PM'],
  ['stronger than high surf', [...northern, wide('Tsunami Watch', K)], 'island=kauai&beach=kee', 'Keʻe Beach, Kauaʻi: NWS Tsunami Watch, Dec 21'],
  ['a storm watch', [wide('Tropical Storm Watch', K)], 'island=kauai&beach=poipu', 'Poʻipū Beach Park, Kauaʻi: NWS Tropical Storm Watch, Dec 21'],
  ['a storm watch on a trail', [wide('Hurricane Watch', K)], 'island=kauai&hike=sleeping_giant', 'Sleeping Giant (Nounou East), Kauaʻi: NWS Hurricane Watch, Dec 21'],
  ['a storm watch beside high surf', [wide('Hurricane Watch', K), ...northern], 'island=kauai&beach=kee', 'Keʻe Beach, Kauaʻi: NWS High Surf Warning until Wed Dec 23, 6 AM. NWS Hurricane Watch, Dec 21'],
  ['a storm watch beside high surf on the way', [wide('Hurricane Watch', K), fromTo('High Surf Advisory', 9.5, 60)], 'island=kauai&beach=kee', 'Keʻe Beach, Kauaʻi: NWS High Surf Advisory from Tue Dec 22, 12:01 AM. NWS Hurricane Watch, Dec 21'],
  ['both a storm warning and a hurricane watch', [wide('Hurricane Watch', M), wide('Tropical Storm Warning', M)], 'island=maui&beach=kapalua', 'Kapalua Bay, Maui: NWS Tropical Storm Warning, Dec 21. NWS Hurricane Watch, Dec 21'],
  ['a hurricane warning says more than a watch', [wide('Hurricane Watch', M), wide('Hurricane Warning', M)], 'island=maui&beach=kapalua', 'Kapalua Bay, Maui: NWS Hurricane Warning, Dec 21'],
  ['a test message', [(() => { const f = wide('Tsunami Warning', K); f.properties.status = 'Test'; return f; })()], 'island=kauai&beach=poipu', 'Poʻipū Beach Park, Kauaʻi: live surf and wind reading'],
]) {
  alerts = alertsAt(NOW, list);
  const r = await pv('/?' + link);
  say.push(r);
  check(r && r.title === title, 'island alert', `${why}: title was "${r && r.title}"`);
  check(r && !/shore now|high ground|stay off|stay away/i.test(r.title + r.desc), 'island alert', `${why}: the preview tells people what to do: "${r && r.desc}"`);
}
// When the feed cannot be read, or its copy is older than the app would trust, nothing is said of
// alerts and the rest of the preview stays.
for (const [why, answer, named] of [
  ['a copy 44 minutes old', alertsAt(NOW - 44 * 6e4, northern), true], ['a copy 46 minutes old', alertsAt(NOW - 46 * 6e4, northern), false], ['a copy with no time', () => new Response(JSON.stringify({ features: northern })), false],
  ['an error', () => new Response('{"error":"upstream"}', { status: 502 }), false], ['broken JSON', () => new Response('{"at": "2026-12-'), false], ['another shape', () => new Response(JSON.stringify({ at: NOW.toISOString(), features: [{ x: 1 }] })), false],
  ['a failed request', () => { throw new Error('alerts down'); }, false], ['an answer that never comes', () => new Promise(() => {}), false],
]) {
  alerts = answer; asked = []; alertsAsked = 0; const t = Date.now();
  const r = await previewFor(new URL(SITE + '/?island=kauai&beach=kee'), SITE, NOW, 300);
  check(r && /NWS/.test(r.title) === named && r.image.endsWith('/kee.jpg') && r.title.startsWith('Keʻe Beach, Kauaʻi: '), 'alert', `${why}: "${r && r.title}"`);
  check(Date.now() - t < 290, 'alert', `${why}: held the preview for ${Date.now() - t} ms of its 300`);
}
alerts = null;

// ── the State's water advisories ──
// Named with the day the preview was drawn, after a surf alert, and not beside a tsunami or a storm alert. Never what to do.
const adv = (type, ...ids) => ({ type, place: 'A Place', posted: '2026-12-01', wide: !ids.length, beaches: ids });
for (const [why, list, open, link, title] of [
  ['brown water', [], { kauai: [adv('brown', 'kee')] }, 'island=kauai&beach=kee', 'Keʻe Beach, Kauaʻi: State brown water advisory, Dec 21'],
  ['at another beach', [], { kauai: [adv('brown', 'kee')] }, 'island=kauai&beach=anini', 'ʻAnini Beach, Kauaʻi: live surf and wind reading'],
  ['a beach of that name on another island', [], { maui: [adv('sewage', 'kee')] }, 'island=kauai&beach=kee', 'Keʻe Beach, Kauaʻi: live surf and wind reading'],
  ['two kinds at one beach', [], { kauai: [adv('bacteria', 'kee'), adv('sewage', 'kee', 'anini')] }, 'island=kauai&beach=kee', 'Keʻe Beach, Kauaʻi: State bacteria advisory, Dec 21. State sewage spill advisory, Dec 21'],
  ['the whole island', [], { kauai: [adv('brown')] }, 'island=kauai&beach=poipu', 'Poʻipū Beach Park, Kauaʻi: State brown water advisory for the whole island, Dec 21'],
  ['the whole island, on a trail inland', [], { kauai: [adv('brown')] }, 'island=kauai&hike=sleeping_giant', 'Sleeping Giant (Nounou East), Kauaʻi'],
  ['the whole island, on a market', [], { kauai: [adv('brown')] }, 'island=kauai&market=fm_hanalei_sat', 'Hanalei Farmers Market, Kauaʻi'],
  ['after a surf alert', northern, { kauai: [adv('brown', 'kee')] }, 'island=kauai&beach=kee', 'Keʻe Beach, Kauaʻi: NWS High Surf Warning until Wed Dec 23, 6 AM. State brown water advisory, Dec 21'],
  ['beside a storm watch', [wide('Hurricane Watch', K)], { kauai: [adv('brown', 'kee')] }, 'island=kauai&beach=kee', 'Keʻe Beach, Kauaʻi: NWS Hurricane Watch, Dec 21. State brown water advisory, Dec 21'],
  ['under a tsunami warning', [wide('Tsunami Warning', K)], { kauai: [adv('brown', 'kee')] }, 'island=kauai&beach=kee', 'Keʻe Beach, Kauaʻi: NWS Tsunami Warning, Dec 21'],
  ['at a beach that is not for swimming', [], { kauai: [adv('brown', 'lumahai')] }, 'island=kauai&beach=lumahai', 'Lumahaʻi Beach, Kauaʻi: not a swimming beach. State brown water advisory, Dec 21'],
  ['on a closed day', [], { oahu: [adv('bacteria', 'hanauma_bay')] }, 'island=oahu&beach=hanauma_bay', 'Hanauma Bay, Oʻahu, Dec 21: closed today. State bacteria advisory, Dec 21'],
  ['a kind the app does not know', [], { kauai: [{ ...adv('brown', 'kee'), type: 'algae' }] }, 'island=kauai&beach=kee', 'Keʻe Beach, Kauaʻi: live surf and wind reading'],
]) {
  alerts = alertsAt(NOW, list); state = stateAt(NOW, open);
  const r = await pv('/?' + link);
  say.push(r);
  check(r && r.title === title, 'State', `${why}: title was "${r && r.title}"`);
  check(stateAsked === (/beach=/.test(link) ? 1 : 0), 'State', `${why}: asked for the State's list ${stateAsked} times`);
}
alerts = null;
for (const [why, answer, named] of [
  ['a list 2 hours 59 minutes old', stateAt(NOW - 179 * 6e4, { kauai: [adv('brown', 'kee')] }), true], ['a list 3 hours and a minute old', stateAt(NOW - 181 * 6e4, { kauai: [adv('brown', 'kee')] }), false],
  ['a list that could not be read', () => new Response(JSON.stringify({ at: NOW.toISOString(), adv: null })), false], ['an error', () => new Response('{}', { status: 502 }), false], ['broken JSON', () => new Response('{"at": "2026-12-'), false],
  ['another shape', () => new Response(JSON.stringify({ at: NOW.toISOString(), adv: { kauai: 'none' } })), false], ['a failed request', () => { throw new Error('State down'); }, false], ['an answer that never comes', () => new Promise(() => {}), false],
]) {
  state = answer; clock = NOW; const t = Date.now(), r = await previewFor(new URL(SITE + '/?island=kauai&beach=kee'), SITE, NOW, 300);
  check(r && r.title === `Keʻe Beach, Kauaʻi: ${named ? 'State brown water advisory, Dec 21' : 'live surf and wind reading'}` && Date.now() - t < 290, 'State', `${why}: "${r && r.title}" after ${Date.now() - t} ms of its 300`);
}
state = null;

// ── which page is read ──
await pv('/go/hawaii?beach=hapuna');
check(asked.join() === '/big-island/today/hapuna', 'island', `/go/ path: read ${asked.join(', ')}`);
const found = await pv('/?beach=hapuna');
check(found && found.title === 'Hāpuna Beach, Hawaiʻi Island: live surf and wind reading' && asked.join() === '/today/hapuna,/maui/today/hapuna,/oahu/today/hapuna,/big-island/today/hapuna', 'island', `no island in the link: read ${asked.join(', ')}`);
check(await pv('/?island=maui&beach=hanalei') === null, 'island', 'a beach that is not on the island named must give no preview');
check(await pv('/?island=kauai&beach=nope') === null, 'unknown', 'unknown beach must give no preview');
for (const bad of ['../../etc/passwd', 'a/b', 'x'.repeat(81), '<script>', 'hanalei%00']) {
  const r = await pv('/?island=kauai&beach=' + encodeURIComponent(bad));
  check(r === null && asked.length === 0, 'bad id', `"${bad.slice(0, 20)}" must be refused before any page is read`);
}
const trail = await pv('/?island=kauai&hike=sleeping_giant');
say.push(trail);
check(trail && trail.title === 'Sleeping Giant (Nounou East), Kauaʻi' && asked.join() === '/kauai/trails/sleeping-giant', 'place', `trail preview was "${trail && trail.title}" from ${asked.join(', ')}`);
const market = await pv('/?island=kauai&market=fm_hanalei_sat&via=wa');
say.push(market);
check(market && market.title === 'Hanalei Farmers Market, Kauaʻi' && market.desc === 'Saturday morning market.' && asked.join() === '/kauai/markets/fm-hanalei-sat', 'place', `market preview was "${market && market.title}" from ${asked.join(', ')}`);
const lookout = await pv('/?island=oahu&act=tantalus');
say.push(lookout);
check(lookout && lookout.title === 'Puʻu ʻUalakaʻa State Wayside (Tantalus Lookout), Honolulu', 'place', `a name that already says where it is gets no island added, was "${lookout && lookout.title}"`);

// ── which pages count as a place ──
// A page gives a preview only when its own structured data names this link as its map link.
for (const [link, why] of [
  ['/?island=kauai&beach=index', 'the island index page'],
  ['/?island=kauai&beach=dangerous-beaches', 'a list page in the beach folder'],
  ['/?island=kauai&hike=index', 'the trail index page'],
  ['/?island=kauai&beach=twin', "a page whose map link is another beach"],
  ['/?island=maui&beach=strayed', 'a page whose map link is on another island'],
  ['/?island=kauai&hike=kind_mix', 'a trail page whose map link is a beach'],
  ['/?island=kauai&hike=sleeping-giant', 'an id the app never writes (hyphens)'],
  ['/?island=kauai&beach=HANALEI', 'an id in capitals'],
  ['/?island=kauai&beach=broken', 'a page whose structured data cannot be read'],
]) {
  check(await pv(link) === null, 'not a place', `${why} must give no preview (${link})`);
}
const mended = await pv('/?island=kauai&beach=mended');
check(mended && mended.title === 'Mended Beach, Kauaʻi: live surf and wind reading', 'place data', `a block that cannot be read must not hide the next one, title was "${mended && mended.title}"`);
check(await pv('/?island=maui&food=cheap_eats_maui') === null && asked.length === 0, 'not a place', 'food cards have no page of their own, so no page is read for one');
check(placesIn('').length === 0 && placesIn(null).length === 0 && placesIn('<script type="application/ld+json">null</script>').length === 0, 'place data', 'a page with no structured data names no place');
const deep = placesIn('<script type="application/ld+json">{"a":[{"b":{"name":"Deep","hasMap":"https://x.test/?island=kauai&beach=deep"}},{"name":7,"hasMap":"https://x.test/"},{"name":"No link"}]}</script>');
check(deep.length === 1 && deep[0].name === 'Deep', 'place data', `only a thing with a name and a map link counts, found ${JSON.stringify(deep)}`);

// ── house rules on every line a preview can say ──
// These hold for every line the function writes itself. A description in the page's own words
// (a place page, or a beach page's warning) is the page's copy, checked word for word above.
for (const p of say.filter(Boolean)) for (const s of [p.title].concat(/Free, no signup\.$/.test(p.desc || '') ? [p.desc] : [])) {
  check(!/[\u2013\u2014]/.test(s), 'words', `dash in "${s}"`);
  check(!/\bsafe\b/i.test(s.replace(/OceanSafe/g, '')), 'words', `"safe" used as a verdict in "${s}"`);
  check(!/\b(drowning|rescue)s?\b/i.test(s), 'words', `drowning or rescue wording in "${s}"`);
}
// Next to a place name, "open" reads as the beach being open. A title may say it only as the
// page's own open days note, behind that note's date.
const OPEN_NOTE = /, [A-Z][a-z]{2} \d{1,2}: open today\b/;
for (const p of say.filter(Boolean)) {
  check(!/\bopen/i.test(p.title.replace(OPEN_NOTE, '')), 'words', `"open" outside a dated open days note in "${p.title}"`);
}

// ── the app page ──
const app = fs.readFileSync(path.join(ROOT, 'index.html'));
const appText = app.toString('utf8');
const TAGS = ['og:title', 'twitter:title', 'og:description', 'twitter:description', 'og:image', 'twitter:image', 'og:url'];
for (const t of TAGS) {
  const at = app.indexOf(`="${t}" content="`);
  check(at > 0 && at < 12000, 'app page', `${t} must sit in the first 12 KB of index.html (found at ${at}), or the preview cannot reach it`);
}
const tags = { 'og:title': 'A "quoted" <title> & more $1 $&', 'twitter:title': 'T', 'og:description': 'D', 'twitter:description': 'D', 'og:image': `${SITE}/og/beaches/kauai/hanalei.jpg`, 'twitter:image': `${SITE}/og/beaches/kauai/hanalei.jpg`, 'og:url': `${SITE}/?island=kauai&beach=hanalei` };
const want = Buffer.from(rewrite(appText, tags), 'utf8');
check(want.includes('content="A &quot;quoted&quot; &lt;title&gt; &amp; more $1 $&amp;"'), 'rewrite', 'a value must be escaped and written as given');
check(want.includes(`content="${SITE}/?island=kauai&amp;beach=hanalei"`), 'rewrite', 'og:url must be escaped');
// Pieces of n bytes across the head, where the function has to stitch them, then big pieces.
const streamOf = (buf, n) => new ReadableStream({ start(c) { for (let i = 0; i < buf.length; i += (i < 40000 ? n : 65536)) c.enqueue(new Uint8Array(buf.subarray(i, i + (i < 40000 ? n : 65536)))); c.close(); } });
const readAll = async (stream) => { const parts = []; for await (const c of stream) parts.push(Buffer.from(c)); return Buffer.concat(parts); };
for (const n of [1, 7, 1000, 16383, 16384, 16385, 65536, app.length]) {
  const out = await rewriteHead(streamOf(app, n), tags);
  const got = await readAll(out.body);
  check(got.equals(want), 'stream', `page fed in pieces of ${n} bytes came out different (${got.length} bytes, expected ${want.length})`);
  check(out.grew === want.length - app.length, 'stream', `pieces of ${n} bytes: grew says ${out.grew}, the page grew by ${want.length - app.length}`);
}
const small = Buffer.from('<html><head><meta property="og:title" content="x"></head><body>é</body></html>');
check((await readAll((await rewriteHead(streamOf(small, 5), { 'og:title': 'y' })).body)).toString() === small.toString().replace('"x"', '"y"'), 'stream', 'a page shorter than the head window came out wrong');
check((await readAll((await rewriteHead(streamOf(Buffer.alloc(0), 5), tags)).body)).length === 0, 'stream', 'an empty page must stay empty');
check((await rewriteHead(streamOf(small, 5), { 'og:title': '' })).grew === 0, 'stream', 'nothing to write must change no bytes');
// A two byte letter lying across the end of the head window must come out whole.
const startTag = '<html><head><meta property="og:title" content="x">';
const split = Buffer.from(startTag + 'a'.repeat(16383 - startTag.length) + 'é'.repeat(50) + '</head></html>');
check((await readAll((await rewriteHead(streamOf(split, 4096), { 'og:title': 'y' })).body)).equals(Buffer.from(split.toString().replace('"x"', '"y"'))), 'stream', 'a letter was split at the end of the head window');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const cutAt = want.indexOf('</head>');
check(cutAt > 0 && sha(want.subarray(cutAt)) === sha(app.subarray(app.indexOf('</head>'))), 'app page', 'everything from </head> on must be byte for byte the same');

// ── the function as Netlify calls it ──
const originHeaders = { 'content-type': 'text/html; charset=UTF-8', 'content-length': String(app.length), etag: '"abc"', 'accept-ranges': 'bytes', 'cache-control': 'public,max-age=0,must-revalidate', 'x-content-type-options': 'nosniff' };
let nexts = 0, nextArgs = [];
const ctx = (body = app, headers = originHeaders, status = 200) => ({ next: async (...args) => { nexts++; nextArgs = args; return new Response(body, { status, headers }); } });
const call = async (link, c = ctx(), method = 'GET', headers = {}) => { nexts = 0; nextArgs = []; asked = []; alertsAsked = 0; clock = new Date(); return handler(new Request(SITE + link, { method, headers }), c); };

check(await call('/') === undefined && nexts === 0 && asked.length === 0, 'handler', 'a plain app link must pass straight through');
check(await call('/?island=maui&show=snorkel&via=msg') === undefined && nexts === 0, 'handler', 'a link with no place must pass straight through');
check(await call('/?island=kauai&beach=hanalei', ctx(), 'POST') === undefined && nexts === 0, 'handler', 'only GET is handled');

// The function reads the clock itself, so the alert here is in effect now, whenever the test runs.
// Not at midnight in Hawaiʻi, which a title writes as 11:59 PM of the day before: this test failed every night from 11 PM to midnight.
const HOUR = Math.ceil(Date.now() / 36e5) * 36e5 + 864e5, ENDS = new Date(HOUR % 864e5 === 36e6 ? HOUR + 36e5 : HOUR);
const TODAY_TITLE = `Hanalei Bay, Kauaʻi: NWS High Surf Advisory until ${ENDS.toLocaleDateString('en-US', { timeZone: 'Pacific/Honolulu', weekday: 'short', month: 'short', day: 'numeric' }).replace(/,/g, '')}, ${ENDS.toLocaleTimeString('en-US', { timeZone: 'Pacific/Honolulu', hour: 'numeric' }).replace(/\s/g, ' ')}`;
alerts = () => alertsAt(Date.now(), [{ properties: { event: 'High Surf Advisory', status: 'Actual', messageType: 'Alert', onset: new Date(Date.now() - 36e5).toISOString(), ends: ENDS.toISOString(), geocode: { UGC: ['HIZ029'] }, description: '* WHERE...North facing shores of Kauai.' } }])();
feed = 'up';
const ok = await call('/?island=kauai&beach=hanalei&utm_source=x');
const okText = ok ? await ok.text() : '';
check(ok && ok.status === 200 && nexts === 1, 'handler', 'a shared beach link must answer 200 from one read of the app page');
check(nextArgs.length === 0, 'handler', 'with no byte range the app page must be asked for exactly as Netlify documents it, with no arguments');
check(okText.includes(`<meta property="og:title" content="${TODAY_TITLE}">`), 'handler', 'og:title not rewritten');
check(okText.includes(`<meta property="og:description" content="${GENERIC}">`) && !/(?:waves|surf) near/.test(okText.slice(0, 16384)), 'handler', 'og:description not rewritten, or the reading came through');
check(okText.includes(`<meta property="og:image" content="${SITE}/og/beaches/kauai/hanalei.jpg">`), 'handler', 'og:image not rewritten');
check(okText.includes(`<meta property="og:url" content="${SITE}/?island=kauai&amp;beach=hanalei">`), 'handler', 'og:url must be the place link with nothing else from the address');
const sentWith = await call('/?island=kauai&beach=hanalei&via=wa');
const sentWithText = sentWith ? await sentWith.text() : '';
check(sentWithText.includes(`<meta property="og:title" content="${TODAY_TITLE}">`) && sentWithText.includes(`<meta property="og:url" content="${SITE}/?island=kauai&amp;beach=hanalei">`), 'handler', 'a link sent with the ready message must get the same preview, and og:url must drop the via counter');
check(okText.includes('<link rel="canonical" href="https://oceansafety.app/">'), 'handler', 'the canonical link must stay as it was');
check(ok && !ok.headers.has('content-length') && !ok.headers.has('etag'), 'handler', 'content-length and etag describe the old bytes and must go');
check(ok && !ok.headers.has('accept-ranges') && !ok.headers.has('content-range'), 'handler', 'a rewritten page must not offer byte ranges');
check(ok && ok.headers.get('cache-control') === originHeaders['cache-control'] && ok.headers.get('x-content-type-options') === 'nosniff', 'handler', 'other headers must be kept');
check(Buffer.byteLength(okText) > app.length - 2000 && okText.endsWith(appText.slice(-200)), 'handler', 'the whole app page must come through');

const same = async (res, why) => { const t = res ? Buffer.from(await res.arrayBuffer()) : null; check(t && t.equals(app), 'handler', why); };
await same(await call('/?island=kauai&beach=nope'), 'an unknown beach must serve the app page unchanged');
await same(await call('/?island=kauai&beach=dangerous-beaches'), 'a list page in the beach folder must serve the app page unchanged');
check(await call('/?island=maui&food=cheap_eats_maui&via=wa') === undefined && nexts === 0 && asked.length === 0, 'handler', 'a food link must pass straight through');
// A share from Today's Outlook links to a side of the island (shOutlook in index.html). Its
// message already carries the side's reading, so the link must keep the app's own preview.
for (const link of ['/?island=kauai&side=north&via=msg', '/?island=kauai&side=all&via=wa', '/?island=oahu&side=windward&lang=ja&via=line', '/?island=hawaii&side=kau&via=copy'])
  check(await call(link) === undefined && nexts === 0 && asked.length === 0, 'handler', 'an Outlook share link must pass straight through: ' + link);
const ampRes = await call('/?island=maui&beach=mokapu_ulua&via=msg');
check(ampRes && (await ampRes.text()).includes('<meta property="og:title" content="Mokapu &amp; Ulua Beach, Maui: live surf and wind reading">'), 'handler', 'a name with & must be written escaped');
feed = 'down';
await same(await call('/?island=kauai&beach=hanalei'), 'a failed lookup must serve the app page unchanged');
// Who waits for the lookup, here 1.7 seconds long, and for how long. A person in a browser never
// sees the tags. Apple's preview fetcher is a browser too, so it is told apart by its name.
feed = 'slow';
const PERSON = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const APPLE = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0';
await Promise.all([
  ['a person in a browser', { 'sec-fetch-dest': 'document', 'user-agent': PERSON }, false, 600],
  ['Messages on an iPhone', { 'sec-fetch-dest': 'document', 'user-agent': APPLE }, true, 2400],
  ['WhatsApp', { 'user-agent': 'WhatsApp/2.24.6.77 A' }, true, 2400],
].map(async ([who, headers, tagged, most]) => {
  const t0 = Date.now(), r = await call('/?island=kauai&beach=hanalei', ctx(), 'GET', headers), t = await r.text(), ms = Date.now() - t0;
  check((t !== appText) === tagged && (!tagged || t.includes(TODAY_TITLE)), 'handler', `${who}: a slow lookup gave ${t === appText ? 'the page as it was' : 'a preview'}`);
  check(ms < most, 'handler', `${who}: a slow lookup held the page for ${ms} ms`);
}));
feed = 'never';
const t1 = Date.now();
await same(await call('/?island=kauai&beach=hanalei'), 'a lookup that never ends must serve the app page unchanged');
check(Date.now() - t1 < 2900, 'handler', `a lookup that never ends held the page for ${Date.now() - t1} ms`);
feed = 'up';
check(await call('/?island=kauai&beach=hanalei&ref=w-test', ctx(), 'GET', { 'sec-fetch-dest': 'iframe', 'user-agent': PERSON }) === undefined && nexts === 0 && asked.length === 0 && alertsAsked === 0, 'handler', "a partner's embed loads the guide in a frame, which nobody previews, so nothing may be looked up for it");
feed = 'up';
const json = await call('/?island=kauai&beach=hanalei', ctx(Buffer.from('{}'), { 'content-type': 'application/json' }));
check(json && await json.text() === '{}', 'handler', 'a reply that is not HTML must pass through unchanged');
const gone = await call('/?island=kauai&beach=hanalei', ctx(Buffer.from('<html>missing</html>'), { 'content-type': 'text/html' }, 404));
check(gone && gone.status === 404 && await gone.text() === '<html>missing</html>', 'handler', 'a reply that is not 200 must pass through unchanged');
check(await handler(new Request(SITE + '/?island=kauai&beach=hanalei'), { next: async () => { throw new Error('origin down'); } }) === undefined, 'handler', 'an error must fall through to the untouched page');

// ── the link a preview points back to ──
const link = (q) => cleanLink(new URL(SITE + q));
check(link('/?island=kauai&beach=hanalei&via=wa') === `${SITE}/?island=kauai&beach=hanalei`, 'clean link', 'the via counter must go: ' + link('/?island=kauai&beach=hanalei&via=wa'));
check(link('/?via=line&lang=ja&beach=waikiki&island=oahu&ref=hotel-x&utm_source=a&fbclid=b') === `${SITE}/?island=oahu&beach=waikiki&lang=ja&ref=hotel-x`, 'clean link', 'language and partner tag stay, counters and strangers go: ' + link('/?via=line&lang=ja&beach=waikiki&island=oahu&ref=hotel-x&utm_source=a&fbclid=b'));
check(link('/go/maui?hike=waihee_ridge&beach=') === `${SITE}/go/maui?hike=waihee_ridge`, 'clean link', 'the path stays and an empty place is skipped: ' + link('/go/maui?hike=waihee_ridge&beach='));
for (const w of ['w-card', 'w-kayakkauai', 'W-Card']) check(link('/?island=kauai&beach=hanalei&ref=' + w) === `${SITE}/?island=kauai&beach=hanalei`, 'clean link', `a widget's tag (${w}) counts a click from that site, so it must go`);
check(link('/?island=kauai&beach=hanalei&food=x') === `${SITE}/?island=kauai&beach=hanalei`, 'clean link', 'only the place the preview is about is kept');
check(link('/?island=ka"uai&beach=hanalei&lang=<b>&ref=a b') === `${SITE}/?beach=hanalei`, 'clean link', 'values with odd characters must be dropped: ' + link('/?island=ka"uai&beach=hanalei&lang=<b>&ref=a b'));

// ── byte ranges, which Facebook's crawler sends ──
const ranged = await call('/?island=kauai&beach=hanalei&via=copy', ctx(), 'GET', { range: 'bytes=0-524287', 'if-range': '"abc"', 'user-agent': 'facebookexternalhit/1.1', 'accept-language': 'ja' });
const sent = nextArgs[0];
check(nextArgs.length === 1 && sent instanceof Request, 'range', 'a ranged request must hand Netlify a request of its own');
check(sent && !sent.headers.has('range') && !sent.headers.has('if-range'), 'range', 'the byte range must not reach the app page');
check(sent && sent.url === SITE + '/?island=kauai&beach=hanalei&via=copy' && sent.method === 'GET' && sent.headers.get('user-agent') === 'facebookexternalhit/1.1' && sent.headers.get('accept-language') === 'ja', 'range', 'everything else about the request must stay');
const rangedText = ranged ? await ranged.text() : '';
check(ranged && ranged.status === 200 && rangedText === okText, 'range', 'a ranged request must get the same whole rewritten page');
// If a range comes back anyway, one from byte 0 is rewritten and its Content-Range corrected.
const END = 524287, headOf = app.subarray(0, END + 1);
const partHeaders = Object.assign({}, originHeaders, { 'content-length': String(headOf.length), 'content-range': `bytes 0-${END}/${app.length}` });
const part = await call('/?island=kauai&beach=hanalei', ctx(headOf, partHeaders, 206), 'GET', { range: `bytes=0-${END}` });
const partBody = part ? Buffer.from(await part.arrayBuffer()) : Buffer.alloc(0);
const grewBy = partBody.length - headOf.length;
check(part && part.status === 206 && partBody.toString().includes(`content="${TODAY_TITLE}"`), 'range', 'a 206 from byte 0 must be rewritten and stay a 206');
check(grewBy !== 0 && part.headers.get('content-range') === `bytes 0-${END + grewBy}/${app.length + grewBy}`, 'range', `Content-Range must match the bytes sent: ${part && part.headers.get('content-range')} for ${partBody.length} bytes`);
check(partBody.subarray(partBody.length - 4096).equals(headOf.subarray(headOf.length - 4096)) && !part.headers.has('content-length') && !part.headers.has('accept-ranges'), 'range', 'the rest of the range must come through untouched, with no stale length');
const tailHeaders = Object.assign({}, originHeaders, { 'content-range': `bytes 524288-${app.length - 1}/${app.length}` });
const tailPart = await call('/?island=kauai&beach=hanalei', ctx(app.subarray(524288), tailHeaders, 206), 'GET', { range: 'bytes=524288-' });
check(tailPart && tailPart.status === 206 && tailPart.headers.get('content-range') === tailHeaders['content-range'] && Buffer.from(await tailPart.arrayBuffer()).equals(app.subarray(524288)), 'range', 'a range that does not start at byte 0 must pass through unchanged');

// ── how it is wired ──
// /kauai, /maui, /oahu and /hawaii are pages of their own, so a beach's tags on one would be wrong.
check(JSON.stringify(config.path) === '["/","/go/*"]', 'config', `the paths are ${JSON.stringify(config.path)}`);
check(config.onError === 'bypass', 'config', 'an error in the function must never take the app page down');

// ── every real place page in the repo ──
// Each beach, trail, activity and market page must give a preview that carries the page's own
// name for the place, and every other page in those folders must give none. This is where a
// change to the pages (their titles, their JSON-LD, the daily job's dated sentence) shows up.
const ISLANDS = [['kauai', 'today', 'kauai', 'Kauaʻi'], ['maui', 'maui/today', 'maui', 'Maui'], ['oahu', 'oahu/today', 'oahu', 'Oʻahu'], ['hawaii', 'big-island/today', 'big-island', 'Hawaiʻi Island']];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const noonOn = (date) => new Date(Date.UTC(2026, MONTHS.indexOf(date.split(' ')[0]), Number(date.split(' ')[1]), 22));   // noon that day in Hawaii
const plainText = (t) => t.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const metaIn = (html, prop) => { const m = html.match(new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)"`)); return m ? plainText(m[1]) : ''; };
// The place a real page says it is about, read here on its own: { name, island, kind, id }.
const ownPlace = (html) => {
  for (const block of html.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) || []) {
    let own = null;
    JSON.stringify(JSON.parse(block.replace(/^<script[^>]*>|<\/script>$/g, '')), (key, v) => {
      const m = v && typeof v.hasMap === 'string' && v.hasMap.match(/^https:\/\/oceansafety\.app\/\?island=([a-z]+)&(beach|hike|act|market)=([a-z0-9_-]+)$/);
      if (m && !own) own = { name: v.name, island: m[1], kind: m[2], id: m[3] };
      return v;
    });
    if (own) return own;
  }
  return null;
};
const htmlIn = (dir) => fs.existsSync(path.join(ROOT, dir)) ? fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.html')).sort() : [];
let beaches = 0, dated = 0, stockLine = 0, notSwimming = 0, places = 0, others = 0, longest = '';
feed = 'real'; alerts = null;   // the made up alert above is about now, and would name itself on the real pages in the hours around noon
for (const [isl, todayDir, dir, islandName] of ISLANDS) {
  for (const f of htmlIn(todayDir)) {
    const id = f.slice(0, -5), where = `${todayDir}/${f}`, html = fs.readFileSync(path.join(ROOT, todayDir, f), 'utf8'), own = ownPlace(html);
    const link = `/?island=${isl}&beach=${id}`;
    if (!own) { others++; check(await pv(link) === null, where, 'a page about no single place must give no preview'); continue; }
    beaches++;
    check(own.island === isl && own.kind === 'beach' && own.id === id, where, `the page's map link is ${own.island} ${own.kind} ${own.id}`);
    const h1 = plainText((/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html) || ['', ''])[1].replace(/<[^>]+>/g, ''));
    check(own.name && own.name.length <= 60 && h1.includes(own.name), where, `the place name "${own.name}" is not in the page heading "${h1}"`);
    const desc = metaIn(html, 'description'), lead = parseLead(desc);
    if (!lead) {
      check(!/^[A-Z][a-z]{2} \d{1,2}[ :(]/.test(desc), where, `dated sentence has a shape the preview cannot read: "${desc.slice(0, 90)}"`);
      const words = desc.startsWith('Swimming conditions today: ') ? '' : desc, warns = words.split('. ')[0].endsWith(' is not a swimming beach');
      if (!words) stockLine++;
      if (warns) notSwimming++;
      const bare = await pv(link);
      check(bare && bare.title === `${own.name}, ${islandName}: ${warns ? 'not a swimming beach' : 'live surf and wind reading'}` && bare.desc === (words || GENERIC) && noReading(bare), where, `with no dated sentence the preview was "${bare && bare.title}" / "${bare && bare.desc}"`);
      continue;
    }
    dated++;
    // What the page says after its dated sentence, cut here in another way than the function cuts it.
    const after = desc.slice(desc.indexOf(' HST). ') + 7);
    const says = after.startsWith('Swimming conditions today: ') ? '' : after;
    const noSwim = says.split('. ')[0].endsWith(' is not a swimming beach');
    if (!says) stockLine++;
    if (noSwim) notSwimming++;
    check(!/waves near|surf near|\d ?(?:ft|mph)\b|\(read |\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d/.test(says), where, `the text after the dated sentence holds a reading or a date: "${says}"`);
    const plain = `${own.name}, ${islandName}: ${noSwim ? 'not a swimming beach' : 'live surf and wind reading'}`;
    const thatDay = noonOn(lead.date), nextDay = new Date(thatDay.getTime() + 36 * 3600e3);
    check(hawaiiToday(thatDay) === lead.date && hawaiiToday(nextDay) !== lead.date, where, `could not build the day "${lead.date}"`);
    const onItsDay = lead.open ? `${own.name}, ${islandName}, ${lead.date}: ${lead.open}` : plain;
    const alone = await pv(link + '&via=copy', thatDay);
    check(alone && alone.title === onItsDay, where, `on its day the title was "${alone && alone.title}"`);
    check(alone && alone.image === `${SITE}/og/beaches/${dir}/${id}.jpg` && fs.existsSync(path.join(ROOT, 'og/beaches', dir, id + '.jpg')), where, `the picture was ${alone && alone.image}`);
    const withText = await pv(link + '&via=wa', thatDay);
    check(withText && withText.title === onItsDay, where, `sent with the message on its day the title was "${withText && withText.title}"`);
    const later = await pv(link + '&via=copy', nextDay);
    check(later && later.title === plain, where, `a day later the title was "${later && later.title}"`);
    for (const t of [alone, withText, later]) {
      check(t && t.desc === (says || GENERIC), where, `the description was "${t && t.desc}"`);
      check(noReading(t), where, `a wave or wind number sits in the preview: "${t && t.title}" / "${t && t.desc}"`);
      if (t && t.title.length > longest.length) longest = t.title;
    }
  }
  for (const [kind, sub] of [['hike', 'trails'], ['act', 'activities'], ['market', 'markets']]) {
    for (const f of htmlIn(`${dir}/${sub}`)) {
      const slug = f.slice(0, -5), where = `${dir}/${sub}/${f}`, html = fs.readFileSync(path.join(ROOT, dir, sub, f), 'utf8'), own = ownPlace(html);
      if (!own) {
        others++;
        check(await pv(`/?island=${isl}&${kind}=${slug}`) === null && await pv(`/?island=${isl}&${kind}=${slug.replace(/-/g, '_')}`) === null, where, 'a page about no single place must give no preview');
        continue;
      }
      places++;
      check(own.island === isl && own.kind === kind && own.id.replace(/_/g, '-') === slug, where, `the page's map link is ${own.island} ${own.kind} ${own.id}`);
      const got = await pv(`/?island=${isl}&${kind}=${own.id}&via=msg`);
      check(got && got.title === (own.name.includes(',') ? own.name : `${own.name}, ${islandName}`) && asked.join() === `/${dir}/${sub}/${slug}`, where, `the preview was "${got && got.title}" from ${asked.join(', ')}`);
      check(got && got.desc === metaIn(html, 'og:description') && got.image === metaIn(html, 'og:image'), where, "the description and picture must be the page's own");
    }
  }
}
// Fourteen past days of alerts on every beach: a preview names an alert exactly where the app
// marks one (tests/nws/expected.json, which tests/nws/run.mjs holds the app to), with its end
// and the one that follows it there, and one that starts within 24 hours with its start.
const marked = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/expected.json'), 'utf8'));
const ENDS_AT = { dec16_warning: 'Thu Dec 17, 6 AM', dec23_advisory: 'Fri Dec 25, 5 AM', south_summer: 'Sun Jul 26, 6 AM', east_trades: 'Sat May 23, 6 PM', overlap: 'Tue Sep 8, 6 PM', split_shores: 'Tue Feb 24, 6 PM', portions: 'Sun Jul 26, 6 PM', no_shore_named: 'Thu Dec 24, 2 PM', pooled: 'Thu Dec 24, 2 PM', follows: 'Sun Dec 27, 11:59 PM' };
// December 27: on Hawaiʻi Island the same Advisory ran a day longer.
const endsAt = (name, isl) => name === 'follows' && isl === 'hawaii' ? 'Mon Dec 28, 11:59 PM' : ENDS_AT[name];
let named = 0, unnamed = 0, soon = 0, then = 0;
for (const c of cases) for (const [isl, , , islandName] of ISLANDS) {
  alerts = alertsAt(c.now, c.features);
  const { _not, _then, _due, ...hit } = marked[c.name][isl];
  for (const id of [...Object.keys(hit), ..._not]) {
    const r = await pv(`/?island=${isl}&beach=${id}`, new Date(c.now)), where = `${c.name} ${isl} ${id}`;
    if (!check(!!r, where, 'no preview')) continue;
    const wantAlert = hit[id] ? `NWS ${hit[id]} until ${endsAt(c.name, isl)}${_then[id] ? `, then ${_then[id].replace('High Surf ', '')}` : ''}` : _due[id] ? `NWS ${_due[id]}` : '';
    if (hit[id]) named++; else if (_due[id]) soon++; else unnamed++;
    if (_then[id]) then++;
    check(wantAlert ? r.title.endsWith(wantAlert) && r.title.includes(`, ${islandName}`) : !/NWS|High Surf/.test(r.title), where, `the app says "${wantAlert || 'no alert'}", the title was "${r.title}"`);
    check(noReading(r) && !/\bsafe\b|calm/i.test(r.title), where, `the preview was "${r.title}" / "${r.desc}"`);
    if (r.title.length > longest.length) longest = r.title;
  }
}
// Six made up days of floods (tests/nws/flood.json) on every beach, trail, activity and market. Which warning or advisory speaks of a place
// is asked of the app's own rule with our record of the place, so a page with other coordinates shows up here too.
const flooded = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/flood.json'), 'utf8')), records = JSON.parse(fs.readFileSync(path.join(ROOT, 'netlify/functions/data/beaches.json'), 'utf8'));
const rule = ['nws_surf', 'nws_flood'].map((f) => fs.readFileSync(path.join(ROOT, `scripts/${f}.inc.js`), 'utf8')).join('\n');
const R = new Function(`${rule}; return { nwsFloods, nwsFlood, NWS_FLOOD };`)(), realNow = Date.now; let wet = 0, dry = 0, both = 0;
for (const c of flooded) {
  const now = new Date(c.now); Date.now = () => now.getTime();   // an alert without an end counts for a day from now
  const up = R.nwsFloods({ features: c.features }).filter((a) => R.NWS_FLOOD[a.ev].rank > 0);
  const until = (a) => a.end ? ' until ' + new Date(a.to).toLocaleString('en-US', { timeZone: 'Pacific/Honolulu', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(/^(\w+), (\w+ \d+),? (?:at )?/, '$1 $2, ').replace(':00', '').replace(/\s/g, ' ') : ', Jan 12';
  alerts = alertsAt(c.now, c.features);
  for (const [kind, list] of [['beach', records.beaches], ['hike', records.trails], ['act', records.activities], ['market', records.markets]]) for (const x of list) {
    const r = await pv(`/?island=${x.island}&${kind}=${x.id}`, now), where = `${c.name}, ${x.island} ${kind} ${x.id}`; if (!r) continue;   // no page of its own
    const km = Math.min(12, Math.max(3, (x.length_miles || 0) * 1.609 / (x.shape === 'one way' ? 1 : 2)));   // _floodP in index.html
    const a = kind === 'market' ? null : R.nwsFlood(up, { isl: x.island, lat: x.lat, lon: x.lon, km }, now.getTime()), storm = (c.big || {})[x.island], i = a ? r.title.indexOf(`NWS ${a.ev}${until(a)}`) : -1, sea = r.title.search(/NWS High Surf/), big = r.title.indexOf(`NWS ${storm}`);
    if (!a) { dry++; check(!/Flood/.test(r.title), where, `names a flood that is not there: "${r.title}"`); continue; }
    wet++; if (sea >= 0 || storm) both++;
    check(i > 0 && r.title.match(/Flood/g).length === 1 && (sea < 0 || (R.NWS_FLOOD[a.ev].rank > 1) === i < sea) && (!storm || /Watch$/.test(storm) || (big > 0 && big < i)), where, `it lies in the area of the ${a.ev}, the title was "${r.title}"`);
    if (r.title.length > longest.length) longest = r.title;
  }
}
Date.now = realNow;
// A trail counts as far as it goes, like its card: a warning past 3 km from the pin and short of its far end is named, one past the end is not.
let far = 0;
for (const x of records.trails) {
  const km = Math.min(12, x.length_miles * 1.609 / (x.shape === 'one way' ? 1 : 2)), now = new Date(flooded[0].now), of = flooded[0].features.find((f) => /Flash Flood Warning/.test(f.properties.event));
  if (km < 3.4) continue;
  far++;
  for (const [d, named] of [[(3 + km) / 2, true], [km + .4, false]]) {
    const s = x.lat + d / 111, n = s + .02, w = x.lon - .005, e = x.lon + .005;
    const UGC = [{ kauai: 'HIC007', oahu: 'HIC003', maui: 'HIC009', hawaii: 'HIC001' }[x.island]];
    alerts = alertsAt(flooded[0].now, [{ geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] }, properties: { ...of.properties, geocode: { UGC } } }]);
    const r = await pv(`/?island=${x.island}&hike=${x.id}`, now);
    check(!!r && /Flash Flood Warning/.test(r.title) === named, `flood, ${x.island} hike ${x.id}`, `the area starts ${d.toFixed(1)} km from the pin and the trail goes ${km.toFixed(1)} km, the title was "${r && r.title}"`);
  }
}
check(far >= 20, 'real pages', `only ${far} trails that go past 3 km`);
// A trail or an activity by the sea names the surf alert its card in the app names. mark and line are the words of our pages, which
// tests/nws/pages.mjs holds to the app. The title writes the alert that follows, and one to come on another shore, in its own way.
const { mark, line } = await import(path.join(ROOT, 'netlify/functions/data/nws_lines.mjs')), { nwsRead } = await import(path.join(ROOT, 'netlify/functions/data/nws_surf.mjs'));
const shoresOf = (x) => x.sea ? x.sea.flat() : x.beach_id ? (({ nws_zone, facing_deg }) => [nws_zone, facing_deg])(records.beaches.find((b) => b.id === x.beach_id)) : [];
const bySea = [['hike', records.trails], ['act', records.activities]].flatMap(([kind, list]) => list.map((x) => ({ kind, x, s: shoresOf(x) }))); let shore = 0, inland = 0, onWay = 0;
const { both: warnings, two } = await import(path.join(ROOT, 'tests/nws/two_shores.mjs'));
for (const c of [...cases, two('Advisory', 'Warning'), two('Warning', 'Advisory'), warnings('18:00'), warnings('12:00')]) {
  const now = new Date(c.now), high = nwsRead({ features: c.features }).filter((a) => /^High Surf/.test(a.ev)); alerts = alertsAt(c.now, c.features);
  for (const { kind, x, s } of bySea) {
    const r = await pv(`/?island=${x.island}&${kind}=${x.id}`, now), where = `${c.name}, ${x.island} ${kind} ${x.id}`, m = s.length ? mark(high, x.island, s, now.getTime()) : null; if (!r) continue;   // no page of its own
    const says = m ? 'NWS ' + line(m).replace(', then a High Surf ', ', then ').replace(', and a High Surf ', '. NWS High Surf ') : '';
    if (m) { shore++; if (m.n) onWay++; } else inland++;
    check(says ? r.title.endsWith(': ' + says) : !/High Surf/.test(r.title), where, `its card says "${says || 'no alert'}", the title was "${r.title}"`);
  }
}
check(shore >= 60 && inland >= 1000 && onWay >= 5, 'real pages', `only ${shore} previews of a trail or an activity with a surf alert, ${onWay} with one to come, ${inland} without`);
alerts = null;
// The State's advisories on every real beach page, by the rule and the words of our pages (scripts/state_water.inc.js).
const DOH = new Function(`${fs.readFileSync(path.join(ROOT, 'scripts/state_water.inc.js'), 'utf8')}; return { dohFor, DOH_WORDS };`)(); let stated = 0;
for (const wideToo of [false, true]) for (const [isl, , , islandName] of ISLANDS) {
  const mine = records.beaches.filter((b) => b.island === isl), open = [...mine.filter((_, i) => i % 3 === 0).map((b, i) => adv(['brown', 'bacteria', 'sewage'][i % 3], b.id)), ...(wideToo ? [adv('brown')] : [])];
  state = stateAt(NOW, { [isl]: open });
  for (const b of mine) {
    const r = await pv(`/?island=${isl}&beach=${b.id}`), on = DOH.dohFor(open, b.id), says = on.map((a) => `${DOH.DOH_WORDS[a.type][0]}${a.wide ? ' for the whole island' : ''}, Dec 21`).join('. ');
    if (says) stated++;
    check(r && (says ? r.title.endsWith(says) && r.title.includes(`, ${islandName}`) && r.title.match(/State \w+ (?:water |spill )?advisory/g).length === on.length : !/State \w+ (?:water |spill )?advisory/.test(r.title)), `State, ${isl} ${b.id}`, `the State has "${says || 'none'}" open there, the title was "${r && r.title}"`);
    if (r && r.title.length > longest.length) longest = r.title;
  }
}
state = null;
check(stated >= 180, 'real pages', `only ${stated} previews with a State advisory`);
// A beach on the Family tab is shared under the name of its card there. It has no page but that of the beach, which speaks for it.
const { SHORES, PLACES } = await import(path.join(ROOT, 'netlify/functions/data/beach_shores.mjs')); let family = 0;
for (const [isl, , dir] of ISLANDS) for (const [key, p] of Object.entries(PLACES[isl])) {
  const [kind, id] = key.split(':'), where = `${isl} ${key}`, file = fs.existsSync(path.join(ROOT, dir, kind === 'hike' ? 'trails' : 'activities', id.replace(/_/g, '-') + '.html'));
  check(file === !p.same && (!p.beach || !!SHORES[isl][p.beach]), where, `it has ${file ? 'a' : 'no'} page of its own, and the table says otherwise`);
  if (!p.same) continue;
  family++;
  const r = await pv(`/?island=${isl}&${kind}=${id}`), beach = await pv(`/?island=${isl}&beach=${p.beach}`);
  check(r && beach && r.title === beach.title && r.desc === beach.desc && r.image === beach.image, where, `the preview was "${r && r.title}", that of the beach "${beach && beach.title}"`);
}
check(family >= 20, 'real pages', `only ${family} beaches of the Family tab`);
check(wet >= 150 && dry >= 1500 && both >= 30, 'real pages', `only ${wet} previews with a flood alert, ${both} beside another alert, ${dry} without`);
alerts = null;
check(named >= 300 && unnamed >= 300 && soon >= 40 && then >= 30, 'real pages', `only ${named} previews with an alert, ${soon} with one to come, ${then} with one that follows and ${unnamed} without`);
feed = 'up';
// Hanauma Bay carries one every day, for its open days. The others only while a surf alert covers them.
check(beaches >= 100 && dated >= 1, 'real pages', `only ${beaches} beach pages found, ${dated} with a dated sentence`);
check(places >= 100, 'real pages', `only ${places} trail, activity and market pages found`);
// The two lines the function tells swimming beaches from the rest by. If the pages reword
// either one, these fail and the function needs the new wording.
check(stockLine >= 80, 'real pages', `only ${stockLine} beach pages carry the stock line "Swimming conditions today: "`);
check(notSwimming >= 10, 'real pages', `only ${notSwimming} beach pages say "is not a swimming beach"`);
check(longest.length <= 220, 'real pages', `the longest title has ${longest.length} characters: "${longest}"`);

// ── these files follow the dash rule too ──
for (const f of ['netlify/edge-functions/share-preview.js', 'tests/share-preview/run.mjs']) {
  const t = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\\u20\d\d/g, '');
  const m = /[\u2013\u2014]/.exec(t);
  check(!m, f, `em or en dash near "${m ? t.slice(Math.max(0, m.index - 30), m.index + 20) : ''}"`);
}

if (failures.length) {
  console.error(`FAIL: ${failures.length} of ${checks} checks`);
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log(`PASS: ${checks} checks. Real pages run through: ${beaches} beaches (${notSwimming} not swimming beaches), ${places} trails, activities and markets, ${others} other pages refused. Past alerts: named on ${named} beach previews (${then} with the one that follows), ${soon} more before one starts, left off ${unnamed}. By the sea: ${shore} trails and activities. Floods: ${wet}. State advisories: ${stated}. No network.`);
