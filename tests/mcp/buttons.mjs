#!/usr/bin/env node
// Browser test for the "Ask next" buttons on the OceanSafe card.
// Loads the card in a frame with a stand in for the chat app, presses every button on every kind of card
// for all four islands, and checks that each press brings back a card with a map, then that Back returns.
// Live feeds are mocked. Needs Playwright with Chromium. Run from the repo root:
//   node tests/mcp/buttons.mjs [--shots <folder>] [--alerts]
// With --alerts it opens the cards of the days with an alert or a State water advisory and presses no other button, which takes ten seconds and not a minute.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '', quick = process.argv.includes('--alerts');
const FEEDS = {
  'marine-api.open-meteo.com': { current: { time: '2026-12-16T08:00', wave_height: 1.4, wave_direction: 320, wave_period: 11.5, swell_wave_height: 1.1, swell_wave_direction: 315, swell_wave_period: 13.2 } },
  'api.open-meteo.com': { current: { time: '2026-12-16T08:00', wind_speed_10m: 12.3, wind_gusts_10m: 19.8, wind_direction_10m: 60, precipitation: 0, uv_index: 2.4 }, daily: { precipitation_sum: [6.2, 0.3] } },
  'api.weather.gov': { features: [] },
  'api.tidesandcurrents.noaa.gov': { predictions: [{ t: '2026-12-16 03:12', v: '1.734', type: 'H' }, { t: '2026-12-16 10:05', v: '0.212', type: 'L' }] },
};
// Our own list of the State's open water advisories (/api/water?k=adv), none unless a check below sets one.
const DRY = { kauai: [], maui: [], oahu: [], hawaii: [] };
let state = DRY;
// The surf at each beach (/api/wx?k=surf&island=): half a foot, up to 1.6 today, under an open sea of 4.6.
const { default: SPOTS } = await import(path.join(ROOT, 'netlify/functions/data/beach_surf.mjs'));
const surfFeed = (island) => ({ time: new Date(Date.now() - 36e6).toISOString().slice(0, 16), b: Object.fromEntries(Object.keys(SPOTS[island]).map((id) => [id, [0.5, 1.6, 4.6, 11.5]])) });
globalThis.fetch = async (url) => {
  const u = new URL(url), feed = u.searchParams.get('k') === 'surf' ? surfFeed(u.searchParams.get('island')) : u.pathname === '/api/water' ? state && { at: new Date(Date.now()).toISOString(), adv: state } : u.searchParams.has('point') ? { features: [] } : FEEDS[u.host]; // the lookup by point finds nothing of its own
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
if (!quick) for (const [island, beach] of Object.entries(BEACH)) {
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

// The surf on the card is the one at the beach, never the open sea, and the swell is said to be offshore.
{
  f = await open((await rpc('tools/call', { name: 'get_beach_conditions', arguments: { beach: 'waikiki' } })).structuredContent);
  const cells = (await f.locator('#grid .cell').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  check(cells[0] === 'Surf 0.5ft up to 1.6 ft today' && /^Swell offshore 3\.6ft from the /.test(cells[1]) && !cells.some((c) => /4\.6|Waves/.test(c)), `the card reads ${JSON.stringify(cells)}`);
  check(/^3\.6 ft swell offshore, from the /.test((await f.locator('#swell').textContent()).trim()), `the arrow on the map reads "${await f.locator('#swell').textContent()}"`);
}

// A closed park says so on its row and on its own card, and is never marked as a lifeguarded beach.
{
  const d = (await rpc('tools/call', { name: 'find_beaches', arguments: { island: 'kauai' } })).structuredContent, one = { ...d.beaches[0], closed: true, closure_notice: 'The park is closed until further notice (test).', lifeguard: undefined, lifeguard_hours: undefined };
  f = await open({ ...d, beaches: [d.beaches[1], one] });
  check(await f.locator('.lrow .chip', { hasText: 'Park closed' }).count() === 1 && await f.locator('.lrow .nb.no').count() >= 1, 'a closed park does not say so on its row');
  f = await open({ beach: one, readings: {}, alerts: [], unavailable: [] });
  check(await f.locator('.row', { hasText: 'closed until further notice (test)' }).count() === 1 && await f.locator('.row', { hasText: 'Lifeguard' }).count() === 0, 'a closed park does not say so on its card');
}

// THE ALERTS ON THE CARD, on the made up days of the app's own tests: at the top the tsunami and storm alerts with their islands, on each
// row the alert of that place, and under an alert to keep away from the shore no button to a beach and no lifeguard hours.
{
  const days = [...JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/cases.json'), 'utf8')), ...JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/nws/big.json'), 'utf8'))];
  const clock = Date.now, call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).structuredContent;
  const goTo = async (name) => {
    const d = days.find((x) => x.name.startsWith(name)), off = Date.parse(d.now) - clock();
    Date.now = () => clock() + off; FEEDS['api.weather.gov'] = { features: d.features };
    await call('get_beach_conditions', { beach: 'hanalei' }); // reads the alerts again
  };
  const strips = (f) => f.locator('#alerts .alert').allInnerTexts(), rowsOf = (d) => (d.beaches || d.trails || d.channels || d.activities || d.markets).slice(0, 12);
  const onRows = async (d, where) => {
    const f = await open(d), want = rowsOf(d).filter((x) => x.alert).map((x) => 'National Weather Service: ' + x.alert);
    check(JSON.stringify(await f.locator('.row .warn', { hasText: 'National Weather Service: ' }).allTextContents()) === JSON.stringify(want), `${where}: the alerts on the rows are not those of the answer`);
    return { f, want };
  };

  await goTo('follows');
  let n = 0;
  for (const [name, args] of [['find_beaches', { island: 'kauai', side: 'North Shore' }], ['get_beach_conditions', { beaches: ['hanalei', 'poipu', 'kekaha'] }], ['find_trails', { island: 'oahu', difficulty: 'easy' }], ['get_rip_channels', { island: 'kauai' }], ['find_things_to_do', { island: 'oahu', side: 'North Shore' }], ['find_farmers_markets', { island: 'kauai' }]]) {
    const d = await call(name, args), { f, want } = await onRows(d, `surf alerts, ${name}`);
    n += want.length;
    check(!(await strips(f)).length && await f.locator('.ask').count() > 0, `surf alerts, ${name}: a surf alert is shown as one for the whole island, or takes the buttons away`);
  }
  check(n > 12, `surf alerts: only ${n} rows had one`);
  const one = await call('get_beach_conditions', { beach: 'hanalei' });
  f = await open(one);
  check((await strips(f))[0] === 'High Surf Advisory\nNational Weather Service, until 11:59 PM Hawaiʻi time, Dec 27' && /^High Surf Warning\nNational Weather Service, starts 12:01 AM Hawaiʻi time, Dec 28, until 11:59 PM Hawaiʻi time, Dec 28$/.test((await strips(f))[1]), `surf alerts on one beach: ${JSON.stringify(await strips(f))}`);
  check(await f.locator('.row', { hasText: 'Lifeguard' }).count() > 0, 'a surf alert took the lifeguard hours away');

  await goTo('Tsunami Warning for the State');
  for (const [name, args] of [['find_beaches', { island: 'kauai' }], ['find_beaches', {}], ['find_trails', { island: 'maui' }], ['get_beach', { beach: 'hanalei' }], ['get_beach_conditions', { beaches: ['hanalei', 'poipu'] }], ['get_tides', { island: 'oahu' }], ['get_box_jellyfish_days', { island: 'oahu' }], ['find_farmers_markets', { island: 'hawaii' }]]) {
    const d = await call(name, args), where = `tsunami, ${name} ${JSON.stringify(args)}`;
    f = await open(d);
    const top = await strips(f), on = args.island ? [{ kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' }[args.island]] : name === 'find_beaches' ? ['Kauaʻi', 'Maui', 'Oʻahu', 'Hawaiʻi Island'] : args.beaches ? ['Kauaʻi'] : [];
    check(top.length === 1 && top[0].startsWith(['Tsunami Warning', ...on].join(', ') + '\n') && /Leave the shore now\./.test(top[0]), `${where}: at the top stands ${JSON.stringify(top)}`);
    check(await f.locator('.ask').count() === 0, `${where}: a button leads to a beach`);
    check(await f.locator('.hrs').count() === 0 || name === 'find_farmers_markets', `${where}: gives lifeguard hours`);
    if (args.beach) check(await f.locator('.row', { hasText: 'Lifeguard' }).count() === 0, `${where}: gives lifeguard hours`);
    if (name === 'get_tides') check(await f.locator('.row').count() === 0 && /left out while a tsunami alert/.test(await f.locator('#note').textContent()), `${where}: tide times, or no word on why there are none`);
    check(!/Say this first/.test(await f.locator('#card').textContent()), `${where}: shows what is meant for the assistant`);
    check(!/Swim near/.test(await f.locator('#note').textContent()), `${where}: says where to swim`);
  }

  await goTo('Tsunami Watch for the State');
  f = await open(await call('find_beaches', { island: 'maui' }));
  check(await f.locator('.ask').count() === 0 && await f.locator('.hrs').count() === 0 && /^Tsunami Watch, Maui\n[^]*Be ready to leave the shore\./.test((await strips(f))[0]), 'a tsunami watch: a button leads to a beach, a row gives lifeguard hours, or the call is missing');

  await goTo('A hurricane from the southeast');
  f = await open(await call('find_beaches', {}));
  check(JSON.stringify((await strips(f)).map((x) => x.split('\n')[0])) === JSON.stringify(['Hurricane Warning, Hawaiʻi Island', 'Tropical Storm Warning, Maui', 'Hurricane Watch, Maui', 'Hurricane Watch, Oʻahu']), `hurricane: ${JSON.stringify(await strips(f))}`);
  const isles = (await labels(f)).filter((x) => /^(Kauaʻi|Maui|Oʻahu|Hawaiʻi Island)$/.test(x));
  check(isles.length > 0 && !isles.includes('Maui') && !isles.includes('Hawaiʻi Island'), `hurricane: a button leads to an island where people are told to stay away from the shore: ${isles}`);
  f = await open(await call('find_beaches', { island: 'oahu' }));
  check(await f.locator('.ask').count() > 0 && await f.locator('.hrs').count() > 0, 'a storm watch takes the buttons or the lifeguard hours away');
  await f.locator('.ask').first().click();
  await f.locator('#back:not([hidden])').waitFor({ timeout: 5000 });
  check(await page.evaluate(() => log.some((x) => x.method === 'ui/update-model-context' && /^Say this first\. A National Weather Service Hurricane Watch is in effect for Oʻahu\./.test(x.content[0].text))), 'the chat is not told of the alert behind a press');

  // The line under the title: the island asked for, all of them when there are more places than rows, or those of the rows.
  for (const [name, args, says] of [['find_beaches', {}, /^All islands, \d\d+ from OceanSafe$/], ['find_trails', {}, /^All islands, \d\d+ from/], ['find_things_to_do', {}, /^All islands, \d+ from/], ['find_beaches', { island: 'maui', side: 'South Maui' }, /^South Maui, Maui, \d+ from/],
    ['get_beach_conditions', { beaches: ['hanalei', 'waikiki'] }, /^Kauaʻi, Oʻahu, 2 from OceanSafe$/], ['find_trails', { island: 'hawaii' }, /^Hawaiʻi Island, \d+ from/], ['find_farmers_markets', { island: 'kauai', day: 'saturday' }, /^Kauaʻi, \d+ from/]]) {
    f = await open(await call(name, args));
    check(says.test(await f.locator('#where').textContent()), `${name} ${JSON.stringify(args)}: the line under the title says "${await f.locator('#where').textContent()}"`);
  }

  FEEDS['api.weather.gov'] = { title: 'hi' };
  await call('get_beach_conditions', { beach: 'hanalei' });
  Date.now = ((t) => () => t() + 2 * 6e4)(Date.now);
  f = await open(await call('find_trails', { island: 'maui' }));
  check(await f.locator('#missing').isVisible() && /alerts/.test(await f.locator('#missing').textContent()), 'a list does not say that the alerts could not be checked');
  Date.now = clock; FEEDS['api.weather.gov'] = { features: [] };

  // The State's water advisories: at the top of the card of one beach, or for a whole island, and on the row of each beach that one closes.
  // A name from the State's list is text and never markup, and the State comes after the Weather Service.
  const adv = (type, place, posted, ...beaches) => ({ type, place, posted, wide: !beaches.length, beaches });
  const when = async (list, now, features = []) => { state = list; FEEDS['api.weather.gov'] = { features }; for (const t of [now - 864e5, now]) { const off = t - clock(); Date.now = () => clock() + off; await call('get_beach_conditions', { beach: 'hanalei' }); } };
  const DAY = Date.parse('2026-12-27T18:10:00-10:00'), note = async (f) => /Swim near a lifeguard/.test(await f.locator('#note').textContent());
  await when({ ...DRY, kauai: [adv('brown', 'Hanamaʻulu Beach', '2026-10-09', 'hanamaulu'), adv('sewage', '<b>Here</b>', '2026-12-27', 'hanalei')], maui: [adv('bacteria', 'Wailea Beach', '2025-12-26', 'wailea'), adv('brown', '', '2026-12-27')] }, DAY, days.find((x) => x.name === 'follows').features);
  for (const [name, args, top, stays] of [
    ['get_beach_conditions', { beach: 'hanamaulu' }, ['State brown water advisory\nHawaiʻi Department of Health, posted October 9, 2026 for Hanamaʻulu Beach\nStay out of the water here today. The State says brown or murky water may carry more pollution than normal.'], true],
    ['get_beach', { beach: 'wailea' }, ['State bacteria advisory\nHawaiʻi Department of Health, posted December 26, 2025 for Wailea Beach\nStay out of the water here today. A State test found bacteria over the State limit.', 'State brown water advisory\nHawaiʻi Department of Health, posted December 27, 2026\nThis covers the whole island. Stay out of water that looks brown or murky, and away from stream mouths.'], true],
    ['get_beach', { beach: 'kaanapali' }, ['State brown water advisory\nHawaiʻi Department of Health, posted December 27, 2026\nThis covers the whole island. Stay out of water that looks brown or murky, and away from stream mouths.'], false],
    ['get_tides', { beach: 'hanamaulu' }, ['State brown water advisory\n'], false],
    ['find_beaches', { island: 'maui', side: 'South Maui' }, ['State brown water advisory, Maui\nHawaiʻi Department of Health, posted December 27, 2026\n'], false],
    ['find_beaches', { island: 'kauai' }, [], false], ['get_beach', { beach: 'poipu' }, [], false], ['find_trails', { island: 'maui' }, [], false], ['find_farmers_markets', { island: 'maui' }, [], false],
  ]) {
    const d = await call(name, args), where = `State advisories, ${name} ${JSON.stringify(args)}`;
    f = await open(d);
    const got = (await strips(f)).filter((x) => !/^High Surf/.test(x));
    check(got.length === top.length && top.every((t, i) => got[i].startsWith(t)), `${where}: at the top stands ${JSON.stringify(got)}`);
    if (/^get_beach/.test(name)) check(await note(f) === !stays, `${where}: ${stays ? 'the note says where to swim at a beach to stay out of' : 'the note lost its advice'}`);
    if (d.beaches) {
      const want = d.beaches.slice(0, 12).filter((x) => x.water_advisory).map((x) => x.water_advisory);
      check(JSON.stringify(await f.locator('.row .warn', { hasText: /^State / }).allTextContents()) === JSON.stringify(want), `${where}: the State's advisories on the rows are not those of the answer`);
      check(await f.locator('.ask').count() > 0, `${where}: the buttons are gone`);
    }
    check(!/Say this first/.test(await f.locator('#card').textContent()), `${where}: shows what is meant for the assistant`);
  }
  f = await open(await call('get_beach_conditions', { beaches: ['hanamaulu', 'poipu', 'wailea', 'hanalei'] }));
  check(JSON.stringify(await f.locator('.row .warn', { hasText: /^State / }).allTextContents()) === JSON.stringify(['State brown water advisory, posted October 9 for Hanamaʻulu Beach and still open on December 27, 2026', 'State bacteria advisory, posted December 26, 2025 for Wailea Beach and still open on December 27, 2026', 'State sewage spill advisory, posted on December 27, 2026 for <b>Here</b>']), `State advisories, beaches read today: ${JSON.stringify(await f.locator('.row .warn').allTextContents())}`);
  f = await open(await call('get_beach_conditions', { beach: 'hanalei' }));
  const both = (await strips(f)).map((x) => x.split('\n').slice(0, 2).join(': '));
  check(both.length > 1 && /^High Surf/.test(both[0]) && both.at(-1) === 'State sewage spill advisory: Hawaiʻi Department of Health, posted December 27, 2026 for <b>Here</b>' && !(await f.locator('#alerts b').count()), `State advisories beside high surf, or a name read as markup: ${JSON.stringify(both)}`);
  // Not read: said once, in words of its own, and with the Weather Service's when neither came.
  await when(null, DAY + 9 * 36e5);
  f = await open(await call('find_beaches', { island: 'maui' }));
  check(await f.locator('#missing').textContent() === 'State water advisories could not be checked just now. Check with the lifeguard on duty.', `the State's list down: "${await f.locator('#missing').textContent()}"`);
  FEEDS['api.weather.gov'] = { title: 'hi' }; Date.now = ((t) => () => t() + 2 * 6e4)(Date.now);
  f = await open(await call('find_beaches', { island: 'maui' }));
  check(await f.locator('#missing').textContent() === 'No live reading for alerts just now. There may be alerts not shown here: see weather.gov/hfo. State water advisories could not be checked just now. Check with the lifeguard on duty.', `both lists down: "${await f.locator('#missing').textContent()}"`);
  Date.now = clock; FEEDS['api.weather.gov'] = { features: [] }; state = DRY;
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
