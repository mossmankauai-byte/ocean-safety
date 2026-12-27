// The shared surf alert rule for the Python page writer. Reads {now, features, beaches:{key:{zone,facing,isl}}}
// on stdin and prints {key: {ev, from, to, end}} for each beach an alert covers now, or in the next 24 hours. next is
// the alert that follows the one in force there: {ev, to, end}. Two of one kind in a row count as one that lasts longer.
// Prints null when the alerts answer cannot be read, which is not the same as no alert.
import { readFileSync } from 'node:fs';
import { nwsRead, nwsFind, nwsSoon, nwsNext } from '../netlify/functions/data/nws_surf.mjs';
const q = JSON.parse(readFileSync(0, 'utf8')), now = Date.parse(q.now), list = nwsRead({ features: q.features });
const out = {};
if (list) for (const [k, b] of Object.entries(q.beaches)) {
  const a = nwsFind(list, b, now) || nwsSoon(list, b, now, now + 864e5), on = a && a.from <= now;
  if (!a) continue;
  const n = on ? nwsNext(list, a, b) : null, one = n && n.ev === a.ev;
  out[k] = { ev: a.ev, from: a.from, to: one ? n.to : a.to, end: one ? n.end : a.end, now: on };
  if (n && !one) out[k].next = { ev: n.ev, to: n.to, end: n.end };
}
console.log(JSON.stringify(list ? out : null));
