/* The app goes by Hawaiʻi's clock on any phone. Many people open the map at home, before the trip. Until December 27, 2026 a
 * phone in New York showed night from 1:30 in the afternoon Hawaiʻi time, a tide six hours off and, from 7 PM, tomorrow as today.
 * Opens index.html on phones in five time zones, with every outside request blocked, the clock pinned and a weather answer made
 * up here in which every hour and every day is different, so a slip of one hour shows.
 *
 *   node tests/clock/run.mjs        About 5 seconds.
 *
 * 1. At each moment every phone says what a phone in Honolulu says. Away from Hawaiʻi a time of day adds "Hawaiʻi time".
 * 2. What the phone in Honolulu says is right: the tide against the predictions, the rain against the hours, the days by name.
 * 3. The tide on a card is drawn from the predictions, with the dot at this minute and at the height the card names.
 * 4. A line of index.html that asks the phone's own clock, new Date() with nothing in it, is on the list below with its reason.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const ZONES = ['Pacific/Honolulu', 'America/Los_Angeles', 'America/New_York', 'Asia/Tokyo', 'Asia/Kolkata'];
// Morning, a mainland evening, after midnight on the mainland, the last hour of the day, the small hours, the last evening of a year, the
// day New York changes its clocks, the last evening of the months in which the north shores have big surf, and the evening after.
const MOMENTS = ['2026-12-27T08:20', '2026-12-27T13:30', '2026-12-27T19:40', '2026-12-27T23:40', '2026-12-28T02:30', '2026-12-31T20:05', '2027-03-14T08:20', '2027-03-31T20:30', '2027-04-01T20:30'];
const H = 36e5, DAY = 24 * H, near = (a, b, by) => Math.abs(a - b) <= by;

/** The sea level at an hour of a day, in feet: two unequal highs, later by some 50 minutes a day, as in Hawaiʻi. */
const tide = (t) => 0.9 + 0.7 * Math.cos(t / H / 12.42 * 2 * Math.PI) + 0.45 * Math.cos((t / H - 5) / 24.84 * 2 * Math.PI);
/** Rain in one hour, in millimeters: wet and dry spells of uneven length. */
const rain = (t) => { const n = Math.floor(t / H); return n % 17 < 5 || n % 29 === 11 ? 0.6 + (n % 7) / 10 : (n % 5) / 20; };
/** What /api/wx?k=live answers at a moment. The feeds give Hawaiʻi's times without naming the zone: "2026-12-27T07:14". */
function feed(now) {
  const local = now - 10 * H, midnight = Math.floor(local / DAY) * DAY, iso = (t, n = 16) => new Date(t).toISOString().slice(0, n);
  const hours = Array.from({ length: 240 }, (_, i) => midnight + (i - 72) * H), days = Array.from({ length: 10 }, (_, i) => midnight + (i - 3) * DAY), sea = days.slice(3), no = (t) => Math.round(t / DAY) % 5;
  const marine = (h) => ({ wave_height: h, wave_direction: 70, wave_period: 9, swell_wave_height: h, swell_wave_period: 9, swell_wave_direction: 70, wind_wave_height: 1, wind_wave_period: 4, wind_wave_direction: 70 });
  const daily = (h) => ({ time: sea.map((t) => iso(t, 10)), wave_height_max: sea.map((t) => h + no(t) / 2), wave_direction_dominant: sea.map(() => 70), wave_period_max: sea.map(() => 9) });
  const shores = { 'North Shore': 2.2, 'South Shore': 1.1, 'East Side': 3.1, 'West Side': 1.6 };
  return {
    w: {
      current: { time: iso(Math.floor(local / 9e5) * 9e5), temperature_2m: 76, relative_humidity_2m: 70, precipitation: rain(local), cloud_cover: 30, wind_speed_10m: 9, wind_direction_10m: 60, uv_index: 5 },
      hourly: { time: hours.map((t) => iso(t)), precipitation: hours.map(rain), precipitation_probability: hours.map((t) => (t / H) % 97), temperature_2m: hours.map(() => 76), cloud_cover: hours.map(() => 30), wind_speed_10m: hours.map(() => 9), wind_direction_10m: hours.map(() => 60), uv_index: hours.map(() => 5), weather_code: hours.map(() => 1) },
      daily: { time: days.map((t) => iso(t, 10)), temperature_2m_max: days.map((t) => 78 + no(t)), temperature_2m_min: days.map(() => 69), precipitation_sum: days.map((t) => no(t)), precipitation_probability_max: days.map((t) => 10 * no(t)), wind_speed_10m_max: days.map((t) => 8 + no(t)),
        uv_index_max: days.map(() => 6), cloud_cover_mean: days.map(() => 35), weather_code: days.map(() => 1), sunrise: days.map((t) => iso(t + 7.25 * H + no(t) * 6e4)), sunset: days.map((t) => iso(t + 18.05 * H + no(t) * 6e4)) },
    },
    s: { current: { time: iso(local), ...marine(2.4) }, daily: daily(2.4) }, q: null,
    td: { predictions: Array.from({ length: 24 }, (_, i) => ({ t: iso(midnight + i * H).replace('T', ' '), v: tide(midnight + i * H).toFixed(3) })) },
    sm: Object.fromEntries(Object.entries(shores).map(([k, h]) => [k, marine(h)])), smd: Object.fromEntries(Object.entries(shores).map(([k, h]) => [k, daily(h)])),
  };
}

const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css' };
const srv = await new Promise((res) => { const s = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, () => res(s)); });
const host = `http://127.0.0.1:${srv.address().port}`, br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const json = (r, body) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });

/** What the app says, by name. Runs on the page. A Date is given as the hour it stands for, the way the app reads it. */
const say = () => {
  const text = (s, el = document) => { const e = el.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, at = (d) => d ? `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${d.getMinutes()}` : '';
  const o = { now: at(hstNow()), night: isNightNow(hstNow()), hour: [getRegionConditions(null).h, getDayConditions(0).h, scored.poipu._c.h].join(' '), tide: LIVE.tide, tt: LIVE.tt, rain: `${LIVE.rain_state} ${at(LIVE.rain_until || LIVE.rain_at)}`, chance: LIVE.precip_chance, wet: LIVE.wet_hours_today, rain72: LIVE.rain72,
    sunrise: `${at(window._sunriseToday)}, ${at(window._sunriseTmrw)}`, days: FORECAST.map((f) => `${f.date} ${f.label} ${f.shortDate} ${f.precip}`).join(', '), header: text('.hdr-wx'), bar: text('#offline-bar'), offers: `${_promoTimeTag(hstNow())}`,
    winter: B.filter((b) => northWinter(b, scored[b.id]._c)).map((b) => b.id).join(' '), calls: B.map((b) => `${b.id} ${(scored[b.id] || {}).status}`).join(', '), moons: document.querySelectorAll('.leaflet-marker-icon .os-moon,.leaflet-marker-icon [class*="moon"]').length };
  openSheet('poipu'); const sc = document.getElementById('sc'); sc.querySelectorAll('details').forEach((d) => { d.open = true; });
  o.card = text('.bc-verdict', sc); o.guard = text('.lg-card,.lg-bar,[class*="lg-"]', sc); o.best = text('.best-time', sc); o.tideline = text('.tide-label', sc);
  o.curve = ((sc.querySelector('.tide-wrap polyline') || { getAttribute: () => '' }).getAttribute('points') || ''); const dot = sc.querySelector('.tide-wrap circle'); o.dot = dot ? `${dot.getAttribute('cx')} ${dot.getAttribute('cy')}` : '';
  _planDay = 2; o.later = B.map((b) => `${b.id} ${_planWaterRank(b)}`).join(', '); _planDay = 0;
  closeSheet(); openPlanSheet(); o.plan = (document.querySelector('#sc .plan-why') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim() + ' ' + [...document.querySelectorAll('#sc [class*="plan-day"]')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).join(' '); closeSheet();
  return o;
};
/** Where the phone's clock is the right one. Anything that is about Hawaiʻi goes by hstNow(). */
const PHONE = [
  [/new Date\(\)\.toISOString\(\)/, 'a moment, the same everywhere'], [/_liveFetchedAt (?:=|\|\|) (?:_pxAt \|\| )?new Date\(\)|e\.at = new Date\(\)/, 'the age of an answer, also of one asked for early'], [/formatToParts\(new Date\(\)\)|new Date\(\)\)?\.toLocale\w+\(.*'Pacific\/Honolulu'/, 'asks for Hawaiʻi by name'],
  [/new Date\(\)\.getTimezoneOffset\(\)/, 'which zone the phone is in'], [/catch\(e\)\{ const d=new Date\(\)/, 'a phone that cannot tell the time of another place'],
  [/const day = new Date\(\)\.toDateString\(\)|'os_vid_hide'/, 'a film put away until tomorrow, where the visitor is'], [/events: \[.*new Date\(\)\.getHours\(\)|\bev\.h = new Date\(\)\.getHours\(\)/, 'the hour of a visit, which is the visitor\'s own'],
];
const own = fs.readFileSync(path.join(root, 'index.html'), 'utf8').split('\n').map((l, i) => [i + 1, l.trim()]).filter(([, l]) => /new Date\(\s*\)/.test(l) && !l.startsWith('//') && !PHONE.some(([re]) => re.test(l)));
assert.deepEqual(own.map(([n, l]) => `line ${n}: ${l.slice(0, 160)}`), [], 'the phone\'s clock is read: use hstNow(), or add the line to the list above with its reason');

const said = {}, errs = [];
await Promise.all(ZONES.map(async (tz) => {
  const ctx = await br.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: tz }), page = await ctx.newPage(); let now = 0;
  page.on('pageerror', (e) => errs.push(`${tz}: ${e.message}`));
  await page.route('**/*', (r) => r.request().url().startsWith(host) ? r.continue() : r.abort());
  await page.route(/\/api\/wx\?k=live/, (r) => json(r, feed(now))); await page.route(/\/api\/wx\?k=alerts/, (r) => json(r, { at: new Date(now).toISOString(), features: [] }));
  await page.addInitScript(() => { try { localStorage.setItem('os_island', 'kauai'); } catch (e) {} });
  for (const m of MOMENTS) {
    now = Date.parse(m + ':00-10:00'); await page.clock.setFixedTime(new Date(now));
    if (m === MOMENTS[0]) await page.goto(`${host}/?island=kauai`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof LIVE !== 'undefined' && LIVE && typeof scored === 'object' && Object.keys(scored).length > 0, null, { timeout: 30000, polling: 100 });
    // The same page is asked again at each moment, as it does itself while it stays open.
    if (m !== MOMENTS[0]) await page.evaluate(async () => { while (NWS.busy) await NWS.busy; await fetchLive(); await rescore(); });
    await page.waitForTimeout(150); (said[m] ||= {})[tz] = await page.evaluate(say);
  }
  await ctx.close();
}));
await br.close(); srv.close();

assert.deepEqual(errs, [], 'no page error');
const fails = []; let checks = 0; const ok = (c, m) => { checks++; if (!c) fails.push(m); };
const pad = (n) => String(n).padStart(2, '0'), WORDS = / Hawaiʻi time/g;
for (const m of MOMENTS) {
  const home = said[m][ZONES[0]], now = Date.parse(m + ':00-10:00'), local = now - 10 * H, midnight = Math.floor(local / DAY) * DAY, d = new Date(local), hour = d.getUTCHours();
  // 1. Every phone says the same.
  for (const tz of ZONES.slice(1)) for (const k of Object.keys(home)) {
    const a = String(said[m][tz][k]).replace(WORDS, ''), b = String(home[k]).replace(WORDS, ''); ok(a === b, `${m} ${tz} ${k}: "${a.slice(0, 220)}" and in Honolulu "${b.slice(0, 220)}"`);
  }
  ok(!WORDS.test(JSON.stringify(home)), `${m}: a phone in Hawaiʻi needs no "Hawaiʻi time"`); WORDS.lastIndex = 0;
  for (const tz of ZONES.slice(1)) ok(/\d (AM|PM) Hawaiʻi time$/.test(said[m][tz].bar), `${m} ${tz}: whose time is "${said[m][tz].bar}"?`);
  // 2. And it is right.
  const at = (t) => { const x = new Date(t); return `${x.getUTCFullYear()}-${x.getUTCMonth() + 1}-${x.getUTCDate()} ${x.getUTCHours()}:${x.getUTCMinutes()}`; };
  ok(home.now === at(local), `${m}: the app's clock says ${home.now}`); ok(home.hour === `${hour} ${hour} ${hour}`, `${m}: hour ${home.hour}`);
  ok(home.night === (hour < 6 || hour >= 19), `${m}: night is ${home.night}`); ok(!home.night || !/Best window: now/.test(home.best), `${m}: in the dark the card says "${home.best}"`);
  const line = (t) => { const a = Math.floor(t / H) * H; return tide(a) + (tide(a + H) - tide(a)) * (t - a) / H; }, up = tide(Math.floor(local / H) * H + H) > tide(Math.floor(local / H) * H);
  ok(near(home.tide, line(local), 0.08), `${m}: tide ${home.tide} ft, predicted ${line(local).toFixed(2)}`); ok(home.tt === (up ? 'rising' : 'falling'), `${m}: tide ${home.tt}`);
  const top = Math.floor(local / H) * H, wetNow = rain(top) >= 0.5, turn = Array.from({ length: 11 }, (_, i) => top + (i + 1) * H).find((t) => rain(t) >= 0.5 !== wetNow);
  ok(home.rain === `${wetNow ? 'on' : 'off'} ${turn ? at(turn) : ''}`, `${m}: rain ${home.rain}, expected ${wetNow ? 'on' : 'off'} until ${turn && at(turn)}`);
  ok(home.wet === Array.from({ length: 10 }, (_, i) => midnight + (8 + i) * H).filter((t) => rain(t) >= 0.5).length, `${m}: wet hours ${home.wet}`);
  ok(near(home.rain72, Array.from({ length: 72 }, (_, i) => rain(top - i * H)).reduce((a, b) => a + b), 0.06), `${m}: rain of three days ${home.rain72}`);
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], days = Array.from({ length: 7 }, (_, i) => { const x = new Date(midnight + i * DAY); return `${x.toISOString().slice(0, 10)} ${i === 0 ? 'Today' : i === 1 ? 'Tmrw' : names[x.getUTCDay()]} ${x.getUTCMonth() + 1}/${x.getUTCDate()} ${Math.round((midnight + i * DAY) / DAY) % 5}`; }).join(', ');
  ok(home.days === days, `${m}: days ${home.days}, expected ${days}`);
  ok(home.bar.includes(`${hour % 12 || 12}:${pad(d.getUTCMinutes())} ${hour < 12 ? 'AM' : 'PM'}`), `${m}: the header says "${home.bar}"`);
  // 3. The curve is the predictions, on one scale, and the dot stands on it at this minute.
  const pts = home.curve.split(' ').map((p) => p.split(',').map(Number)), day = Array.from({ length: 24 }, (_, i) => tide(midnight + i * H));
  day.push(3 * day[23] - 3 * day[22] + day[21]); ok(near(day[24], tide(midnight + DAY), 0.1), `${m}: midnight tonight, which NOAA's answer lacks, is estimated at ${day[24]}`);
  const lo = Math.min(...day), hi = Math.max(...day), y = (v) => 40 - (v - lo) / (hi - lo) * 32;
  ok(pts.length === 25 && pts.every(([px, py], i) => near(px, i / 24 * 260, 0.06) && near(py, y(day[i]), 0.9)), `${m}: the curve is not the predictions: ${home.curve}`);
  const [cx, cy] = home.dot.split(' ').map(Number), x = (local - midnight) / DAY * 260; ok(near(cx, x, 0.06) && near(cy, y(line(local)), 0.9), `${m}: the dot is at ${home.dot}, expected ${x.toFixed(1)} ${y(line(local)).toFixed(1)}`);
  ok(home.tideline.includes(`${home.tide.toFixed(1)} ft now`) && home.tideline.includes(up ? 'Rising' : 'Falling'), `${m}: "${home.tideline}"`);
}
// The moments differ enough to prove something: day and night, both tides, rain and none, and a season's edge.
const homes = MOMENTS.map((m) => said[m][ZONES[0]]);
for (const k of ['night', 'tt', 'rain', 'winter', 'later', 'offers', 'best', 'plan']) ok(new Set(homes.map((h) => h[k])).size > 1, `"${k}" is the same at every moment, so the comparison above proves nothing about it: ${homes[0][k]}`);
for (const k of ['header', 'card', 'plan', 'offers', 'curve']) ok(homes.every((h) => h[k]), `"${k}" was not found on the page`);
if (process.argv.includes('--print')) console.log(JSON.stringify(homes, null, 1));
if (fails.length) { console.log(fails.slice(0, 40).join('\n')); console.log(`FAIL: ${fails.length} failed of ${checks} checks`); process.exit(1); }
console.log(`PASS: ${checks} checks, ${ZONES.length} time zones at ${MOMENTS.length} moments`);
