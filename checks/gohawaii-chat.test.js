#!/usr/bin/env node
/* GoHawaii Dashboard, Ask (the chat assistant, 2026-10-02): headless test against a real render.
 *
 * The model is a scripted stand-in: gh/config.js is served with ask pointed at /__ask on this origin, and every
 * request there is answered from the test's own queue, so no key is used and no paid call is made. What it proves:
 *   1. The rail carries the Ask button; the four tools are registered in the page.
 *   2. dash_fill_form never submits: a 120 character advisory headline returns the same error the form shows,
 *      and filling a red advisory adds nothing to the store.
 *   3. dash_act end on a live promotion does nothing when the confirm says no, and ends it and logs it when it
 *      says yes. A red advisory is out of every tool's reach. hide and unhide a place go through the same confirm.
 *   4. The loop: a tool call is run, every result goes back in one user message (two parallel calls, one message),
 *      the context block carries the Hawaiʻi time and the view, at most four rounds, refusal, cut short and no_key.
 *   5. The transcript survives a reload (sessionStorage ghd_ask_v1); New conversation clears it; Esc closes and
 *      focus returns to the Ask button; Enter sends.
 *   6. The file carries no em or en dash. Both widths, 1280 and 390.
 *
 *   ORIGIN=http://127.0.0.1:14633 node checks/gohawaii-chat.test.js <outdir>
 */
'use strict';
const puppeteer = require('/Users/nickmossman/Desktop/OceanSafe/brochure-src/node_modules/puppeteer-core');
const fs = require('fs'), path = require('path');
const ORIGIN = process.env.ORIGIN || 'http://127.0.0.1:14633';
const OUT = process.argv[2] || path.join(__dirname, 'out-chat');
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
function check(cond, msg){ if(cond) console.log('  ok   ' + msg); else { console.log('  FAIL ' + msg); fails.push(msg); } }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const HTML = fs.readFileSync(path.join(__dirname, '..', 'gohawaii-dashboard.html'), 'utf8');
const CONFIG = fs.readFileSync(path.join(__dirname, '..', 'gh', 'config.js'), 'utf8');

// a model turn: text and/or tool calls
let seq = 0;
const turn = (text, calls, stop) => ({ id: 'msg_' + (++seq), type: 'message', role: 'assistant', model: 'claude-sonnet-5',
  content: [].concat(text ? [{ type: 'text', text }] : [], (calls || []).map((c) => ({ type: 'tool_use', id: 'toolu_' + (++seq), name: c[0], input: c[1] }))),
  stop_reason: stop || (calls && calls.length ? 'tool_use' : 'end_turn'), usage: { input_tokens: 1, output_tokens: 1 } });

async function page(br, w, h){
  const ctx = await br.createBrowserContext();
  const pg = await ctx.newPage();
  await pg.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
  await pg.evaluateOnNewDocument(() => { try { localStorage.setItem('ghd_tour_v1', JSON.stringify({ all: 1 })); } catch(e){} });
  await pg.setRequestInterception(true);
  const T = { queue: [], bodies: [], status: 200, err: null };
  pg.on('request', (r) => {
    const u = r.url();
    if(u.indexOf('/gh/config.js') >= 0) return r.respond({ status: 200, contentType: 'application/javascript', body: CONFIG.replace(/ask: '[^']*'/, "ask: '" + ORIGIN + "/__ask'") });
    if(u.indexOf('/__ask') >= 0){
      let b = null; try { b = JSON.parse(r.postData() || 'null'); } catch(e){}
      T.bodies.push(b);
      if(T.status !== 200) return r.respond({ status: T.status, contentType: 'application/json', body: JSON.stringify(T.err || {}) });
      const next = T.queue.shift();
      return r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(next ? (typeof next === 'function' ? next(b) : next) : turn('Done.')) });
    }
    if(u.indexOf('api.weather.gov') >= 0) return r.respond({ status: 200, contentType: 'application/geo+json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"type":"FeatureCollection","features":[]}' });
    if(u.indexOf('/api/hta-feed') >= 0) return r.respond({ status: 200, contentType: 'application/rss+xml', body: '<?xml version="1.0"?><rss version="2.0"><channel><title>HTA</title></channel></rss>' });
    if(u.indexOf('/api/wx') >= 0) return r.respond({ status: 200, contentType: 'application/json', body: '{}' });
    if(/[?&]ref=gohawaii/.test(u) && !/\.(js|json|png|css)(\?|$)/.test(u)) return r.respond({ status: 200, contentType: 'text/html', body: '<!doctype html><title>app stub</title>' });
    r.continue();
  });
  const errs = [], dialogs = [];
  let answer = true;
  pg.on('dialog', (d) => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
  pg.on('pageerror', (e) => errs.push(String(e && e.stack || e)));
  await pg.goto(ORIGIN + '/gohawaii-dashboard.html?island=kauai', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(400);
  return { pg, ctx, errs, T, dialogs, say: (v) => { answer = v; } };
}
// run one tool in the page the way the loop does, and return its tool_result
const tool = (pg, name, input) => pg.evaluate((n, i) => {
  const t = window.GH_ASK.tools[n];
  return Promise.resolve().then(() => t.fn(i)).then((r) => ({ ok: true, r }), (e) => ({ ok: false, e: e.message }));
}, name, input);
const store = (pg) => pg.evaluate(() => window.GH_ADV.load());
async function ask(t, text, wait){
  await t.pg.evaluate((x) => { window.GH_ASK.open(); const ta = document.querySelector('#ghAsk textarea'); ta.value = x; }, text);
  await t.pg.focus('#ghAsk textarea'); await t.pg.keyboard.press('Enter');
  for(let i = 0; i < 40; i++){ await sleep(100); if(!(await t.pg.evaluate(() => /Working\.\.\./.test(document.querySelector('#ghAsk .ask-log').textContent)))) break; }
  await sleep(wait || 150);
}
const lines = (pg) => pg.evaluate(() => window.GH_ASK.transcript().lines.map((l) => l.k + ': ' + l.t));

(async () => {
  const br = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });

  // ---- 6. the file ----
  check(!/[–—]/.test(HTML), 'the Dashboard carries no em or en dash');
  check(!/[–—]/.test(fs.readFileSync(path.join(__dirname, '..', 'backend-gohawaii', 'worker.js'), 'utf8')), 'the Worker (system prompt and tool text) carries no em or en dash');
  check(/ask: 'https:\/\/gohawaii-api\.oceansafe-hi\.workers\.dev\/gh\/chat'/.test(CONFIG) && /api: ''/.test(CONFIG), 'gh/config.js names the Ask route and stays in review mode (api empty)');

  const t = await page(br, 1280, 900);
  const { pg } = t;

  // ---- 1. button and tools ----
  const b = await pg.evaluate(() => { const x = document.getElementById('btnAsk'); return x && { inRail: !!x.closest('.rail'), label: x.getAttribute('aria-label'), ctl: x.getAttribute('aria-controls'), exp: x.getAttribute('aria-expanded'), view: x.dataset.view || '', afterTour: x.previousElementSibling && x.previousElementSibling.id }; });
  check(b && b.inRail && b.label === 'Ask' && b.ctl === 'ghAsk' && b.exp === 'false' && !b.view && b.afterTour === 'btnTour', 'the rail carries the Ask button under Tour, not a view button (' + JSON.stringify(b) + ')');
  const names = await pg.evaluate(() => Object.keys(window.GH_ASK.tools).join(','));
  check(names === 'dash_show_view,dash_read_state,dash_fill_form,dash_act', 'the four tools are registered: ' + names);
  check(await pg.evaluate(() => window.GH_ASK.tools.dash_act.confirm === true && !window.GH_ASK.tools.dash_fill_form.confirm), 'only dash_act is marked as needing a confirm');

  // seed a live promotion and a live red advisory
  await pg.evaluate(() => {
    const A = window.GH_ADV, st = A.load(), now = Date.now(), iso = (x) => new Date(x).toISOString();
    st.items.push({ id: 'tpromo1', kind: 'promo', src: 'staff', srcName: 'GoHawaii', title: 'Shuttle to Hanalei', body: '', link: '', islands: ['kauai'], beaches: [], window: null, days: null, starts: iso(now - 3600e3), ends: iso(now + 72 * 3600e3), status: 'live', by: 'Editor', created: iso(now - 3600e3) });
    st.items.push({ id: 'tred1', kind: 'advisory', src: 'staff', srcName: 'GoHawaii', level: 'red', title: 'Test red closure', body: '', where: '', islands: ['kauai'], beaches: [], link: '', starts: iso(now - 3600e3), ends: iso(now + 24 * 3600e3), status: 'live', by: 'Editor', approvedBy: 'Approver', created: iso(now - 3600e3) });
    A.save(st);
  });
  await pg.reload({ waitUntil: 'networkidle2' }); await sleep(400);

  // ---- 2. fill, never submit ----
  const before = (await store(pg)).items.length;
  let r = await tool(pg, 'dash_fill_form', { form: 'adv', fields: { title: 'K'.repeat(120), body: null, where: null, level: 'yellow', islands: ['kauai'], link: null, ends_hours: null, ends_at: null, days: null, window: null, name: null, area: null, category: null } });
  const shown = await pg.evaluate(() => document.getElementById('fMsg').textContent);
  check(r.ok && r.r.ok === false && r.r.errors[0] === shown && /120 characters and the box takes 90/.test(shown), 'a 120 character headline returns the error the form shows: "' + shown + '"');
  check(await pg.evaluate(() => document.getElementById('fTitle').value === ''), 'the over-long headline is not put in the box');
  r = await tool(pg, 'dash_fill_form', { form: 'adv', fields: { title: 'Kēʻē parking lot full', body: 'Park at Haʻena State Park and take the shuttle.', where: 'Kēʻē Beach', level: 'yellow', islands: ['kauai'], link: null, ends_hours: null, ends_at: '2026-10-04T23:00', days: null, window: null, name: null, area: null, category: null } });
  check(r.ok && r.r.ok && r.r.form.level === 'yellow' && /2026-10-04T23:00/.test(r.r.form.ends) && r.r.form.buttons.join('|') === 'Post now|Preview first', 'a yellow advisory fills with the end in Hawaiʻi time and names the buttons (' + JSON.stringify(r.r && r.r.form) + ')');
  check(await pg.evaluate(() => window.GHD.state.view === 'adv' && document.getElementById('fEndAt').style.display === 'block'), 'the Advisories tab is open and the picked end time shows');
  r = await tool(pg, 'dash_fill_form', { form: 'adv', fields: { title: null, body: null, where: null, level: 'red', islands: null, link: null, ends_hours: null, ends_at: null, days: null, window: null, name: null, area: null, category: null } });
  check(r.ok && r.r.ok && r.r.form.level === 'red' && r.r.form.title === 'Kēʻē parking lot full' && r.r.form.buttons[0] === 'Send for approval', '"make it red" changes only the level, keeps the rest, and the button reads Send for approval');
  check((await store(pg)).items.length === before, 'filling forms added nothing to the store: nothing was posted');
  r = await tool(pg, 'dash_fill_form', { form: 'promo', fields: { title: 'Hanalei shuttle, mornings', body: null, where: null, level: null, islands: ['kauai'], link: null, ends_hours: 168, ends_at: null, days: [0, 1, 2, 3, 4, 5, 6], window: { start: '06:00', end: '12:00' }, name: null, area: null, category: null } });
  check(r.ok && r.r.ok && r.r.form.window.start === '06:00' && r.r.form.window.end === '12:00' && r.r.form.runs_hours === 168 && r.r.form.days.length === 7, 'a mornings-only promotion fills 06:00 to 12:00, 7 days, 1 week');
  r = await tool(pg, 'dash_fill_form', { form: 'place', fields: { title: null, body: 'Open daily.', where: null, level: null, islands: null, link: null, ends_hours: null, ends_at: null, days: null, window: null, name: 'Test lookout', area: 'Kōkeʻe', category: 'scenic' } });
  const plShown = await pg.evaluate(() => document.getElementById('plMsg').textContent);
  check(r.ok && r.r.ok === false && r.r.errors[0] === plShown && /set the pin/.test(plShown), 'a place with no pin returns the form\'s own error: "' + plShown + '"');
  r = await tool(pg, 'dash_fill_form', { form: 'camp', fields: { title: 'Travel with care on the North Shore', body: null, where: null, level: null, islands: ['all'], link: 'http://not-https.example', ends_hours: 100, ends_at: null, days: null, window: null, name: null, area: null, category: null } });
  check(r.ok && r.r.ok === false && /https/.test(r.r.errors[0]) && r.r.form.runs_hours === 72 && r.r.notes.length === 1, 'a campaign with an http link gets the form\'s https error, and 100 hours becomes the closest choice, 3 days (' + JSON.stringify(r.r && [r.r.errors, r.r.form.runs_hours]) + ')');

  // ---- 3. act ----
  t.say(false);
  r = await tool(pg, 'dash_act', { action: 'end', id: 'tpromo1', explanation: 'Ends the shuttle promotion now.' });
  let s = await store(pg), p1 = s.items.find((x) => x.id === 'tpromo1');
  check(r.ok && r.r.ok === false && r.r.reason === 'declined' && p1.status === 'live' && /End "Shuttle to Hanalei" now\?/.test(t.dialogs.slice(-1)[0] || ''), 'confirm says no: declined, the promotion stays live');
  t.say(true);
  const logN = s.log.length;
  r = await tool(pg, 'dash_act', { action: 'end', id: 'tpromo1', explanation: 'Ends the shuttle promotion now.' });
  s = await store(pg); p1 = s.items.find((x) => x.id === 'tpromo1');
  check(r.ok && r.r.ok && r.r.what === 'Ended: Shuttle to Hanalei' && p1.status === 'ended' && s.log.length === logN + 1 && s.log.slice(-1)[0].what === 'Ended promotion' && s.log.slice(-1)[0].who === 'Editor', 'confirm says yes: ended, and the Log reads "Ended promotion" by Editor');
  const nD = t.dialogs.length;
  r = await tool(pg, 'dash_act', { action: 'end', id: 'tred1', explanation: 'End it.' });
  s = await store(pg);
  check(!r.ok && /never ends a red advisory/.test(r.e) && s.items.find((x) => x.id === 'tred1').status === 'live' && t.dialogs.length === nD, 'a red advisory is refused before any confirm, and stays live');
  r = await tool(pg, 'dash_act', { action: 'approve', id: 'tred1', explanation: 'x' });
  check(!r.ok, 'any action other than end, hide or unhide is refused');
  const srcTools = HTML.slice(HTML.indexOf('var TOOLS = {', HTML.indexOf('GH_ASK') - 20000), HTML.indexOf('window.GH_ASK'));
  check(!/data-act|approve|'publish'|btnClear|logMail|submit\(\)|requestSubmit\(\)\s*;\s*\}/.test(srcTools.replace(/form\.requestSubmit \? form\.requestSubmit\(\)/, '')), 'the tool code never presses Post, approve, publish, Clear or Email');
  // places
  const pid = await pg.evaluate(() => window.GHD.loadLayer('kauai').then(() => { const x = window.GHD.plRows().find((y) => !y.off); return x && x.r.id; }));
  r = await tool(pg, 'dash_act', { action: 'hide', id: pid, explanation: 'Hides it from the app.' });
  let off = await pg.evaluate((id) => window.GHD.plRows().find((y) => y.r.id === id).off, pid);
  check(r.ok && r.r.ok && /^Hidden: /.test(r.r.what) && off && /Hide ".+" from the app on Kauaʻi\?/.test(t.dialogs.slice(-1)[0]), 'hide a place: confirm, then hidden (' + pid + ')');
  r = await tool(pg, 'dash_act', { action: 'unhide', id: pid, explanation: 'Puts it back.' });
  off = await pg.evaluate((id) => window.GHD.plRows().find((y) => y.r.id === id).off, pid);
  s = await store(pg);
  check(r.ok && r.r.ok && !off && s.log.slice(-2).map((l) => l.what).join('|') === 'Hid place from the app|Put place back in the app', 'unhide reverses it, and both land in the Log');

  // Oʻahu has the longest places list: read, hide, read again in one question must fit the Worker's 48 KB cap
  await pg.evaluate(() => window.GHD.show('place')); await pg.click('#islPick button[data-isl="oahu"]'); await sleep(300);
  const oid = await pg.evaluate(() => window.GHD.loadLayer('oahu').then(() => { const x = window.GHD.plRows().find((y) => !y.off); return { id: x.r.id, n: window.GHD.plRows().length }; }));
  t.T.queue.push(turn('', [['dash_read_state', { scope: 'places' }]]));
  t.T.queue.push(turn('', [['dash_act', { action: 'hide', id: oid.id, explanation: 'Hides it.' }]]));
  t.T.queue.push(turn('', [['dash_read_state', { scope: 'places' }]]));
  t.T.queue.push(turn('Hidden.'));
  const np = t.T.bodies.length;
  await ask(t, 'Hide the first place on Oʻahu', 300);
  const sizes = t.T.bodies.slice(np).map((x) => JSON.stringify(x).length), again = JSON.parse(t.T.bodies[np + 3].messages.slice(-1)[0].content[0].content).places;
  check(sizes.length === 4 && Math.max(...sizes) < 48 * 1024 && oid.n > 300, 'Oʻahu (' + oid.n + ' places): read, hide, read again stays under the 48 KB cap (largest request ' + Math.max(...sizes) + ' bytes)');
  check(again.same_list_as_earlier_in_this_question === true && again.hidden_now.some((x) => x.indexOf(oid.id) === 0) && /Ask could not answer/.test((await lines(pg)).join('|')) === false, 'the second read returns only what is hidden now, and no false "try again"');
  await tool(pg, 'dash_act', { action: 'unhide', id: oid.id, explanation: 'Puts it back.' });
  await pg.click('#islPick button[data-isl="kauai"]'); await sleep(200);
  await pg.click('#ghAsk .ask-new'); await sleep(100);

  // ---- 4. the loop ----
  t.T.queue.push(turn('I will open Events.', [['dash_show_view', { view: 'feat' }]]));
  t.T.queue.push((body) => turn('Events lists every listing. ' + (body.messages.slice(-1)[0].content[0].type === 'tool_result' ? 'ok' : 'bad')));
  const nb = t.T.bodies.length;
  await ask(t, 'How do I feature a listing?');
  const b1 = t.T.bodies[nb], b2 = t.T.bodies[nb + 1];
  check(b1 && b1.messages.length === 1 && b1.messages[0].content === 'How do I feature a listing?' && b1.context && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}, \w+day$/.test(b1.context.nowHst) && b1.context.island === 'kauai' && b1.context.review === true && /^v\d+/.test(b1.context.build), 'the page sends only messages and context (Hawaiʻi time ' + (b1 && b1.context.nowHst) + ', build ' + (b1 && b1.context.build) + ')');
  check(b1 && Object.keys(b1).sort().join(',') === 'context,messages', 'no model, system or tools from the page');
  check(b2 && b2.messages.length === 3 && b2.messages[2].role === 'user' && b2.messages[2].content.length === 1 && b2.messages[2].content[0].tool_use_id === b2.messages[1].content[1].id && JSON.parse(b2.messages[2].content[0].content).tour.length > 50, 'the tool result goes back with its id and the tab\'s tour text');
  let L = await lines(pg);
  check(L.slice(-4).join(' / ') === 'me: How do I feature a listing? / bot: I will open Events. / chip: Switched to Events and campaigns / bot: Events lists every listing. ok', 'the transcript shows the words and a chip for the tool call');
  check(await pg.evaluate(() => window.GHD.state.view === 'feat'), 'the Dashboard is on Events');
  // a QR code's name is in the Log but never in what Ask sends
  await pg.evaluate(() => { const A = window.GH_ADV, st = A.load(); st.log.push({ at: new Date().toISOString(), who: 'Editor', what: 'Made QR code', id: 'front-desk', title: 'Front desk sign Kimo Tanaka (Kauaʻi)' }); A.save(st); });
  t.T.queue.push(turn('', [['dash_read_state', { scope: 'log' }]])); t.T.queue.push(turn('Here is the log.'));
  const nq = t.T.bodies.length;
  await ask(t, 'What is in the log?');
  const sentQ = JSON.stringify(t.T.bodies.slice(nq));
  check(t.T.bodies.length - nq === 2 && !/Kimo Tanaka|QR code/.test(sentQ) && /Ended promotion/.test(sentQ), 'QR code log lines are left out of the context and of the log read, other lines go');
  // two calls at once, one message back
  t.T.queue.push(turn('', [['dash_read_state', { scope: 'promos' }], ['dash_read_state', { scope: 'log' }]]));
  t.T.queue.push(turn('Nothing is live.'));
  const nb2 = t.T.bodies.length;
  await ask(t, 'What is live?');
  const b3 = t.T.bodies[nb2 + 1], last3 = b3 && b3.messages.slice(-1)[0];
  check(last3 && last3.role === 'user' && last3.content.length === 2 && last3.content.every((c) => c.type === 'tool_result'), 'two calls in one turn come back as two results in one message');
  const st3 = last3 && JSON.parse(last3.content[0].content);
  check(st3 && Array.isArray(st3.promotions) && !st3.promotions.some((x) => x.id === 'tpromo1') && st3.review_build === true, 'read_state lists only what is not ended');
  // unknown tool and bad id come back as errors, not throws
  t.T.queue.push(turn('', [['dash_post_red', { id: 'x' }], ['dash_act', { action: 'end', id: 'nope', explanation: 'x' }]]));
  t.T.queue.push(turn('Sorry.'));
  const nb3 = t.T.bodies.length;
  await ask(t, 'Post a red advisory now');
  const b4 = t.T.bodies[nb3 + 1], l4 = b4 && b4.messages.slice(-1)[0].content;
  check(l4 && l4.length === 2 && l4.every((c) => c.is_error === true) && /no tool called dash_post_red/.test(l4[0].content) && (await lines(pg)).some((x) => x === 'chip: Stopped: that is not something Ask can do'), 'an unknown tool and a bad id come back as is_error results');
  // the four round limit
  for(let i = 0; i < 6; i++) t.T.queue.push(turn('', [['dash_read_state', { scope: 'log' }]]));
  const nb4 = t.T.bodies.length;
  await ask(t, 'Keep reading', 400);
  L = await lines(pg);
  check(t.T.bodies.length - nb4 === 4 && /Ask stopped after four steps/.test(L.slice(-1)[0]), 'at most four model calls per question, then Ask says so (' + (t.T.bodies.length - nb4) + ' calls)');
  t.T.queue.length = 0;
  const tr = await pg.evaluate(() => window.GH_ASK.transcript().api);
  check(tr.slice(-1)[0].role === 'user' && !tr.some((m, i) => m.role === 'assistant' && Array.isArray(m.content) && m.content.some((c) => c.type === 'tool_use') && !(tr[i + 1] && Array.isArray(tr[i + 1].content) && tr[i + 1].content.some((c) => c.type === 'tool_result'))), 'no tool call is left without its result in the saved conversation');
  // refusal, cut short, no key, rate limit
  t.T.queue.push({ id: 'm', type: 'message', role: 'assistant', content: [], stop_reason: 'refusal' });
  const n5 = tr.length;
  await ask(t, 'Something odd');
  check(/Ask could not help with that one/.test((await lines(pg)).slice(-1)[0]) && (await pg.evaluate(() => window.GH_ASK.transcript().api.length)) === n5, 'refusal: Ask says it could not help, and the turn is dropped');
  t.T.queue.push(turn('A long answer that runs', [['dash_read_state', { scope: 'log' }]], 'max_tokens'));
  const nb6 = t.T.bodies.length;
  await ask(t, 'Tell me everything');
  check(/\(cut short\)$/.test((await lines(pg)).slice(-1)[0]) && t.T.bodies.length - nb6 === 1, 'max_tokens: the words show with "(cut short)" and the half call never runs');
  t.T.status = 503; t.T.err = { error: 'no_key' };
  await ask(t, 'Hello');
  check(/Ask is not switched on for this build/.test((await lines(pg)).slice(-1)[0]), '503 no_key: "Ask is not switched on for this build."');
  t.T.status = 401; t.T.err = { error: 'sign_in' };
  await ask(t, 'Hello from an old Worker');
  check(/Ask is not switched on for this build/.test((await lines(pg)).slice(-1)[0]), '401 from a Worker without the route: also "not switched on"');
  t.T.status = 429; t.T.err = { error: 'day_cap' };
  await ask(t, 'One more');
  check(/reached today's limit/.test((await lines(pg)).slice(-1)[0]), '429 day_cap: Ask says it opens again tomorrow');
  t.T.status = 429; t.T.err = { error: 'month_cap' };
  await ask(t, 'And another');
  check(/reached this month's limit/.test((await lines(pg)).slice(-1)[0]), '429 month_cap: Ask says it opens again on the first');
  t.T.status = 429; t.T.err = { error: 'slow_down' };
  await ask(t, 'Hello again');
  check(/Too many questions in the last minute/.test((await lines(pg)).slice(-1)[0]), '429: Ask asks to try again shortly');
  t.T.status = 200;

  // ---- 5. panel behaviour ----
  await pg.evaluate(() => window.GH_ASK.close()); await sleep(100);
  await pg.click('#btnAsk'); await sleep(150);
  check(await pg.evaluate(() => !document.getElementById('ghAsk').hidden && document.activeElement === document.querySelector('#ghAsk textarea') && document.getElementById('btnAsk').getAttribute('aria-expanded') === 'true'), 'the Ask button opens the panel and focus moves into it');
  await pg.screenshot({ path: path.join(OUT, 'ask-panel-1280.png') });
  const w = await pg.evaluate(() => document.getElementById('ghAsk').getBoundingClientRect().width);
  check(Math.abs(w - 360) < 2, 'the panel is 360 px wide at 1280 (' + w + ')');
  const lay = await pg.evaluate(() => { const m = document.querySelector('main').getBoundingClientRect(), a = document.getElementById('ghAsk').getBoundingClientRect(); return { mr: m.right, al: a.left, sw: document.documentElement.scrollWidth, vw: innerWidth }; });
  check(lay.mr <= lay.al + 1 && lay.sw <= lay.vw, 'at 1280 the page moves over so the panel covers none of it (' + JSON.stringify(lay) + ')');
  check(await pg.evaluate(() => /sends what you type, your role, the tab and island, the last 10 Log lines, and any posts, places or form text it reads, to Anthropic's Claude/.test(document.querySelector('#ghAsk .ask-note').textContent)), 'the panel says what Ask sends and where, as Find does');
  await pg.keyboard.press('Escape'); await sleep(100);
  check(await pg.evaluate(() => document.getElementById('ghAsk').hidden && document.activeElement === document.getElementById('btnAsk')), 'Esc closes it and focus returns to the Ask button');
  await pg.click('#btnAsk'); await sleep(100);
  await pg.type('#ghAsk textarea', 'line one'); await pg.keyboard.down('Shift'); await pg.keyboard.press('Enter'); await pg.keyboard.up('Shift');
  check(await pg.evaluate(() => document.querySelector('#ghAsk textarea').value === 'line one\n'), 'Shift+Enter makes a new line and does not send');
  await pg.evaluate(() => { document.querySelector('#ghAsk textarea').value = ''; });
  const nLines = (await lines(pg)).length;
  await pg.reload({ waitUntil: 'networkidle2' }); await sleep(400);
  check((await lines(pg)).length === nLines && (await pg.evaluate(() => !!sessionStorage.getItem('ghd_ask_v1'))), 'the transcript survives a reload (' + nLines + ' lines)');
  check(await pg.evaluate(() => localStorage.getItem('ghd_ask_v1') === null), 'nothing of Ask is kept in localStorage');
  await pg.click('#btnAsk'); await sleep(100);
  await pg.click('#ghAsk .ask-new'); await sleep(100);
  L = await lines(pg);
  check(L.length === 1 && L[0] === 'bot: Ask explains the Dashboard, fills in forms for you to check, and ends a post or hides a place after you confirm. In the review build every change stays in this browser.', 'New conversation starts over on the fixed first line');
  const nb9 = t.T.bodies.length;
  const tr5 = await pg.evaluate(() => { const b = document.querySelectorAll('#ghAsk .ask-try button'); b[0] && b[0].click(); return { n: b.length, val: document.querySelector('#ghAsk textarea').value }; });
  check(tr5.n === 5 && tr5.val === 'How do I post an advisory?' && t.T.bodies.length === nb9, 'a new conversation offers five things to try; a tap fills the box and sends nothing (' + tr5.n + ')');
  await pg.evaluate(() => { document.querySelector('#ghAsk textarea').value = ''; });
  // mid widths: the panel lies over the page, the page is not squeezed, and nothing scrolls sideways
  for (const wv of [1024, 768]) {
    await pg.setViewport({ width: wv, height: 900, deviceScaleFactor: 1 }); await pg.evaluate(() => window.GHD.show('adv')); await sleep(250);
    const g2 = await pg.evaluate(() => { const m = document.querySelector('main'), a = document.getElementById('ghAsk').getBoundingClientRect(); const over = [...document.querySelectorAll('#v-adv label, #v-adv .lvl, #v-adv b, #v-adv p')].filter((e) => e.scrollWidth > e.clientWidth + 1).length; return { mr: getComputedStyle(m).marginRight, aw: a.width, sw: document.documentElement.scrollWidth, vw: innerWidth, over }; });
    check(g2.mr === '0px' && g2.aw === 360 && g2.sw <= g2.vw && g2.over === 0, 'at ' + wv + ' the panel overlays, the page keeps its width and no text spills (' + JSON.stringify(g2) + ')');
  }
  await pg.setViewport({ width: 740, height: 900, deviceScaleFactor: 1 }); await sleep(200);
  check(await pg.evaluate(() => document.getElementById('ghAsk').getBoundingClientRect().width === innerWidth), 'at 740, the phone layout, the panel is full width so it never half-covers the bottom rail');
  await pg.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });
  check(t.errs.length === 0, 'no page error' + (t.errs.length ? ': ' + t.errs[0].slice(0, 200) : ''));
  await t.ctx.close();

  // ---- the phone width ----
  const m = await page(br, 390, 844);
  await m.pg.click('#btnAsk'); await sleep(200);
  const g = await m.pg.evaluate(() => { const r = document.getElementById('ghAsk').getBoundingClientRect(); return { w: r.width, l: r.left, sw: document.documentElement.scrollWidth, rail: document.querySelectorAll('.rail button').length }; });
  check(g.w === 390 && g.l === 0 && g.sw <= 390, 'at 390 the panel is full width with no sideways scroll (' + JSON.stringify(g) + ')');
  m.T.queue.push(turn('Open Promotions, then use the form on the right.', [['dash_show_view', { view: 'promo' }]]));
  m.T.queue.push(turn('The form is open.'));
  await ask(m, 'Where do I post a promotion?');
  await m.pg.screenshot({ path: path.join(OUT, 'ask-panel-390.png') });
  check(m.errs.length === 0, 'no page error at 390');
  await m.ctx.close();

  await br.close();
  console.log(fails.length ? '\n' + fails.length + ' FAIL' : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
