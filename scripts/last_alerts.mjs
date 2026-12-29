// Writes netlify/functions/data/last_alerts.json: the alerts the daily job has just read, trimmed as /api/wx?k=alerts sends them.
// That function hands them on while the Weather Service's own feed does not answer (alerts() in netlify/functions/wx.mjs).
//
//   node scripts/last_alerts.mjs [file] < list.json      list.json: { at, features }, the features as api.weather.gov gave them
//
// scripts/prerender_conditions.py runs it, tests/nws/last_alerts.mjs with a file of its own. A list that cannot be read leaves the
// file as it was.
import { readFileSync, writeFileSync } from 'node:fs';
import { trimAlerts } from '../netlify/functions/wx.mjs';

const q = JSON.parse(readFileSync(0, 'utf8')), at = new Date(q.at || NaN), list = isNaN(at) ? null : trimAlerts(q, at.toISOString());
if (!list) { console.error('last_alerts: not a list of alerts with its time, nothing written'); process.exit(1); }
writeFileSync(process.argv[2] || new URL('../netlify/functions/data/last_alerts.json', import.meta.url), JSON.stringify(list, null, 1) + '\n');
console.log(`last_alerts: ${list.features.length} kept, read ${list.at}`);
