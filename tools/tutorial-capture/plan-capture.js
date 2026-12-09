// Captures the trip planner (Plan tab) for the visitor tutorial video.
// Usage: node plan-capture.js <outDir> [baseUrl]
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
  // Deploy previews inject the Netlify collaboration toolbar over the tab bar; keep it out of the shots.
  await ctx.route(/netlify-cdp|app\.netlify\.com/i, r => r.abort());
  await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '[data-netlify-deploy-id]{display:none!important}'; document.head.appendChild(st); }));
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
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  await wait(4000);
  await p.click('.ig-card >> nth=0').catch(() => {});  // Kauaʻi
  await wait(9000);
  await p.waitForFunction(() => { const b = document.getElementById('offline-bar'); return !b || b.offsetParent === null || !/Loading|last-known/i.test(b.innerText); }, null, { timeout: 25000 }).catch(() => {});
  await wait(2000);
  if (await p.$('#disclaimerModal.on')) { await p.click('#disclaimerModal .dis-accept').catch(() => {}); await wait(800); }
  log.offlineBar = await p.evaluate(() => (document.getElementById('offline-bar') || {}).innerText || '');
  log.forecast = await p.evaluate(() => (typeof FORECAST !== "undefined" ? FORECAST : []).map(f => [f.date, f.label, f.shortDate, f.es]));
  await shot('plan-home');
  await tap('#tabs .tab[data-tab=activities]', 'plan-open', { wait: 2500 });
  // The safety notice opens on the first tab tap; accept it, then reshoot the open planner.
  if (await p.$('#disclaimerModal.on')) { await p.click('#disclaimerModal .dis-accept').catch(() => {}); await wait(1200); await shot('plan-open-after-notice'); }
  const box = sel => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }, sel);
  log.boxes = { strip: await box('#sheet .plan-strip'), row2: await box('#sheet .plan-row2'), why: await box('#sheet .plan-why'), day: await box('#sheet .plan-day'), foot: await box('#sheet .plan-foot') };
  await tap('#sheet .plan-dchip >> nth=1', 'plan-day-tmrw', { wait: 1500 });
  await tap('#sheet .plan-dchip >> nth=0', 'plan-day-today', { wait: 1500 });
  const areas = await p.$$('#sheet .plan-row2 .plan-col >> nth=0 >> .plan-chip');
  if (areas.length > 1) await tap('#sheet .plan-row2 .plan-col >> nth=0 >> .plan-chip >> nth=1', 'plan-area', { wait: 1500 });
  await tap('#sheet .plan-row2 .plan-col >> nth=1 >> .plan-chip >> nth=1', 'plan-vibe-snorkel', { wait: 1500 });
  log.boxes2 = { why: await box('#sheet .plan-why'), day: await box('#sheet .plan-day') };
  log.why = await p.evaluate(() => (document.querySelector('#sheet .plan-why') || {}).innerText || '');
  // scroll the sheet down to the day cards, step by step
  await scrollSheet('plan', 200, 8);
  // open the photo drop down under the first stop that has Swap
  await p.evaluate(() => { const e = document.querySelector('#sheet .plan-slot .plan-swap'); if (e) { const sl = e.closest('.plan-slot'); sl.scrollIntoView({ block: 'start' }); sl.setAttribute('data-cap', 'swap'); } });
  await wait(600);
  if (await p.$('[data-cap=swap]')) await tap('[data-cap=swap] .plan-card', 'plan-dd', { wait: 1200 });
  log.boxes3 = { dd: await box('#sheet .plan-dd'), slot: await box('[data-cap=swap]') };
  await scrollSheet('plan-dd', 160, 3);
  await p.evaluate(() => { const d = document.querySelector('#sheet .plan-dd'); if (d) d.scrollIntoView({ block: 'center' }); const h = document.querySelector('#sheet .plan-dd .plan-opt:nth-child(3) .kbg-heart') || document.querySelector('#sheet .plan-dd .kbg-heart'); if (h) h.setAttribute('data-cap', 'ddheart'); });
  await wait(500);
  const hc = await center('[data-cap=ddheart]');
  await shot('plan-dd-heart-before', { tap: hc });
  if (hc) await p.mouse.click(hc.x, hc.y);
  for (let i = 0; i < 9; i++) { await wait(45); await shot('plan-dd-heart-anim' + i, { tapped: hc }); }
  await wait(600);
  await shot('plan-dd-heart-saved', { tapped: hc });
  // back to the day and save it
  await p.evaluate(() => { try { renderPlanDay(); } catch (e) {} const b = document.querySelector('#sheet .plan-save'); if (b) b.scrollIntoView({ block: 'center' }); });
  await wait(700);
  if (await p.$('#sheet button.plan-save')) await tap('#sheet button.plan-save', 'plan-saved', { wait: 1500 });
  log.done = new Date().toISOString();
  fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(log, null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
