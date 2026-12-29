/* Beach scoring check. Runs the app's own getCond() and score() from index.html in a real
 * browser, with every outside request blocked and the clock pinned, so the result depends on
 * nothing but this commit's code and data.
 *
 * Part 1, safety rules that must always hold, on every beach of every island:
 *   a. no reading (surf unknown): no beach gets a go, no kid tag
 *   b. a hazard (warning only) beach always shows its warning and never a kid tag
 *   c. no score is NaN or outside 0 to 1
 *   d. more surf never makes a beach read better: a hidden beach stays hidden, scores never rise
 *   e. heavy rain never makes a beach read better
 *   f. a per shore marine reading (LIVE.shores) can only make a beach read worse
 *   g. a park its agency has closed (park_closed) is hidden, has no kid tag and is in no day plan
 *   h. a place whose hours open with "Closed for now" is in no day plan
 *   i. a place that its own hours call closed on a weekday is in no plan for that day, and the
 *      app's reader of those hours (_openAt) gets a set of real examples right
 *   j. the holidays that a card names are read by their date (_holidayShut), public holidays are the
 *      federal and the State ones of 2027, and on Thanksgiving, Christmas Day and New Year's Day no
 *      card draws an "Open now" bar and no market counts as open
 * Part 3, paid offers: on every beach sheet, each affiliate link or tour widget sits after the
 *   conditions block (never on the safety card) and the sheet carries a disclosure line.
 * Part 2, golden file: the verdict for every beach under five fixed conditions is compared to
 * .github/checks/scoring-golden.json. A change fails the check until the golden file is
 * rewritten on purpose:  node .github/checks/scoring-check.js "$PWD" --update
 */
const path = require('path');
const fs = require('fs');
const http = require('http');
const os = require('os');
let pw;
try { pw = require(path.join(__dirname, '..', 'tools', 'node', 'node_modules', 'playwright')); }
catch (e) { pw = require('playwright'); }

const root = path.resolve(process.argv[2] || '.');
const update = process.argv.includes('--update');
const goldenPath = path.join(root, '.github', 'checks', 'scoring-golden.json');
const ISLANDS = ['kauai', 'maui', 'oahu', 'hawaii'];
const INTS = ['swim', 'snorkel', 'walk', 'sunset', 'photography', 'tidepools', 'surf'];
const BASE = { wind: 8, wd: 70, cloud: 30, uv: 7, rain: 0, rain72: 0, surf: 1.5, surf_unknown: false,
  swell_dir: 320, period: 12, sw_h: null, sw_t: null, sw_d: null, ww_h: null, ww_t: null, ww_d: null,
  tide: 1.2, tt: 'rising', tide_live: true };
const GOLDEN = {
  calm_summer:  { t: '2026-07-15T10:00:00-10:00', live: { surf: 1.0, wind: 6, swell_dir: 180 } },
  south_swell:  { t: '2026-07-15T10:00:00-10:00', live: { surf: 4.5, wind: 12, swell_dir: 190, period: 15 } },
  north_winter: { t: '2026-01-15T10:00:00-10:00', live: { surf: 8, wind: 14, swell_dir: 330, period: 16 } },
  trades_windy: { t: '2026-04-15T14:00:00-10:00', live: { surf: 3, wind: 24, wd: 60, swell_dir: 60, period: 8 } },
  heavy_rain:   { t: '2026-02-10T09:00:00-10:00', live: { surf: 2, wind: 10, rain: 400, rain72: 120 } }
};

function serve() {
  return new Promise(res => {
    const s = http.createServer((req, rsp) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const f = path.join(root, p);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
      const ext = path.extname(f);
      rsp.writeHead(200, { 'Content-Type': ext === '.js' ? 'text/javascript' : ext === '.json' ? 'application/json' : 'text/html; charset=utf-8' });
      fs.createReadStream(f).pipe(rsp);
    }).listen(0, () => res(s));
  });
}

(async () => {
  const srv = await serve();
  const host = `http://127.0.0.1:${srv.address().port}`;
  const br = await pw.chromium.launch();
  const fails = [];
  const verdicts = {};
  let closingDays = 0, markets = 0;
  // One load: one island under one fixed condition, in its own browser context. It shares nothing
  // with the other loads, so several run side by side. It returns its own failures and verdicts.
  const load = async (island, name, g) => {
      const fails = [];
      const ctx = await br.newContext({ serviceWorkers: 'block' });
      const page = await ctx.newPage();
      await page.clock.setFixedTime(new Date(g.t));
      await page.route('**/*', r => r.request().url().startsWith(host) ? r.continue() : r.abort());
      await page.addInitScript(i => { try { localStorage.setItem('os_island', i); } catch (e) {} }, island);
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(`${host}/index.html?island=${island}`, { waitUntil: 'domcontentloaded' });
      // Kauaʻi's beaches are in the page itself, so B.length is above 0 before another island's file has landed.
      // Wait until the page has made this island's own list the one it scores (repointIslandGlobals).
      await page.waitForFunction(isl => typeof score === 'function' && typeof getCond === 'function' && typeof B !== 'undefined' && B.length > 0
        && typeof ACTIVE !== 'undefined' && ACTIVE.slug === isl && (isl === 'kauai' || (!!ACTIVE.data && B === ACTIVE.data.beaches)), island, { timeout: 30000 });
      await page.waitForTimeout(1500);
      if (errs.length) fails.push(`${island}: page error ${errs[0]}`);
      const out = await page.evaluate(async ({ base, live, ints, checkRules }) => {
        const run = async (over) => {
          LIVE = Object.assign({}, base, over); window._liveFetchedAt = new Date();
          const r = {};
          for (const b of B) { const c = await getCond(b); r[b.id] = { s: score(b, c, ints), w: !!b.warning_only }; }
          return r;
        };
        const res = { island: (typeof ACTIVE !== 'undefined' && ACTIVE.slug) || null, fails: [], golden: {}, closingDays: 0, markets: 0 };
        const now = await run(live);
        for (const [id, x] of Object.entries(now)) {
          const s = x.s, best = Object.values(s.sc || {});
          res.golden[id] = [s.status, s.kid ? 'kid' : '', s.reason || '', (s.top || []).join('+')].join('|');
          if (best.some(v => !Number.isFinite(v) || v < 0 || v > 1)) res.fails.push(`${id}: score out of range ${JSON.stringify(s.sc)}`);
          if (x.w && (s.status !== 'warning' || s.kid)) res.fails.push(`${id}: hazard beach lost its warning`);
        }
        if (checkRules) {
          const none = await run(Object.assign({}, live, { surf_unknown: true, surf: null }));
          for (const [id, x] of Object.entries(none)) {
            if (!['hidden', 'warning'].includes(x.s.status) || x.s.kid) res.fails.push(`${id}: verdict "${x.s.status}" with no surf reading`);
          }
          // Marine per shore (LIVE.shores): a smaller shore reading must change nothing, a bigger
          // one may only make beaches read worse. Same rules as more surf below.
          const regions = [...new Set(B.map(b => b.r))];
          const shoreSet = (f) => Object.fromEntries(regions.map(r => [r, { surf: (live.surf || base.surf) * f, swell_dir: live.swell_dir || base.swell_dir, period: 12 }]));
          const small = await run(Object.assign({}, live, { shores: shoreSet(0.3) }));
          for (const id of Object.keys(now)) if (JSON.stringify(small[id].s) !== JSON.stringify(now[id].s)) res.fails.push(`${id}: a smaller shore reading changed the verdict`);
          const shut = [...B, ...(typeof ACTS !== 'undefined' ? ACTS : [])].filter(x => x.park_closed).map(x => x.id);
          for (const id of shut) if (now[id] && (now[id].s.status !== 'hidden' || now[id].s.kid)) res.fails.push(`${id}: a closed park reads ${now[id].s.status}`);
          const outlook = _planDayOutlook; _planDayOutlook = () => 'ok';      // the water at its best, so the plan reaches for a beach
          const planned = () => regions.flatMap(area => PLAN_VIBES.flatMap(vibe => [0, 1, 4].flatMap(day => {
            _planArea = area; _planVibe = vibe.key; _planDay = day;
            return buildPlanDay().filter(s => s.ref).map(s => ({ ref: s.ref, id: s.ref.id, at: `the ${vibe.key} plan for ${area}, day ${day}` }));
          })));
          const places = [...ACTS, ...FOODS, ...DRINKS], forNow = places.filter(_shutNow).map(x => x.id), first = planned();
          for (const s of first) {
            if (shut.includes(s.id)) res.fails.push(`${s.id}: a closed park is in ${s.at}`);
            if (forNow.includes(s.id)) res.fails.push(`${s.id}: closed for now, and in ${s.at}`);
          }
          const took = places.filter(x => first.some(s => s.ref === x)), kept = took.map(x => x.hours);      // now shut every place a plan took
          took.forEach(x => { x.hours = 'Closed for now. A test'; });
          for (const s of planned()) if (took.includes(s.ref)) res.fails.push(`${s.id}: its hours say closed for now, and it is in ${s.at}`);
          took.forEach((x, i) => { x.hours = kept[i]; });
          if (!took.length) res.fails.push('no plan holds a place to eat or a thing to do, so the closed for now rule was not tested');
          const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], today = new Date(Date.now() - 36e6).getUTCDay();
          const closedOn = (hours) => {      // "closed Mon to Wed, Sat" is 1, 2, 3 and 6. Read here a second way, on purpose.
            const m = /\bclosed ((?:(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*(?:,? (?:and |to )?| ?[-\u2013] ?)?)+)/i.exec(hours || ''), days = new Set();
            const text = m ? m[1].toLowerCase() : '', names = '(sun|mon|tue|wed|thu|fri|sat)[a-z]*';
            for (const r of text.matchAll(new RegExp(names, 'g'))) days.add(WD.indexOf(r[1]));
            for (const r of text.matchAll(new RegExp(`${names}(?: to | ?[-\\u2013] ?)${names}`, 'g'))) for (let d = WD.indexOf(r[1]); d !== WD.indexOf(r[2]); d = (d + 1) % 7) days.add(d);
            return days;
          };
          for (const area of regions) for (let day = 0; day < 7; day++) {
            _planArea = area; _planVibe = 'chill'; _planDay = day;
            for (const s of buildPlanDay()) {
              const off = closedOn(s.ref && s.ref.hours); res.closingDays += off.size;
              if (off.has((today + day) % 7)) res.fails.push(`${s.ref.id}: "${s.ref.hours}", and it is in the plan for ${area} on a ${WD[(today + day) % 7]}`);
            }
          }
          for (const [hours, open, shutAt] of [      // [weekday, hour]: open from that hour for an hour, or not
            ['7am to 1:30pm Tue to Sun, closed Mon', [[2, 9], [0, 12.5]], [[1, 9], [2, 13], [2, 18]]],
            ['Tue-Sat 11am-2pm, 5pm-9pm', [[2, 12.5], [6, 18]], [[0, 12.5], [3, 15]]],
            ['Mon-Fri 6am-2pm; Sat-Sun 7am-1pm', [[1, 12.5], [6, 9]], [[1, 15], [0, 12.5]]],
            ['Daily 4pm to midnight', [[0, 18], [3, 23]], [[0, 9], [3, 12.5]]],
            ['Sat 9am-1pm', [[6, 10]], [[0, 10], [5, 10]]],
            ['Open 24 hours', [[1, 9], [4, 18]], []],
            ['Hours change with the season', [[1, 9], [4, 18]], []]
          ]) {
            for (const [d, t] of open) if (!_openAt(hours, d, t)) res.fails.push(`"${hours}" reads as shut on ${WD[d]} at ${t}`);
            for (const [d, t] of shutAt) if (_openAt(hours, d, t)) res.fails.push(`"${hours}" reads as open on ${WD[d]} at ${t}`);
          }
          _planDayOutlook = outlook;
          // Rule j. [hours, dates it is shut, dates it is not]. In 2027 July 4 is a Sunday and Christmas Day a Saturday, so the day off is July 5
          // and December 24.
          const utc = (d) => new Date(d + 'T12:00:00Z'), year = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i, 12)).toISOString().slice(0, 10));
          const holidays = ['2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-11', '2027-06-18', '2027-06-19', '2027-07-04', '2027-07-05', '2027-08-20', '2027-09-06', '2027-10-11', '2027-11-11', '2027-11-25', '2027-12-24', '2027-12-25', '2027-12-31'];
          const read = year.filter((d) => _publicHoliday(utc(d))); if (read.join() !== holidays.join()) res.fails.push(`the public holidays of 2027 read as ${read.join(', ')}`);
          const three = "9am to 4pm daily. Closed Thanksgiving, Christmas and New Year's Day", workdays = year.filter((d) => !holidays.includes(d));
          for (const [hours, shutOn, openOn] of [
            [three, ['2026-11-26', '2026-12-25', '2027-01-01', '2027-11-25'], ['2026-11-19', '2026-11-27', '2026-12-24', '2026-12-31', '2027-07-04', '2027-12-24']],
            ["9am to 5pm daily, last entry 4pm. Closed Thanksgiving, December 24, Christmas Day and New Year\u2019s Day", ['2026-12-24', '2026-12-25', '2027-01-01'], ['2026-12-23', '2026-12-31']],
            ['9am to 4pm Tue to Fri. Closed on major holidays', holidays, workdays],
            ['Wed to Sat 10am to 4pm. Closed most major federal holidays', holidays, workdays],
            ["8am to 5pm daily, closed New Year's Eve", ['2026-12-31'], ['2027-01-01', '2026-12-24']],
            ['8am to 5pm daily. Closed Christmas Eve', ['2026-12-24'], ['2026-12-25']],
            ['8am to 5pm daily except July 4', ['2027-07-04'], ['2027-07-05', '2027-01-01']],
            ['10am to 5pm Mon to Sat, closed Sun, open holidays', [], holidays],
            ['Closed Sun but open on holidays', [], holidays],
            ['Noon to 9pm Thu to Tue. Closed Wed. Open some Wednesdays around the holidays', [], holidays],
            ['Closed until January 1, 2027', [], ['2027-01-01']],
            ['9am to 4pm Mon to Fri, holidays included', [], holidays], ['', [], holidays]
          ]) {
            for (const d of shutOn) if (!_holidayShut(hours, utc(d))) res.fails.push(`"${hours}" reads as open on ${d}`);
            for (const d of openOn) if (_holidayShut(hours, utc(d))) res.fails.push(`"${hours}" reads as shut on ${d}`);
          }
          const clock = Date.now, hourNow = pcHnow, on = (d, h, f) => { Date.now = () => Date.parse(`${d}T10:00:00-10:00`); pcHnow = () => h; try { return f(); } finally { Date.now = clock; pcHnow = hourNow; } };
          const bar = (d, h, hours, who = 'Open') => on(d, h, () => (/<b>(.*?)<\/b>/.exec(pcHoursBar(pcDailyRange(hours), who)) || [, ''])[1]), xmas = '9:30am to 5:30pm daily. Closed Christmas Day';
          for (const [d, h, hours, says, who] of [
            ['2026-12-28', 10, xmas, 'Open now'], ['2026-12-28', 20, xmas, 'Closed for today'], ['2026-12-28', 10, three, 'Open now'],      // the sentence about a holiday does not take the bar away
            ['2026-12-25', 10, xmas, ''], ['2026-12-24', 10, xmas, ''], ['2026-12-31', 10, xmas, 'Open now'], ['2026-12-31', 10, three, ''],     // shut today, or tomorrow
            ['2026-12-25', 10, '7am to 7pm daily', ''], ['2027-01-01', 10, '7am to 7pm daily', ''], ['2027-11-25', 10, '7am to 7pm daily', ''],   // a card that names no holiday
            ['2026-12-31', 10, '7am to 7pm daily', 'Open now'], ['2026-12-31', 20, '7am to 7pm daily', ''], ['2027-01-02', 20, '7am to 7pm daily', 'Closed for today'],
            ['2026-12-25', 10, 'Open 24 hours', 'Open 24 hours'], ['2026-12-25', 10, '8am to 4:45pm daily', 'Lifeguard on duty now', 'Lifeguard'],
            ['2026-12-28', 10, '9am to 4pm Tue to Sat. Closed Christmas Day', '']                                                                  // weekdays: never a bar
          ]) if (bar(d, h, hours, who) !== says) res.fails.push(`"${hours}" on ${d} at ${h}: the bar says "${bar(d, h, hours, who)}", not "${says}"`);
          for (const m of FMARKETS) for (const [d, week] of [['2026-11-26', '2026-12-03'], ['2026-12-25', '2027-01-08'], ['2027-01-01', '2027-01-08']]) {
            const wd = utc(d).getUTCDay(), s = mktSlots(m).find((x) => x.days.includes(wd)); if (!s) continue;
            const at = { day: wd, min: s.start_min + 1 }; res.markets++;
            if (on(d, 10, () => mktIsOpen(m, at))) res.fails.push(`${m.id} counts as open on ${d}, a holiday`);
            if (!on(week, 10, () => mktIsOpen(m, at))) res.fails.push(`${m.id} does not count as open on ${week}, a regular day of its own`);
          }
          const shoreBig = await run(Object.assign({}, live, { shores: shoreSet(3) }));
          const big = await run(Object.assign({}, live, { surf: (live.surf || base.surf) * 2 + 1 }));
          const wet = await run(Object.assign({}, live, { rain: 600, rain72: 200 }));
          for (const id of Object.keys(now)) {
            const a = now[id].s;
            for (const [lbl, z] of [['more surf', big[id].s], ['heavy rain', wet[id].s], ['bigger shore reading', shoreBig[id].s]]) {
              if (a.status === 'hidden' && z.status !== 'hidden' && z.status !== 'warning') res.fails.push(`${id}: ${lbl} turned hidden into ${z.status}`);
              if (z.kid && !a.kid) res.fails.push(`${id}: ${lbl} added a kid tag`);
              for (const k of Object.keys(z.sc || {})) {
                const before = (a.sc || {})[k];
                if (before === undefined || z.sc[k] > before + 1e-9) if (['swim', 'snorkel', 'tidepools'].includes(k)) res.fails.push(`${id}: ${lbl} raised ${k} ${before} to ${z.sc[k]}`);
              }
            }
          }
        }
        if (checkRules && typeof openSheet === 'function') {
          const AFF = '[rel*="sponsored"],[data-vi-partner-id],[data-gyg-partner-id],a[href*="getyourguide."],a[href*="viator."]';
          for (const b of B) {
            try { openSheet(b.id); } catch (e) { res.fails.push(`${b.id}: sheet did not open (${e.message})`); continue; }
            await new Promise(r => setTimeout(r, 60));
            const sh = document.getElementById('sheet');
            if (!sh) continue;
            const aff = [...sh.querySelectorAll(AFF)];
            if (!aff.length) continue;
            let anchor = sh.querySelector('.vis-section');
            if (!anchor && b.danger) anchor = [...sh.querySelectorAll('div,p,span')].reverse().find(el => el.textContent.includes(b.danger.slice(0, 40)));
            if (!anchor) { res.fails.push(`${b.id}: paid offer on a sheet with no conditions block`); continue; }
            for (const el of aff) {
              if (anchor.contains(el) || (anchor.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING)) res.fails.push(`${b.id}: paid offer above or inside the safety card`);
            }
            if (!/commission|affiliate|sponsored/i.test(sh.textContent)) res.fails.push(`${b.id}: paid offer with no disclosure line`);
          }
        }
        return res;
      }, { base: BASE, live: g.live, ints: INTS, checkRules: name !== 'heavy_rain' });
      if (out.island && out.island !== island) fails.push(`${island}: page loaded ${out.island} instead`);
      out.fails.forEach(f => fails.push(`${island} ${name}: ${f}`));
      await ctx.close();
      return { key: `${island}/${name}`, fails, golden: out.golden, closingDays: out.closingDays, markets: out.markets };
  };
  // Every wait inside a load is the same as before. Only the order in time changes: as many loads
  // at once as the machine has cores (4 on a GitHub runner), never more, so a load is not slowed by
  // its neighbours while its fixed waits run. Results are kept by position and joined in the old
  // order (island, then condition), so the failure list and the golden file come out byte for byte
  // as when the loads ran in a row.
  const jobs = [];
  for (const island of ISLANDS) for (const [name, g] of Object.entries(GOLDEN)) jobs.push([island, name, g]);
  const done = new Array(jobs.length);
  let next = 0;
  const worker = async () => { for (let i = next++; i < jobs.length; i = next++) done[i] = await load(...jobs[i]); };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.cpus().length, jobs.length)) }, worker));
  for (const r of done) { fails.push(...r.fails); verdicts[r.key] = r.golden; closingDays += r.closingDays; markets += r.markets; }
  await br.close(); srv.close();
  if (!closingDays) fails.push('no plan holds a place with a closing day, so rule i was not tested');
  if (!markets) fails.push('no market has a regular day on a holiday, so rule j was not tested');

  if (update) {
    fs.writeFileSync(goldenPath, JSON.stringify(verdicts, null, 1) + '\n');
    console.log('golden file written:', Object.keys(verdicts).length, 'scenarios');
  } else if (fs.existsSync(goldenPath)) {
    const want = JSON.parse(fs.readFileSync(goldenPath, 'utf8'));
    for (const [k, v] of Object.entries(want)) {
      const got = verdicts[k] || {};
      for (const id of new Set([...Object.keys(v), ...Object.keys(got)])) {
        if (v[id] !== got[id]) fails.push(`golden ${k} ${id}: was "${v[id]}", now "${got[id]}"`);
      }
    }
  } else fails.push('no golden file; run with --update once');

  const n = Object.values(verdicts).reduce((a, v) => a + Object.keys(v).length, 0);
  if (fails.length) {
    console.log(fails.slice(0, 80).join('\n'));
    console.log(`FAIL · ${fails.length} failed · ${n} beach verdicts checked`);
    process.exit(1);
  }
  console.log(`PASS · ${n} beach verdicts checked on ${ISLANDS.length} islands`);
})().catch(e => { console.error(e); process.exit(1); });
