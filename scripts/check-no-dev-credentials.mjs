import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// No Development Supabase URL, key or pinned preview branch may ship in client or API code.
const banned = [/ocsgokwtfwhgeintsokr/, /sb_publishable_9Za7C/, /fix\/licensed-pilot-followups/, /licensed-pilot-142a3e/];
const roots = ['src', 'api', 'public', 'vercel-logbooks', 'shared'];
const skip = new Set(['node_modules', 'dist']);
const hits = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) { walk(path); continue; }
    if (!/\.(m?js|html|json|css|webmanifest)$/.test(name)) continue;
    const text = readFileSync(path, 'utf8');
    if (banned.some((re) => re.test(text))) hits.push(path);
  }
};
for (const root of roots) { try { walk(root); } catch { /* optional root */ } }
assert.deepEqual(hits, [], `Development credentials or pinned preview branch found in: ${hits.join(', ')}`);
console.log('No Development Supabase credentials ship in client or API code.');
