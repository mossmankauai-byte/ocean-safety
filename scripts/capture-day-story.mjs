// Fetches the photos and phone screenshots for the "A day with OceanSafe" story on /sales.
// Input: scripts/day-story-assets.json. Output: assets/day-story/*.webp
// Runs in .github/workflows/company-map-shots.yml next to the hover pictures.
import fs from 'node:fs';
import path from 'node:path';
import { chromium, devices } from 'playwright';
import sharp from 'sharp';

const ORIGIN = process.env.SHOT_ORIGIN || 'https://oceansafety.app';
const OUT = 'assets/day-story';
const cfg = JSON.parse(fs.readFileSync('scripts/day-story-assets.json', 'utf8'));
fs.mkdirSync(OUT, { recursive: true });

for (const [name, id] of Object.entries(cfg.photos)) {
  try {
    const url = `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1400`;
    const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    await sharp(buf).resize({ width: 960, height: 640, fit: 'cover' }).webp({ quality: 72 }).toFile(path.join(OUT, `photo-${name}.webp`));
    console.log('ok   photo', name);
  } catch (e) { console.log('skip photo', name, String(e.message || e)); }
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
for (const s of cfg.screens) {
  try {
    const page = await ctx.newPage();
    await page.goto(ORIGIN + s.path, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => null);
    await page.waitForTimeout(3000);
    if (s.eval) { await page.evaluate(s.eval).catch(() => null); await page.waitForTimeout(2500); }
    const png = await page.screenshot({ type: 'png' });
    await sharp(png).resize({ width: 585 }).webp({ quality: 78 }).toFile(path.join(OUT, `screen-${s.name}.webp`));
    await page.close();
    console.log('ok   screen', s.name);
  } catch (e) { console.log('skip screen', s.name, String(e.message || e)); }
}
await browser.close();
