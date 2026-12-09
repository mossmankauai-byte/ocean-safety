// Captures the live OceanSafe guest app, step by step, for the visitor tutorial video.
// Usage: node capture.js <outDir> [baseUrl]
// Writes PNG screenshots (390x844 CSS px at 3x) and log.json with every tap point and scroll offset.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = process.argv[2] || 'capture-out';
const BASE = process.argv[3] || 'https://oceansafety.app/';
const DSF = 3;
fs.mkdirSync(OUT, { recursive: true });
const log = { base: BASE, started: new Date().toISOString(), dsf: DSF, shots: [] };
let n = 0;

(async () => {
  let browser;
  try { browser = await chromium.launch({ channel: 'chrome' }); }
  catch (e) { browser = await chromium.launch(); }
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true,
    serviceWorkers: 'block', locale: 'en-US', timezoneId: 'Pacific/Honolulu',
  });
  // Keep the capture out of usage numbers.
  await ctx.route(/posthog|plausible|google-analytics|googletagmanager/i, r => r.abort());
  const p = await ctx.newPage();
  const wait = ms => p.waitForTimeout(ms);

  async function shot(name, extra = {}) {
    n += 1;
    const file = `${String(n).padStart(3, '0')}-${name}.png`;
    await p.screenshot({ path: path.join(OUT, file) });
    log.shots.push({ file, name, t: Date.now(), ...extra });
    fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(log, null, 1));
    console.log('shot', file);
  }
  async function center(sel) {
    const el = await p.$(sel);
    if (!el) return null;
    const b = await el.boundingBox();
    return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
  }
  async function tap(sel, name, opts = {}) {
    const c = await center(sel);
    await shot(name + '-before', { tap: c });
    if (c) await p.mouse.click(c.x, c.y); else await p.click(sel, { force: true });
    await wait(opts.wait || 1800);
    await shot(name, { tapped: c });
    return c;
  }
  async function closeSheet() { await p.evaluate(() => { try { closeSheet(); } catch (e) {} }); await wait(700); }
  async function scrollSheet(prefix, step = 220, max = 14) {
    const sc = '#sheet #sc';
    for (let i = 0; i < max; i++) {
      const st = await p.evaluate(s => { const e = document.querySelector(s); return e ? { top: e.scrollTop, h: e.scrollHeight, ch: e.clientHeight, y: e.getBoundingClientRect().y } : null; }, sc);
      if (!st) return;
      await shot(`${prefix}-scroll${i}`, { scroll: st });
      if (st.top + st.ch >= st.h - 2) return;
      await p.evaluate(([s, d]) => { const e = document.querySelector(s); e.scrollTop = e.scrollTop + d; }, [sc, step]);
      await wait(450);
    }
  }
  async function firstMarker(text) {
    return p.evaluate(t => {
      for (const e of document.querySelectorAll('.leaflet-marker-icon')) {
        const b = e.getBoundingClientRect();
        if ((e.innerText || '').trim().split('\n').pop() === t && b.y > 180 && b.y < 760) return { x: b.x + b.width / 2, y: b.y + b.height / 2 - 12 };
      }
      return null;
    }, text);
  }

  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  await wait(4000);
  await shot('island-gate');
  await tap('.ig-card >> nth=0', 'kauai-picked', { wait: 9000 }); // Kauaʻi, let live data land
  await p.waitForFunction(() => { const b = document.getElementById('offline-bar'); return !b || b.offsetParent === null || !/Loading|last-known/i.test(b.innerText); }, null, { timeout: 25000 }).catch(() => {});
  await wait(2500);
  await shot('map-first');
  log.offlineBar = await p.evaluate(() => (document.getElementById('offline-bar') || {}).innerText || '');

  await tap('#tabs .tab[data-tab=beaches]', 'beaches-tab', { wait: 2000 });
  if (await p.$('#disclaimerModal.on')) {
    await shot('notice');
    await tap('#disclaimerModal .dis-accept', 'notice-accepted', { wait: 1200 });
  }
  await tap('#subtabs [data-sub=all]', 'sub-all');
  await tap('#subtabs [data-sub=swim]', 'sub-swim');
  await tap('#subtabs [data-sub=snorkel]', 'sub-snorkel');
  await tap('#subtabs [data-sub=swim]', 'sub-swim-again');

  // 7 day forecast in the header
  if (await p.$('#hdrFcToggle:visible')) { await tap('#hdrFcToggle', 'forecast-open', { wait: 1500 }); await tap('#hdrFcToggle', 'forecast-closed', { wait: 1000 }); }

  // Open Poʻipū by tapping its pin, fall back to the function.
  let m = await firstMarker('Poipu');
  await shot('poipu-pin', { tap: m });
  if (m) await p.mouse.click(m.x, m.y); else await p.evaluate(() => openSheet('poipu'));
  await wait(2500);
  await shot('poipu-sheet', { tapped: m });
  log.poipuText = await p.evaluate(() => document.querySelector('#sheet').innerText.slice(0, 4000));
  await scrollSheet('poipu');
  // Rip escape and a quick answer
  await p.evaluate(() => { const e = document.querySelector('#sheet #sc'); if (e) e.scrollTop = 0; }); await wait(500);
  const rip = await p.evaluate(() => { const el = [...document.querySelectorAll('#sheet *')].find(x => x.children.length < 4 && /How to escape a rip current/.test(x.innerText || '')); if (!el) return null; el.scrollIntoView({ block: 'center' }); el.setAttribute('data-cap', 'rip'); return true; });
  await wait(600);
  if (rip) { await tap('[data-cap=rip]', 'rip-escape-open', { wait: 1200 }); for (let i = 0; i < 10; i++) { await wait(300); await shot('rip-escape-anim' + i); } }
  const qa = await p.evaluate(() => { const el = [...document.querySelectorAll('#sheet button, #sheet [onclick]')].find(x => /^Swim today\?$/.test((x.innerText || '').trim())); if (!el) return null; el.scrollIntoView({ block: 'center' }); el.setAttribute('data-cap', 'qa'); return true; });
  await wait(600);
  if (qa) await tap('[data-cap=qa]', 'quick-answer-swim', { wait: 2000 });
  // Save with the heart
  if (await p.$('#sheet .sv-heart, #sheet [aria-label*="Save"]')) {
    await p.evaluate(() => { const e = document.querySelector('#sheet #sc'); if (e) e.scrollTop = 0; }); await wait(400);
    await tap('#sheet .sv-heart, #sheet [aria-label*="Save"]', 'saved', { wait: 1200 });
  }
  await closeSheet();
  await shot('after-close');

  // Hazards: rip channels with moving arrows
  await tap('#subtabs [data-sub=hazards]', 'sub-hazards', { wait: 2500 });
  for (let i = 0; i < 6; i++) { await wait(180); await shot('hazards-anim' + i); }
  const ch = await p.evaluate(() => { for (const e of document.querySelectorAll('.leaflet-marker-icon')) { const b = e.getBoundingClientRect(); if (/current/i.test(e.innerText || '') && b.y > 200 && b.y < 740) return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; } return null; });
  if (ch) { await shot('channel-pin', { tap: ch }); await p.mouse.click(ch.x, ch.y); await wait(2200); await shot('channel-sheet', { tapped: ch }); await scrollSheet('channel', 260, 4); await closeSheet(); }
  else { await p.evaluate(() => openChannelSheet('tunnels_channel')); await wait(2000); await shot('channel-sheet'); await scrollSheet('channel', 260, 4); await closeSheet(); }

  // Map layers: satellite and rain
  await tap('#layersBtn', 'layers-open', { wait: 1200 });
  await tap('#layersMenu [data-layer=sat]', 'satellite-on', { wait: 3500 });
  await p.evaluate(() => { try { toggleLayersMenu(); } catch (e) {} }); await wait(600);
  await shot('satellite-map');
  await p.evaluate(() => { try { toggleSat(); } catch (e) {} }); await wait(2000);
  await shot('satellite-off');

  // The other tabs
  await tap('#subtabs [data-sub=all]', 'back-to-all');
  for (const t of ['hikes', 'acts', 'tours', 'activities', 'shopping']) {
    await closeSheet();
    await tap(`#tabs .tab[data-tab=${t}]`, 'tab-' + t, { wait: 3000 });
    if (await p.$('#sheet.on')) await scrollSheet('tab-' + t, 260, 3);
  }
  await closeSheet();
  await tap('#tabs .tab[data-tab=beaches]', 'home', { wait: 2000 });
  // Island switch
  const logo = await p.$('#topbar img, #topbar .tb-island, #topbar [onclick*="Gate"], #topbar [onclick*="gate"]');
  if (logo) { await tap('#topbar img, #topbar .tb-island, #topbar [onclick*="Gate"], #topbar [onclick*="gate"]', 'island-switch', { wait: 1500 }); }

  log.finished = new Date().toISOString();
  fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(log, null, 1));
  await browser.close();
  console.log('done', n, 'shots in', OUT);
})().catch(e => { console.error(e); fs.writeFileSync(path.join(OUT, 'error.txt'), String(e.stack || e)); process.exit(1); });
