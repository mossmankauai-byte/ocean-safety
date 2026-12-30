#!/usr/bin/env node
// Local test for the OceanSafe assistant connector (netlify/functions/mcp.mjs).
// No network: Open-Meteo, the National Weather Service, NOAA, our own list of the State's water advisories and our own surf at each beach are mocked.
// Run from the repo root:  node tests/mcp/run.mjs
// Add --card-sample <file> to also write one tool result, for a look at the card.
//
// It fails when an answer, a tool description or the card breaks a house rule:
// a dash character, the word "safe" as a verdict, a count of drownings or rescues,
// a place with no map link, utm_source, paid links, an island outside the four,
// a reading left in an answer whose feed was down, card data that is stale, or a
// surf, storm or tsunami alert, or a State water advisory, that an answer does not open with and name at each place.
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
  'api.weather.gov': null, // set below: the statewide list and the point lookup answer differently
  'api.tidesandcurrents.noaa.gov': { predictions: [{ t: '2026-12-16 03:12', v: '1.734', type: 'H' }, { t: '2026-12-16 10:05', v: '0.212', type: 'L' }, { t: '2026-12-16 15:41', v: '0.903', type: 'H' }, { t: '2026-12-16 20:58', v: '-0.118', type: 'L' }] },
};
const CASES = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/cases.json'), 'utf8'));
const WANT = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/expected.json'), 'utf8'));
// The statewide list is the Dec 16 2026 High Surf Warning. The point lookup lands in the marine zone, as it does for
// many beaches, so it never carries the surf alert. That is how Hanalei and Sunset Beach missed one.
const marineAlert = (now) => ({ features: [{ properties: { id: 'sca', event: 'Small Craft Advisory', headline: 'Small Craft Advisory', status: 'Actual', messageType: 'Alert', ends: new Date(now + 864e5).toISOString(), geocode: { UGC: ['PHZ116'] } } }] });
const nws = { state: { features: CASES.find((c) => c.name === 'dec16_warning').features }, point: marineAlert(NOW) };
// Our own list of the State's open water advisories (/api/water?k=adv): by island, or 'down', 'hangs' or an answer to give as it is.
const DRY = { kauai: [], maui: [], oahu: [], hawaii: [] }, state = { water: DRY, surf: 'ok' };
// The surf at every beach of an island (/api/wx?k=surf&island=): now, highest today, open sea, seconds apart. Each beach has a number of its
// own, so that one given for another shows. state.surf: 'ok', 'down', 'old' for a reading of two hours and a minute ago, 'none' when the sea
// did not answer, 'gap' for an island whose beaches were not read.
const { default: SPOTS } = await import(path.join(ROOT, 'netlify/functions/data/beach_surf.mjs'));
const surfFeet = (island, id) => { const n = Object.keys(SPOTS[island]).indexOf(id) / 10; return [+(0.5 + n).toFixed(1), +(1.6 + n).toFixed(1), 4.6, 11.5, ...(SPOTS[island][id].rf ? [+(2.6 + n).toFixed(1)] : [])]; };
const asked = [], nwsAsked = [], waterAsked = [], surfAsked = [];
const hang = (opts) => new Promise((_, no) => { // the timer keeps Node running until the connector gives up
  const up = setTimeout(() => {}, 2e4);
  opts.signal.addEventListener('abort', () => { clearTimeout(up); no(new Error('timed out')); });
});
globalThis.fetch = async (url, opts) => {
  const host = new URL(url).host;
  asked.push(host);
  if (!feedsUp) throw new Error('feed down');
  if (String(url) === `${SITE}/api/water?k=adv`) {
    waterAsked.push(url);
    if (state.water === 'down') return new Response('{}', { status: 503 });
    if (state.water === 'hangs') return hang(opts);
    return new Response(JSON.stringify(state.water.raw || { at: new Date(Date.now()).toISOString(), adv: state.water }), { status: 200 });
  }
  const isle = /^https:\/\/oceansafety\.app\/api\/wx\?k=surf&island=(\w+)$/.exec(String(url));
  if (isle) {
    surfAsked.push(isle[1]);
    if (state.surf === 'down') return new Response('{}', { status: 502 });
    const time = new Date(Date.now() - 36e6 - (state.surf === 'old' ? 121 : 20) * 6e4).toISOString().slice(0, 16);
    return new Response(JSON.stringify({ at: new Date(Date.now()).toISOString(), time, b: state.surf === 'none' ? null : Object.fromEntries(Object.keys(SPOTS[isle[1]]).map((id) => [id, state.surf === 'gap' ? [null, null, null, null] : surfFeet(isle[1], id)])) }), { status: 200 });
  }
  if (host === 'api.weather.gov') {
    const kind = String(url).includes('point=') ? 'point' : 'state';
    nwsAsked.push(kind);
    if (nws[kind] === 'down') return new Response('{}', { status: 503 });
    if (nws[kind] === 'hangs') return hang(opts);
    return new Response(JSON.stringify(nws[kind]), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (!FEEDS[host]) throw new Error('feed down');
  return new Response(JSON.stringify(FEEDS[host]), { status: 200, headers: { 'content-type': 'application/json' } });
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
  check(a.readOnlyHint === true && a.destructiveHint === false, where, 'readOnlyHint and destructiveHint must be set');
  check(a.openWorldHint === !/^(get_ahupuaa|find_native_species)$/.test(t.name), where, 'openWorldHint must be true on a tool that reads a live feed, and false on one that does not');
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
for (const f of ['beaches.json', 'card.json', 'beach_shores.mjs']) {
  check(fs.readFileSync(path.join(tmp, f), 'utf8') === fs.readFileSync(path.join(ROOT, 'netlify/functions/data', f), 'utf8'), f, 'stale: run node scripts/build_assistant_data.mjs');
}
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'netlify/functions/data/beaches.json'), 'utf8'));
houseRules(JSON.stringify(DATA), 'beach, channel and trail records');
check(DATA.beaches.length === 154 && DATA.beaches.every((b) => b.parking), 'records', 'expected 154 beaches, each with parking');

// ── the 30 visitor questions ──
const { prompts } = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/mcp/prompts.json'), 'utf8'));
check(prompts.length === 45, 'prompts', 'expected 45 questions');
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

// ── NWS alerts: every beach against every past alert the app is tested on, and the same beaches flagged ──
const ALL = JSON.parse(fs.readFileSync(path.join(ROOT, 'netlify/functions/data/beaches.json'), 'utf8')).beaches;
const ask = async (args) => (await rpc('tools/call', { name: 'get_beach_conditions', arguments: args })).structuredContent;
const surfOn = (c) => c.alerts.filter((a) => /^High Surf/.test(a.event) && !a.starts);
const good = { ...nws };
execFileSync('python3', [path.join(ROOT, 'scripts/sync_nws_copies.py'), '--check'], { stdio: 'pipe' }); // throws when the matcher copy is stale
check(ALL.every((b) => /^HIZ\d{3}$/.test(b.nws_zone) && typeof b.facing_deg === 'number'), 'NWS alerts', 'a beach has no forecast zone or no facing');
for (const c of CASES) {
  const now = Date.parse(c.now);
  Date.now = () => now;
  nws.state = { features: c.features }; nws.point = marineAlert(now);
  for (const b of ALL) {
    const r = await ask({ beach: b.id }), where = `alerts ${c.name} ${b.island}/${b.id}`, want = WANT[c.name][b.island];
    if (r.beach.id !== b.id || r.beach.island !== b.island_name) { check(false, where, 'the wrong beach answered'); continue; }
    check(want[b.id] || want._not.includes(b.id), where, 'the beach is not in tests/nws/expected.json');
    check((surfOn(r)[0]?.event || null) === (want[b.id] || null), where, `expected ${want[b.id] || 'no surf alert'}, got ${surfOn(r)[0]?.event || 'none'}`);
    check(r.alerts.some((a) => a.event === 'Small Craft Advisory'), where, 'the marine alert was lost');
    check(r.unavailable.length === 0, where, `reads as unavailable: ${r.unavailable}`);
    check([...r.alerts, ...(r.alerts_for_other_shores || [])].every((a) => !(Date.parse(a.ends) <= now)), where, 'an alert that has ended is listed');
    check(r.alerts.every((a, i) => !i || !r.alerts[i - 1].starts || a.starts), where, 'an alert still to come is listed before one in force');
  }
}
{ // An alert that has not started is listed with its start.
  const c = CASES.find((x) => x.name === 'not_started');
  Date.now = () => Date.parse(c.now); nws.state = { features: c.features };
  const a = (await ask({ beach: 'hanalei' })).alerts.find((x) => /^High Surf/.test(x.event));
  check(a && Date.parse(a.starts) > Date.now(), 'alerts not started', 'the coming alert is missing or has no start');
}
Date.now = () => NOW; Object.assign(nws, good);
{ // Six beaches, one statewide read. A same zone alert for other shores is told apart.
  nwsAsked.length = 0;
  const six = await ask({ beaches: ['hanalei', 'poipu', 'salt_pond', 'lydgate', 'kee', 'tunnels'] });
  check(nwsAsked.filter((k) => k === 'state').length === 1, 'alerts for several', 'the statewide list was read more than once');
  check(/High Surf Warning/.test(six.beaches[0].alert) && !/High Surf/.test(six.beaches[1].alert), 'alerts for several', 'the list line is wrong for Hanalei or Poʻipū');
  const apart = [];
  for (const c of CASES) {
    nws.state = { features: c.features }; Date.now = () => Date.parse(c.now);
    for (const b of ALL) { const r = await ask({ beach: b.id }); if (r.alerts_for_other_shores) apart.push(r); }
  }
  check(apart.length > 0 && apart.every((r) => r.alerts_for_other_shores.every((a) => /^High Surf/.test(a.event) && a.shores && /other shores/.test(a.note))), 'alerts for other shores', 'not named, or not explained');
  Date.now = () => NOW; Object.assign(nws, good);
}
{ // Tsunami, hurricane and tropical storm alerts (tests/nws/big.json) cover a whole island, by zone or by county, on every beach, and come first.
  // The lookup by point answers nothing here, so the statewide list has to be enough.
  nws.point = { features: [] };
  for (const d of JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/big.json'), 'utf8'))) {
    Date.now = () => Date.parse(d.now); nws.state = { features: d.features };
    for (const b of ALL) {
      const r = await ask({ beach: b.id }), a = r.alerts[0], ev = d.big[b.island], where = `${d.name}, ${b.island}/${b.id}`;
      if (!ev) { check(!r.alerts.some((x) => x.what_to_do || /^(Tsunami|Hurricane|Tropical Storm) (Warning|Advisory|Watch)$/.test(x.event)) && !/Tsunami|Hurricane|Tropical/.test(r.say_first), where, `an alert that does not count here is listed: ${r.alerts.map((x) => x.event)}`); continue; }
      const big = r.alerts.find((x) => x.what_to_do), src = d.features.find((f) => f.properties.event === ev).properties;
      check(big?.event === ev && (/ Watch$/.test(ev) && !/^Tsunami/.test(ev) || a === big), where, `the alerts are ${r.alerts.map((x) => x.event)}`);
      check(big?.ends === (src.ends || undefined) && !big?.starts, where, 'an end or a start the Weather Service did not give');
      check(/Swim near a lifeguard/.test(r.note) === (/^(Hurricane|Tropical Storm) Watch$/.test(ev) && !/do not suggest getting in the water/.test(r.say_first)), where, 'the note says where to swim under an alert to keep away from the shore, or not under a storm watch');
      check(r.say_first?.startsWith(`Say this first. A National Weather Service ${ev} is in effect for ${b.island_name}. ${big?.what_to_do}`) && /Do not suggest a beach/.test(r.say_first) === !/^(Hurricane|Tropical Storm) Watch$/.test(ev), where, `the answer starts with "${r.say_first?.slice(0, 200)}"`);
    }
    houseRules(JSON.stringify(await ask({ beaches: ['hanalei', 'hapuna', 'kaanapali', 'waikiki'] })), d.name);
  }
  // Beaches on several islands in one answer: each island's alert is said once.
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/big.json'), 'utf8'))[3];
  Date.now = () => Date.parse(d.now); nws.state = { features: d.features };
  const all = await ask({ beaches: ['hanalei', 'hapuna', 'kahaluu', 'waikiki'] });
  check(/^Say this first\. A National Weather Service Hurricane Warning is in effect for Hawaiʻi Island\. .* A National Weather Service Hurricane Watch is in effect for Oʻahu\. .* Do not suggest a beach, a trail or a tour on Hawaiʻi Island until that alert ends\./.test(all.say_first) && all.say_first.match(/A National Weather Service/g).length === 2, 'a hurricane day on three islands', all.say_first);
  check(JSON.stringify(all.alerts.map((a) => [a.event, a.islands])) === '[["Hurricane Warning",["Hawaiʻi Island"]],["Hurricane Watch",["Oʻahu"]]]', 'a hurricane day on three islands', `the card is given ${JSON.stringify(all.alerts)}`);
  Date.now = () => NOW; Object.assign(nws, good);
}
{ // THE ALERTS IN THE ANSWERS FROM OUR RECORDS: lists of beaches, trails, things to do, markets and rip currents, tides and jellyfish days.
  // What each place has is worked out here from the app's records, in the table behind the alert line of our pages, and for a beach
  // compared with what the app says (tests/nws/expected.json).
  const { make } = await import(path.join(ROOT, 'scripts/page_alert.mjs')), A = make('');
  const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'netlify/functions/data/beaches.json'), 'utf8')), CODE = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
  const call = async (name, args) => { const r = await rpc('tools/call', { name, arguments: args }); return { s: r.structuredContent, text: r.content.map((c) => c.text) }; };
  const tableKey = (island, key) => { const x = A.T[island][key]; return typeof x === 'string' ? x : key; };
  const LISTS = [['find_beaches', 'beaches', 'b', 'beaches'], ['find_trails', 'trails', 't', 'trails'], ['find_things_to_do', 'activities', 'a', 'places'], ['find_farmers_markets', 'markets'], ['get_rip_channels', 'channels', 'c', 'rip currents']];
  const BIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/big.json'), 'utf8')), FLOODS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/flood.json'), 'utf8')), CALLS = /^(Leave the shore now|Stay off the beach and out of the water|Be ready to leave the shore|Stay away from the shore|Use caution today)\./, seen = { surf: 0, big: 0, last: 0, flood: 0, flash: 0 };
  for (const d of [...CASES, ...BIG, ...FLOODS]) {
    const now = Date.parse(d.now), high = A.nwsRead({ features: d.features }).filter((a) => /^High Surf/.test(a.ev));
    Date.now = () => now; nws.state = { features: d.features }; nws.point = { features: [] };
    await ask({ beach: 'hanalei' }); // reads the list again: an answer from our records takes one up to a minute old
    nwsAsked.length = 0;
    // The tsunami and storm alerts on an island. Only Maui on the hurricane day has two.
    const big = (island) => [d.big?.[island], island === 'maui' && d.big?.hawaii === 'Hurricane Warning' && 'Hurricane Watch'].filter(Boolean);
    const key = (island, kind, id) => tableKey(island, kind === 'c' ? 'b:' + DATA.channels.find((c) => c.id === id).beach_id.replace(/_/g, '-') : `${kind}:${id.replace(/_/g, '-')}`);
    const surf = (island, kind, id) => {
      const m = kind && A.mark(high, island, A.T[island][key(island, kind, id)].slice(6), now);
      return m ? A.line(m) : '';
    };
    // The flood alert there, by the area it covers. A market has no row in the table, so it goes by its pin.
    const floods = A.nwsFloods({ features: d.features }), flashOn = (island) => A.nwsFlood(floods.filter((a) => a.ev === 'Flash Flood Warning'), { isl: island }, now);
    const flooded = (island, kind, x) => {
      const p = { isl: island, lat: x.lat, lon: x.lon, km: 3 };
      return kind ? A.floodAt(floods, [island, key(island, kind, x.id)], now) : A.nwsFlood(floods, p, now) || A.nwsFlood(floods, p, now, now + 864e5);
    };
    const flood = (...x) => { const a = flooded(...x); return a ? A.floodLine(a, now) : ''; };
    for (const b of ALL) { // the table and the app agree on the beaches
      const w = WANT[d.name]?.[b.island], said = surf(b.island, 'b', b.id);
      if (w) check(w[b.id] ? said.startsWith(w[b.id]) && (!w._then[b.id] || said.endsWith(w._then[b.id])) : said === (w._due[b.id] || ''), `${d.name}, ${b.island}/${b.id}`, `the pages say "${said}", the app ${w[b.id]}, ${w._then[b.id]}, ${w._due[b.id]}`);
    }
    // What opens the answer, and the alerts the card gets.
    const opens = (s, text, islands, hit, wet, of, what, where) => {
      const on = islands.filter((i) => big(i).length), flash = islands.filter(flashOn), first = s.say_first || '';
      check(!!first === !!(on.length || hit || wet || flash.length) && (!first || (text[0] === first && first.startsWith('Say this first. A National Weather Service '))), where, `it opens with "${text[0].slice(0, 120)}"`);
      check(hit ? first.includes(`at ${hit} of the ${of} ${what} in this answer`) : !/high surf alert/.test(first), where, `${hit} of ${of} have a surf alert, and it says "${first.slice(-330)}"`);
      check(wet ? first.includes(`flood alert is in effect, or starts within 24 hours, at ${wet} of the ${of} ${what} in this answer`) : !/ flood alert /.test(first), where, `${wet} of ${of} have a flood alert, and it says "${first.slice(-430)}"`);
      for (const i of islands) check(new RegExp(`Flash Flood Warning is in effect for [^.]*${CODE[i]}[^.]*\\. Keep away from streams\\.`).test(first) === flash.includes(i), where, `the Flash Flood Warning of ${i} is missing, or there is none: "${first.slice(0, 200)}"`);
      const got = Object.fromEntries(islands.map((i) => [i, (s.alerts || []).filter((a) => a.islands.includes(CODE[i]))]));
      for (const i of islands) {
        const want = [...big(i), ...(flash.includes(i) ? ['Flash Flood Warning'] : [])].join();
        check(got[i].map((a) => a.event).join() === want, where, `the card shows ${got[i].map((a) => a.event)} for ${i}, not ${want}`);
        check(got[i].filter((a) => CALLS.test(a.what_to_do)).length === (big(i).length ? 1 : 0), where, `${i} has more than one call, or none`);
        if (big(i).length) check(new RegExp(`${big(i)[0]} is in effect for [^.]*${CODE[i]}`).test(first), where, `it does not open with the ${big(i)[0]} of ${i}`);
      }
      check((s.alerts || []).every((a) => a.islands.length && a.islands.every((n) => islands.some((i) => CODE[i] === n))), where, 'an alert names an island that is not in the question');
      check(/Do not suggest a beach/.test(first) === on.some((i) => !/^(Hurricane|Tropical Storm) Watch$/.test(big(i)[0])), where, 'the advice to suggest no beach is missing, or stands where it should not');
      check(!s.unavailable?.includes('alerts') && !/could not be fully checked/.test(s.note), where, 'reads as unchecked');
      if (/Do not suggest a beach/.test(first)) check(!/Swim near/.test(s.note), where, 'the note says where to swim under an alert to keep away from the shore');
      houseRules(text.join('\n'), where);
      seen.big += on.length; seen.surf += hit; seen.flood += wet; seen.flash += flash.length;
    };
    for (const island of ['kauai', 'maui', 'oahu', 'hawaii', undefined]) {
      const islands = island ? [island] : Object.keys(CODE);
      for (const [tool, key, kind, what] of LISTS) {
        if (!island && tool === 'get_rip_channels') continue;
        const { s, text } = await call(tool, { island }), where = `${d.name}, ${tool} ${island || 'on all islands'}`, codes = [], hits = [];
        for (const x of s[key]) {
          const i = island || Object.keys(CODE).find((k) => CODE[k] === x.island), own = surf(i, kind, x.id), wet = flood(i, kind, x), want = [...big(i), own, wet].filter(Boolean).join(', ') || undefined;
          check(x.alert === want, where, `${x.id} has "${x.alert}", not "${want}"`);
          codes.push(x.closed ? 2 : own || wet ? 1 : 0); hits.push([own, kind && wet]);
        }
        opens(s, text, islands, hits.filter((h) => h[0]).length, hits.filter((h) => h[1]).length, s[key].length, what, where);
        if (/^find_(beaches|trails|things)/.test(tool)) { check(codes.every((c, n) => !n || c >= codes[n - 1]), where, `places under an alert, or closed, stand before others: ${codes.join('')}`); seen.last += new Set(codes).size > 1; }
      }
      const jelly = await call('get_box_jellyfish_days', { island });
      opens(jelly.s, jelly.text, islands, 0, 0, 0, '', `${d.name}, jellyfish ${island || 'on all islands'}`);
      if (!island) continue;
      const tide = await call('get_tides', { island }), where = `${d.name}, tides ${island}`, wave = big(island).some((e) => /^Tsunami/.test(e));
      opens(tide.s, tide.text, islands, 0, 0, 0, '', where);
      check(wave ? !tide.s.stations.length && /left out while a tsunami alert/.test(tide.s.note) && !/"height_ft"/.test(tide.text.join()) : tide.s.stations.length > 0, where, wave ? 'gives tide times under a tsunami alert' : 'gives no tide times');
    }
    // One beach: every beach by its facts, and one on each island by the other answers.
    for (const b of ALL) for (const tool of ['get_beach', ...(['hanalei', 'hapuna', 'kaanapali', 'waikiki'].includes(b.id) ? ['get_tides', 'get_rip_channels', 'get_box_jellyfish_days'] : [])]) {
      const { s, text } = await call(tool, { beach: b.id }), where = `${d.name}, ${tool} ${b.id}`, own = surf(b.island, 'b', b.id), bigs = big(b.island), wet = flooded(b.island, 'b', b), flash = flashOn(b.island), stay = own || wet && b.stream_mouth && A.nwsFloodRank(wet) > 0, first = s.say_first || '';
      check((s.alerts || []).filter((a) => a.what_to_do).map((a) => a.event).join() === bigs.join(), where, `alerts: ${(s.alerts || []).map((a) => a.event)}`);
      check(!!first === !!(own || bigs.length || wet || flash) && (!first || text[0] === first) && first.includes(own) && /do not suggest getting in the water there until it ends/.test(first) === !!stay, where, `it opens with "${first}"`);
      check(/Flash Flood Warning is in effect for/.test(first) === !!flash && (wet ? first.includes(`for ${s.name || s.beach.name}: ${A.floodLine(wet, now)}. `) && /Give that/.test(first) : !/Flood (Watch|Advisory)/.test(first)), where, `the flood alert is ${wet && A.floodLine(wet, now)}, and it opens with "${first}"`);
      if (wet) check(s.alerts.some((a) => a.event === wet.ev && a.what_it_means && !a.starts === wet.from <= now && !a.ends === !wet.end), where, `the flood alert is not among its alerts: ${JSON.stringify(s.alerts)}`);
      if (bigs.length) check(first.startsWith(`Say this first. A National Weather Service ${bigs[0]} is in effect for ${b.island_name}. `), where, `it opens with "${first.slice(0, 160)}"`);
      if (own && !/ from /.test(own.slice(0, 26))) check(s.alerts.some((a) => own.startsWith(a.event) && !a.starts), where, 'the surf alert in force is not among its alerts');
      if (tool === 'get_beach') for (const x of s.around.beaches) check(x.alert === ([...bigs, surf(b.island, 'b', x.id), flood(b.island, 'b', x)].filter(Boolean).join(', ') || undefined), where, `nearby ${x.id} has "${x.alert}"`);
      if (tool === 'get_tides') check(s.stations.length > 0 === !/^Tsunami/.test(bigs[0]), where, 'tide times under a tsunami alert, or none without one');
    }
    check(!nwsAsked.length, d.name, `the alerts were read ${nwsAsked.length} more times within a minute`);
    // Several beaches read now, on two islands.
    for (const [i, k] of [['kauai', 'oahu'], ['maui', 'hawaii'], ['oahu', 'maui']]) {
      const some = [...ALL.filter((b) => b.island === i).slice(3, 7), ...ALL.filter((b) => b.island === k).slice(-2)], { s, text } = await call('get_beach_conditions', { beaches: some.map((b) => b.id) });
      opens(s, text, [i, k], some.filter((b) => surf(b.island, 'b', b.id)).length, some.filter((b) => flood(b.island, 'b', b)).length, 6, 'beaches', `${d.name}, six beaches on ${i} and ${k}`);
    }
  }
  check(seen.surf > 500 && seen.big > 150 && seen.last > 100 && seen.flood > 100 && seen.flash > 40, 'alerts in the lists', `too few cases to mean anything: ${JSON.stringify(seen)}`);
  // A list a minute old is read again. One that does not come is not waited for longer than 2.5 seconds, and is said, with the last alerts we know.
  Object.assign(nws, good); Date.now = () => NOW; await ask({ beach: 'hanalei' });
  nwsAsked.length = 0; Date.now = () => NOW + 59e3; await call('find_beaches', { island: 'kauai' });
  check(!nwsAsked.length, 'alerts within a minute', 'read again too soon');
  Date.now = () => NOW + 61e3; await call('find_beaches', { island: 'kauai' });
  check(nwsAsked.join() === 'state', 'alerts after a minute', `asked for: ${nwsAsked}`);
  for (const bad of ['hangs', 'down', { title: 'hi' }]) {
    nws.state = bad; Date.now = () => NOW + 3 * 61e3;
    const t0 = performance.now(), { s, text } = await call('find_beaches', { island: 'kauai' }), took = performance.now() - t0, where = `a list of beaches while the alerts are ${typeof bad === 'string' ? bad : 'malformed'}`;
    check(took < 3500, where, `took ${Math.round(took)} ms`);
    check(s.unavailable.includes('alerts') && /do not say there are none/.test(s.note) && s.beaches.length > 9, where, 'does not say that the alerts could not be checked');
    check(/^High Surf Warning/.test(s.beaches.find((b) => b.id === 'hanalei').alert) && /high surf alert/.test(text[0]), where, 'the warning we knew of was dropped');
  }
  Date.now = () => NOW; Object.assign(nws, good);
}
{ // THE STATE'S WATER ADVISORIES in every kind of answer, on made up days. What a beach has is worked out here from the list alone: one posted
  // for its shore closes it, and so does one over the whole island, but brown water over an island only where a stream reaches the sea.
  // tests/water/pages.mjs compares the same words and the same rule with the app.
  const { make } = await import(path.join(ROOT, 'scripts/page_alert.mjs')), A = make(''), LIVE = Date.parse('2026-12-28T04:10:00Z'), TODAY = '2026-12-27'; // 6:10 PM in Hawaiʻi, already tomorrow in UTC
  const CODE = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' }, ISLES = Object.keys(CODE), PAGE = (i) => `${SITE}/hawaii/brown-water-advisory-${{ hawaii: 'big-island' }[i] || i}`;
  const NAME = { brown: 'State brown water advisory', bacteria: 'State bacteria advisory', sewage: 'State sewage spill advisory' };
  const DO = { brown: 'Stay out of the water here today. The State says brown or murky water may carry more pollution than normal.', bacteria: 'Stay out of the water here today. A State test found bacteria over the State limit.', sewage: 'Stay out of the water until the State lifts this advisory.' };
  const BROWN_WIDE = 'Stay out of water that looks brown or murky, and away from stream mouths.', LIFTED = 'do not suggest getting in the water there until the State lifts it, even if it looks clear';
  const adv = (type, place, posted, ...beaches) => ({ type, place, posted, wide: !beaches.length, beaches });
  const DAYS = {
    'a few beaches': { ...DRY, kauai: [adv('brown', 'Hanamaʻulu Beach', '2026-10-09', 'hanamaulu'), adv('brown', "Gillin's Beach", TODAY, 'mahaulepu', 'shipwreck')], maui: [adv('bacteria', 'Wailea Beach', '2026-12-26', 'wailea')], oahu: [adv('sewage', 'Kailua Beach', TODAY, 'kailua_beach_park')] },
    'two kinds at one beach, one of last year': { ...DRY, maui: [adv('sewage', 'Big Beach', '2025-12-30', 'big_beach_makena'), adv('bacteria', 'Big Beach', '2026-12-01', 'big_beach_makena')], hawaii: [adv('brown', 'Hāpuna', '2026-12-24', 'hapuna')] },
    'brown water over two islands': { ...DRY, kauai: [adv('bacteria', 'Poʻipū', '2026-12-20', 'poipu'), adv('brown', '', TODAY)], oahu: [adv('brown', '', '2026-12-25')] },
    'bacteria over an island': { ...DRY, maui: [adv('bacteria', '', '2026-12-26')] },
    'none open': DRY,
  };
  const call = async (name, args) => { const r = await rpc('tools/call', { name, arguments: args }); return { s: r.structuredContent, text: r.content.map((c) => c.text) }; };
  const long = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const where = (x) => (x.place ? ` for ${x.place}` : '') + (x.wide ? ' for the whole island' : '');
  const line = (x) => NAME[x.type] + (x.posted === TODAY ? `, posted on ${long(x.posted)}${where(x)}` : `, posted ${long(x.posted).replace(', 2026', '')}${where(x)} and still open on December 27, 2026`);
  const kinds = (l) => [...new Set(l.map((x) => NAME[x.type]))], shuts = (b) => (x) => !x.wide || x.type !== 'brown' || !!b.stream_mouth;
  let day, high, seen; // the State's list of the day, the surf alerts beside it, what the checks have met
  const at = (b) => { const l = day[b.island]; return [...l.filter((x) => x.beaches.includes(b.id)), ...l.filter((x) => x.wide)].filter((x, i, a) => a.findIndex((y) => y.type === x.type) === i); };
  const beachOf = { b: (id, i) => ALL.find((b) => b.id === id && b.island === i), c: (id, i) => beachOf.b(DATA.channels.find((c) => c.id === id).beach_id, i), a: (id, i) => { const p = DATA.activities.find((x) => x.id === id); return p.beach_id && beachOf.b(p.beach_id, i); } };
  const surf = (b) => { const m = A.mark(high, b.island, [b.nws_zone, b.facing_deg], Date.now()); return m ? A.line(m) : ''; };
  const row = (b) => (b && at(b).filter(shuts(b)).map(line).join('. ')) || undefined;
  const toDo = (x) => (x.wide && x.type === 'brown' ? `This covers the whole island. ${BROWN_WIDE}` : DO[x.type]);
  const item = (x, islands) => ({ event: NAME[x.type], ...(x.place ? { place: x.place } : {}), ...(x.wide ? { whole_island: true } : {}), ...(islands ? { islands } : {}), posted: long(x.posted), what_to_do: toDo(x), source: 'Hawaiʻi Department of Health', source_url: 'https://eha-cloud.doh.hawaii.gov/cwb/#!/landing' });
  // An answer on several places. beaches: the beach of each row, or nothing where the row is no place in the water.
  const several = ({ s, text }, islands, beaches, what, bySea, name, alerted = false) => {
    const first = s.say_first || '', hit = beaches.filter((b) => row(b)), whole = bySea ? islands.flatMap((i) => day[i].filter((x) => x.wide).map((x) => [i, x])) : [], own = kinds(hit.flatMap((b) => at(b).filter(shuts(b))));
    check(!!first === !!(hit.length || whole.length || alerted) && (!first || text[0] === first && first.startsWith('Say this first. A ')), name, `it opens with "${first.slice(0, 160)}"`);
    check(hit.length ? own.some((k) => first.includes(`A ${k}`)) && own.every((k) => first.includes(k)) && first.includes(` is open at ${hit.length} of the ${beaches.length} ${what} in this answer. Each has it in its row, under water_advisory. Give it with every one of them you name, and ${LIFTED}.`) : !/water_advisory/.test(first), name, `${hit.length} of ${beaches.length} have one, and it says "${first.slice(-330)}"`);
    for (const i of ISLES) for (const x of ['brown', 'bacteria', 'sewage'].map((t) => adv(t, '', TODAY))) {
      const is = whole.find(([k, y]) => k === i && y.type === x.type);
      check(first.includes(`A ${NAME[x.type]} is open for all of ${CODE[i]}${is ? `, posted ${long(is[1].posted)}. ${x.type === 'brown' ? BROWN_WIDE : DO[x.type]}` : ''}`) === !!is, name, `the ${NAME[x.type]} for all of ${i} is ${is ? 'missing' : 'made up'}: "${first.slice(-260)}"`);
    }
    check(same(s.water_advisories, whole.length ? whole.map(([i, x]) => item(x, [CODE[i]])) : undefined), name, `the card is given ${JSON.stringify(s.water_advisories)}`);
    const on = islands.filter((i) => whole.some(([k]) => k === i) || hit.some((b) => b.island === i));
    check(same(s.water_advisory_pages, on.length ? on.map(PAGE) : undefined), name, `pages: ${s.water_advisory_pages}`);
    check(!s.unavailable?.length && !/could not be/.test(s.note), name, 'reads as unchecked');
    houseRules(text.join('\n'), name);
    seen.rows += hit.length; seen.whole += whole.length;
  };
  // The answer on one beach.
  const one = ({ s, text }, b, live, name) => {
    const l = at(b), shut = l.filter(shuts(b)), stay = shut.length || surf(b), first = s.say_first || '';
    check(same(s.water_advisories, l.length || live ? l.map((x) => item(x)) : undefined), name, `lists ${JSON.stringify(s.water_advisories)}`);
    check(same(s.water_advisory_pages, l.length || live ? [PAGE(b.island)] : undefined) && s.water_advisories_read === (live ? '2026-12-27T18:10' : undefined), name, `pages ${s.water_advisory_pages}, read ${s.water_advisories_read}`);
    check(s.stay_out === (stay ? true : undefined) && /Swim near a lifeguard/.test(s.note) === !stay, name, `${stay ? 'does not say' : 'says'} to stay out, or the note says where to swim all the same: ${s.note}`);
    check(!!first === !!(l.length || surf(b)) && (!first || text[0] === first), name, `it opens with "${first}"`);
    for (const x of l) check(first.includes(`Hawaiʻi Department of Health, for ${b.name}: ${line(x)}. ${toDo(x)} Give that${shuts(b)(x) ? `, and ${LIFTED}` : ''}.`), name, `does not say "${line(x)}": "${first}"`);
    check(first.split('Department of Health').length - 1 === l.length && first.split(LIFTED).length - 1 === shut.length, name, `says more than there is: "${first}"`);
    if (l.length && surf(b)) check(first.indexOf('National Weather Service') < first.indexOf('Department of Health'), name, 'the State comes before the Weather Service');
    if (s.around) for (const x of s.around.beaches) check(x.water_advisory === row(beachOf.b(x.id, b.island)), name, `nearby ${x.id} has "${x.water_advisory}"`);
    houseRules(text.join('\n'), name);
    seen.shut += shut.length > 0; seen.open += l.length > shut.length;
  };
  const LISTS = [['find_beaches', 'beaches', 'b', 'beaches'], ['find_things_to_do', 'activities', 'a', 'places'], ['get_rip_channels', 'channels', 'c', 'rip currents'], ['find_trails', 'trails'], ['find_farmers_markets', 'markets']];
  seen = { rows: 0, whole: 0, shut: 0, open: 0, last: 0 };
  // The connector keeps a list for five minutes, so the clock goes through the day before.
  const goTo = async (list, now, features = []) => {
    day = list; high = A.nwsRead({ features }).filter((a) => /^High Surf/.test(a.ev)); state.water = list; nws.state = { features }; nws.point = { features: [] };
    for (const t of [now - 864e5, now]) { Date.now = () => t; await ask({ beach: 'hanalei' }); }
  };
  // The first list beside the surf alerts of Dec 16, moved to this day, then each list on a day without any.
  const surfDay = structuredClone(CASES.find((c) => c.name === 'dec16_warning').features);
  for (const { properties: p } of surfDay) { p.onset = p.effective = p.sent = '2026-12-27T06:00:00-10:00'; p.ends = p.expires = '2026-12-28T18:00:00-10:00'; }
  for (const [n, more] of [['a few beaches', 'with high surf'], ...Object.keys(DAYS).map((k) => [k, ''])]) {
    await goTo(DAYS[n], LIVE, more ? surfDay : []);
    const name = (x) => `State advisories, ${n}${more && ' ' + more}, ${x}`;
    for (const island of [...ISLES, undefined]) {
      const islands = island ? [island] : ISLES;
      for (const [tool, key, kind, what] of LISTS) {
        if (!island && tool === 'get_rip_channels') continue;
        const r = await call(tool, { island }), on = name(`${tool} ${island || 'on all islands'}`), rows = r.s[key], beaches = rows.map((x) => kind && beachOf[kind](x.id, ISLES.find((i) => CODE[i] === x.island)));
        rows.forEach((x, i) => check(x.water_advisory === row(beaches[i]), on, `${x.id} has "${x.water_advisory}", not "${row(beaches[i])}"`));
        if (kind) several(r, islands, beaches, what, beaches.some(Boolean), on, rows.some((x) => x.alert));
        else check(!/water_advisor|Department of Health/.test(JSON.stringify(r.s)), on, 'speaks of the water');
        if (/^find_(beaches|things)/.test(tool)) { const codes = rows.map((x, i) => (x.closed ? 2 : x.alert || x.water_advisory ? 1 : 0)); check(codes.every((c, i) => !i || c >= codes[i - 1]), on, `a place under an advisory stands before others: ${codes.join('')}`); seen.last += rows.some((x) => x.water_advisory); }
      }
      several(await call('get_box_jellyfish_days', { island }), islands, [], '', true, name(`jellyfish ${island || 'on all islands'}`));
      if (island) several(await call('get_tides', { island }), islands, [], '', true, name(`tides ${island}`));
    }
    for (const b of ALL) {
      one(await call('get_beach', { beach: b.id }), b, false, name(`get_beach ${b.id}`));
      one(await call('get_beach_conditions', { beach: b.id }), b, true, name(`get_beach_conditions ${b.id}`));
      if (at(b).length && /hanamaulu|wailea|hapuna|kailua_beach_park|poipu|hanalei|waikiki/.test(b.id)) for (const tool of ['get_tides', 'get_rip_channels', 'get_box_jellyfish_days']) one(await call(tool, { beach: b.id }), b, false, name(`${tool} ${b.id}`));
    }
    for (const ids of [['hanamaulu', 'poipu', 'wailea', 'waikiki'], ['hapuna', 'big_beach_makena', 'hanalei', 'kailua_beach_park'], ['lydgate', 'anahola']]) {
      const r = await call('get_beach_conditions', { beaches: ids }), some = ids.map((id) => ALL.find((b) => b.id === id)), on = name(`read together: ${ids}`);
      r.s.beaches.forEach((x, i) => check(x.id === ids[i] && x.water_advisory === row(some[i]), on, `${x.id} has "${x.water_advisory}"`));
      several(r, [...new Set(some.map((b) => b.island))], some, 'beaches', true, on, some.some(surf));
    }
  }
  check(seen.rows > 60 && seen.whole > 20 && seen.shut > 150 && seen.open > 80 && seen.last > 5, 'State advisories', `too few cases to mean anything: ${JSON.stringify(seen)}`);

  // Beside a tsunami or a storm alert that tells people to keep away from the shore the State's advisories are left out, on its islands only.
  const BIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/big.json'), 'utf8')), each = { kauai: 'hanamaulu', maui: 'wailea', oahu: 'kailua_beach_park', hawaii: 'hapuna' };
  for (const d of [BIG[0], BIG[3]]) {
    const now = Date.parse(d.now), list = Object.fromEntries(ISLES.map((i) => [i, [adv('brown', '', '2026-12-20'), adv('sewage', 'Here', '2026-12-20', each[i])]]));
    await goTo(list, now, d.features);
    for (const i of ISLES) {
      const ev = d.big[i], away = ev && !/^(Hurricane|Tropical Storm) Watch$/.test(ev);
      for (const [tool, args] of [['get_beach', { beach: each[i] }], ['get_beach_conditions', { beach: each[i] }], ['find_beaches', { island: i }], ['get_rip_channels', { island: i }], ['get_tides', { island: i }], ['get_beach_conditions', { beaches: [each[i], ALL.find((b) => b.island === i && b.id !== each[i]).id] }]]) {
        const { s } = await call(tool, args), on = `${d.name}, State advisories, ${tool} ${i}`, all = JSON.stringify(s);
        check(/State (brown water|bacteria|sewage spill) advisory/.test(all) === !away, on, away ? 'names one beside an alert to keep away from the shore' : 'does not name one');
        check(!/water_advisories"?:\[\]|water_advisories_read/.test(all) || !away, on, 'reads as if there were none');
        check(!s.unavailable?.includes('State water advisories'), on, 'reads as unchecked');
        if (!away && ev) check(s.say_first.indexOf(ev) >= 0 && s.say_first.indexOf(ev) < s.say_first.indexOf('State '), on, `it opens with "${s.say_first}"`);
      }
    }
  }

  // The list is read once in five minutes, and not at all for trails and markets. When it does not come, the last one counts for three hours and no longer.
  await goTo(DAYS['a few beaches'], LIVE);
  const reads = async (now, name, args) => { Date.now = () => now; waterAsked.length = 0; await call(name, args); return waterAsked.length; };
  check(await reads(LIVE + 29e4, 'find_beaches', { island: 'kauai' }) === 0 && await reads(LIVE + 29e4, 'get_beach_conditions', { beaches: ['hanalei', 'poipu', 'kee'] }) === 0, 'State list within five minutes', 'read again too soon');
  check(await reads(LIVE + 31e4, 'find_trails', { island: 'kauai' }) === 0 && await reads(LIVE + 31e4, 'find_farmers_markets', { island: 'kauai' }) === 0, 'State list for trails and markets', 'read for nothing');
  check(await reads(LIVE + 31e4, 'get_beach_conditions', { beaches: ['hanalei', 'poipu', 'kee'] }) === 1, 'State list after five minutes', `read ${waterAsked.length} times`);
  const unread = (s) => !!s.unavailable?.includes('State water advisories') && /State's water advisories \(brown water, bacteria, sewage\) could not be checked, so do not say there are none\. The Department of Health lists the open ones at https:\/\/eha-cloud\.doh\.hawaii\.gov/.test(s.note);
  const bad = { down: 'down', 'no list': { raw: { at: new Date(LIVE).toISOString(), adv: null } }, 'something else': { raw: { title: 'hi' } }, 'an empty answer': { raw: [] } };
  for (const [what, water] of Object.entries(bad)) {
    await goTo(DAYS['a few beaches'], LIVE);
    state.water = water;
    for (const [h, known] of [[2.9, true], [3.1, false]]) for (const [tool, args] of [['find_beaches', { island: 'kauai' }], ['get_beach', { beach: 'hanamaulu' }], ['get_beach_conditions', { beach: 'hanamaulu' }], ['get_beach_conditions', { beaches: ['hanamaulu', 'poipu'] }], ['get_rip_channels', { island: 'kauai' }], ['get_tides', { beach: 'hanamaulu' }], ['get_box_jellyfish_days', {}], ['find_things_to_do', { island: 'maui' }]]) {
      Date.now = () => LIVE + h * 36e5;
      const { s, text } = await call(tool, args), on = `State list ${what}, ${h} hours after the last one, ${tool}`, one = args.beach || args.beaches;
      check(unread(s) === !known, on, known ? 'says that it could not be checked' : 'does not say that it could not be checked');
      if (one) check(/State brown water advisory, posted October 9 for Hanamaʻulu Beach/.test(JSON.stringify(s)) === known, on, known ? 'the last list was dropped' : 'an old list still counts');
      if (tool === 'get_beach_conditions' && args.beach) check(Array.isArray(s.water_advisories) === known, on, 'an empty list where nothing was read');
      houseRules(text.join('\n'), on);
    }
  }
  // Read at 11 PM, asked at 1 AM, and no new list since: the line gives the day it was read.
  await goTo(DAYS['a few beaches'], Date.parse('2026-12-28T09:00:00Z')); state.water = 'down'; Date.now = () => Date.parse('2026-12-28T11:00:00Z');
  check(/still open on December 27, 2026/.test((await call('get_beach', { beach: 'hanamaulu' })).s.say_first), 'a State list read before midnight', 'the line gives a day on which it was not read');
  { // One island missing from the list, a stamp nobody can read, and a list that never comes.
    Date.now = () => LIVE + 20 * 36e5; state.water = { raw: { at: new Date(LIVE + 20 * 36e5).toISOString(), adv: { kauai: DAYS['a few beaches'].kauai, maui: null } } };
    check(!unread((await call('get_beach', { beach: 'hanamaulu' })).s) && unread((await call('get_beach', { beach: 'wailea' })).s) && unread((await call('get_beach', { beach: 'waikiki' })).s) && unread((await call('find_beaches', {})).s), 'a State list without Maui', 'an island that was not read reads as clear, or the one that was reads as unchecked');
    Date.now = () => LIVE + 40 * 36e5; state.water = { raw: { at: 'soon', adv: DRY } };
    check(unread((await call('find_beaches', { island: 'kauai' })).s), 'a State list without a time', 'counts');
    Date.now = () => LIVE + 60 * 36e5; state.water = 'hangs';
    const t0 = performance.now(), { s } = await call('find_beaches', { island: 'kauai' }), took = performance.now() - t0;
    check(took < 3500 && unread(s) && s.beaches.length > 9, 'a State list that never comes', `took ${Math.round(took)} ms, or does not say so`);
  }
  state.water = DRY; Object.assign(nws, good); Date.now = () => NOW; await ask({ beach: 'hanalei' });
}
// A lookup that fails, or answers with something unreadable, is said out loud, and a known alert that has not ended stays.
for (const [what, bad] of [['down', 'down'], ['malformed', { title: 'hi' }], ['a feature with no event', { features: [{ properties: {} }] }]]) {
  Object.assign(nws, good); await ask({ beach: 'hanalei' });
  nws.state = bad;
  const r = await ask({ beach: 'hanalei' }), where = `statewide list ${what}`;
  check(surfOn(r)[0]?.event === 'High Surf Warning', where, 'the known warning was dropped');
  check(r.unavailable.includes('alerts') && /do not say there are none/.test(r.note) && /weather\.gov\/hfo/.test(r.note), where, 'does not say alerts could not be checked');
  houseRules(JSON.stringify(r), where);
  Date.now = () => NOW + 9 * 864e5; // the known warning has ended by now
  check(!surfOn(await ask({ beach: 'hanalei' })).length, where, 'a warning that has ended is still shown');
  Date.now = () => NOW;
  Object.assign(nws, good, { point: bad });
  const p = await ask({ beach: 'hanalei' });
  check(surfOn(p).length === 1 && p.unavailable.includes('alerts'), `point lookup ${what}`, 'the warning was lost, or the gap was not said');
}
Object.assign(nws, good);
{ // A crowded day: the tsunami warning leads, no warning is dropped, and what is left out is counted.
  const mk = (event, zones = ['HIZ029'], more = {}) => ({ properties: { id: event, event, headline: event, status: 'Actual', messageType: 'Alert', onset: new Date(NOW - 36e5).toISOString(), ends: new Date(NOW + 864e5).toISOString(), geocode: { UGC: zones }, ...more } });
  nws.state = { features: ['Coastal Flood Statement', 'Wind Advisory', 'High Surf Advisory', 'Flash Flood Warning', 'Flood Advisory', 'Tsunami Warning'].map((e) => mk(e)) };
  const one = await ask({ beach: 'hanalei' }), row = (await ask({ beaches: ['hanalei', 'poipu'] })).beaches[0].alert;
  check(one.alerts.map((a) => a.event).slice(0, 3).join() === 'Tsunami Warning,Flash Flood Warning,High Surf Advisory' && one.alerts.length === 7, 'crowded alerts', `order: ${one.alerts.map((a) => a.event)}`);
  check(row === 'Tsunami Warning, Flash Flood Warning, High Surf Advisory, and 4 more', 'crowded alerts', `list line: ${row}`);
  nws.state = { features: [mk('High Surf Warning', ['HIZ029'], { onset: new Date(NOW + 36e5).toISOString() })] };
  check(/High Surf Warning starting later/.test((await ask({ beaches: ['hanalei', 'poipu'] })).beaches[0].alert), 'alerts not started', 'the list line reads as active');
  nws.state = { features: [mk('Flood Watch', 7)] };
  check((await ask({ beach: 'hanalei' })).beach?.id === 'hanalei', 'malformed zones', 'the whole answer failed');
  nws.state = { features: [] }; nws.point = { features: [mk('High Surf Advisory', ['HIZ030'], { description: '* WHERE...East facing shores of Kauai.' })] };
  check(surfOn(await ask({ beach: 'hanalei' })).length === 1, 'point alert, other zone', 'an alert returned for the beach point was dropped or set aside');
  nws.state = structuredClone(nws.point);
  check(surfOn(await ask({ beach: 'hanalei' })).length === 1, 'point alert, other zone, in both lists', 'an alert returned for the beach point was dropped because the statewide list has it too');
  nws.point = { features: [] };
  check(!surfOn(await ask({ beach: 'hanalei' })).length, 'other zone, statewide only', 'an alert for another zone was shown at this beach');
}
Object.assign(nws, { state: { features: [] }, point: { features: [] } });
{ const r = await ask({ beach: 'hanalei' }); check(!r.alerts.length && !r.unavailable.length, 'all clear', 'a clean answer with no alerts reads as something else'); }
nws.state = 'down';
{ const r = await ask({ beach: 'hanalei' }); check(!r.alerts.length && r.unavailable.includes('alerts') && /do not say there are none/.test(r.note), 'nothing known', 'a failed check reads as no alert'); }
Object.assign(nws, good);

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
// On Thanksgiving, Christmas Day and New Year's Day no market is called open: some skip a holiday, and no record says which. A market of
// another day in the same answer has no holiday, and the day after is a day like any other.
for (const [day, name, regular] of [['2026-11-26', 'Thanksgiving', 'Thursday'], ['2026-12-25', 'Christmas Day', 'Friday'], ['2027-01-01', "New Year's Day", 'Friday']]) {
  let rows = 0;
  for (const [h, island] of [[6, 'hawaii'], [10, 'hawaii'], [10, 'kauai'], [10, 'maui'], [10, 'oahu'], [20, 'hawaii']]) {
    Date.now = () => Date.parse(`${day}T${String(h).padStart(2, '0')}:00:00-10:00`);
    const ask = async (args) => (await rpc('tools/call', { name: 'find_farmers_markets', arguments: { island, ...args } })).structuredContent, r = await ask({ day: 'today' }), week = await ask({});
    for (const m of [...r.markets, ...week.markets.filter((m) => m.day === regular)]) {
      rows++; const past = m.today_status === 'closed for today';
      check(m.holiday === name && m.open_today === undefined && (past ? h > 9 : m.today_status === 'may skip the holiday'), `markets ${name}`, `${m.id} at ${h}: ${JSON.stringify([m.holiday, m.open_today, m.today_status])}`);
    }
    check(week.markets.filter((m) => m.day !== regular).every((m) => !m.holiday && m.today_status === undefined), `markets ${name}`, 'a market of another day has the holiday');
    check(r.markets.length === 0 || new RegExp(`${regular} is ${name}\\. Some markets skip a holiday`).test(r.note), `markets ${name}`, `the note does not name the holiday: ${r.note}`);
    Date.now = () => Date.parse(`${day}T10:00:00-10:00`) - 864e5;
    const ahead = await ask({ day: 'tomorrow' }); check(ahead.markets.length === r.markets.length && ahead.markets.every((m) => m.holiday === name), `markets ${name}`, 'asked the day before for tomorrow, a market does not name the holiday');
    Date.now = () => Date.parse(`${day}T10:00:00-10:00`) + 864e5;
    const next = await ask({ day: 'today' }); check(next.markets.every((m) => !m.holiday && m.open_today && m.today_status !== 'may skip the holiday') && !/skip a holiday/.test(next.note), `markets ${name}`, 'the day after it is still a holiday');
  }
  Date.now = () => NOW; check(rows > 4, `markets ${name}`, `only ${rows} rows were read`);
}
// A market that runs on several days is there on each of them, with that day's own hours: Hilo is open every day, Anaina Hou
// opens later on Sunday than on Saturday. And an island with markets that have stopped says which.
{
  const on = async (island, day) => (await rpc('tools/call', { name: 'find_farmers_markets', arguments: { island, day: day.toLowerCase() } })).structuredContent;
  for (const day of ['Monday', 'Wednesday', 'Sunday']) check((await on('hawaii', day)).markets.some((m) => m.id === 'fm_hilo_wed_sat' && m.day === day), 'markets every day', `Hilo Farmers Market is missing on ${day}`);
  const hou = async (day) => (await on('kauai', day)).markets.find((m) => m.id === 'fm_anaina_hou_sat');
  const sat = await hou('Saturday'), sun = await hou('Sunday');
  check(sat && sat.opens === '9:00 AM' && sun && sun.opens === '10:00 AM' && sun.day === 'Sunday', 'markets own hours', `Anaina Hou opens at ${sat && sat.opens} on Saturday and ${sun && sun.opens} on Sunday`);
  check(sun && sun.schedule.length === 2 && !(await hou('Friday')), 'markets schedule', 'the whole week of a market is not in the answer, or it shows on a day it is shut');
  check(/Only one County Sunshine Market is left/.test((await on('kauai', 'today')).no_longer_run || ''), 'markets gone', 'the Kauaʻi answer does not say which markets no longer run');
}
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

// ── a park its agency has closed (park_closed on the app's record) ──
{
  const shut = ALL.filter((b) => b.park_closed), call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).structuredContent;
  for (const b of shut) {
    const where = `closed park ${b.id}`, facts = await call('get_beach', { beach: b.id }), live = await ask({ beach: b.id });
    for (const x of [facts, live.beach]) {
      check(x.closed === true && x.closure_notice.includes(b.park_closed.by) && /^https:/.test(x.closure_source) && /\b20\d\d\)\.$/.test(x.closure_notice), where, `does not say it is closed, by whom and when: ${x.closure_notice}`);
      check(!('lifeguard' in x) && !('lifeguard_hours' in x), where, 'gives lifeguard hours nobody has confirmed');
    }
    const list = (await call('find_beaches', { island: b.island })).beaches, open = list.filter((x) => !x.closed).length;
    check(list.findIndex((x) => x.closed) === open, where, 'is listed before an open beach');
    check(!(await call('find_beaches', { island: b.island, lifeguard_only: true })).beaches.some((x) => x.id === b.id), where, 'is on the lifeguard list');
    check(facts.kid_friendly !== true && !list.some((x) => x.closed && x.kid_friendly), where, 'is still called kid friendly');
    check(!(await call('find_beaches', { island: b.island, kid_friendly: true })).beaches.some((x) => x.id === b.id), where, 'is on the kids list');
    const two = (await call('get_beach_conditions', { beaches: [b.id, ALL.find((x) => x.island === b.island && !x.park_closed && x.kid_friendly).id] })).beaches;
    check(two.length === 2 && two[0].kid_friendly !== true && two[1].kid_friendly === true, where, 'is called kid friendly beside an open beach');
    for (const n of ALL.filter((x) => x.island === b.island)) check(!(await call('get_beach', { beach: n.id })).around.beaches.some((x) => x.id === b.id), where, `is offered near ${n.id}`);
    houseRules(JSON.stringify([facts, live]), where);
  }
  check(!ALL.some((b) => b.park_closed && !(b.park_closed.by && /^\d{4}-\d\d-\d\d$/.test(b.park_closed.on))), 'closed park', 'a closure without its agency or date');
}

// ── what is said of the lifeguard at each beach, by its record. A tower that has no lifeguard on some days is never called staffed daily ──
{
  const LABEL = { full_time: 'Lifeguard tower, staffed daily', seasonal_active: 'Lifeguard tower, not always staffed', none: 'No lifeguard' }, seen = {};
  for (const b of ALL.filter((x) => !x.park_closed)) {
    const x = (await rpc('tools/call', { name: 'get_beach', arguments: { beach: b.id } })).structuredContent;
    seen[b.lifeguard] = (seen[b.lifeguard] || 0) + 1;
    check(x.id === b.id && x.lifeguard === LABEL[b.lifeguard] && x.lifeguard_hours === b.lifeguard_hours, `lifeguard at ${b.id}`, `${b.lifeguard} reads "${x.lifeguard}", ${x.lifeguard_hours}`);
  }
  check(Object.keys(seen).length === 3 && Math.min(...Object.values(seen)) >= 5, 'lifeguards', `not every kind of tower was seen: ${JSON.stringify(seen)}`);
}

// ── where people learn to surf: each beach with its line, the breaks that are not for a first lesson named as such, and the page of the schools ──
{
  const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/data/surf_schools.json'), 'utf8')), PAGE = { kauai: 'kauai', oahu: 'oahu', maui: 'maui', hawaii: 'big-island' };
  const call = async (args) => (await rpc('tools/call', { name: 'find_beaches', arguments: { activity: 'surf', ...args } })).structuredContent;
  for (const [i, k] of Object.entries(PAGE)) {
    const where = `surf lessons, ${i}`, s = await call({ island: i }), all = await call({ island: i, include_hazard_only: true }), rows = [...s.beaches, ...(s.surf_lessons_at_a_hazard_beach || [])];
    check(s.surf_schools.page === `${SITE}/${k}/best/${k}-beginner-surf-beaches` && s.surf_schools.schools === S[i].schools.length + S[i].also.length, where, `the page of the schools is ${JSON.stringify(s.surf_schools)}`);
    for (const id of Object.keys(S[i].spots)) {
      const x = rows.filter((r) => r.id === id), b = ALL.find((r) => r.id === id);
      check(x.length === 1 && all.beaches.filter((r) => r.id === id && r.surf_lessons).length === 1, where, `${id} is there ${x.length} times`);
      check(x[0]?.surf_lessons && !/[{}]/.test(x[0].surf_lessons) && !x[0].not_for_a_first_surf_lesson, where, `${id} has no line on its lessons: ${x[0]?.surf_lessons}`);
      check(!b.hazard_only || (s.surf_lessons_at_a_hazard_beach.includes(x[0]) && x[0].hazard === b.hazard), where, `${id} is a hazard beach and is not named as one`);
    }
    for (const id of Object.keys(S[i].not_first)) {
      const x = all.beaches.find((r) => r.id === id) || (await rpc('tools/call', { name: 'get_beach', arguments: { beach: id } })).structuredContent;
      check(x.id === id && x.not_for_a_first_surf_lesson && !x.surf_lessons, where, `${id} is not marked as no place for a first lesson`);
    }
    check(!('surf_lessons_at_a_hazard_beach' in all), where, 'names a hazard beach twice');
    houseRules(JSON.stringify([s, all]), where);
  }
  const one = (await rpc('tools/call', { name: 'get_beach', arguments: { beach: 'hanalei' } })).structuredContent, dry = (await rpc('tools/call', { name: 'get_beach', arguments: { beach: 'kee' } })).structuredContent;
  check(one.surf_lessons && one.surf_schools.schools === 10 && !dry.surf_lessons && !dry.surf_schools, 'surf lessons', 'the facts of one beach leave them out, or a beach without lessons has them');
  check(!(await rpc('tools/call', { name: 'find_beaches', arguments: { activity: 'swim', island: 'kauai' } })).structuredContent.surf_schools, 'surf lessons', 'stand in an answer on swimming');
}

// ── a beach with a standing hazard and a caution as well (Polihale, Yokohama Bay): the caution can be a closure notice ──
{
  const both = ALL.filter((b) => b.hazard && b.caution);
  check(both.length > 0, 'hazard and caution', 'no beach has both, so this block checks nothing');
  for (const b of both) for (const [tool, get] of [['get_beach_conditions', (s) => s.known_hazards], ['get_rip_channels', (s) => s.known_hazards], ['get_beach', (s) => `${s.hazard} ${s.caution}`]]) {
    const r = await rpc('tools/call', { name: tool, arguments: { beach: b.id, island: b.island } }), said = get(r.structuredContent) || '';
    check(said.includes(b.hazard) && said.includes(b.caution), `${tool} ${b.id}`, 'leaves out the hazard or the caution');
  }
}

// ── the surf: the number of the app at that beach, and the open sea only under its own name ──
{
  const ask = async (args) => (await rpc('tools/call', { name: 'get_beach_conditions', arguments: args })).structuredContent, isle = (id) => Object.keys(SPOTS).find((k) => id in SPOTS[k]);
  const OPEN = /never give it as the surf at the beach/;
  let told = 0; const sea = (r, where) => check(r.readings.open_sea?.wave_height_ft === 4.6 && r.readings.open_sea.swell_height_ft === 3.6 && OPEN.test(r.readings.open_sea.note), where, `the open sea reads ${JSON.stringify(r.readings.open_sea)}`);
  const none = (r, where) => check(!r.readings.surf && r.unavailable.includes('surf') && /could not be read \([^)]*surf/.test(r.note) && !/surf_height_ft|highest_today_ft/.test(JSON.stringify(r)), where, `the surf reads ${JSON.stringify(r.readings.surf)}, not read: ${r.unavailable}`);
  for (const id of Object.values(SPOTS).flatMap((x) => Object.keys(x)).filter((x, i) => i % 5 === 0)) {
    surfAsked.length = 0;
    const r = await ask({ beach: id }), [now, most, , , out] = surfFeet(isle(id), id), where = `surf at ${id}`;
    check(r.readings.surf.surf_height_ft === now && r.readings.surf.highest_today_ft === most && !r.unavailable.length && surfAsked.join() === isle(id), where, `reads ${JSON.stringify(r.readings.surf)}, asked for ${surfAsked}`);
    // Behind a reef the sea outside it stands beside the surf, and from 3 feet on the answer says not to call the beach calm.
    check(r.readings.surf.sea_outside_reef_ft === out && /do not call this beach calm/.test(r.readings.surf.note) === (out >= 3 && now < 3), where, `the sea outside the reef: ${JSON.stringify(r.readings.surf)}`); told += out >= 3 && now < 3;
    sea(r, where);
  }
  check(told >= 5, 'the sea outside the reef', `told at ${told} beaches only`);
  surfAsked.length = 0;
  const ids = ['hanalei', 'poipu', 'wailea', 'waikiki', 'baldwin', 'anini'], l = await ask({ beaches: ids });
  check(l.beaches.length === 6 && l.beaches.every((b, i) => b.now.startsWith(`Surf ${surfFeet(isle(ids[i]), ids[i])[0]} ft, wind 12 mph`) && !/Waves|4\.6/.test(b.now)), 'six beaches', `rows read ${l.beaches.map((b) => b.now).join(' | ')}`);
  check(surfAsked.sort().join() === 'kauai,maui,oahu', 'six beaches', `the surf was asked for ${surfAsked.join()}, once for each island is enough`);
  for (const how of ['down', 'old', 'none', 'gap']) { state.surf = how; const r = await ask({ beach: 'hanalei' }); none(r, `surf ${how}`); sea(r, `surf ${how}`); }
  state.surf = 'ok';
  const harbor = await ask({ beach: 'kahului_harbor' });
  check(!harbor.readings.surf && /no surf for a harbor/.test(harbor.readings.no_surf) && !harbor.unavailable.length, 'the harbor', `reads ${JSON.stringify(harbor.readings)}, not read: ${harbor.unavailable}`);
  const kept = FEEDS['marine-api.open-meteo.com']; FEEDS['marine-api.open-meteo.com'] = null;
  const dry = await ask({ beach: 'hanalei' });
  check(dry.readings.surf.surf_height_ft === surfFeet('kauai', 'hanalei')[0] && !dry.readings.open_sea && dry.unavailable.join() === 'open sea', 'the open sea not read', `reads ${JSON.stringify(dry.readings.surf)}, not read: ${dry.unavailable}`);
  FEEDS['marine-api.open-meteo.com'] = kept;
}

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
for (const f of ['tests/mcp/prompts.json', 'tests/mcp/run.mjs', 'netlify/functions/mcp.mjs', 'netlify/functions/data/nws_surf.mjs', 'netlify/functions/data/nws_lines.mjs', 'netlify/functions/card/beach-card.html', 'tests/mcp/buttons.mjs', 'scripts/sync_nws_copies.py', 'scripts/build_assistant_data.mjs', 'scripts/fix_today_map_links.py', 'docs/connector-listings.md', 'docs/youtube-description-links.md', 'docs/server.json', 'llms.txt', 'assistant.html']) {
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
