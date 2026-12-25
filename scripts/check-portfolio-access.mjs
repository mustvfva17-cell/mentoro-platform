// The Portfolio RPC is owner-only. This reads the migrations in order and fails if the effective
// grants ever let anon (or PUBLIC) execute it, if it stops being SECURITY DEFINER with an empty
// search_path, if it takes a caller-supplied argument, or if it stops scoping to auth.uid().
// It is a static contract: it reads what the migrations say, not the live database.
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../supabase/migrations/', import.meta.url);
const files = readdirSync(dir).filter((name) => name.endsWith('.sql')).sort();
const FN = 'public.get_my_portfolio';
const problems = [];

let defined = false;
let secdef = false;
let emptySearchPath = false;
let scopesToUid = false;
let takesArgs = true;
const grants = { public: false, anon: false, authenticated: false };

const roles = (text) => text.split(',').map((r) => r.trim().toLowerCase()).filter(Boolean);

for (const name of files) {
  const sql = readFileSync(new URL(name, dir), 'utf8');

  const def = sql.match(/create or replace function\s+public\.get_my_portfolio\s*\(([^)]*)\)([\s\S]*?)\$\$/i);
  if (def) {
    defined = true;
    takesArgs = def[1].trim().length > 0;
    const head = def[2];
    secdef = /security definer/i.test(head);
    emptySearchPath = /set\s+search_path\s*(=|to)\s*''/i.test(head);
    scopesToUid = /auth\.uid\(\)/i.test(sql.slice(def.index));
  }

  for (const m of sql.matchAll(/revoke\s+all\s+on\s+function\s+public\.get_my_portfolio\s*\(\s*\)\s+from\s+([^;]+);/gi)) {
    for (const role of roles(m[1])) if (role in grants) grants[role] = false;
  }
  for (const m of sql.matchAll(/grant\s+execute\s+on\s+function\s+public\.get_my_portfolio\s*\(\s*\)\s+to\s+([^;]+);/gi)) {
    for (const role of roles(m[1])) if (role in grants) grants[role] = true;
  }
}

if (!defined) problems.push('no migration defines public.get_my_portfolio()');
if (takesArgs) problems.push('get_my_portfolio() takes an argument; it must be scoped to auth.uid() only');
if (!secdef) problems.push('get_my_portfolio() is not SECURITY DEFINER');
if (!emptySearchPath) problems.push("get_my_portfolio() does not pin search_path to ''");
if (!scopesToUid) problems.push('get_my_portfolio() does not reference auth.uid()');
if (grants.public) problems.push('PUBLIC can execute get_my_portfolio()');
if (grants.anon) problems.push('anon can execute get_my_portfolio()');
if (!grants.authenticated) problems.push('authenticated cannot execute get_my_portfolio()');

if (problems.length) {
  console.error('MENTORO portfolio access check FAILED:\n  - ' + problems.join('\n  - '));
  process.exit(1);
}
console.log('MENTORO portfolio access check passed: owner only, SECURITY DEFINER, empty search_path, auth.uid() scoped.');
