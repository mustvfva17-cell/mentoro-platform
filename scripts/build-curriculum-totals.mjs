import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';

// The portal shows each logbook's roadmap total next to the trainee's progress. That total lives
// in the logbook's own content.json, but since the device gate those files answer 403 to a browser
// that has not opened that logbook yet, so the meter had no denominator on a first visit and the
// card said "the curriculum plan is not loaded".
//
// This writes one small public file of specialty -> item count, outside /logbooks/, so the portal
// can read the totals without touching the gate. Regenerate it whenever a content.json changes;
// check:contracts fails when the committed file is stale.

const root = new URL('../', import.meta.url);
const logbooks = new URL('public/logbooks/', root);
const totals = {};
for (const entry of readdirSync(logbooks, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const file = new URL(`${entry.name}/content.json`, logbooks);
  if (!existsSync(file)) continue;
  const content = JSON.parse(readFileSync(file, 'utf8'));
  const trackable = (content.roadmap || []).filter((row) => Array.isArray(row) && row[1] && row[1] !== '—');
  if (trackable.length) totals[entry.name] = trackable.length;
}
const target = new URL('public/curriculum-totals.json', root);
writeFileSync(target, JSON.stringify(totals, null, 2) + '\n');
console.log(`curriculum totals: ${Object.keys(totals).length} specialties`);
