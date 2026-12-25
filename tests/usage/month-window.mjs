// The month part of /api/os-detail: which days a monthly report counts, and what it is compared with.
// Run: node tests/usage/month-window.mjs
import assert from 'node:assert/strict';
import { monthWindow } from '../../netlify/functions/os-detail.mjs';

const at = (iso) => new Date(iso);
const win = (from, to, pFrom, pTo) => ({ from, to, pFrom, pTo });

// Still running: same days of the month before.
assert.deepEqual(monthWindow('2026-12', at('2026-12-24T20:45:00Z')), win('2026-12-01', '2026-12-24', '2026-11-01', '2026-11-24'));
// Finished: whole month against whole month.
assert.deepEqual(monthWindow('2026-12', at('2027-01-01T18:00:00Z')), win('2026-12-01', '2026-12-31', '2026-11-01', '2026-11-30'));
// March 30 has no match in February.
assert.deepEqual(monthWindow('2027-03', at('2027-03-30T20:00:00Z')), win('2027-03-01', '2027-03-30', '2027-02-01', '2027-02-28'));
// Hawaii has not reached December yet, although UTC has.
assert.equal(monthWindow('2026-12', at('2026-12-01T05:00:00Z')), null);
// Not a month.
for (const bad of ['2026-13', '2026-1', "2026-12' OR 1", '', null]) assert.equal(monthWindow(bad), null);
console.log('month window: ok');
