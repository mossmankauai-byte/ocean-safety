#!/usr/bin/env node
// Local test for the OceanSafe assistant connector (netlify/functions/mcp.mjs).
// No network: Open-Meteo, the National Weather Service and NOAA are mocked.
// Run from the repo root:  node tests/mcp/run.mjs
// Add --card-sample <file> to also write one tool result, for a look at the card.
//
// It fails when an answer, a tool description or the card breaks a house rule:
// a dash character, the word "safe" as a verdict, a count of drownings or rescues,
// a place with no map link, utm_source, paid links, an island outside the four,
// a reading left in an answer whose feed was down, or card data that is stale.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SITE = 'https://oceansafety.app';
const ISLANDS = ['Kauaʻi', 'Maui', 'Oʻahu', 'Hawaiʻi Island'];
const NOW = Date.parse('2026-12-16T18:00:00Z'); // 8 AM in Hawaiʻi

// ── mocked feeds ──
let feedsUp = true;
const FEEDS = {
  'marine-api.open-meteo.com': { current: { time: '2026-12-16T08:00', wave_height: 1.4, wave_direction: 320, wave_period: 11.5, swell_wave_height: 1.1, swell_wave_direction: 315, swell_wave_period: 13.2 } },
  'api.open-meteo.com': { current: { time: '2026-12-16T08:00', wind_speed_10m: 12.3, wind_gusts_10m: 19.8, wind_direction_10m: 60, precipitation: 0, uv_index: 2.4 }, daily: { precipitation_sum: [6.2, 0.3] } },
  // The Dec 23 2026 case: a land zone alert for Hanalei (HIZ029) and Haleʻiwa (HIZ007), not Poʻipū (HIZ031).
  'api.weather.gov': { features: [{ properties: { id: 'hsa', affectedZones: ['https://api.weather.gov/zones/forecast/HIZ029', 'https://api.weather.gov/zones/forecast/HIZ007'], description: '...HIGH SURF ADVISORY FOR NORTH AND WEST FACING SHORES OF KAUAI AND OAHU...\n\n* WHAT...Surf peaking at 18 to 22 feet along north facing shores,\nand up to 16 feet along west facing shores.\n\n* WHERE...', event: 'High Surf Advisory', headline: 'High Surf Advisory issued December 16 at 3:30AM HST until December 17 at 6:00AM HST by NWS Honolulu HI', ends: '2026-12-17T06:00:00-10:00' } }] },
  'api.tidesandcurrents.noaa.gov': { predictions: [{ t: '2026-12-16 03:12', v: '1.734', type: 'H' }, { t: '2026-12-16 10:05', v: '0.212', type: 'L' }, { t: '2026-12-16 15:41', v: '0.903', type: 'H' }, { t: '2026-12-16 20:58', v: '-0.118', type: 'L' }] },
};
const asked = [];
globalThis.fetch = async (url) => {
  const host = new URL(url).host;
  asked.push(host);
  if (!feedsUp || !FEEDS[host]) throw new Error('feed down');
  // A lookup by point lands in the marine zone, as it does for many beaches.
  const body = host === 'api.weather.gov' && String(url).includes('point=')
    ? { features: [{ properties: { id: 'sca', event: 'Small Craft Advisory', headline: 'Small Craft Advisory', affectedZones: ['https://api.weather.gov/zones/forecast/PHZ116'], ends: '2026-12-17T18:00:00-10:00' } }] } : FEEDS[host];
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
};
const realNow = Date.now;
Date.now = () => NOW;
console.log = ((log) => (...a) => { if (!(typeof a[0] === 'string' && a[0].startsWith('{"mcp"'))) log(...a); })(console.log);

const { default: mcp } = await import(path.join(ROOT, 'netlify/functions/mcp.mjs'));
let rpcId = 0;
async function rpc(method, params) {
  const res = await mcp(new Request('http://local/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }) }));
  const body = await res.json();
  if (body.error) throw new Error(`${method}: ${body.error.message}`);
  return body.result;
}

// ── the rules ──
const failures = [];
let checks = 0;
const check = (ok, where, what) => { checks++; if (!ok) failures.push(`${where}: ${what}`); };

const DASH = /[\u2012-\u2015\u2212]/;
const FIXED = [/OceanSafe/g, /Ocean Safety/g, /oceansafety/gi, /It never says a beach is safe\./g];
const SAFE = /\bsafe(r|st|ly)?\b/i;
const COUNT = /~?\d[\d,]*\+?\s+(?:\w+[- ]){0,2}(?:drown|death|fatal|rescue)|(?:drown\w*|deaths?|rescues?)\s+(?:\w+\s+){0,2}prevented|rescues? at (?:roughly |about )?~?\d/i;
const PAID = /getyourguide|viator|booking\.com|vrbo|expedia|tripadvisor|affiliate|partner_id|[?&]ref=/i;

function houseRules(text, where) {
  const m = DASH.exec(text);
  check(!m, where, `dash character near "${m ? text.slice(Math.max(0, m.index - 30), m.index + 30) : ''}"`);
  const plain = FIXED.reduce((t, re) => t.replace(re, ''), text);
  const s = SAFE.exec(plain);
  check(!s, where, `"safe" used as a verdict near "${s ? plain.slice(Math.max(0, s.index - 40), s.index + 40) : ''}"`);
  const c = COUNT.exec(text);
  check(!c, where, `a count of drownings or rescues: "${c ? c[0] : ''}"`);
  check(!PAID.test(text), where, 'paid or affiliate link');
  check(!/utm_source/i.test(text), where, 'utm_source on a link');
}
function walk(v, fn, key = '') {
  if (Array.isArray(v)) v.forEach((x) => walk(x, fn, key));
  else if (v && typeof v === 'object') { fn(v); for (const [k, x] of Object.entries(v)) walk(x, fn, k); }
}
function answerRules(result, where) {
  const text = result.content.map((c) => c.text).join('\n');
  houseRules(text, where);
  check(result.structuredContent && typeof result.structuredContent === 'object', where, 'no structuredContent');
  check(text.length > 40, where, 'no text for assistants that do not show cards');
  check(text.includes(`${SITE}/`), where, 'no link into the map');
  let places = 0;
  walk(result.structuredContent, (o) => {
    if (typeof o.island === 'string') check(ISLANDS.includes(o.island), where, `island "${o.island}" is not one of the four`);
    if (typeof o.name === 'string' && typeof o.id === 'string') {
      places++;
      check(typeof o.map === 'string' && /^https:\/\/oceansafety\.app\/\?island=(kauai|maui|oahu|hawaii)&(beach|channel|hike|market|act)=[\w%.-]+$/.test(o.map), where, `${o.name} has no map link`);
    }
  });
  return { text, places };
}

// ── handshake, tools, card ──
const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } }, clientInfo: { name: 'test', version: '0' } });
check(init.capabilities.tools && init.capabilities.resources, 'initialize', 'tools and resources capabilities must both be declared');
houseRules(init.instructions, 'initialize instructions');

const { tools } = await rpc('tools/list');
const names = tools.map((t) => t.name);
for (const t of tools) {
  const where = `tool ${t.name}`;
  houseRules(t.description + ' ' + t.title + ' ' + JSON.stringify(t.inputSchema), where);
  check(!!t.title, where, 'no title');
  check(/^[a-z_]{3,64}$/.test(t.name), where, 'tool name shape');
  check(!/use this when|use this tool|call this/i.test(t.description), where, 'description tells the assistant when to call it');
  for (const other of names) if (other !== t.name) check(!t.description.includes(other), where, `description names another tool (${other})`);
  check(/^For visitors|^Facts for|^Ocean conditions/.test(t.description), where, 'description does not open with the audience or the answer');
  const a = t.annotations || {};
  check(a.readOnlyHint === true && a.destructiveHint === false && typeof a.openWorldHint === 'boolean', where, 'readOnlyHint, destructiveHint and openWorldHint must all be set');
}

const { resources } = await rpc('resources/list');
check(resources.length === 1 && resources[0].uri.startsWith('ui://') && resources[0].mimeType === 'text/html;profile=mcp-app', 'resources/list', 'the card must be one ui:// resource with the MCP Apps mime type');
const cardUri = resources[0].uri;
for (const name of ['get_beach', 'get_beach_conditions', 'get_tides', 'get_rip_channels', 'get_box_jellyfish_days', 'find_trails']) {
  const t = tools.find((x) => x.name === name);
  check(t._meta?.ui?.resourceUri === cardUri && t._meta['openai/outputTemplate'] === cardUri, `tool ${name}`, 'does not point to the card');
}
const read = await rpc('resources/read', { uri: cardUri });
const card = read.contents[0];
check(card.mimeType === 'text/html;profile=mcp-app' && card.text.startsWith('<!doctype html>'), 'card', 'must be an HTML document with the MCP Apps mime type');
houseRules(card.text.replace(/base64,[A-Za-z0-9+/=]+/g, 'base64,'), 'card');
check(!/<script[^>]+src=|<link[^>]+href=|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|innerHTML|document\.write|eval\(/.test(card.text), 'card', 'must load no script, call no network and never write HTML from data');
check(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(card.text), 'card', 'emoji used as an icon');
for (const hex of ['#0b485b', '#fdf2d6', '#e2a332']) check(card.text.includes(hex), 'card', `brand color ${hex} missing`);
check(/font-family:Fraunces/.test(card.text), 'card', 'Fraunces missing');
const csp = card._meta?.ui?.csp, oai = card._meta?.['openai/widgetCSP'];
check(csp && Array.isArray(csp.connectDomains) && csp.connectDomains.length === 0, 'card', 'the card declares no network calls');
check(oai && JSON.stringify(oai.resource_domains) === JSON.stringify(csp?.resourceDomains), 'card', 'ChatGPT CSP keys must match the standard ones');
const hosts = new Set([...card.text.matchAll(/https:\/\/[a-z0-9.-]+/g)].map((m) => m[0]));
// The card loads its drawn icons from SITE, so SITE stays in the CSP. Commons photo links
// redirect to thumb.wikimedia.org or upload.wikimedia.org, which the CSP has to allow too.
if (hosts.has('https://commons.wikimedia.org')) { hosts.add('https://thumb.wikimedia.org'); hosts.add('https://upload.wikimedia.org'); }
for (const h of hosts) check(csp.resourceDomains.includes(h), 'card', `${h} is loaded but not declared in the CSP`);
check(csp.resourceDomains.length === hosts.size, 'card', 'the CSP declares a host the card does not load');
check(JSON.stringify(resources[0]._meta) === JSON.stringify(card._meta), 'card', 'the CSP on resources/list and resources/read must match');

// Card data and beach data must match what the build script makes from the source files today.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-data-'));
execFileSync('node', [path.join(ROOT, 'scripts/build_assistant_data.mjs'), '--keep-date', '--out', tmp], { stdio: 'pipe' });
for (const f of ['beaches.json', 'card.json']) {
  check(fs.readFileSync(path.join(tmp, f), 'utf8') === fs.readFileSync(path.join(ROOT, 'netlify/functions/data', f), 'utf8'), f, 'stale: run node scripts/build_assistant_data.mjs');
}
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'netlify/functions/data/beaches.json'), 'utf8'));
houseRules(JSON.stringify(DATA), 'beach, channel and trail records');
check(DATA.beaches.length === 154 && DATA.beaches.every((b) => b.parking), 'records', 'expected 154 beaches, each with parking');

// ── the 30 visitor questions ──
const { prompts } = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/mcp/prompts.json'), 'utf8'));
check(prompts.length === 42, 'prompts', 'expected 42 questions');
for (const i of ['kauai', 'maui', 'oahu', 'hawaii']) check(prompts.filter((p) => p.island === i).length >= 6, 'prompts', `fewer than 6 questions for ${i}`);
for (const n of names) check(prompts.some((p) => p.tool === n), 'prompts', `no question uses ${n}`);
let sample = null;
for (const p of prompts) {
  const where = `"${p.question}"`;
  houseRules(p.question, where);
  const r = await rpc('tools/call', { name: p.tool, arguments: p.arguments });
  check(!r.isError, where, `error: ${r.content[0].text}`);
  const { text, places } = answerRules(r, where);
  const islandWide = !p.arguments.beach && (p.tool === 'get_tides' || p.tool === 'get_box_jellyfish_days');
  const culture = p.tool === 'get_ahupuaa' || p.tool === 'find_native_species';
  check(places > 0 || islandWide || culture, where, 'no beach, channel, trail or place came back');
  if (culture) check(/\?island=(kauai|maui|oahu|hawaii)&theme=culture/.test(text), where, 'no link to the Culture layer');
  for (const e of p.expect) check(text.includes(e), where, `answer lacks "${e}"`);
  if (p.tool === 'get_beach_conditions' && !sample) sample = r.structuredContent;
}

// Every tool with no arguments, and a beach nobody has heard of, must still answer in house style.
for (const n of names) {
  const r = await rpc('tools/call', { name: n, arguments: {} });
  houseRules(r.content.map((c) => c.text).join('\n'), `${n} with no arguments`);
  const r2 = await rpc('tools/call', { name: n, arguments: n.startsWith('find_') ? { island: 'hawaii' } : { beach: 'Bondi Beach' } });
  houseRules(r2.content.map((c) => c.text).join('\n'), `${n} off the map`);
}

// ── several beaches in one call end on one list, each with today's line ──
const many = (await rpc('tools/call', { name: 'get_beach_conditions', arguments: { beaches: ['Lydgate', 'Poipu', 'Bondi Beach'] } })).structuredContent;
check(many.read_today === true && many.beaches.length === 2, 'several beaches', 'expected two beaches read today');
check(many.beaches.every((b) => typeof b.now === 'string' && b.now.length > 0 && b.readings), 'several beaches', 'a beach has no line for today');
check(Array.isArray(many.not_found) && many.not_found[0] === 'Bondi Beach', 'several beaches', 'does not say which name was not found');

// ── NWS alerts: the land zone alert reaches its beaches even when the point is in the water, and only those ──
const al = (await rpc('tools/call', { name: 'get_beach_conditions', arguments: { beaches: ['Hanalei Bay', 'Haleʻiwa Aliʻi Beach Park', 'Poʻipū Beach Park'] } })).structuredContent;
const evs = al.beaches.map((b) => b.alerts.map((a) => a.event).join('+'));
check(evs[0] === 'High Surf Advisory+Small Craft Advisory' && evs[1] === evs[0], 'NWS alerts', `the High Surf Advisory did not reach its beaches: ${evs.join(' | ')}`);
const noZone = JSON.parse(fs.readFileSync(path.join(ROOT, 'netlify/functions/data/beaches.json'), 'utf8')).beaches.filter((b) => !/^HIZ\d{3}$/.test(b.nws_zone || '')).map((b) => b.id);
check(!noZone.length, 'NWS alerts', `no land zone, so a surf alert would be missed: ${noZone.join(', ')}`);
check(evs[2] === 'Small Craft Advisory', 'NWS alerts', `an alert for another zone reached Poʻipū: ${evs[2]}`);
check(al.beaches[0].alerts[0].shores === 'north and west facing shores', 'NWS alerts', `shores read as "${al.beaches[0].alerts[0].shores}"`);

// ── markets: "today" follows the Hawaiʻi day (the test clock is a Wednesday morning there) ──
const mk = (await rpc('tools/call', { name: 'find_farmers_markets', arguments: { island: 'kauai', day: 'today' } })).structuredContent;
check(mk.today === 'Wednesday' && mk.markets.length > 0 && mk.markets.every((m) => m.day === 'Wednesday' && m.open_today), 'markets today', 'today is not the Hawaiʻi weekday');
check(mk.markets.every((m) => m.today_status === 'opens later today'), 'markets today', 'at 8 AM a market that opens later is not marked so');
// The same question at 8:45 PM in Hawaiʻi: every one of today's markets has shut, and the answer must say so.
Date.now = () => NOW + 12.75 * 36e5;
const late = (await rpc('tools/call', { name: 'find_farmers_markets', arguments: { island: 'kauai', day: 'today' } })).structuredContent;
Date.now = () => NOW;
check(late.today === 'Wednesday' && late.markets.length > 0 && late.markets.every((m) => m.today_status === 'closed for today'), 'markets late', 'a market that has shut is not marked closed for today');
check(/already closed for today/.test(late.note), 'markets late', 'the note does not say the markets have closed');
const rainy = (await rpc('tools/call', { name: 'find_things_to_do', arguments: { island: 'oahu', rainy_day: true } })).structuredContent;
check(rainy.activities.length > 0 && rainy.activities.every((a) => a.fine_in_rain), 'rainy day', 'a place that is not marked fine in rain came back');

// ── culture: a name that only matches by name must say so ──
const ah = (await rpc('tools/call', { name: 'get_ahupuaa', arguments: { place: 'Waikiki' } })).structuredContent;
check(ah.ahupuaa && ah.ahupuaa.island === 'Oʻahu' && ah.matched_by === 'ahupuaʻa name', 'ahupuaʻa', 'Waikīkī was not found by its own name');
const ah2 = (await rpc('tools/call', { name: 'get_ahupuaa', arguments: { place: 'Hanalei Bay', island: 'kauai' } })).structuredContent;
check(!ah2.ahupuaa || ah2.matched_by !== 'name only' || /name only/.test(ah2.note), 'ahupuaʻa', 'a name only match is not flagged');
check(!/burial site|heiau at/i.test(JSON.stringify(ah) + JSON.stringify(ah2)), 'ahupuaʻa', 'a sacred or burial place is named');
const sp = (await rpc('tools/call', { name: 'find_native_species', arguments: { name: 'nene' } })).structuredContent;
check(sp.species && /Past records/.test(sp.note), 'species', 'nēnē not found, or no caution');

// ── fail closed: with every feed down, no reading may be left in the answer ──
feedsUp = false;
for (const [tool, args] of [['get_beach_conditions', { beach: 'Hanalei Bay' }], ['get_tides', { beach: 'Hanalei Bay' }], ['get_tides', { island: 'hawaii' }], ['get_beach_conditions', { beaches: ['Hanalei Bay', 'Poipu'] }]]) {
  const r = await rpc('tools/call', { name: tool, arguments: args });
  const s = r.structuredContent, where = `${tool} with feeds down`;
  answerRules(r, where);
  check(Array.isArray(s.unavailable) && s.unavailable.length > 0, where, 'does not say what could not be read');
  check(!/_ft"|_mph"|_mm"|uv_index|height_ft/.test(JSON.stringify(s)), where, 'a reading was left in the answer');
  check(/could not be read/.test(s.note), where, 'note does not say the data could not be read');
}
feedsUp = true;

// ── box jellyfish dates against a published ephemeris (full moons in UTC: 2026-12-24 01:28, 2027-01-22 12:17, 2027-02-20 23:24) ──
const j = (await rpc('tools/call', { name: 'get_box_jellyfish_days', arguments: { island: 'oahu' } })).structuredContent;
check(JSON.stringify(j.windows.map((w) => w.full_moon)) === JSON.stringify(['2026-12-23', '2027-01-22', '2027-02-20']), 'box jellyfish', `full moon dates in Hawaiʻi time are off: ${j.windows.map((w) => w.full_moon)}`);
check(j.windows[0].likely_from === '2026-12-31' && j.windows[0].likely_to === '2027-01-04' && j.windows[0].peak_to === '2027-01-02', 'box jellyfish', 'the range must be days 8 to 12 after the full moon, peak 8 to 10');
check(j.windows.every((w) => !w.today_is_inside), 'box jellyfish', 'Dec 16 is outside every range');
Date.now = () => Date.parse('2027-01-02T06:00:00Z'); // Jan 1, 8 PM in Hawaiʻi
const j2 = (await rpc('tools/call', { name: 'get_box_jellyfish_days', arguments: { beach: 'Ala Moana' } })).structuredContent;
check(j2.windows[0].today_is_inside === true && j2.beach_side_is_covered === true, 'box jellyfish', 'Jan 1 at Ala Moana is inside the range');
Date.now = () => NOW;
check(/pattern, not a forecast/.test(j.pattern), 'box jellyfish', 'must say it is a pattern, not a forecast');

// Hawaiʻi Island: Hilo side beaches read the Hilo station, the rest Kawaihae.
const tHilo = (await rpc('tools/call', { name: 'get_tides', arguments: { beach: 'Richardson' } })).structuredContent;
const tKona = (await rpc('tools/call', { name: 'get_tides', arguments: { beach: 'Hapuna' } })).structuredContent;
check(tHilo.stations[0]?.station_id === '1617760' && tKona.stations[0]?.station_id === '1617433', 'tides', 'wrong station for Hawaiʻi Island');

// ── the test files and docs follow the same dash rule ──
for (const f of ['tests/mcp/prompts.json', 'tests/mcp/run.mjs', 'netlify/functions/mcp.mjs', 'scripts/build_assistant_data.mjs', 'scripts/fix_today_map_links.py', 'docs/connector-listings.md', 'docs/youtube-description-links.md', 'docs/server.json', 'llms.txt', 'assistant.html']) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) { check(false, f, 'file is missing'); continue; }
  const t = fs.readFileSync(p, 'utf8').replace(/\\u20\d\d/g, '');
  const m = /[\u2013\u2014]/.exec(f.startsWith('scripts/build') || f.endsWith('run.mjs') ? t.replace(/\[[^\]\n]*\\u[^\]\n]*\]/g, '') : t);
  check(!m, f, `em or en dash near "${m ? t.slice(Math.max(0, m.index - 30), m.index + 20) : ''}"`);
}

const at = process.argv.indexOf('--card-sample');
if (at > 0 && sample) fs.writeFileSync(process.argv[at + 1], JSON.stringify(sample));
Date.now = realNow;

if (failures.length) {
  console.error(`FAIL: ${failures.length} of ${checks} checks`);
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log(`PASS: ${checks} checks. ${tools.length} tools, 1 card, ${prompts.length} visitor questions, feeds mocked (${new Set(asked).size} hosts).`);
