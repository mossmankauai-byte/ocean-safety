// Screenshots every page the /sales Company Map links to, for its hover previews.
// Input: scripts/company-map-shots.json. Output: assets/company-map/shots/<slug>.webp
// plus assets/company-map/shots.json, which maps each listed page to its image.
// Runs in GitHub Actions (.github/workflows/company-map-shots.yml), which has the
// network access a local sandbox may not.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import sharp from 'sharp';

const ORIGIN = process.env.SHOT_ORIGIN || 'https://oceansafety.app';
const OUT = 'assets/company-map/shots';
const list = JSON.parse(fs.readFileSync('scripts/company-map-shots.json', 'utf8')).pages;
fs.mkdirSync(OUT, { recursive: true });

const slug = (u) => u.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'home';
const manifest = {};
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });

for (const p of list) {
  const url = p.startsWith('/') ? ORIGIN + p : p;
  const file = slug(p) + '.webp';
  try {
    let png;
    if (/\.pdf$/i.test(p)) {
      const tmp = path.join(process.env.RUNNER_TEMP || '/tmp', file + '.pdf');
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
      execFileSync('pdftoppm', ['-png', '-r', '110', '-f', '1', '-l', '1', '-singlefile', tmp, tmp]);
      png = fs.readFileSync(tmp + '.png');
    } else {
      const page = await ctx.newPage();
      const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => null);
      if (res && !res.ok()) throw new Error('HTTP ' + res.status());
      await page.waitForTimeout(2500);
      png = await page.screenshot({ type: 'png' });
      await page.close();
    }
    await sharp(png).resize({ width: 800, height: 500, fit: 'cover', position: 'top' }).webp({ quality: 74 }).toFile(path.join(OUT, file));
    manifest[p] = file;
    console.log('ok  ', p);
  } catch (e) {
    console.log('skip', p, String(e.message || e));
  }
}
await browser.close();
fs.writeFileSync('assets/company-map/shots.json', JSON.stringify({ taken: new Date().toISOString(), shots: manifest }, null, 1) + '\n');
console.log(Object.keys(manifest).length + ' of ' + list.length + ' pages captured');
