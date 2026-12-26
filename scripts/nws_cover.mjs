// The shared surf alert rule for the Python page writer. Reads {now, features, beaches:{key:{zone,facing,isl}}}
// on stdin and prints {key: {ev, from, to, end}} for each beach an alert covers now, or in the next 24 hours.
// Prints null when the alerts answer cannot be read, which is not the same as no alert.
import { readFileSync } from 'node:fs';
import { nwsRead, nwsFind } from '../netlify/functions/data/nws_surf.mjs';
const q = JSON.parse(readFileSync(0, 'utf8')), now = Date.parse(q.now), list = nwsRead({ features: q.features });
const out = {};
if (list) for (const [k, b] of Object.entries(q.beaches)) {
  const a = nwsFind(list, b, now) || nwsFind(list, b, now, now + 864e5);
  if (a) out[k] = { ev: a.ev, from: a.from, to: a.to, end: a.end, now: a.from <= now };
}
console.log(JSON.stringify(list ? out : null));
