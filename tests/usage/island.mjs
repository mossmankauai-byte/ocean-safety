// The island every /sales panel counts an event under. Run: node tests/usage/island.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ISLAND, TYPE } from '../../netlify/functions/data/island_sql.mjs';

const DATA = JSON.parse(readFileSync(new URL('../../netlify/functions/data/beaches.json', import.meta.url)));
const { beaches } = DATA;
const arm = (id) => ISLAND.split('\n').find((l) => l.includes(`'${id}'`));
// Every beach is listed once, on its own island, and an id never sits on two islands.
assert.equal(new Set(beaches.map((b) => b.id)).size, beaches.length);
for (const b of beaches) {
  assert.ok(arm(`beach:${b.id}`)?.trim().endsWith(`'${b.island}',`), `${b.id} should count on ${b.island}`);
}
// So do trails, rip currents, markets and activities, and a hazard beach is its own type.
for (const [kind, k] of [['channel', 'channels'], ['hike', 'trails'], ['market', 'markets'], ['act', 'activities']]) {
  for (const p of DATA[k]) assert.ok(arm(`${kind}:${p.id}`)?.trim().endsWith(`'${p.island}',`), `${p.id} should count on ${p.island}`);
}
for (const b of beaches) assert.equal(TYPE.includes(`'beach:${b.id}'`), b.hazard_only, b.id);
// The app's own word comes first, then the beach, then the address.
assert.ok(ISLAND.indexOf('app_island') < ISLAND.indexOf("'beach:kaanapali'"));
assert.ok(ISLAND.indexOf("'beach:kaanapali'") < ISLAND.indexOf('island=maui'));
// The app sends the island with every view.
const app = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
assert.ok(app.includes('app_island: (window.ACTIVE && window.ACTIVE.slug)'));
console.log(`island: ok, ${beaches.length} beaches`);
