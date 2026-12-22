#!/usr/bin/env node
// Local test for the link preview edge function (netlify/edge-functions/share-preview.js).
// No network: the place pages it reads are mocked first, then every real beach, trail,
// activity and market page in the repo is run through it. The app page is the real index.html.
// Run from the repo root:  node tests/share-preview/run.mjs
//
// It fails when a preview could mislead or the function could hurt the app page:
// a reading shown that was not read today in Hawaii, a title that does not lead with the
// date and time, an NWS alert pushed behind the numbers, the word "safe" as a verdict,
// "open" written as anything but a dated open days note, a dash character, text from the
// link echoed into the page, any byte of the app page changed outside the preview tags, or
// a slow or failing lookup holding the page back.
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
function check(ok, where, msg) { checks++; if (!ok) failures.push(`${where}: ${msg}`); }

const { default: handler, previewFor, parseLead, placesIn, ownWords, hawaiiToday, rewrite, rewriteHead, cleanLink, config } =
  await import(path.join(ROOT, 'netlify/edge-functions/share-preview.js'));

// ── mocked beach and place pages, in the shape the real ones have ──
// place is [name, map link query] as the page's JSON-LD gives them. A page about no single
// place (an index, a list) has none.
const ldOf = (place) => place ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage', name: 'A page name that is not the place', about: { '@type': 'Place', name: place[0], hasMap: `${SITE}/?${place[1]}` } }, { '@type': 'WebPage', name: 'National Weather Service Honolulu', url: 'https://www.weather.gov/hfo/' }] })}</script>` : '';
const attr = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const page = (title, desc, image, place) => `<!DOCTYPE html><html><head><title>${attr(title)}</title>
<meta property="og:title" content="${attr(title)}">
<meta property="og:description" content="${attr(desc)}">
<meta property="og:image" content="${image}">
${ldOf(place)}</head><body></body></html>`;
// What real pages say after the dated sentence. Swimming beaches all carry the stock line.
const TAIL = 'Open for swimming today? Live waves, wind, known hazards and lifeguard hours. Readings, not a safety verdict.';
const HANAUMA_SAYS = "Is Hanauma Bay open today? Open Wednesday to Sunday, entry 6:45 a.m. to 1:30 p.m.; closed Mondays, Tuesdays, Christmas and New Year's Day (City and County of Honolulu). Live waves, wind and lifeguard hours, South Shore, Oʻahu. Readings, not a safety verdict.";
const QUEENS_SAYS = "Is Queen's Bath open today? The County of Kauaʻi locks the access gate through winter and on high surf days, and a locked gate means stay out. Live waves, wind and NWS alerts for this lava ledge in Princeville, North Shore, Kauaʻi. Readings, not a safety verdict.";
const POLIHALE_SAYS = "Polihale State Park is not a swimming beach. Brutal shorebreak, no lifeguard, no easy rescue, and multiple deaths. Sunset and stargazing only. Stay out of the water entirely. See today's live conditions, our score, and a calmer beach nearby.";
const LUMAHAI_SAYS = "Lumahaʻi Beach is not a swimming beach. Strong shorebreak and currents with no safe entry and multiple drownings. It's a place to photograph from the sand, not to swim. See today's live conditions, our score, and a calmer beach nearby.";
const PAGES = {
  '/today/hanalei': page('Hanalei Bay Today: Live Surf and Swim Conditions, Kauaʻi', `Dec 21: waves near 7.7 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, `${SITE}/og/beaches/kauai/hanalei.jpg`, ['Hanalei Bay', 'island=kauai&beach=hanalei']),
  '/today/kee': page('Keʻe Beach Today: Live Surf and Swim Conditions, Kauaʻi', `Dec 21: waves near 12.4 ft, wind 18 mph, NWS High Surf Warning, Small Craft Advisory (read 5:02 AM HST). ${TAIL}`, `${SITE}/og/beaches/kauai/kee.jpg`, ['Keʻe Beach', 'island=kauai&beach=kee']),
  '/today/poipu': page('Poʻipū Beach Park Today: Live Surf and Swim Conditions, Kauaʻi', `Dec 20: waves near 1.9 ft, wind 7 mph, no NWS surf alert (read 5:04 AM HST). ${TAIL}`, `${SITE}/og/beaches/kauai/poipu.jpg`, ['Poʻipū Beach Park', 'island=kauai&beach=poipu']),
  '/today/anini': page('ʻAnini Beach Today: Live Surf and Swim Conditions, Kauaʻi', `Dec 21: waves near 0.8 ft, wind 6 mph (read 5:02 AM HST). ${TAIL}`, '', ['ʻAnini Beach', 'island=kauai&beach=anini']),
  '/today/lydgate': page('Lydgate Beach Park Today: Live Surf and Swim Conditions, Kauaʻi', TAIL, `${SITE}/og/beaches/kauai/lydgate.jpg`, ['Lydgate Beach Park', 'island=kauai&beach=lydgate']),
  // Two real pages carry a question as their search title. The preview must still say the place name.
  '/oahu/today/hanauma_bay': page('Is Hanauma Bay Open Today? Hours, Surf and Swim Conditions', `Dec 21 (Mon, closed today): waves near 1.2 ft, wind 8 mph, no NWS surf alert (read 12:15 PM HST). ${HANAUMA_SAYS}`, `${SITE}/og/beaches/oahu/hanauma_bay.jpg`, ['Hanauma Bay', 'island=oahu&beach=hanauma_bay']),
  '/today/queens_bath': page("Is Queen's Bath Open Today? Gate, Surf and Hazard Check", `Dec 21: waves near 7.9 ft, wind 11 mph, no NWS surf alert (read 12:15 PM HST). ${QUEENS_SAYS}`, `${SITE}/og/beaches/kauai/queens_bath.jpg`, ["Queen's Bath", 'island=kauai&beach=queens_bath']),
  // Places that are not swimming beaches say so, and why, where the others carry the stock line.
  '/today/polihale': page('Polihale State Park Today: Live Surf and Hazard Check, Kauaʻi', `Dec 21: waves near 9.1 ft, wind 14 mph, no NWS surf alert (read 12:15 PM HST). ${POLIHALE_SAYS}`, `${SITE}/og/beaches/kauai/polihale.jpg`, ['Polihale State Park', 'island=kauai&beach=polihale']),
  '/today/lumahai': page('Lumahaʻi Beach Today: Live Surf and Hazard Check, Kauaʻi', `Dec 21: waves near 12.4 ft, wind 18 mph, NWS High Surf Warning (read 5:02 AM HST). ${LUMAHAI_SAYS}`, `${SITE}/og/beaches/kauai/lumahai.jpg`, ['Lumahaʻi Beach', 'island=kauai&beach=lumahai']),
  // A dated sentence in a shape the function does not know, ahead of a warning.
  '/today/odd': page('Odd Beach Today: Live Surf and Hazard Check, Kauaʻi', '21 Dec: surf 7.7 ft, wind 9 mph (read 12:15 PM HST). Odd Beach is not a swimming beach. Stay out.', '', ['Odd Beach', 'island=kauai&beach=odd']),
  '/maui/today/kapalua': page('Kapalua Bay Today: Live Surf and Swim Conditions, Maui', `Dec 21: waves near 2.1 ft, wind 11 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, `${SITE}/og/beaches/maui/kapalua.jpg`, ['Kapalua Bay', 'island=maui&beach=kapalua']),
  '/maui/today/mokapu_ulua': page('Mokapu & Ulua Beach Today: Live Surf and Swim Conditions, Maui', `Dec 21: waves near 1.4 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, `${SITE}/og/beaches/maui/mokapu_ulua.jpg`, ['Mokapu & Ulua Beach', 'island=maui&beach=mokapu_ulua']),
  '/big-island/today/hapuna': page('Hāpuna Beach Today: Live Surf and Swim Conditions, Hawaiʻi Island', `Dec 21: waves near 1.8 ft, wind 5 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, `${SITE}/og/beaches/big-island/hapuna.jpg`, ['Hāpuna Beach', 'island=hawaii&beach=hapuna']),
  '/kauai/trails/sleeping-giant': page('Sleeping Giant (Nounou East)', 'Length, climb, parking and a trail map.', `${SITE}/icons/og-image.png`, ['Sleeping Giant (Nounou East)', 'island=kauai&hike=sleeping_giant']),
  '/kauai/markets/fm-hanalei-sat': page('Hanalei Farmers Market', 'Saturday morning market.', `${SITE}/icons/og-image.png`, ['Hanalei Farmers Market', 'island=kauai&market=fm_hanalei_sat']),
  '/oahu/activities/tantalus': page('Puʻu ʻUalakaʻa State Wayside (Tantalus Lookout), Honolulu', 'Lookout over Honolulu.', `${SITE}/icons/og-image.png`, ['Puʻu ʻUalakaʻa State Wayside (Tantalus Lookout), Honolulu', 'island=oahu&act=tantalus']),
  // Pages in the same folders that are about no single place.
  '/today/index': page('Kauaʻi Beach Conditions Today: Live Surf and Swim Conditions', `Dec 21: waves near 3.0 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, `${SITE}/icons/og-image.png`),
  '/today/dangerous-beaches': page('Most Dangerous Beaches on Kauaʻi, and Where to Swim Instead', 'A list.', `${SITE}/icons/og-image.png`),
  '/kauai/trails/index': page('Kauaʻi trails', 'Every trail.', `${SITE}/icons/og-image.png`),
  '/maui/food/cheap-eats-maui': page('Cheap eats on Maui: 9 Places, Hours and Prices', 'A list.', `${SITE}/icons/og-image.png`),
  // Pages whose own map link is another place, or the same place on another island.
  '/today/twin': page('Twin Beach Today: Live Surf and Swim Conditions, Kauaʻi', `Dec 21: waves near 2.0 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, '', ['Hanalei Bay', 'island=kauai&beach=hanalei']),
  '/maui/today/strayed': page('Strayed Beach Today: Live Surf and Swim Conditions, Maui', `Dec 21: waves near 2.0 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, '', ['Strayed Beach', 'island=kauai&beach=strayed']),
  '/kauai/trails/kind-mix': page('Kind Mix', 'A trail page that points at a beach.', '', ['Kind Mix', 'island=kauai&beach=kind_mix']),
  // Structured data that cannot be read, alone and ahead of a block that can.
  '/today/broken': `<!DOCTYPE html><html><head><meta property="og:title" content="Broken Beach Today: Live Surf and Swim Conditions"><script type="application/ld+json">{"@graph": [</script></head></html>`,
  '/today/mended': `<!DOCTYPE html><html><head><meta property="og:description" content="Dec 21: waves near 2.0 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}"><script type="application/ld+json">{oops</script><script type='application/ld+json' id="x">[{"@type":"Place","hasMap":"${SITE}/?island=kauai&beach=mended","name":" Mended Beach "}]</script></head></html>`,
};
// A page as the repo holds it: /today/hanalei is today/hanalei.html, the way Netlify serves it.
const realPage = (p) => { const f = path.join(ROOT, p + '.html'); return /^\/[a-z0-9_\/-]+$/i.test(p) && fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };
let asked = [];
let feed = 'up';   // up | down | slow | real
globalThis.fetch = async (url) => {
  const p = new URL(url).pathname;
  asked.push(p);
  if (feed === 'down') throw new Error('page fetch failed');
  if (feed === 'slow') await new Promise((r) => setTimeout(r, 1700));
  const body = feed === 'real' ? realPage(p) : PAGES[p];
  return body ? new Response(body, { status: 200, headers: { 'content-type': 'text/html' } }) : new Response('Not found', { status: 404 });
};
const pv = (link, now = NOW) => { asked = []; return previewFor(new URL(SITE + link), SITE, now); };

// ── the date in Hawaii ──
check(hawaiiToday(new Date('2026-12-22T05:00:00Z')) === 'Dec 21', 'date', '7 PM on Dec 21 in Hawaii must read Dec 21');
check(hawaiiToday(new Date('2026-12-22T10:30:00Z')) === 'Dec 22', 'date', '12:30 AM on Dec 22 in Hawaii must read Dec 22');
check(hawaiiToday(new Date('2027-01-05T20:00:00Z')) === 'Jan 5', 'date', 'a one digit day is written without a zero, as the beach pages write it');

// ── the dated sentence ──
const L1 = parseLead('Dec 21: waves near 7.7 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST). More text.');
check(L1 && L1.date === 'Dec 21' && L1.time === '12:15 PM HST' && L1.readings === 'waves near 7.7 ft, wind 9 mph' && L1.alert === '' && L1.open === '', 'lead', 'plain sentence not read');
const L2 = parseLead('Dec 21: waves near 12.4 ft, wind 18 mph, NWS High Surf Warning, Small Craft Advisory (read 5:02 AM HST). More.');
check(L2 && L2.alert === 'NWS High Surf Warning, Small Craft Advisory', 'lead', 'NWS alert not read');
const L3 = parseLead('Dec 21 (Wed, open today, entry 6:45 a.m. to 1:30 p.m.): waves near 1.2 ft, wind 8 mph, no NWS surf alert (read 12:15 PM HST). ');
check(L3 && L3.open === 'open today, entry 6:45 a.m. to 1:30 p.m.', 'lead', 'open days note not read');
check(parseLead('Dec 21: waves near 0.8 ft, wind 6 mph (read 5:02 AM HST). ') !== null, 'lead', 'sentence written while the alerts feed was down not read');
for (const bad of ['', 'Open for swimming today?', 'Dec 21: calm and lovely (read 5 AM HST).', 'Dec 21: waves near 2 ft, wind 5 mph, no NWS surf alert.', null])
  check(parseLead(bad) === null, 'lead', `"${bad}" must not be read as a dated sentence`);

// ── what a preview says ──
const say = [];
const fresh = await pv('/?island=kauai&beach=hanalei&via=copy');
say.push(fresh);
check(fresh && fresh.title === 'Hanalei Bay, Dec 21, 12:15 PM HST: waves near 7.7 ft, wind 9 mph', 'fresh', `title was "${fresh && fresh.title}"`);
check(fresh && fresh.image === `${SITE}/og/beaches/kauai/hanalei.jpg`, 'fresh', 'picture is not the beach page picture');
check(fresh && /Conditions change/.test(fresh.desc) && /not a safety verdict/.test(fresh.desc) && /read 12:15 PM HST/.test(fresh.desc), 'fresh', 'description lost the read time or the caution');
check(asked.length === 1 && asked[0] === '/today/hanalei', 'fresh', `read ${asked.join(', ')}`);

const alert = await pv('/?island=kauai&beach=kee');
say.push(alert);
check(alert && alert.title === 'Keʻe Beach, Dec 21, 5:02 AM HST: NWS High Surf Warning, Small Craft Advisory, waves near 12.4 ft, wind 18 mph', 'alert', `title was "${alert && alert.title}"`);
check(alert && alert.title.indexOf('NWS') < alert.title.indexOf('waves'), 'alert', 'the NWS alert must come before the numbers');

const shut = await pv('/?island=oahu&beach=hanauma_bay');
say.push(shut);
check(shut && shut.title === 'Hanauma Bay, Dec 21, 12:15 PM HST: closed today, waves near 1.2 ft, wind 8 mph', 'closed', `title was "${shut && shut.title}"`);
const ledge = await pv('/?island=kauai&beach=queens_bath');
say.push(ledge);
check(ledge && ledge.title === "Queen's Bath, Dec 21, 12:15 PM HST: waves near 7.9 ft, wind 11 mph", 'name', `a page titled with a question must still give the place name, was "${ledge && ledge.title}"`);
check(ledge && ledge.desc === `Dec 21: waves near 7.9 ft, wind 11 mph, no NWS surf alert (read 12:15 PM HST). ${QUEENS_SAYS}`, 'own words', `the page's own gate warning must stay, description was "${ledge && ledge.desc}"`);
const ledgeText = await pv('/?island=kauai&beach=queens_bath&via=msg');
say.push(ledgeText);
check(ledgeText && ledgeText.title === "Queen's Bath, Kauaʻi: live surf and wind reading" && ledgeText.desc === QUEENS_SAYS, 'own words', `with message: "${ledgeText && ledgeText.title}" / "${ledgeText && ledgeText.desc}"`);
check(shut && shut.desc.endsWith(HANAUMA_SAYS), 'own words', 'the open days must stay in the description');

// A place that is not a swimming beach says so in the title, ahead of any numbers, on any day.
const noSwim = await pv('/?island=kauai&beach=polihale');
say.push(noSwim);
check(noSwim && noSwim.title === 'Polihale State Park, Dec 21, 12:15 PM HST: not a swimming beach, waves near 9.1 ft, wind 14 mph', 'not a swimming beach', `title was "${noSwim && noSwim.title}"`);
check(noSwim && noSwim.desc === `Dec 21: waves near 9.1 ft, wind 14 mph, no NWS surf alert (read 12:15 PM HST). ${POLIHALE_SAYS}`, 'not a swimming beach', `description was "${noSwim && noSwim.desc}"`);
for (const [link, when, why] of [['/?island=kauai&beach=polihale&via=wa', NOW, 'sent with the message'], ['/?island=kauai&beach=polihale', new Date('2026-12-22T10:30:00Z'), 'a day later'], ['/?island=kauai&beach=polihale&via=line', new Date('2026-12-22T10:30:00Z'), 'a day later, with the message']]) {
  const r = await pv(link, when);
  say.push(r);
  check(r && r.title === 'Polihale State Park, Kauaʻi: not a swimming beach' && r.desc === POLIHALE_SAYS, 'not a swimming beach', `${why}: "${r && r.title}" / "${r && r.desc}"`);
}
const noSwimAlert = await pv('/?island=kauai&beach=lumahai&via=copy');
say.push(noSwimAlert);
check(noSwimAlert && noSwimAlert.title === 'Lumahaʻi Beach, Dec 21, 5:02 AM HST: not a swimming beach, NWS High Surf Warning, waves near 12.4 ft, wind 18 mph', 'not a swimming beach', `on an alert day the title was "${noSwimAlert && noSwimAlert.title}"`);
const noSwimAlertText = await pv('/?island=kauai&beach=lumahai&via=msg');
say.push(noSwimAlertText);
check(noSwimAlertText && noSwimAlertText.title === 'Lumahaʻi Beach, Kauaʻi: not a swimming beach. Dec 21: NWS High Surf Warning' && noSwimAlertText.desc === LUMAHAI_SAYS, 'not a swimming beach', `on an alert day, with the message: "${noSwimAlertText && noSwimAlertText.title}"`);
const noSwimLater = await pv('/?island=kauai&beach=lumahai&via=msg', new Date('2026-12-22T10:30:00Z'));
check(noSwimLater && noSwimLater.title === 'Lumahaʻi Beach, Kauaʻi: not a swimming beach', 'not a swimming beach', `yesterday's alert must drop out and the standing line stay, was "${noSwimLater && noSwimLater.title}"`);
// The page's own words are kept only behind a dated sentence this file can read, so a reading
// written in another shape can never ride along with them.
const odd = await pv('/?island=kauai&beach=odd');
say.push(odd);
check(odd && odd.title === 'Odd Beach, Kauaʻi: live surf and wind reading' && !/\d/.test(odd.desc), 'own words', `a reading in an unknown shape got through: "${odd && odd.title}" / "${odd && odd.desc}"`);
check(ownWords('Dec 21: waves near 1.0 ft, wind 5 mph (read 5:02 AM HST).', parseLead('Dec 21: waves near 1.0 ft, wind 5 mph (read 5:02 AM HST).')) === '' && ownWords(POLIHALE_SAYS, null) === '', 'own words', 'nothing after the dated sentence, or no dated sentence, means no words of its own');

const amp = await pv('/?island=maui&beach=mokapu_ulua&via=msg');
say.push(amp);
check(amp && amp.title === 'Mokapu & Ulua Beach, Maui: live surf and wind reading', 'name', `title was "${amp && amp.title}"`);

// A link sent with the app's ready message already has the live call and numbers in its text.
// The preview must not put a second, different reading under it.
for (const via of ['msg', 'wa', 'line']) {
  const withText = await pv('/?island=kauai&beach=hanalei&via=' + via);
  say.push(withText);
  check(withText && withText.title === 'Hanalei Bay, Kauaʻi: live surf and wind reading', 'with message', `via=${via}: title was "${withText && withText.title}"`);
  check(withText && !/\d/.test(withText.title) && !/\d/.test(withText.desc), 'with message', `via=${via}: a number sits in the preview`);
  check(withText && withText.image === `${SITE}/og/beaches/kauai/hanalei.jpg`, 'with message', `via=${via}: the place picture must stay`);
}
const alertText = await pv('/?island=kauai&beach=kee&via=msg');
say.push(alertText);
check(alertText && alertText.title === 'Keʻe Beach, Kauaʻi, Dec 21: NWS High Surf Warning, Small Craft Advisory', 'with message', `alert title was "${alertText && alertText.title}"`);
check(alertText && !/waves near|\d ft\b|\bmph\b|\d/.test(alertText.title.replace('Dec 21', '') + alertText.desc), 'with message', 'the alert must come without the numbers');
const shutText = await pv('/?island=oahu&beach=hanauma_bay&via=line');
say.push(shutText);
check(shutText && shutText.title === 'Hanauma Bay, Oʻahu, Dec 21: closed today', 'with message', `closed title was "${shutText && shutText.title}"`);
const staleAlert = await pv('/?island=kauai&beach=kee&via=msg', new Date('2026-12-22T10:30:00Z'));
check(staleAlert && !/NWS|\d/.test(staleAlert.title), 'with message', "yesterday's alert must drop out too");
// An open day at Hanauma Bay. The note is the page's own and is true for its date only.
const closedDay = PAGES['/oahu/today/hanauma_bay'];
PAGES['/oahu/today/hanauma_bay'] = closedDay.replace(/Dec 21 \(Mon, closed today\)/g, 'Dec 23 (Wed, open today, entry 6:45 a.m. to 1:30 p.m.)');
const DEC23 = new Date('2026-12-24T00:30:00Z'), DEC24 = new Date('2026-12-25T00:30:00Z');
const openDay = await pv('/?island=oahu&beach=hanauma_bay', DEC23);
say.push(openDay);
check(openDay && openDay.title === 'Hanauma Bay, Dec 23, 12:15 PM HST: open today, entry 6:45 a.m. to 1:30 p.m., waves near 1.2 ft, wind 8 mph', 'open day', `title was "${openDay && openDay.title}"`);
const openDayText = await pv('/?island=oahu&beach=hanauma_bay&via=wa', DEC23);
say.push(openDayText);
check(openDayText && openDayText.title === 'Hanauma Bay, Oʻahu, Dec 23: open today, entry 6:45 a.m. to 1:30 p.m.', 'open day', `with message, title was "${openDayText && openDayText.title}"`);
for (const via of ['copy', 'wa']) {
  const dayAfter = await pv('/?island=oahu&beach=hanauma_bay&via=' + via, DEC24);
  say.push(dayAfter);
  check(dayAfter && dayAfter.title === 'Hanauma Bay, Oʻahu: live surf and wind reading', 'open day', `via=${via}: yesterday's "open today" must drop out, was "${dayAfter && dayAfter.title}"`);
}
PAGES['/oahu/today/hanauma_bay'] = closedDay;
for (const via of ['copy', '', 'qr', 'MSG']) {
  const alone = await pv('/?island=kauai&beach=hanalei' + (via ? '&via=' + via : ''));
  check(alone && alone.title === 'Hanalei Bay, Dec 21, 12:15 PM HST: waves near 7.7 ft, wind 9 mph', 'alone', `via=${via || 'none'}: a link on its own must keep the dated reading, was "${alone && alone.title}"`);
}

const stale = await pv('/?island=kauai&beach=poipu');
say.push(stale);
check(stale && !/\d/.test(stale.title) && !/\d/.test(stale.desc), 'stale', `yesterday's reading shown: "${stale && stale.title}"`);
check(stale && stale.title === 'Poʻipū Beach Park, Kauaʻi: live surf and wind reading', 'stale', `title was "${stale && stale.title}"`);
const tomorrow = await pv('/?island=kauai&beach=hanalei', new Date('2026-12-22T10:30:00Z'));
check(tomorrow && !/\d/.test(tomorrow.title), 'stale', 'a Dec 21 reading must drop out once it is Dec 22 in Hawaii');

const undated = await pv('/?island=kauai&beach=lydgate');
say.push(undated);
check(undated && !/\d/.test(undated.title), 'undated', 'a page with no dated sentence must give no numbers');
const noPic = await pv('/?island=kauai&beach=anini');
check(noPic && noPic.image === `${SITE}/og/beaches/kauai/anini.jpg` && /waves near 0\.8 ft/.test(noPic.title), 'no picture', 'falls back to the picture for that beach');

// ── which page is read ──
await pv('/maui?beach=kapalua');
check(asked.join() === '/maui/today/kapalua', 'island', `island in the path: read ${asked.join(', ')}`);
await pv('/go/hawaii?beach=hapuna');
check(asked.join() === '/big-island/today/hapuna', 'island', `/go/ path: read ${asked.join(', ')}`);
const found = await pv('/?beach=hapuna');
check(found && /^Hāpuna Beach, Dec 21/.test(found.title) && asked.join() === '/today/hapuna,/maui/today/hapuna,/oahu/today/hapuna,/big-island/today/hapuna', 'island', `no island in the link: read ${asked.join(', ')}`);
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
check(mended && mended.title === 'Mended Beach, Dec 21, 12:15 PM HST: waves near 2.0 ft, wind 9 mph', 'place data', `a block that cannot be read must not hide the next one, title was "${mended && mended.title}"`);
check(await pv('/?island=maui&food=cheap_eats_maui') === null && asked.length === 0, 'not a place', 'food cards have no page of their own, so no page is read for one');
check(placesIn('').length === 0 && placesIn(null).length === 0 && placesIn('<script type="application/ld+json">null</script>').length === 0, 'place data', 'a page with no structured data names no place');
const deep = placesIn('<script type="application/ld+json">{"a":[{"b":{"name":"Deep","hasMap":"https://x.test/?island=kauai&beach=deep"}},{"name":7,"hasMap":"https://x.test/"},{"name":"No link"}]}</script>');
check(deep.length === 1 && deep[0].name === 'Deep', 'place data', `only a thing with a name and a map link counts, found ${JSON.stringify(deep)}`);

// ── house rules on every line a preview can say ──
// These hold for every line the function writes itself. A description in the page's own words
// (a place page, or a beach page's warning) is the page's copy, checked word for word above.
for (const p of say.filter(Boolean)) for (const s of [p.title].concat(/Free, no signup\.$/.test(p.desc || '') ? [p.desc] : [])) {
  check(!/[\u2013\u2014]/.test(s), 'words', `dash in "${s}"`);
  check(!/\bsafe\b/i.test(s.replace(/Ocean Safe/g, '')), 'words', `"safe" used as a verdict in "${s}"`);
  check(!/\b(drowning|rescue)s?\b/i.test(s), 'words', `drowning or rescue wording in "${s}"`);
}
// Next to a place name, "open" reads as the beach being open. A title may say it only as the
// page's own open days note, behind that note's date.
const OPEN_NOTE = /, [A-Z][a-z]{2} \d{1,2}(?:, \d{1,2}:\d{2} [AP]M HST)?: open today\b/;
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
const call = async (link, c = ctx(), method = 'GET', headers = {}) => { nexts = 0; nextArgs = []; asked = []; return handler(new Request(SITE + link, { method, headers }), c); };

check(await call('/') === undefined && nexts === 0 && asked.length === 0, 'handler', 'a plain app link must pass straight through');
check(await call('/?island=maui&show=snorkel&via=msg') === undefined && nexts === 0, 'handler', 'a link with no place must pass straight through');
check(await call('/?island=kauai&beach=hanalei', ctx(), 'POST') === undefined && nexts === 0, 'handler', 'only GET is handled');

// The function reads the clock itself, so this page is dated today, whenever the test runs.
const TODAY = hawaiiToday();
PAGES['/today/hanalei'] = page('Hanalei Bay Today: Live Surf and Swim Conditions, Kauaʻi', `${TODAY}: waves near 7.7 ft, wind 9 mph, no NWS surf alert (read 12:15 PM HST). ${TAIL}`, `${SITE}/og/beaches/kauai/hanalei.jpg`, ['Hanalei Bay', 'island=kauai&beach=hanalei']);
feed = 'up';
const ok = await call('/?island=kauai&beach=hanalei&utm_source=x');
const okText = ok ? await ok.text() : '';
check(ok && ok.status === 200 && nexts === 1, 'handler', 'a shared beach link must answer 200 from one read of the app page');
check(nextArgs.length === 0, 'handler', 'with no byte range the app page must be asked for exactly as Netlify documents it, with no arguments');
check(okText.includes(`<meta property="og:title" content="Hanalei Bay, ${TODAY}, 12:15 PM HST: waves near 7.7 ft, wind 9 mph">`), 'handler', 'og:title not rewritten');
check(okText.includes(`<meta property="og:image" content="${SITE}/og/beaches/kauai/hanalei.jpg">`), 'handler', 'og:image not rewritten');
check(okText.includes(`<meta property="og:url" content="${SITE}/?island=kauai&amp;beach=hanalei">`), 'handler', 'og:url must be the place link with nothing else from the address');
const sentWith = await call('/?island=kauai&beach=hanalei&via=wa');
const sentWithText = sentWith ? await sentWith.text() : '';
check(sentWithText.includes(`<meta property="og:title" content="Hanalei Bay, Kauaʻi: live surf and wind reading">`) && sentWithText.includes(`<meta property="og:url" content="${SITE}/?island=kauai&amp;beach=hanalei">`), 'handler', 'a link sent with the ready message must name the place only, and og:url must drop the via counter');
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
feed = 'slow';
const t0 = Date.now();
await same(await call('/?island=kauai&beach=hanalei'), 'a slow lookup must serve the app page unchanged');
check(Date.now() - t0 < 1500, 'handler', `a slow lookup held the page for ${Date.now() - t0} ms`);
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
check(link('/maui?hike=waihee_ridge&beach=') === `${SITE}/maui?hike=waihee_ridge`, 'clean link', 'the path stays and an empty place is skipped: ' + link('/maui?hike=waihee_ridge&beach='));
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
check(part && part.status === 206 && partBody.toString().includes(`content="Hanalei Bay, ${TODAY}, 12:15 PM HST: waves near 7.7 ft, wind 9 mph"`), 'range', 'a 206 from byte 0 must be rewritten and stay a 206');
check(grewBy !== 0 && part.headers.get('content-range') === `bytes 0-${END + grewBy}/${app.length + grewBy}`, 'range', `Content-Range must match the bytes sent: ${part && part.headers.get('content-range')} for ${partBody.length} bytes`);
check(partBody.subarray(partBody.length - 4096).equals(headOf.subarray(headOf.length - 4096)) && !part.headers.has('content-length') && !part.headers.has('accept-ranges'), 'range', 'the rest of the range must come through untouched, with no stale length');
const tailHeaders = Object.assign({}, originHeaders, { 'content-range': `bytes 524288-${app.length - 1}/${app.length}` });
const tailPart = await call('/?island=kauai&beach=hanalei', ctx(app.subarray(524288), tailHeaders, 206), 'GET', { range: 'bytes=524288-' });
check(tailPart && tailPart.status === 206 && tailPart.headers.get('content-range') === tailHeaders['content-range'] && Buffer.from(await tailPart.arrayBuffer()).equals(app.subarray(524288)), 'range', 'a range that does not start at byte 0 must pass through unchanged');

// ── how it is wired ──
check(Array.isArray(config.path) && config.path.includes('/') && config.path.every((p) => p.startsWith('/')), 'config', 'paths must start with / and include the app root');
check(config.onError === 'bypass', 'config', 'an error in the function must never take the app page down');

// ── every real place page in the repo ──
// Each beach, trail, activity and market page must give a preview that carries the page's own
// name for the place, and every other page in those folders must give none. This is where a
// change to the pages (their titles, their JSON-LD, the daily job's dated sentence) shows up.
const ISLANDS = [['kauai', 'today', 'kauai', 'Kauaʻi'], ['maui', 'maui/today', 'maui', 'Maui'], ['oahu', 'oahu/today', 'oahu', 'Oʻahu'], ['hawaii', 'big-island/today', 'big-island', 'Hawaiʻi Island']];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const noonOn = (date) => new Date(Date.UTC(2026, MONTHS.indexOf(date.split(' ')[0]), Number(date.split(' ')[1]), 22));   // noon that day in Hawaii
const plainText = (t) => t.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const metaIn = (html, prop) => { const m = html.match(new RegExp(`<meta property="${prop}" content="([^"]*)"`)); return m ? plainText(m[1]) : ''; };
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
const GENERIC = 'Live waves, wind, known hazards and lifeguard hours. Readings, not a safety verdict. Free, no signup.';
let beaches = 0, dated = 0, stockLine = 0, notSwimming = 0, places = 0, others = 0, longest = '';
feed = 'real';
for (const [isl, todayDir, dir, islandName] of ISLANDS) {
  for (const f of htmlIn(todayDir)) {
    const id = f.slice(0, -5), where = `${todayDir}/${f}`, html = fs.readFileSync(path.join(ROOT, todayDir, f), 'utf8'), own = ownPlace(html);
    const link = `/?island=${isl}&beach=${id}`;
    if (!own) { others++; check(await pv(link) === null, where, 'a page about no single place must give no preview'); continue; }
    beaches++;
    check(own.island === isl && own.kind === 'beach' && own.id === id, where, `the page's map link is ${own.island} ${own.kind} ${own.id}`);
    check(own.name && own.name.length <= 60 && metaIn(html, 'og:title').includes(own.name), where, `the place name "${own.name}" is not in the page title "${metaIn(html, 'og:title')}"`);
    const desc = metaIn(html, 'og:description'), lead = parseLead(desc);
    if (!lead) {
      check(!/^[A-Z][a-z]{2} \d{1,2}[ :(]/.test(desc), where, `dated sentence has a shape the preview cannot read: "${desc.slice(0, 90)}"`);
      const bare = await pv(link);
      check(bare && bare.title === `${own.name}, ${islandName}: live surf and wind reading` && bare.desc === GENERIC, where, `with no dated sentence the preview was "${bare && bare.title}" / "${bare && bare.desc}"`);
      continue;
    }
    dated++;
    // What the page says after its dated sentence, cut here in another way than the function cuts it.
    const after = desc.slice(desc.indexOf(' HST). ') + 7);
    const says = after.startsWith('Open for swimming today?') ? '' : after;
    const noSwim = says.split('. ')[0].endsWith(' is not a swimming beach');
    if (!says) stockLine++;
    if (noSwim) notSwimming++;
    check(!/waves near|\d ?(?:ft|mph)\b|\(read |\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d/.test(says), where, `the text after the dated sentence holds a reading or a date: "${says}"`);
    const plain = `${own.name}, ${islandName}: ${noSwim ? 'not a swimming beach' : 'live surf and wind reading'}`;
    const thatDay = noonOn(lead.date), nextDay = new Date(thatDay.getTime() + 36 * 3600e3);
    check(hawaiiToday(thatDay) === lead.date && hawaiiToday(nextDay) !== lead.date, where, `could not build the day "${lead.date}"`);
    const alone = await pv(link + '&via=copy', thatDay);
    const note = [lead.open, lead.alert].filter(Boolean).join(', ');
    check(alone && alone.title === `${own.name}, ${lead.date}, ${lead.time}: ${[noSwim ? 'not a swimming beach' : '', note, lead.readings].filter(Boolean).join(', ')}`, where, `on its day the title was "${alone && alone.title}"`);
    check(alone && (says ? alone.desc === desc : alone.desc.startsWith(lead.sentence + '. Conditions change') && alone.desc.endsWith('Free, no signup.')), where, `on its day the description was "${alone && alone.desc}"`);
    check(alone && alone.image === `${SITE}/og/beaches/${dir}/${id}.jpg` && fs.existsSync(path.join(ROOT, 'og/beaches', dir, id + '.jpg')), where, `the picture was ${alone && alone.image}`);
    const withText = await pv(link + '&via=wa', thatDay);
    check(withText && withText.title === (!note ? plain : noSwim ? `${plain}. ${lead.date}: ${note}` : `${own.name}, ${islandName}, ${lead.date}: ${note}`), where, `sent with the message on its day the title was "${withText && withText.title}"`);
    const later = await pv(link + '&via=copy', nextDay);
    check(later && later.title === plain, where, `a day later the title was "${later && later.title}"`);
    for (const t of [withText, later]) check(t && t.desc === (says || GENERIC), where, `off its day, or with the message, the description was "${t && t.desc}"`);
    for (const t of [alone, withText, later]) if (t && t.title.length > longest.length) longest = t.title;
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
feed = 'up';
check(beaches >= 100 && dated >= 100, 'real pages', `only ${beaches} beach pages found, ${dated} with a dated sentence`);
check(places >= 100, 'real pages', `only ${places} trail, activity and market pages found`);
// The two lines the function tells swimming beaches from the rest by. If the pages reword
// either one, these fail and the function needs the new wording.
check(stockLine >= 80, 'real pages', `only ${stockLine} beach pages carry the stock line "Open for swimming today?"`);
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
console.log(`PASS: ${checks} checks. Real pages run through: ${beaches} beaches (${notSwimming} not swimming beaches), ${places} trails, activities and markets, ${others} other pages refused. No network.`);
