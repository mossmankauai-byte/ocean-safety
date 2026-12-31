// The known robots are in none of our visitor counts, and nobody else is left out with them.
// Run: node tests/usage/robots.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { NO_ROBOTS } from '../../netlify/functions/data/robots.mjs';

const ROOT = new URL('../../', import.meta.url);

// 1. The rule on made up visitors. A property that stands alone would be null for an event without it, and null drops the event.
const js = NO_ROBOTS
  .replace(/coalesce\(properties\.\$(\w+), ''\)/g, "(p.$1 ?? '')")
  .replace(/ = /g, ' === ').replace(/ != /g, ' !== ')
  .replace(/\bAND\b/g, '&&').replace(/\bNOT\b/g, '!');
assert.ok(!/properties|coalesce|\bOR\b/.test(js), 'a part of the rule this test cannot read: ' + js);
const counted = new Function('p', 'return ' + js);
const who = (country, city, device) => ({ geoip_country_code: country, geoip_city_name: city, device_type: device });
const OUT = [who('US', 'Boardman', 'Desktop'), who('US', 'Boardman', 'Mobile'), who('SG', null, 'Desktop'), who('SG', '', 'Desktop')];
const IN = [who('SG', null, 'Mobile'), who('SG', 'Singapore', 'Desktop'), who('US', null, 'Desktop'), who('US', 'Honolulu', 'Desktop'),
  who('US', 'Honolulu', 'Mobile'), who('FR', null, 'Desktop'), who(null, null, 'Desktop'), who(null, null, null), {}];
for (const p of OUT) assert.equal(counted(p), false, 'counted as a person: ' + JSON.stringify(p));
for (const p of IN) assert.equal(counted(p), true, 'left out: ' + JSON.stringify(p));

// 2. Every query that a counter sends to PostHog holds the rule as often as it reads the events of people.
process.env.POSTHOG_API_KEY = 'test';
const sent = [];
globalThis.fetch = async (url, o) => {
  sent.push(JSON.parse(o.body).query.query);
  return new Response(JSON.stringify({ results: [], columns: [] }), { status: 200 });
};
const ASK = {
  'os-users': ['/api/os-users'],
  'os-traffic': ['/api/os-traffic?days=7'],
  'os-growth': ['/api/os-growth?by=month', '/api/os-growth?by=week'],
  'os-ai': ['/api/os-ai?days=7'],
  'os-detail': ['core', 'where', 'what', 'did', 'trip', 'widget', 'pagemap', 'share'].map((p) => '/api/os-detail?days=7&part=' + p)
    .concat('/api/os-detail?part=month&month=2026-11', '/api/os-detail?days=7&part=core&ch=search&isl=maui&dev=Mobile&rg=hawaii'),
};
let n = 0;
for (const [name, urls] of Object.entries(ASK)) {
  const { default: run } = await import(`../../netlify/functions/${name}.mjs`);
  for (const u of urls) {
    sent.length = 0;
    await run(new Request('https://oceansafety.app' + u), {});
    assert.ok(sent.length, u + ' asked for nothing');
    for (const q of sent) {
      const reads = (q.match(/FROM events/g) || []).length - (q.match(/WHERE event = 'team_device'/g) || []).length;
      const rules = q.split(NO_ROBOTS).length - 1;
      assert.ok(reads > 0 && rules >= 1, `${u}: a query counts the robots\n${q.slice(0, 400)}`);
      assert.equal(rules, reads, `${u}: ${reads} reads of the events and ${rules} times the rule\n${q.slice(0, 1200)}`);
      n++;
    }
  }
}

// 3. No counter keeps a list of its own.
const files = readdirSync(new URL('netlify/functions/', ROOT)).filter((f) => f.endsWith('.mjs')).map((f) => 'netlify/functions/' + f)
  .concat('scripts/embed_site_report.mjs');
let asks = 0;
for (const f of files) {
  const s = readFileSync(new URL(f, ROOT), 'utf8');
  if (!/HogQLQuery/.test(s)) continue;
  asks++;
  assert.ok(/import \{ NO_ROBOTS \} from/.test(s), f + ' does not use the shared rule');
  assert.ok(!/geoip_city_name, ''\) != /.test(s), f + ' has a list of its own');
}
assert.equal(asks, 6, 'counters found: ' + asks);
console.log(`robots: ok, ${OUT.length + IN.length} visitors, ${n} queries, ${asks} counters`);
