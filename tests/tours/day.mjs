// The boat and helicopter pages in /<island>/tours/ on made up days: node tests/tours/day.mjs
// The answer has to follow the limits of the tour cards, the surf alert of the boat's own shores and the alerts that go by island, and a
// reading or a check that failed is never a good day. No browser and no network.
import fs from 'node:fs';
import { engine, PAGES, POINTS } from '../../scripts/tour_day.mjs';
const read = f => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const fails = []; let ran = 0;
const ok = (c, m) => { ran++; if (!c) fails.push(m); };
const SIDES = { kauai: ['North Shore', 'South Shore', 'East Side', 'West Side'] };
for (const [u, p] of Object.entries(PAGES)) for (const r of p.rows.concat(p.more || [])) for (const s of r.tour.sea || []) if (s[2]) (SIDES[p.isl] = SIDES[p.isl] || []).includes(s[2]) || SIDES[p.isl].push(s[2]);

// An answer of /api/wx?k=live for one point: seven days of one weather
const NOON = Date.parse('2027-02-10T10:00:00-10:00'), iso = t => new Date(t - 36e6).toISOString();
function wx(isl, now, { surf = 1, wind = 5, rain = 0, cloud = 20, at = now } = {}) {
  const days = [...Array(7)].map((_, i) => iso(at + i * 864e5).slice(0, 10)), hrs = days.flatMap(d => [...Array(24)].map((_, h) => `${d}T${String(h).padStart(2, '0')}:00`));
  const all = (l, v) => l.map(() => v), time = iso(at).slice(0, 14) + '00';
  const sea = () => ({ time: days, wave_height_max: all(days, surf), wave_direction_dominant: all(days, 0), wave_period_max: all(days, 10), swell_wave_height_max: all(days, surf), swell_wave_period_max: all(days, 10),
    swell_wave_direction_dominant: all(days, 0), wind_wave_height_max: all(days, 0), wind_wave_period_max: all(days, 3), wind_wave_direction_dominant: all(days, 60) });
  return { w: { current: { time }, hourly: { time: hrs, wind_speed_10m: all(hrs, wind), precipitation: all(hrs, rain / 24), cloud_cover: all(hrs, cloud) },
    daily: { time: days, wind_speed_10m_max: all(days, wind), precipitation_sum: all(days, rain), cloud_cover_mean: all(days, cloud) } }, s: { daily: sea() }, smd: Object.fromEntries((SIDES[isl] || []).map(s => [s, sea()])), q: null };
}
const none = now => ({ at: new Date(now).toISOString(), features: [] });
function run(url, { now = NOON, alerts = none(now), px, ...day } = {}) {
  const E = engine(now), P = E.PAGES[url], x = {};
  for (const k of Object.keys(P.points)) x[k] = px === undefined ? wx(P.isl, now, day) : px;
  E.tdAlerts(alerts);
  return E.tourDay(P, x, now);
}
const badges = r => (r.html.match(/<b class="td-b td-[ymn]">/g) || []).map(s => s.slice(-3, -2)), count = (r, k) => badges(r).filter(x => x === k).length;
const text = h => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
const urls = Object.keys(PAGES), boats = urls.filter(u => PAGES[u].kind === 'boat'), air = urls.filter(u => PAGES[u].kind === 'air');
ok(boats.length === 4 && air.length === 4, 'eight pages, two for each island');

for (const u of urls) {
  const P = PAGES[u], boat = P.kind === 'boat', sells = P.rows.some(r => r.tour.id);
  let r = run(u);
  ok(count(r, 'm') + count(r, 'n') === 0, `${u}: a light day is not good everywhere`);
  ok(/Wednesday, February 10: a good day|February 10: Good for/.test(text(r.html)), `${u}: the answer does not open with its day`);
  ok(!!r.book === sells && (!sells || /We earn a commission/.test(r.book)), `${u}: the tours of a good day, or the line on what we earn`);
  ok((r.book.match(/tour=\d+"/g) || []).length === (r.book.match(/<li>/g) || []).length, `${u}: a row without a tour`);
  ok(r.lead.startsWith('Feb 10: '), `${u}: the search description has no day: ${r.lead}`);
  // The pictures say what the table says: a wave or a sky for each day with its word, the wave as wide as its number says, and a sign beside the answer
  for (const day of [{}, { surf: 5 }, { surf: 25 }, { wind: 21 }, { wind: 40, rain: 30 }]) {
    const d = run(u, day), bars = (d.html.match(/<li class="td-l-(yes|maybe|no)">/g) || []).map(s => s.slice(16, 17)).map(c => ({ y: 'y', m: 'm', n: 'n' })[c]), tab = badges(d), n = P.rows.length;
    ok(bars.length === tab.length && P.rows.every((_, k) => tab.filter((_, i) => i % n === k).join('') === bars.slice(k * bars.length / n, (k + 1) * bars.length / n).join('')), `${u} ${JSON.stringify(day)}: the days and the table differ`);
    ok(/class="td-i"/.test(d.html) && [...d.html.matchAll(/td-v7" style="width:calc\(var\(--w\)\*([\d.]+)\)/g)].every(s => +s[1] > 0 && +s[1] <= 1) && (P.kind === 'air' || /td-v7|No data/.test(d.html)), `${u} ${JSON.stringify(day)}: a wave out of its frame, or no sign`);
    ok((d.html.match(/width:([\d.]+)%/g) || []).every(s => +s.slice(6, -1) >= 0 && +s.slice(6, -1) <= 100), `${u} ${JSON.stringify(day)}: a scale out of its frame`);
    for (const m of d.html.matchAll(/<strong>(Mixed|Rough|Poor)<\/strong><small>([^<]*)/g)) ok(m[2] !== '&nbsp;' && m[2], `${u} ${JSON.stringify(day)}: a ${m[1]} day without its reason`);
  }
  if (boat) {
    r = run(u, { surf: 25 });
    ok(count(r, 'y') === 0 && count(r, 'n') > 0, `${u}: 25 feet of sea is not rough`);
    ok(!r.book, `${u}: a tour stands under a week of rough sea`);
    r = run(u, { px: { ...wx(P.isl, NOON), smd: null, s: null } });
    ok(count(r, 'y') === 0 && /could not be read/.test(r.html) && !r.book, `${u}: no reading of the sea reads as a good day`);
  } else {
    ok(count(run(u, { wind: 40 }), 'n') === badges(r).length, `${u}: 44 mph of wind is not poor`);
    ok(count(run(u, { rain: 10 }), 'n') === badges(r).length, `${u}: 10 mm of rain is not poor`);
    ok(count(run(u, { cloud: 90 }), 'm') === badges(r).length, `${u}: 90% cloud is not mixed`);
    ok(!/\brough\b/i.test(run(u, { wind: 40 }).html), `${u}: a flight is called rough`);
  }
  // What was not read, or is of another day, gives no answer. A failed alert check is said, and no boat is good on it.
  ok(run(u, { px: null }) === null && run(u, { px: wx(P.isl, NOON, { at: NOON - 864e5 }) }) === null, `${u}: an answer without a reading of today`);
  r = run(u, { alerts: null });
  ok(/could not be checked/.test(r.html) && !/<small>Alert</.test(r.html) && !r.lead && (!boat || (count(r, 'y') === 0 && !r.book)), `${u}: a failed alert check`);
  // From 5 PM on it speaks of tomorrow, and offers nothing for today
  r = run(u, { now: NOON + 7 * 36e5 });
  ok(/Tomorrow, Thursday, February 11/.test(r.html) && !/February 10:|>Today</.test(r.html) && !/forecast for today/.test(r.book), `${u}: the evening`);
  ok(!/[\u2013\u2014]|undefined|NaN|null/.test(r.html + r.book + r.lead), `${u}: a dash or a hole in the text`);
  ok(!/\bsafe/i.test(r.html + r.book), `${u}: calls something safe`);
}

// ---- alerts: the made up days of the other tests
for (const f of ['big', 'cases', 'flood']) for (const c of JSON.parse(read(`tests/nws/${f}.json`))) {
  const now = Date.parse(c.now), alerts = { at: c.now, features: c.features };
  for (const u of urls) {
    const E = engine(now), P = E.PAGES[u], x = {};
    for (const k of Object.keys(P.points)) x[k] = wx(P.isl, now);
    E.tdAlerts(alerts);
    const r = E.tourDay(P, x, now), halt = E.halt(0), big = E.big();
    ok(r && !/undefined|NaN/.test(r.html), `${c.name} ${u}: no answer`);
    if (halt) ok(!/td-w7|Next good day/.test(r.html), `${c.name} ${u}: a better day is shown under ${halt.ev}`);
    if (big) ok(!r.book && !r.lead, `${c.name} ${u}: a tour or a dated description under ${big.ev}`);
    if (halt && iso(now).slice(11, 13) < '17') ok(r.html.includes(halt.ev) && /a (rough|poor) day for|^ ?[^:]*: ?(Rough|Poor) for/.test(text(r.html)), `${c.name} ${u}: ${halt.ev} is not said`);
    // Each boat with an alert out on one of its shores now is no plain yes
    if (P.kind === 'boat') for (const t of P.rows) { E.tdLoad(x[t.at]); const s = E.surf(t.tour); if (s) ok(E.tdCall(t.tour, 0).level !== 'yes', `${c.name} ${u}: ${t.name} is good under ${s}`); }
  }
}

// ---- the pages in the repository
for (const u of urls) {
  const h = read(u.slice(1) + '.html');
  ok(/id="tour-now" data-day="\d{4}-\d\d-\d\d"/.test(h), `${u}: no answer in the page`);
  ok(h.indexOf('id="tour-now"') < h.indexOf('id="tour-book"') && h.includes('src="/assets/tour-day.js'), `${u}: the tours stand above the forecast, or no script`);
  ok(read('sitemap.xml').includes(`<loc>https://oceansafety.app${u}</loc>`), `${u}: not in the sitemap`);
  for (const r of PAGES[u].rows) ok(r.at in POINTS, `${u}: no reading for ${r.at}`);
}
console.log(fails.length ? `${fails.length} of ${ran} failed\n` + fails.slice(0, 40).join('\n') : `${ran} checks passed`);
process.exit(fails.length ? 1 : 0);
