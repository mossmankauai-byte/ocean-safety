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
 *   g. an NWS High Surf alert covering a beach means no go, no kid tag and no "calm" on its sheet,
 *      whatever the model reads; every beach has an NWS zone; alerts that could not be read
 *      never leave a sheet saying calm; an expired alert, or one for another shore, does nothing
 * Part 3, paid offers: on every beach sheet, each affiliate link or tour widget sits after the
 *   conditions block (never on the safety card) and the sheet carries a disclosure line.
 * Part 2, golden file: the verdict for every beach under five fixed conditions is compared to
 * .github/checks/scoring-golden.json. A change fails the check until the golden file is
 * rewritten on purpose:  node .github/checks/scoring-check.js "$PWD" --update
 */
const path = require('path');
const fs = require('fs');
const http = require('http');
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
  for (const island of ISLANDS) {
    for (const [name, g] of Object.entries(GOLDEN)) {
      const ctx = await br.newContext({ serviceWorkers: 'block' });
      const page = await ctx.newPage();
      await page.clock.setFixedTime(new Date(g.t));
      await page.route('**/*', r => r.request().url().startsWith(host) ? r.continue() : r.abort());
      await page.addInitScript(i => { try { localStorage.setItem('os_island', i); } catch (e) {} }, island);
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(`${host}/index.html?island=${island}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => typeof score === 'function' && typeof getCond === 'function' && typeof B !== 'undefined' && B.length > 0, null, { timeout: 30000 });
      await page.waitForTimeout(1500);
      if (errs.length) fails.push(`${island}: page error ${errs[0]}`);
      const out = await page.evaluate(async ({ name, base, live, ints, checkRules }) => {
        const run = async (over) => {
          LIVE = Object.assign({}, base, over); window._liveFetchedAt = new Date();
          const r = {};
          for (const b of B) { const c = await getCond(b); r[b.id] = { s: score(b, c, ints), w: !!b.warning_only }; }
          return r;
        };
        const res = { island: (typeof ISLAND !== 'undefined' && ISLAND.meta && ISLAND.meta.id) || null, fails: [], golden: {} };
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
        // Surf range (c.sx, display only): never below the number the limits use, never smaller when
        // the swell grows, and the sheet never says calm while the range tops SURF_CALM_MAX.
        if (checkRules) {
          const swell = (h) => Object.assign({}, live, { nws: [], sw_h: h, sw_t: 14, sw_d: 320, ww_h: 2, ww_t: 7, ww_d: 70 });
          await run(swell(3)); const lo = {}; for (const b of B) lo[b.id] = await getCond(b);
          await run(swell(6));
          for (const b of B) {
            const c = await getCond(b), a = lo[b.id];
            if (!Number.isFinite(c.sx) || c.sx < c.es - 1e-9) res.fails.push(`${b.id}: surf range ${c.sx} reads below the limit number ${c.es}`);
            if (c.sx < a.sx - 1e-9) res.fails.push(`${b.id}: a bigger swell lowered the surf range`);
            if (surfNotCalm(c)) {
              scored[b.id] = Object.assign(score(b, c, ints), { _c: c }); openSheet(b.id);
              const v = document.querySelector('.bc-verdict');
              if (v && /calm/i.test(v.textContent)) res.fails.push(`${b.id}: sheet says calm at ${surfTxt(c)}`);
            }
          }
        }
        if (name === 'calm_summer') {
          const H = 36e5, iso = h => new Date(Date.now() + h * H).toISOString();
          const alert = (over) => ({ nws: [Object.assign({ ev: 'High Surf Advisory', warn: false, zones: Object.values(BEACH_NWS_ZONE), sectors: null, onset: iso(-5), ends: iso(30) }, over)] });
          const says = async (id) => { const r = await getCond(B.find(b => b.id === id)); scored[id] = Object.assign(score(B.find(b => b.id === id), r, ints), { _c: r }); openSheet(id); const v = document.querySelector('.bc-verdict'); return (v ? v.textContent : '') + (/Conditions are calm|Conditions look good/.test(_QA_ANS.join(' ')) ? ' calm' : ''); };
          for (const b of B) if (!/^HIZ\d{3}$/.test(BEACH_NWS_ZONE[b.id] || '')) res.fails.push(`${b.id}: no NWS zone in BEACH_NWS_ZONE, so surf alerts would never reach it`);
          for (const [id, x] of Object.entries(await run(Object.assign({}, live, alert({}))))) {
            if (!['hidden', 'warning'].includes(x.s.status) || x.s.kid) res.fails.push(`${id}: verdict "${x.s.status}" under a High Surf Advisory`);
            if (/calm/i.test(await says(id))) res.fails.push(`${id}: sheet says calm under a High Surf Advisory`);
          }
          await run(Object.assign({}, live, { nws: null }));
          for (const b of B) if (/calm/i.test(await says(b.id))) res.fails.push(`${b.id}: sheet says calm when alerts could not be read`);
          const clear = await run(Object.assign({}, live, { nws: [] }));
          for (const [lbl, o] of [['an expired alert', { ends: iso(-1) }], ['an alert two days out', { onset: iso(48), ends: iso(72) }]]) {
            const r = await run(Object.assign({}, live, alert(o)));
            for (const id of Object.keys(clear)) if (JSON.stringify(r[id].s) !== JSON.stringify(clear[id].s)) res.fails.push(`${id}: ${lbl} changed the verdict`);
          }
          const north = await run(Object.assign({}, live, alert({ sectors: ['N'] })));
          for (const b of B) if (b.facing >= 135 && b.facing <= 225 && JSON.stringify(north[b.id].s) !== JSON.stringify(clear[b.id].s)) res.fails.push(`${b.id}: a north shore alert reached a south facing beach`);
        }
        return res;
      }, { name, base: BASE, live: g.live, ints: INTS, checkRules: name !== 'heavy_rain' });
      if (out.island && out.island !== island) fails.push(`${island}: page loaded ${out.island} instead`);
      out.fails.forEach(f => fails.push(`${island} ${name}: ${f}`));
      verdicts[`${island}/${name}`] = out.golden;
      await ctx.close();
    }
  }
  await br.close(); srv.close();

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
