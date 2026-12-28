// Builds netlify/functions/data/beaches.json, the beach list the assistant connector
// (netlify/functions/mcp.mjs) answers from. Same records the app uses:
// Kauaʻi from the B array in index.html, the other islands from data/<island>.js.
// Only plain facts go out: names, places, lifeguard staffing, hazards, parking, the local tip,
// plus the rip channels and trails from the same files, and the in chat card (card.json).
// Also writes beach_shores.mjs, each beach's NWS zone and the way it faces, and what an alert has to know of a trail or an
// activity (the shores it runs along, its beach, how far it goes from its pin), small enough for the
// link preview (netlify/edge-functions/share-preview.js) to load on every shared link.
// Run after any beach data change:  node scripts/build_assistant_data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SITE = 'https://oceansafety.app';
const ISLAND = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
const TREE = { kauai: 'today', maui: 'maui/today', oahu: 'oahu/today', hawaii: 'big-island/today' };

function sliceArray(text, start) {
  let depth = 0, i = start, q = null, esc = false;
  for (; i < text.length; i++) {
    const ch = text[i];
    if (esc) { esc = false; continue; }
    if (q) { if (ch === '\\') esc = true; else if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'" || ch === '`') q = ch;
    else if (ch === '[') depth++;
    else if (ch === ']') { depth--; if (depth === 0) return text.slice(start, i + 1); }
  }
  throw new Error('unclosed array');
}
const evalArray = (src) => new Function('return ' + src)();
// Record text, made fit for an answer. Same rules as clean() in scripts/build_today_pages.py:
// no dashes, no death counts, no wording that reads as a verdict. The records themselves are
// left alone (the app uses them).
const REWORD = [
  ['a safe default for families', 'a common first pick for families'],
  ['for a safe scenic stroll', 'for a scenic stroll'],
  ['is the safe place to be', 'is where to swim'],
  ['and the safest local swim option', 'and the most protected local swim option'],
  ['it is only safe on flat summer days', 'it is only swimmable on flat summer days'],
  ['most kid-safe water', 'most kid-friendly water'],
  ['World-class snorkeling on the protected inner reef', 'Snorkeling is on the protected inner reef'],
  ['metres', 'meters'],
  ['No safe entry', 'No easy entry'],
  ['there is no safe ocean entry here', 'there is no ocean entry for swimmers here'],
  ['NO safe swim entry', 'NO easy swim entry'],
  ['the safest swim in Kailua-Kona town', 'the most sheltered swim in Kailua-Kona town'],
  ['The gentler southern end is safer', 'The southern end is gentler'],
  ['there is no easy, safe exit', 'there is no easy exit'],
  ['is the safest swim', 'is the most sheltered swim'],
  ['makes this the safest spot for toddlers', 'makes this the most sheltered spot for toddlers'],
  ['is the safest Hilo spot for small children', 'is the most sheltered Hilo spot for small children'],
  ['safest treated as look-don\'t-touch', 'best treated as look-don\'t-touch'],
  ['not a safe swim beach', 'not a swim beach'],
  ['is not safe to swim', 'is not a place to swim'],
  ['as the safe alternative', 'as the alternative'],
];
const COUNT = /~?\d[\d,]*\+?\s+(?:documented |recorded |known |reported )?(?:snorkel[- ]related |visitor )?(?:drown|death|fatal|rescue)|\b(?:two|three|four|five|six|seven|eight|nine|ten|dozens?|hundreds?|multiple|several)\s+(?:\w+\s+){0,2}(?:drown|died|death|fatal|rescue)|rescues? at (?:roughly |about )?~?\d/i;
function clean(v) {
  if (typeof v !== 'string') return v;
  let s = v.trim();
  for (const [a, b] of REWORD) s = s.split(a).join(b);
  const out = [];
  for (let sent of s.split(/(?<=[.!?])\s+/)) {
    const m = COUNT.exec(sent);
    if (m) {
      const cut = Math.max(sent.lastIndexOf(' \u2014 ', m.index), sent.lastIndexOf(', ', m.index));
      let head = cut > 0 ? sent.slice(0, cut) : '';
      head = head.replace(/[\s,]*\b(at least|more than|over|about|around|some|with)$/, '').replace(/[ ,]+$/, '');
      if (head.length < 25) continue; // the whole sentence was the count
      sent = head + '.';
    }
    out.push(sent);
  }
  s = out.join(' ');
  s = s.replace(/\s*\[verify[^\]]*\]/g, '');
  s = s.replace(/\s*\([^()]*(?:Safe to Swim|Safe Beach Day|see evidence|ray-cast)[^()]*\)/g, '');  // research notes
  s = s.replace(/\s*\((?:[^()]*;)+[^()]*\)(?=[.,]|$)/g, '');           // source lists in brackets
  // A phone number keeps its hyphen: "(808) 241-4460" once went out as "(808) 241 to 4460".
  const phones = [];
  s = s.replace(/\(\d{3}\)\s*\d{3}-\d{4}|\b\d{3}-\d{3}-\d{4}\b/g, m => `\u0001${phones.push(m) - 1}\u0001`);
  s = s.replace(/(\d)\s*[\u2012-\u2015\u2212]\s*(\d)/g, '$1 to $2');      // 8\u201310
  s = s.replace(/(\d)-(\d)/g, '$1 to $2');                               // 4-5 hours
  s = s.replace(/\b([A-Z][a-z]{2,8})[\u2012-\u2015]([A-Z][a-z]{2,8})\b/g, '$1 to $2'); // May\u2013Sep
  s = s.replace(/(\w)\s*\u2013\s*(\w)/g, '$1 to $2');
  s = s.replace(/\s*[\u2012-\u2015\u2212]\s*/g, ', ');
  s = s.replace(/,\s*,/g, ',').replace(/,\s*([.;:])/g, '$1');
  s = s.replace(/\u0001(\d+)\u0001/g, (_, i) => phones[+i]);
  return s.replace(/\s{2,}/g, ' ').trim();
}
// The first sentences of a long record, whole sentences only.
function lead(s, limit = 420) {
  let out = '';
  for (const sent of s.split(/(?<=[.!?])\s+/)) {
    if (out && out.length + sent.length + 1 > limit) break;
    out += (out ? ' ' : '') + sent;
  }
  return out;
}
// Trail tips carry star ratings from review sites. Those are not ours to pass on.
const noRatings = (s) => s.split(/(?<=[.!?])\s+/).filter((x) => !/AllTrails|Yelp|TripAdvisor|Google review|\bstars?\b/i.test(x)).join(' ');

// A beach photo goes out only with its credit, and only from Wikimedia Commons (the card's CSP allows no other host).
const okPhoto = (b) => typeof b.photo === 'string' && b.photo.startsWith('https://commons.wikimedia.org/') && !!b.photo_credit;

const KAUAI = { beaches: 'let B=[', channels: 'let CHANNELS=[', hikes: 'let HIKES=[' };
let indexHtml = null;
function load(island, what = 'beaches') {
  if (island === 'kauai') {
    indexHtml ??= fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const at = indexHtml.indexOf(KAUAI[what]);
    return at < 0 ? [] : evalArray(sliceArray(indexHtml, at + KAUAI[what].length - 1));
  }
  const t = fs.readFileSync(path.join(ROOT, 'data', `${island}.js`), 'utf8');
  const at = t.indexOf(`${what}: [`);
  return at < 0 ? [] : evalArray(sliceArray(t, at + what.length + 2));
}

// The NWS land zone of each beach, from the table the app's own surf alert check uses.
const ZONES = new Function('return ' + /const BEACH_NWS_ZONE=(\{[^}]*\});/.exec(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'))[1])();

const out = [];
for (const island of Object.keys(ISLAND)) {
  for (const b of load(island)) {
    const page = fs.existsSync(path.join(ROOT, TREE[island], `${b.id}.html`))
      ? `${SITE}/${TREE[island]}/${b.id}`
      : `${SITE}/?island=${island}&beach=${encodeURIComponent(b.id)}`;
    out.push({
      id: b.id, island, island_name: ISLAND[island], name: clean(b.name), side: b.r,
      lat: b.lat, lon: b.lon, facing_deg: b.facing ?? null, nws_zone: ZONES[b.id] ?? null,
      lifeguard: b.lg || 'none', lifeguard_hours: clean(b.lg_hours || ''),
      hazard_only: !!b.warning_only, hazard: clean(b.danger || ''),
      ...(b.park_closed ? { park_closed: b.park_closed } : {}),   // closed by the agency that runs it: {by, on, url}
      // black is the app's no swim flag. A record that carries it with no written caution still has to say so.
      caution: clean(b.caution || '') || (b.black && !b.danger ? 'OceanSafe marks this place as no swimming.' : ''),
      reef: !!b.reef, sandy_entry: !!b.sandy, stream_mouth: !!b.stream,
      good_for: Array.isArray(b.intents) ? b.intents : [], kid_friendly: !!b.kid,
      tip: clean(b.tip || ''), parking: clean(b.parking || ''), page,
      // Same licence gate as heroPhoto() in index.html: no credit, no photo.
      ...(okPhoto(b) ? { photo: b.photo, photo_credit: String(b.photo_credit).replace(/[\u2012-\u2015\u2212]/g, ',') } : {}),
    });
  }
}
// Rip channels and trails, same sources. A channel whose beach is not in the list is dropped.
const ids = new Set(out.map((b) => `${b.island}/${b.id}`));
// The shores a trail or an activity lies on, each as [forecast zone, degrees it faces], or the beach that it is, and whether a stream
// crosses the trail or runs by the place: by these the connector finds the surf and flood alerts that cover it, as the app does
// (nwsPlace and nwsFloodFor in index.html).
function water(island, x) {
  if (x.beach_id && !ids.has(`${island}/${x.beach_id}`)) throw new Error(`${x.id} names the beach ${x.beach_id}, which is not there`);
  return { ...(x.beach_id ? { beach_id: x.beach_id } : x.sea ? { sea: x.sea } : {}), ...(x.stream ? { stream: true } : {}) };
}
const channels = [], trails = [];
for (const island of Object.keys(ISLAND)) {
  for (const c of load(island, 'channels')) {
    if (!ids.has(`${island}/${c.beach_id}`)) continue;
    channels.push({
      id: c.id, island, island_name: ISLAND[island], beach_id: c.beach_id, name: clean(c.name),
      kind: String(c.type || '').replace(/_/g, ' '), lat: c.lat, lon: c.lon,
      what_happens: lead(clean(c.desc || '')), rule: clean(c.rule || ''), stronger_on_falling_tide: !!c.tidal_amplify,
    });
  }
  for (const h of load(island, 'hikes')) {
    trails.push({
      id: h.id, island, island_name: ISLAND[island], name: clean(h.name), side: h.r, lat: h.lat, lon: h.lon,
      difficulty: h.difficulty, length_miles: h.length_mi, climb_feet: h.elevation_ft,
      hours: clean(String(h.duration_hr ?? '')), tip: noRatings(clean(h.tip || '')), warning: clean(h.warning || ''),
      parking: clean(h.parking || ''), official_site: h.website || '', ...water(island, h),
      ...(h.shape ? { shape: h.shape } : {}), ...(h.steward ? { steward: h.steward } : {}),
      ...((h.uses || []).length ? { allowed: h.uses } : {}), ...((h.has || []).length ? { at_the_trail: h.has } : {}),
      ...(h.status ? { status: h.status.k, status_note: clean(h.status.t), status_source: h.status.u } : {}),
    });
  }
}

// Farmers markets and family activities: the same records scripts/build_place_pages.py reads, with the
// same holds. No ratings from review sites, nothing still marked verify, no verdict wording, and
// activities tagged as a beach are left out because the beach records cover them.
const PLACES = JSON.parse(execFileSync('node', [path.join(ROOT, 'scripts/export_places.mjs')], { encoding: 'utf8', maxBuffer: 64e6 }));
const RATING = /yelp|google|tripadvisor|alltrails|stars?\b|\u2605|reviews?\b|travelers' choice/i;
const plain = (v) => {
  if (!v || /\bverify\b/i.test(String(v))) return '';
  return clean(String(v)).replace(/~/g, 'about ').split(/(?<=[.!?])\s+/)
    .filter((x) => !RATING.test(x) && !/\bsafe/i.test(x)).join(' ').trim();
};
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hm = (m) => `${(Math.floor(m / 60) % 12) || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`;
const site = (u) => (typeof u === 'string' && /^https:\/\//.test(u) && !/[?&](ref|aid|partner_id|adid)=/i.test(u) ? u : '');
// Every day a market runs with the hours of that day: `day` or `days` for the main hours, `also` for days with their own.
const marketTimes = (m) => [{ days: m.days || [m.day], start_min: m.start_min, end_min: m.end_min }, ...(m.also || [])]
  .map((s) => ({ days: s.days.map((d) => DAY[+d]), opens: hm(+s.start_min), closes: s.end_min != null ? hm(+s.end_min) : '' }));
const markets = [], activities = [];
for (const island of Object.keys(ISLAND)) {
  for (const m of PLACES[island].markets) {
    if (!m.lat || m.day == null || m.start_min == null) continue;
    markets.push({
      id: m.id, island, island_name: ISLAND[island], name: plain(m.name), side: m.r, lat: m.lat, lon: m.lon,
      address: String(m.address || '').replace(/[\u2012-\u2015]/g, '-').replace(/\s+/g, ' ').trim(), times: marketTimes(m),
      tip: plain(m.tip || ''), parking: plain(m.parking || ''),
      look_for: (Array.isArray(m.look_for) ? m.look_for : []).map(plain).filter(Boolean), website: site(m.website),
    });
  }
  for (const a of PLACES[island].acts) {
    const tags = Array.isArray(a.tags) ? a.tags : [];
    if (!a.lat || !a.lon || tags.includes('beach')) continue;
    activities.push({
      id: a.id, island, island_name: ISLAND[island], name: plain(a.name), side: a.r, lat: a.lat, lon: a.lon,
      kind: a.type || '', price: plain(a.price || ''), hours: plain(a.hours || ''), minutes: a.duration_min || null,
      tip: plain(a.tip || ''), indoor: tags.includes('indoor'), rain_ok: tags.includes('indoor') || tags.includes('rain_ok'),
      free: tags.includes('free'), stroller: tags.includes('stroller'),
      ages: ['toddler', 'little_kid', 'school_age', 'teen'].filter((t) => tags.includes(t)).map((t) => t.replace('_', ' ')),
      website: site(a.website), ...water(island, a),
    });
  }
}

// The in chat card: one HTML file, shipped as JSON because that is the import the function bundler takes.
const cardHtml = fs.readFileSync(path.join(ROOT, 'netlify/functions/card/beach-card.html'), 'utf8');

// Markets that older guides still list and that no longer run: { island: one line }.
const gone = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/data/markets_gone.json'), 'utf8'));
const markets_gone = Object.fromEntries(Object.keys(ISLAND).filter((k) => gone[k]).map((k) => [k, gone[k].line]));

const all = { beaches: out, channels, trails, markets, markets_gone, activities };
const bad = /[\u2012-\u2015\u2212]/.test(JSON.stringify(all) + cardHtml);
const dir = path.join(ROOT, 'netlify/functions/data');
fs.mkdirSync(dir, { recursive: true });
// --keep-date rewrites the data without moving the built date (used by the test's stale check).
const prev = fs.existsSync(path.join(dir, 'beaches.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'beaches.json'), 'utf8')) : null;
const built = process.argv.includes('--keep-date') && prev ? prev.built : new Date(Date.now() - 36e6).toISOString().slice(0, 10); // today in Hawaiʻi, 10 hours behind UTC
const target = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : dir;
fs.mkdirSync(target, { recursive: true });
fs.writeFileSync(path.join(target, 'beaches.json'), JSON.stringify({ built, ...all }));
fs.writeFileSync(path.join(target, 'card.json'), JSON.stringify({ html: cardHtml }));
// What an alert has to know of a trail or an activity: its shores, or the beach of ours it is, and how far it goes from its pin when
// that is more than the 3 km that count around any place (_floodP in index.html). same: it is that beach on the Family tab, tagged
// beach, and has no page of its own among the activities.
const reach = (x) => Math.min(12, (x.length_miles || 0) * 1.609 / (x.shape === 'one way' ? 1 : 2));
const forAlerts = (x) => ({ ...(x.beach_id ? { beach: x.beach_id, ...((x.tags || []).includes('beach') ? { same: 1 } : {}) } : x.sea ? { sea: x.sea } : {}), ...(reach(x) > 3 ? { km: Math.ceil(reach(x) * 10) / 10 } : {}) });
fs.writeFileSync(path.join(target, 'beach_shores.mjs'), '// Written by scripts/build_assistant_data.mjs. Do not edit here. island: { beach: [NWS zone, facing in degrees] }\nexport const SHORES = {\n'
  + Object.keys(ISLAND).map((k) => `  ${k}: ${JSON.stringify(Object.fromEntries(out.filter((b) => b.island === k).map((b) => [b.id, [b.nws_zone, b.facing_deg]])))}`).join(',\n') + '\n};\n'
  + '// island: { "hike:id" or "act:id": { sea: the shores it runs along, beach: the beach of ours it is, same: it has no page but that of the beach, km: how far it goes from its pin } }\nexport const PLACES = {\n'
  + Object.keys(ISLAND).map((k) => `  ${k}: ${JSON.stringify(Object.fromEntries([...trails.filter((x) => x.island === k).map((x) => ['hike:' + x.id, forAlerts(x)]), ...PLACES[k].acts.map((x) => ['act:' + x.id, forAlerts(x)])].filter(([, x]) => Object.keys(x).length)))}`).join(',\n') + '\n};\n');
console.log(out.length, 'beaches;', Object.fromEntries(Object.keys(ISLAND).map((k) => [k, out.filter((b) => b.island === k).length])),
  channels.length, 'channels;', trails.length, 'trails;', markets.length, 'markets;', activities.length, 'activities;', bad ? 'DASHES LEFT IN DATA' : 'no dashes');
if (bad) process.exit(1);
