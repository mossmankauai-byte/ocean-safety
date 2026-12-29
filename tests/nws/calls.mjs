/* One call per beach. The line at the top of a beach card is the app's one answer about getting in the water, and nothing
 * else the app says about that beach may be bolder. Opens index.html on the four islands at made up wave heights, with
 * every outside request blocked and the clock pinned.
 *
 *   node tests/nws/calls.mjs        About a minute.
 *
 * 1. The call is the same whatever filter is on.
 * 2. Under a call of caution or stop no quick answer says that conditions look good, and no mark for swimming, snorkeling,
 *    surfing or tidepools is green. A card that says stay out gives no hour for the water.
 * 3. A saved beach, or a row of "Best beaches now", reads "Calmer today" only when the beach's own card is green.
 * 4. One wave height has one word on a card. Until Dec 27 2026 a card could say "Calm water" and "Rough" of the same 1.6 feet.
 *    So has one wind and one current, no current is green, and only a wind from the northeast or the east is called trade winds.
 * 5. Whatever filter was left on, the Family tab and today's day plan never say more of a beach than its card. A side of the island is
 *    green only with half of its beaches green and 3 feet or less beside the color, over 6 feet it is red, bigger surf never improves
 *    it, and the plan calls its water calm only when it is green.
 *    A plan for a later day names no beach where the forecast is over the height at which a card says stay out, and a plan names no
 *    ledge, surf break or beach for walking on any day.
 * 6. In Japanese and Hindi no English is left in the call, the alert notes, the marks, the best window and the quick answers.
 *    A sentence is translated only when it stands in an element of its own.
 * 7. A tower that has no lifeguard on some days is no promise. Its card says so and marks it with no tick, and where the surf is not known
 *    the card, its rip gauge included, sends nobody to a tower that can be empty. Until Dec 28 2026 four beaches on Hawaiʻi Island whose towers the County staffs on
 *    weekends and holidays only read as guarded daily.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const cases = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, 'tests/nws/cases.json'), 'utf8')).map((c) => [c.name, c]));
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); return c; };
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

async function open(isl, c, lang) {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'Pacific/Honolulu' }), page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', (e) => page.errs.push(e.message)); await page.clock.setFixedTime(new Date(c.now));
  await page.route('**/*', (r) => r.request().url().startsWith(host) ? r.continue() : r.abort());
  await page.route(/\/api\/wx\?k=alerts/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: new Date(c.now).toISOString(), features: c.features }) }));
  await page.addInitScript((i) => { try { localStorage.setItem('os_island', i); } catch (e) {} }, isl);
  await page.goto(`${host}/?island=${isl}${lang ? '&lang=' + lang : ''}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof getCond === 'function' && typeof B !== 'undefined' && B.length > 0 && typeof scored === 'object' && Object.keys(scored).length > 0, null, { timeout: 30000, polling: 100 });
  if (lang) await page.waitForFunction(() => window._i18nText && _i18nText('Stay out of the water today'), null, { timeout: 15000, polling: 50 });
  return page;
}
const weather = (page, surf, more = {}) => page.evaluate(async ([surf, more]) => {
  fetchLiveFeed = async () => { LIVE = { wind: 6, wd: 70, cloud: 30, uv: 7, rain: 0, rain72: 0, surf, surf_unknown: false, swell_dir: 320, period: 12, tide: 1.2, tt: 'rising', tide_live: true, temp: 78, live: true, wx_live: true, ...more }; window._liveFetchedAt = new Date(); };
  while (NWS.busy) await NWS.busy; await fetchLive(); await rescore();
}, [surf, more]);
async function pool(jobs, n = 4) { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); }

// 1 to 4. The marks under the picture that are about the water, by their English names.
const seen = { green: 0, amber: 0, red: 0, grey: 0, calmer: 0, years: 0 }, also = {};
const cards = () => {
  const out = [], n = { green: 0, amber: 0, red: 0, grey: 0, calmer: 0, years: 0 }, sc = document.querySelector('#sc'), first = {}, keep = ints;
  const all = ['snorkel', 'swim', 'walk', 'photography', 'tidepools', 'sunset'], call = () => { const v = sc.querySelector('.bc-verdict'); return v ? `${v.className.split(' ')[1]}: ${v.innerText.replace(/\s+/g, ' ')}` : ''; };
  return (async () => {
    for (const [name, set] of [['no', all], ['Snorkel', ['snorkel']], ['Swim', ['swim']], ['Photography', ['photography']]]) {
      ints = set; await rescore();
      for (const b of B) {
        openSheet(b.id); const c = call();
        if (name !== 'no') { if (c !== first[b.id]) out.push(`${b.id}: with the ${name} filter the call is "${c}", with no filter "${first[b.id]}"`); continue; }
        first[b.id] = c;
        // The months of small waves are no invitation: at a hazard beach the answer says that first.
        const year = _QA_ANS[_QA_ANS.length - 1].replace(/<[^>]+>/g, ''), own = /half a mile out/.test(year); n.years += own;
        if (own && (!!b.warning_only || b.id === 'queens_bath') !== /^OceanSafe flags this as a hazard beach/.test(year)) out.push(`${b.id}: "Best time of year?" says "${year.slice(0, 90)}"`);
        if (!c) continue;
        const k = c.split(':')[0], ans = _QA_ANS.join(' ').replace(/<[^>]+>/g, ''), best = (sc.querySelector('.best-time') || { textContent: '' }).textContent; n[k]++;
        if (k !== 'green') {
          const m = /[^.]*look good[^.]*/.exec(ans); if (m) out.push(`${b.id}: ${k} card, but an answer says "${m[0].trim()}"`);
          for (const e of sc.querySelectorAll('.ib-hero.green')) if (/swim|snorkel|surf|tide/i.test(e.textContent)) out.push(`${b.id}: ${k} card with a green mark for ${e.textContent.trim()}`);
        }
        if (k === 'red' && /now, until|before about/.test(best)) out.push(`${b.id}: the card says stay out and "${best}"`);
        // The weather bar, the condition chips and the big surf line, not the beach's own tip, which may speak of a calm season.
        const said = [...sc.querySelectorAll('.wx-bar,.vis-section,.outlook-conds,.outlook-cond-chip')].map((e) => e.textContent).join(' ') + (/Big surf today/.test(sc.textContent) ? ' Big surf' : ''), words = [...new Set(said.match(/(?:Flat|Small|Moderate|Big) surf|Calm water|Rough/g) || [])];
        if (words.length !== 1) out.push(`${b.id}: ${scored[b.id]._c.es.toFixed(1)} ft reads ${words.join(' and ') || 'nothing'}`);
        const s = savedVerdict({ kind: 'beach', id: b.id, item: b }); if (s && s.status === 'green' && k !== 'green' || s && s.status === 'yellow' && k === 'red') out.push(`${b.id}: ${k} card, saved as ${s.status}`);
      }
    }
    ints = keep; await rescore(); closeSheet();
    for (const g of OUTLOOK_REGIONS) {
      window._outlookRegion = g.key; openOutlookSheet('surf');
      for (const e of sc.querySelectorAll('[onclick*="openSheet("]')) if (/Calmer today/i.test(e.innerText)) { n.calmer++; const id = /openSheet\('([^']+)/.exec(e.getAttribute('onclick'))[1]; if (!first[id].startsWith('green')) out.push(`${id}: "Calmer today" in Best beaches now, its card is ${first[id]}`); }
    }
    closeSheet(); return { out, n };
  })();
};
// 5. The Family pins, the sides of the island and the day plan beside the cards. Then the currents.
const sides = async (last) => {
  const out = [], n = { family: 0, plan: 0, calm: 0, good: 0, later: 0, currents: 0 }, sc = document.querySelector('#sc'), keep = ints, card = {}, side = {}, rank = { good: 0, ok: 1, poor: 2 };
  const colour = (id) => { openSheet(id); const v = sc.querySelector('.bc-verdict'); closeSheet(); return v ? v.className.split(' ')[1] : ''; }, plain = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  ints = ['snorkel', 'swim']; await rescore(); for (const b of B) card[b.id] = colour(b.id);
  for (const left of [['snorkel', 'swim'], ['surf'], ['sunset'], ['walk']]) {
    ints = left; await rescore(); const f = `with the ${left[0]} filter left on`;
    window._activeTab = 'acts'; window._activeSub = 'beaches'; renderActs();
    for (const b of B) { const m = actMkrs['beach_' + b.id]; if (!m) continue; n.family++; if (m.options.icon.options.html.includes(OS_PIN_COL.good) && card[b.id] !== 'green') out.push(`${b.id}: ${card[b.id]} card, a green pin on the Family tab ${f}`); }
    window._activeTab = 'beaches';
    for (const { r } of OUTLOOK_REGIONS.filter((x) => x.r)) {
      const own = B.filter((b) => b.r === r && !b.warning_only && !b.park_closed && b.intents.some((i) => i === 'swim' || i === 'snorkel')), g = own.filter((b) => card[b.id] === 'green').length, s = regionStatus(r); side[r] = s; if (s === 'good') n.good++;
      if (s === 'good' && !(g && g * 2 >= own.length)) out.push(`${r}: green with ${g} of ${own.length} beaches green ${f}`);
      const ft = getShoreConditions(r, 0).es; if (s === 'good' && ft > 3 || s !== 'poor' && ft > 6) out.push(`${r}: reads ${s} beside ${ft.toFixed(1)} ft ${f}`);
      if (last && rank[s] < rank[last[r]]) out.push(`${r}: reads ${s} with more surf, ${last[r]} with less ${f}`);
    }
    _planDay = 0;
    for (const a of _planAreas()) for (const v of PLAN_VIBES) {
      _planArea = a.key; _planVibe = v.key; _planSlots = buildPlanDay(); const title = (/<b>(.*?)<\/b>/.exec(_planWhy()) || [])[1];
      if (/calm/i.test(title)) { n.calm++; if (side[a.key] !== 'good') out.push(`${a.key}: the plan says "${title}" ${f}, the shore bar ${side[a.key]}`); }
      for (const s of _planSlots.filter((x) => x.kind === 'beach')) { n.plan++; const say = `${plain(_planBeachVerdict(s))} ${_planSlotSub(s)}`; if (card[s.ref.id] === 'red' || !s.ref.intents.some((i) => i === 'swim' || i === 'snorkel') || /Good (today|for)/.test(say) && card[s.ref.id] !== 'green') out.push(`${s.ref.id}: ${card[s.ref.id]} card, the plan says "${say}" ${f}`); }
    }
  }
  // Later days, with surf that grows from day to day and one beach under a State advisory that has no end date.
  const K = [1, 1.5, 2.2, 2.8, 3.4, 5, 8], P = (i) => new Date(Date.UTC(2026, 11, 26 + i)), adv = B.find((b) => !b.warning_only && !b.park_closed && b.intents.includes('swim') && b.lg === 'full_time').id;
  FORECAST = K.map((es, i) => ({ date: P(i).toISOString().slice(0, 10), label: i ? 'Day ' + i : 'Today', dayName: 'Sat', shortDate: '12/' + (26 + i), tempMax: 80, tempMin: 70, es, surf_unknown: false, swell_dir: 0, period: 14, shores: null, wind: 10, cloud: 30, precip: 0, precip_chance: 5, uv: 6, weatherCode: 1, brown: false }));
  scored[adv]._c.water = { adv: [{ type: 'bacteria', title: 'x' }] };
  for (const a of _planAreas()) for (const v of PLAN_VIBES) for (_planDay = 1; _planDay < 7; _planDay++) {
    _planArea = a.key; _planVibe = v.key; _planSlots = buildPlanDay(); const F = FORECAST[_planDay], title = (/<b>(.*?)<\/b>/.exec(_planWhy()) || [])[1]; if (/calm/i.test(title)) out.push(`${a.key} day ${_planDay}: "${title}" of a day that has only a forecast`);
    for (const s of _planSlots.filter((x) => x.kind === 'beach')) { n.later++; const b = s.ref, ft = effShore({ surf: F.es, swell_dir: 0, period: 14, shores: null }, b), top = b.intents.includes('swim') ? C.ceil.swim : C.ceil.snorkel; if (ft > top || b.id === adv || b.warning_only || b.park_closed || !b.intents.some((i) => i === 'swim' || i === 'snorkel')) out.push(`${b.id}: the plan for day ${_planDay} goes there with ${ft.toFixed(1)} ft in the forecast${b.id === adv ? ' and a State advisory' : ''}`); }
  }
  _planDay = 0; FORECAST = null; ints = keep; await rescore();
  // One word for a current on the map, on the beach card and on its own sheet, and none of them green.
  window._activeSub = 'hazards'; renderChannels();
  for (const ch of CHANNELS) {
    n.currents++; const map = chMkrs[ch.id].options.icon.options.html, own = channelCard(ch.id) || ''; openChannelSheet(ch.id); const sheet = sc.innerHTML; closeSheet();
    const w = [...new Set([map, own, sheet].map((h) => (/\b(Strong|Elevated|Moderate|Lower|Mild|Low|High)\b(?= current)/.exec(plain(h)) || [])[1]).filter(Boolean))]; if (w.length !== 1) out.push(`${ch.id}: a current that reads ${w.join(' and ') || 'nothing'}`);
    if (/#16a34a|#15803d|#dcfce7|#86efac/i.test(map + own + sheet)) out.push(`${ch.id}: green at a current`);
  }
  window._activeSub = 'all'; renderChannels(); return { out, n, side };
};
// One word for a wind on the card and in the header.
const winds = async () => {
  const id = B.find((b) => !b.warning_only && !b.park_closed).id; openSheet(id); document.querySelectorAll('#sc details').forEach((d) => { d.open = true; });
  const card = [...document.querySelectorAll('#sc .wx-bar,#sc .vis-section,#sc .outlook-conds')].map((e) => e.textContent).join(' '), head = document.querySelector('#hdrWind').textContent, r = { trades: /Trade winds/.test(card), words: [...new Set((card + ' ' + head).match(/\b(Light|Breezy|Brisk|Windy|Strong)\b(?! (?:current|sun))/g) || [])] };
  closeSheet(); return r;
};
// 7. What a card says of its lifeguard tower.
const towers = (known) => {
  const out = [], n = { full_time: 0, seasonal_active: 0, none: 0, gauge: 0 }, sc = document.querySelector('#sc'), plain = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  for (const b of B) {
    if (b.park_closed) continue;
    openSheet(b.id); const answers = [...sc.querySelectorAll('.qa-chip')].map((e, i) => [e.textContent.trim(), plain(_QA_ANS[i])]), said = (answers.find((x) => x[0] === 'Lifeguard?') || [])[1] || '';
    const chip = [...sc.querySelectorAll('.pc-chip')].find((e) => /^i?(Lifeguarded|Not always guarded|No lifeguard)$/.test(e.textContent.trim())), badge = sc.querySelector('.lg-badge'), some = b.lg === 'seasonal_active', at = `${b.id} (${b.lg})`;
    n[b.lg]++;
    if (!(some ? /^There is a lifeguard tower here, but it is not always staffed\./ : b.lg === 'none' ? /^No lifeguard on duty here\./ : /^Yes\. There is a lifeguard tower here\./).test(said)) out.push(`${at}: "Lifeguard?" is answered with "${said.slice(0, 90)}"`);
    if (chip && (/tick|polyline|path/i.test(chip.innerHTML) && !chip.querySelector('.pc-i')) !== (b.lg === 'full_time')) out.push(`${at}: the mark in front of "${chip.textContent.trim()}" is ${chip.querySelector('.pc-i') ? 'no tick' : 'a tick'}`);
    if (badge && !badge.textContent.trim().startsWith(some ? 'Not always guarded' : b.lg === 'none' ? 'No lifeguard' : 'Lifeguarded')) out.push(`${at}: the badge reads "${badge.textContent.trim().slice(0, 60)}"`);
    if (!b.warning_only && !(chip && badge)) out.push(`${at}: the card has no ${chip ? 'badge' : 'chip'} for its lifeguard`);
    if (b.lg !== 'full_time') {
      const gauge = [...sc.querySelectorAll('div>span>b')].filter((e) => /^Rip risk:/.test(e.textContent)).map((e) => e.parentElement.textContent); n.gauge += gauge.length;
      const kids = (answers.find((x) => x[0] === 'Good for kids?') || [])[1] || '', all = [...sc.querySelectorAll('.bc-verdict,.best-time,.vis-section')].map((e) => e.textContent).concat(gauge, answers.filter((x) => x[0] !== 'Box jellyfish?').map((x) => x[1])).join(' ');
      if (/a lifeguard tower\b/.test(kids.replace(/^There is .*?\./, ''))) out.push(`${at}: good for kids because of a tower that is ${some ? 'not always staffed' : 'not there'}`);
      const m = /[^.]*\bask (?:a|the) lifeguard\b[^.]*/i.exec(all); if (m) out.push(`${at}: ${known ? '' : 'the surf is not known and '}the card says "${m[0].trim().slice(0, 120)}"`);
    }
  }
  closeSheet(); return { out, n };
};
const SURF = [0.8, 1.5, 2.5, 4, 6, 9, 14];
const ISLANDS = ['kauai', 'maui', 'oahu', 'hawaii'], guard = { full_time: 0, seasonal_active: 0, none: 0, gauge: 0 };
await pool(ISLANDS.map((isl) => async () => {
  const page = await open(isl, cases.all_clear); let last = null;
  for (const surf of SURF) {
    await weather(page, surf); const r = await page.evaluate(cards); for (const k in r.n) { seen[k] += r.n[k]; checks += r.n[k]; } r.out.forEach((x) => fails.push(`${isl} ${surf} ft ${x}`));
    const s = await page.evaluate(sides, last); last = s.side; for (const k in s.n) { also[k] = (also[k] || 0) + s.n[k]; checks += s.n[k]; } s.out.forEach((x) => fails.push(`${isl} ${surf} ft ${x}`));
  }
  for (const known of [true, false]) {
    await weather(page, known ? 1 : 99, { surf_unknown: !known }); const g = await page.evaluate(towers, known); for (const k in g.n) { guard[k] += g.n[k]; checks += g.n[k]; }
    g.out.forEach((x) => fails.push(`${isl} surf ${known ? '1 ft' : 'unknown'} ${x}`));
  }
  if (isl === 'oahu') for (const wind of [6, 12, 18, 24, 32]) for (const wd of [0, 45, 90, 135, 180, 315]) {
    await weather(page, 1, { wind, wd }); const w = await page.evaluate(winds), trade = wind >= 10 && wind < 22 && (wd === 45 || wd === 90);
    ok(w.words.length === 1 && w.trades === trade, `a wind of ${wind} mph from ${wd} degrees reads ${w.words.join(' and ')}${w.trades ? ' and trade winds' : ''}`);
  }
  ok(!page.errs.length, `${isl}: page error ${page.errs[0]}`); await page.context().close();
}));
ok(seen.green > 20 && seen.amber > 20 && seen.red > 20 && seen.calmer > 5 && seen.years > 1000, `not every kind of card was seen, so the checks above prove little: ${JSON.stringify(seen)}`);
ok(also.family > 100 && also.plan > 200 && also.calm > 10 && also.good > 10 && also.later > 200 && also.currents > 100, `too little of the plan, the sides and the currents was seen: ${JSON.stringify(also)}`);
ok(guard.full_time > 60 && guard.seasonal_active > 15 && guard.none > 150 && guard.gauge > 80, `too few towers or rip gauges were seen: ${JSON.stringify(guard)}`);
console.log(`towers           ${guard.full_time} cards with a lifeguard every day, ${guard.seasonal_active} not always, ${guard.none} without, ${guard.gauge} rip gauges, each with the surf known and not known`);
console.log(`sides and plan   ${also.family} Family pins, ${also.good} green sides, ${also.plan} beaches in plans for today (${also.calm} call the water calm), ${also.later} in plans for later days, ${also.currents} currents`);
console.log(`cards            ${seen.green} green, ${seen.amber} amber, ${seen.red} red, ${seen.grey} grey at ${SURF.join(', ')} ft, ${seen.calmer} rows that say calmer, ${seen.years} answers on the months of small waves`);

// 6. Every text node on its own, because that is what the translation layer works on.
const KEEP = /OceanSafe|weather\.gov\/hfo|High Surf (?:Advisory|Warning)|\b(?:AM|PM|ft|mph|mi|UV|Google|NWS|II|III)\b/g, read = { ja: 0, hi: 0 };
const texts = async () => {
  const tick = () => new Promise((r) => { const m = new MessageChannel(); m.port1.onmessage = r; requestAnimationFrame(() => requestAnimationFrame(() => m.port2.postMessage(0))); });
  const nodes = (sel) => [...document.querySelectorAll('#sc ' + sel)].flatMap((e) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, null), o = []; let n; while ((n = w.nextNode())) o.push(n.nodeValue.replace(/\s+/g, ' ').trim()); return o; });
  const out = [], names = new Set(B.flatMap((b) => [b.name, b.n]));
  for (const b of B) {
    openSheet(b.id); await tick(); const t = ['.bc-verdict', '.nws-note', '.ib-hero', '.best-time', '.qa-chip'].flatMap(nodes);
    for (const q of document.querySelectorAll('#sc .qa-chip')) { q.click(); await tick(); t.push(...nodes('.qa-ans')); }
    for (const x of new Set(t)) if (x && !names.has(x)) out.push([b.id, x]);
  }
  closeSheet(); return out;
};
await pool([['kauai', 'follows', 0.8], ['maui', 'all_clear', 2.5], ['oahu', 'not_started', 4], ['hawaii', 'all_clear', 0.8]].flatMap(([isl, name, surf]) => ['ja', 'hi'].map((lang) => async () => {
  const page = await open(isl, cases[name], lang); await weather(page, surf);
  for (const [id, t] of await page.evaluate(texts)) { read[lang]++; const en = /[A-Za-z]{3,}/.exec(t.replace(KEEP, '')); ok(!en, `${lang} ${isl} ${name} ${id}: English left, "${t.slice(0, 160)}"`); }
  ok(!page.errs.length, `${lang} ${isl}: page error ${page.errs[0]}`); await page.context().close();
})));
ok(read.ja > 500 && read.hi > 500, `too few texts read: ${JSON.stringify(read)}`);
console.log(`in translation   ${read.ja} Japanese and ${read.hi} Hindi texts read on the cards of four islands`);
await br.close(); srv.close();
if (fails.length) { console.log([...new Set(fails)].slice(0, 60).join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks`);
