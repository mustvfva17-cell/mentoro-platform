import { readFile, readdir } from 'node:fs/promises';

// The certificate divides logged roadmap items by the size of the curriculum, and that
// size lives in each logbook's content.json, not in the database. The migration copies
// the number in so the RPC never has to trust a browser. This check keeps the copy
// honest: every catalogue has a row, every row matches the file, and no row is stale.

const migrationDirectory = new URL('../supabase/migrations/', import.meta.url);
const logbooksDirectory = new URL('../public/logbooks/', import.meta.url);
const migrationFiles = (await readdir(migrationDirectory))
  .filter((file) => file.endsWith('.sql'))
  .sort();

const seeded = new Map();
for (const file of migrationFiles) {
  const source = await readFile(new URL(file, migrationDirectory), 'utf8');
  for (const block of source.matchAll(/FROM \(VALUES([\s\S]*?)\) AS c\(path, total\)/g)) {
    for (const match of block[1].matchAll(/\('\/logbooks\/([a-z0-9-]+)\/index\.html',\s*(\d+)\)/g)) {
      seeded.set(match[1], Number(match[2]));
    }
  }
}

if (seeded.size === 0) {
  throw new Error('Curriculum roadmap seed was not found in any migration.');
}

const entries = await readdir(logbooksDirectory, { withFileTypes: true });
const catalogues = new Map();

for (const entry of entries) {
  if (!entry.isDirectory() || entry.name === 'shared') continue;
  const contentUrl = new URL(`${entry.name}/content.json`, logbooksDirectory);
  let content;
  try {
    content = JSON.parse(await readFile(contentUrl, 'utf8'));
  } catch (error) {
    continue; // a logbook without a content.json has no roadmap catalogue
  }
  const roadmap = Array.isArray(content.roadmap) ? content.roadmap : [];
  const trackable = roadmap.filter((row) => Array.isArray(row) && row[1] && row[1] !== '—');
  catalogues.set(entry.name, trackable.length);
}

const problems = [];

for (const [slug, total] of catalogues) {
  if (!seeded.has(slug)) {
    problems.push(`${slug}: content.json has ${total} trackable roadmap items but the migration seeds no total.`);
    continue;
  }
  if (seeded.get(slug) !== total) {
    problems.push(`${slug}: migration seeds ${seeded.get(slug)}, content.json has ${total}.`);
  }
}

for (const slug of seeded.keys()) {
  if (!catalogues.has(slug)) {
    problems.push(`${slug}: migration seeds a total but no content.json catalogue was found.`);
  }
}

if (problems.length) {
  throw new Error(`Curriculum roadmap totals are out of step:\n  ${problems.join('\n  ')}`);
}

console.log(
  `Curriculum roadmap totals match: ${catalogues.size} catalogues, ${seeded.size} seeded values.`
);
