// The partner part of /api/os-detail: whose guests it counts, and that small counts never leave.
// Run: node tests/usage/partner.mjs
import assert from 'node:assert/strict';
import { monthWindow, partnerRef, partnerQueries, shape } from '../../netlify/functions/os-detail.mjs';

assert.equal(partnerRef('your-tours'), 'your-tours');
for (const bad of ['w-shop', "x' OR 1", 'A', '', null, 'a'.repeat(33)]) assert.equal(partnerRef(bad), null, String(bad));
const q = partnerQueries(monthWindow('2026-12', new Date('2027-01-01T18:00:00Z')), 'your-tours');
for (const k of Object.keys(q)) assert.ok(q[k].includes('ref=your-tours(&|#|$)') && !q[k].includes('undefined'), k);
assert.ok(q.links.includes("'google|g\\\\.page|goo\\\\.gl|tripadvisor'"), q.links);
const few = shape('partner', { links: [[42, 30, 9, 12]], before: [[0, 0, 0, 0]], beaches: [['A', 10, 20], ['B', 9, 50]], places: [], days: [] });
assert.deepEqual(few, { links: { guide: 42, thanks: 30, review: null, opened: 12 }, before: { guide: null, thanks: null, review: null, opened: null }, beaches: [['A', 10, 20]], places: [], days: [] });
console.log('partner report: ok');
