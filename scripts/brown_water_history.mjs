// Every brown water advisory on the State's list since April 2023, for the four pages /hawaii/brown-water-advisory-<island>: where they are
// posted most often and how long they stay open (scripts/build_hawaii_pages.py writes the counts from this file).
//
//   node scripts/brown_water_history.mjs        reads the State's list and brings scripts/data/brown_water_history.json up to date
//
// The Department of Health answers with its newest 500 closed events and no more, whatever page is asked for. In December 2026 those went
// back to April 2023. So this adds to what the file has and never takes an older one out: run it a few times a year.
// A beach is in an advisory when the area the State drew covers our pin or comes within 500 meters of it, the rule of the app
// (netlify/functions/water.mjs). The State's records carry staff names and addresses. Only the fields below are kept.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { readAdvisories, readOthers } from '../netlify/functions/water.mjs';
const at = (f) => new URL('../' + f, import.meta.url), FILE = at('scripts/data/brown_water_history.json');
const BEACHES = JSON.parse(readFileSync(at('netlify/functions/data/beaches.json'), 'utf8')).beaches;
const ISLAND = { 2: 'kauai', 3: 'oahu', 6: 'maui', 8: 'hawaii' }, SINCE = '2023-05-01';
const API = 'https://eha-cloud.doh.hawaii.gov/cwb/api/events?expand=locations&statuses=';
const day = (s) => s ? new Date(Date.parse(String(s).slice(0, 19) + 'Z') - 36e6).toISOString().slice(0, 10) : null;

async function list(status) {
  const r = await fetch(API + status, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
  const j = r.ok ? await r.json() : null;
  if (!j || !Array.isArray(j.list)) throw new Error(`the State's list of ${status.toLowerCase()} advisories was not read (${r.status})`);
  return j.list;
}
const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')).events : [], by = new Map(old.map((e) => [e.id, e]));
for (const e of [...await list('Closed'), ...await list('Open')]) {
  if (e.type !== 'Brown Water Advisory' || !(day(e.postedDate) >= SINCE)) continue;
  const island = e.isStatewide ? 'all' : ISLAND[e.islandId];
  if (!island) continue;                                 // an island that is not on our map
  // The app's own reader, which wants an open one.
  const one = { list: [{ ...e, status: 'Open' }] }, here = BEACHES.filter((b) => b.island === island);
  const [a] = island === 'all' ? [{ wide: true, place: '', beaches: [] }] : [...readAdvisories(one, island, here), ...readOthers(one, island, here)];
  by.set(e.id, { id: e.id, island, posted: day(e.postedDate), closed: day(e.closedDate), wide: !!a.wide, place: a.place, beaches: a.beaches || [] });
}
const events = [...by.values()].sort((p, q) => (p.posted < q.posted ? -1 : p.posted > q.posted ? 1 : p.id - q.id));
writeFileSync(FILE, `{\n "source": "Hawaiʻi Department of Health, Clean Water Branch, https://eha-cloud.doh.hawaii.gov/cwb/#!/landing",\n "since": "${SINCE}",\n "read": "${day(new Date().toISOString())}",\n "events": [\n  `
  + events.map((e) => JSON.stringify(e)).join(',\n  ') + '\n ]\n}\n');
console.log(`${events.length} advisories since ${SINCE}, ${events.filter((e) => !e.closed).length} open, ${events.length - old.length} new in the file`);
