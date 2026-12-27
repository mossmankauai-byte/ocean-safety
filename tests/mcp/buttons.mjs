#!/usr/bin/env node
// Browser test for the "Ask next" buttons on the OceanSafe card.
// Loads the card in a frame with a stand in for the chat app, presses every button on every kind of card
// for all four islands, and checks that each press brings back a card with a map, then that Back returns.
// Live feeds are mocked. Needs Playwright with Chromium. Run from the repo root:
//   node tests/mcp/buttons.mjs [--shots <folder>]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const FEEDS = {
  'marine-api.open-meteo.com': { current: { time: '2026-12-16T08:00', wave_height: 1.4, wave_direction: 320, wave_period: 11.5, swell_wave_height: 1.1, swell_wave_direction: 315, swell_wave_period: 13.2 } },
  'api.open-meteo.com': { current: { time: '2026-12-16T08:00', wind_speed_10m: 12.3, wind_gusts_10m: 19.8, wind_direction_10m: 60, precipitation: 0, uv_index: 2.4 }, daily: { precipitation_sum: [6.2, 0.3] } },
  'api.weather.gov': { features: [] },
  'api.tidesandcurrents.noaa.gov': { predictions: [{ t: '2026-12-16 03:12', v: '1.734', type: 'H' }, { t: '2026-12-16 10:05', v: '0.212', type: 'L' }] },
};
globalThis.fetch = async (url) => {
  const feed = FEEDS[new URL(url).host];
  if (!feed) throw new Error('feed down');
  return new Response(JSON.stringify(feed), { status: 200 });
};
const log = console.log;
console.log = (...a) => { if (!String(a[0]).startsWith('{"mcp"')) log(...a); };
const { default: mcp } = await import(path.join(ROOT, 'netlify/functions/mcp.mjs'));
const rpc = async (method, params) => (await (await mcp(new Request('http://local/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }))).json()).result;
const { resources } = await rpc('resources/list');
const html = (await rpc('resources/read', { uri: resources[0].uri })).contents[0].text;

const failures = [];
let checks = 0, presses = 0;
const check = (ok, what) => { checks++; if (!ok) failures.push(what); };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: shots ? 2 : 1 });
page.on('pageerror', (e) => failures.push('script error: ' + e.message));
await page.route('**/*', (r) => (/^(data|about|blob):/.test(r.request().url()) || shots ? r.continue() : r.abort()));
await page.exposeFunction('rpcTool', (params) => rpc('tools/call', params));

// mode: 'apps' is the open MCP Apps bridge, 'openai' is ChatGPT's own, 'message' can only post to the chat, 'none' allows nothing.
async function open(data, mode = 'apps') {
  await page.setContent('<style>body{margin:0}iframe{border:0;width:100%;height:2600px}</style><iframe id="f"></iframe>');
  await page.evaluate(({ html, data, mode }) => {
    window.log = []; window.fail = false; window.data = data;
    const f = document.getElementById('f');
    window.sendResult = (d) => f.contentWindow.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { structuredContent: d } }, '*');
    window.host = {
      callTool: async (name, args) => { log.push({ name, args }); if (window.fail) throw new Error('no'); return window.rpcTool({ name, arguments: args }); },
      sendFollowUpMessage: async (m) => { log.push(m); },
    };
    const caps = mode === 'apps' ? { serverTools: {}, message: { text: {} }, updateModelContext: { text: {} } } : mode === 'message' ? { message: { text: {} } } : {};
    window.onmessage = async (e) => {
      const m = e.data; if (!m || m.jsonrpc !== '2.0' || e.source !== f.contentWindow) return;
      const reply = (r) => f.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, ...r }, '*');
      if (m.method === 'ui/initialize') return reply({ result: { protocolVersion: '2026-01-26', hostCapabilities: caps, hostContext: {} } });
      if (m.method === 'ui/notifications/initialized') return mode === 'openai' ? null : window.sendResult(data);
      if (m.method === 'tools/call') { log.push({ name: m.params.name, args: m.params.arguments }); return window.fail ? reply({ error: { code: -1, message: 'no' } }) : reply({ result: await window.rpcTool(m.params) }); }
      if (m.method === 'ui/message' || m.method === 'ui/update-model-context') { log.push({ method: m.method, ...m.params }); return reply({ result: {} }); }
    };
    f.srcdoc = mode === 'openai' ? html.replace('<script>', '<script>window.openai=Object.assign({toolOutput:parent.data},parent.host);</script><script>') : html;
  }, { html, data, mode });
  const f = page.frameLocator('#f');
  await f.locator('#card:not([hidden])').waitFor({ timeout: 5000 });
  await page.waitForTimeout(40);
  return f;
}
const labels = (f) => f.locator('.ask').allTextContents();
const title = (f) => f.locator('#name').textContent();

async function pressAll(start, where) {
  const data = (await rpc('tools/call', start)).structuredContent;
  const f = await open(data);
  const seen = await labels(f), first = await title(f);
  check(seen.length > 0, `${where}: no buttons`);
  check(new Set(seen).size === seen.length, `${where}: a button shows twice`);
  for (let i = 0; i < seen.length; i++) {
    const at = `${where}, "${seen[i]}"`;
    presses++;
    await f.locator('.ask').nth(i).click();
    try { await f.locator('#back:not([hidden])').waitFor({ timeout: 5000 }); } catch { check(false, `${at}: no card came back (${await f.locator('#said').textContent()})`); continue; }
    check(await f.locator('#map').isVisible(), `${at}: no map`);
    check(await f.locator('#layer .mk').count() > 0, `${at}: no pins on the map`);
    const call = await page.evaluate(() => log.filter((x) => x.name).pop());
    if (start.arguments.island) check(!call.args.island || call.args.island === start.arguments.island, `${at}: went to another island`);
    if (start.arguments.lang) check(call.args.lang === start.arguments.lang && /lang=ja/.test(await f.locator('#open').getAttribute('href')), `${at}: lost the language`);
    if (call.args.beaches) {
      const got = (await rpc('tools/call', { name: call.name, arguments: call.args })).structuredContent;
      check(JSON.stringify(got.beaches.map((b) => b.id)) === JSON.stringify(call.args.beaches), `${at}: read a different beach than the one listed`);
    }
    await f.locator('#back').click();
    check(await title(f) === first && await f.locator('#back').isHidden(), `${at}: Back did not return`);
  }
  return seen;
}

const BEACH = { kauai: 'poipu', maui: 'wailea', oahu: 'waikiki', hawaii: 'hapuna' };
for (const [island, beach] of Object.entries(BEACH)) {
  for (const [name, args] of [
    ['find_beaches', { island }], ['find_beaches', { island, kid_friendly: true, lifeguard_only: true }], ['find_beaches', { island, activity: 'snorkel', lifeguard_only: true }],
    ['find_beaches', { island, lifeguard_only: true }], ['get_beach', { beach }], ['get_beach_conditions', { beach }], ['get_rip_channels', { island }], ['get_rip_channels', { beach }],
    ['get_tides', { island }], ['get_tides', { beach }], ['get_box_jellyfish_days', { island }], ['find_trails', { island }], ['find_farmers_markets', { island }], ['find_things_to_do', { island }],
  ]) await pressAll({ name, arguments: args }, `${name} ${JSON.stringify(args)}`);
}
await pressAll({ name: 'find_beaches', arguments: { island: 'maui', lang: 'ja' } }, 'Japanese list');
const every = await pressAll({ name: 'find_beaches', arguments: { kid_friendly: true, lifeguard_only: true } }, 'list with no island');
check(['Kauaʻi', 'Maui', 'Oʻahu', 'Hawaiʻi Island'].some((i) => every.includes(i)), 'list with no island: does not ask which island');

// ChatGPT's own bridge, and the same answer arriving twice after a press.
const list = (await rpc('tools/call', { name: 'find_beaches', arguments: { island: 'maui' } })).structuredContent;
let f = await open(list, 'openai');
await f.locator('.ask', { hasText: 'Beaches for kids' }).click();
await f.locator('#back:not([hidden])').waitFor({ timeout: 5000 });
check(await title(f) === 'Beaches for kids', 'ChatGPT bridge: the press did not open the kids list');
await page.evaluate(() => document.getElementById('f').contentWindow.dispatchEvent(new Event('openai:set_globals')));
check(await title(f) === 'Beaches for kids', 'ChatGPT bridge: a repeat of the first answer undid the press');

// The chat is told what is on screen, a repeat of the first answer changes nothing, a new one does.
f = await open(list);
await f.locator('.ask', { hasText: 'Beaches for kids' }).click();
await f.locator('#back:not([hidden])').waitFor({ timeout: 5000 });
await page.evaluate(() => sendResult(data));
await page.waitForTimeout(50);
check(await title(f) === 'Beaches for kids', 'a repeat of the first answer undid the press');
check(await page.evaluate(() => log.some((x) => x.method === 'ui/update-model-context' && /Beaches for kids/.test(x.content[0].text) && /oceansafety\.app/.test(x.content[0].text))), 'the chat was not told what is on screen');

// A place the app marks no swimming says so on its row, in a plain list and in one read today.
for (const [name, args] of [['find_beaches', { island: 'maui', kid_friendly: true }], ['get_beach_conditions', { beaches: ['hana_bay', 'kamaole_i'] }]]) {
  const d = (await rpc('tools/call', { name, arguments: args })).structuredContent;
  const marked = d.beaches.slice(0, 12).filter((b) => /marks this place as no swimming/.test(b.caution || b.known_hazards || '')).length;
  f = await open(d);
  check(await f.locator('.ls.warn', { hasText: 'no swimming' }).count() === marked, `${name}: a no swimming place does not say so on its row`);
}

// A closed park says so on its row and on its own card, and is never marked as a lifeguarded beach.
{
  const d = (await rpc('tools/call', { name: 'find_beaches', arguments: { island: 'kauai' } })).structuredContent, one = { ...d.beaches[0], closed: true, closure_notice: 'The park is closed until further notice (test).', lifeguard: undefined, lifeguard_hours: undefined };
  f = await open({ ...d, beaches: [d.beaches[1], one] });
  check(await f.locator('.lrow .chip', { hasText: 'Park closed' }).count() === 1 && await f.locator('.lrow .nb.no').count() >= 1, 'a closed park does not say so on its row');
  f = await open({ beach: one, readings: {}, alerts: [], unavailable: [] });
  check(await f.locator('.row', { hasText: 'closed until further notice (test)' }).count() === 1 && await f.locator('.row', { hasText: 'Lifeguard' }).count() === 0, 'a closed park does not say so on its card');
}

// A failed call says so and keeps the card.
f = await open(list);
await page.evaluate(() => { window.fail = true; });
await f.locator('.ask').first().click();
await page.waitForTimeout(100);
check(/did not come through/.test(await f.locator('#said').textContent()) && await title(f) === 'Beaches' && await f.locator('.ask').first().isEnabled(), 'a failed call is not explained');

// An app that can only take a message gets one that names OceanSafe and the map. One that allows nothing gets no buttons.
f = await open(list, 'message');
await f.locator('.ask', { hasText: 'Beaches for kids' }).click();
await page.waitForTimeout(100);
check(await page.evaluate(() => log.some((x) => x.method === 'ui/message' && /OceanSafe/.test(x.content[0].text) && /map/.test(x.content[0].text))), 'no message was sent to the chat');
f = await open(list, 'none');
check(await f.locator('.ask').count() === 0, 'buttons show where they cannot work');

if (shots) {
  fs.mkdirSync(shots, { recursive: true });
  for (const [n, name, args] of [['list', 'find_beaches', { island: 'maui' }], ['beach', 'get_beach_conditions', { beach: 'poipu' }], ['kids', 'find_beaches', { island: 'maui' }]]) {
    f = await open((await rpc('tools/call', { name, arguments: args })).structuredContent);
    if (n === 'kids') { await f.locator('.ask', { hasText: 'Beaches for kids' }).click(); await f.locator('#back:not([hidden])').waitFor(); }
    await page.waitForTimeout(1500);
    await f.locator('#card').screenshot({ path: path.join(shots, n + '.png') });
  }
}
await browser.close();
if (failures.length) { log(`FAIL: ${failures.length} of ${checks} checks\n` + [...new Set(failures)].slice(0, 40).join('\n')); process.exit(1); }
log(`PASS: ${checks} checks, ${presses} button presses.`);
