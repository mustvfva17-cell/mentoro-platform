import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

// The committed totals file must match what the logbooks' own content.json files say. A content
// change that forgets to regenerate it would leave every trainee's progress meter dividing by a
// stale number, which is worse than showing no percentage at all.

const root = new URL('../', import.meta.url);
const logbooks = new URL('public/logbooks/', root);
const expected = {};
for (const entry of readdirSync(logbooks, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const file = new URL(`${entry.name}/content.json`, logbooks);
  if (!existsSync(file)) continue;
  const content = JSON.parse(readFileSync(file, 'utf8'));
  const trackable = (content.roadmap || []).filter((row) => Array.isArray(row) && row[1] && row[1] !== '—');
  if (trackable.length) expected[entry.name] = trackable.length;
}
const committed = JSON.parse(readFileSync(new URL('public/curriculum-totals.json', root), 'utf8'));
assert.deepEqual(committed, expected,
  'public/curriculum-totals.json is stale: run node scripts/build-curriculum-totals.mjs');
console.log(`Curriculum totals contract passed: ${Object.keys(expected).length} specialties match their content.json`);
