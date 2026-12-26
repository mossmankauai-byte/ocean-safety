// The island every /sales panel counts an event under. Run: node tests/usage/island.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ISLAND } from '../../netlify/functions/data/island_sql.mjs';

const { beaches } = JSON.parse(readFileSync(new URL('../../netlify/functions/data/beaches.json', import.meta.url)));
const arm = (id) => ISLAND.split('\n').find((l) => l.includes(`'${id}'`));
// Every beach is listed once, on its own island, and an id never sits on two islands.
assert.equal(new Set(beaches.map((b) => b.id)).size, beaches.length);
for (const b of beaches) {
  assert.ok(arm(b.id)?.trim().endsWith(`'${b.island}',`), `${b.id} should count on ${b.island}`);
}
// The app's own word comes first, then the beach, then the address.
assert.ok(ISLAND.indexOf('app_island') < ISLAND.indexOf("'kaanapali'"));
assert.ok(ISLAND.indexOf("'kaanapali'") < ISLAND.indexOf('island=maui'));
// The app sends the island with every view.
const app = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
assert.ok(app.includes('app_island: (window.ACTIVE && window.ACTIVE.slug)'));
console.log(`island: ok, ${beaches.length} beaches`);
