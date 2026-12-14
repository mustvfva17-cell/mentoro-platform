// The public application form is unauthenticated: without a per-client limit one caller can
// spend the shared quota. This contract keeps the limiter wired and generous - a limit so low
// that a real applicant could hit it is a product bug, not a safety feature.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const fail = (message) => {
  console.error(`Public rate-limit contract failed: ${message}`);
  process.exit(1);
};

const dir = join(process.cwd(), 'supabase', 'migrations');
const files = readdirSync(dir).filter((name) => name.endsWith('.sql')).sort();
const sql = files.map((name) => readFileSync(join(dir, name), 'utf8')).join('\n');

if (!/create\s+table\s+(if not exists\s+)?public\.public_endpoint_rate_limits/i.test(sql)) {
  fail('no migration creates public.public_endpoint_rate_limits');
}
if (!/create\s+or\s+replace\s+function\s+public\.consume_public_endpoint_attempt\s*\(/i.test(sql)) {
  fail('no migration defines public.consume_public_endpoint_attempt');
}
if (!/grant\s+execute\s+on\s+function\s+public\.consume_public_endpoint_attempt[^;]*to\s+service_role/i.test(sql)) {
  fail('the limiter is not granted to service_role');
}
if (/grant\s+execute\s+on\s+function\s+public\.consume_public_endpoint_attempt[^;]*to\s+(anon|authenticated|public)/i.test(sql)) {
  fail('the limiter is granted to a client role; only the server may spend a client quota');
}

const fn = readFileSync(join(process.cwd(), 'supabase', 'functions', 'mentoro-intake', 'index.ts'), 'utf8');
if (!/rpc\/consume_public_endpoint_attempt/.test(fn)) {
  fail('the application endpoint never calls the limiter');
}
if (!/error:\s*"rate_limited"/.test(fn)) {
  fail('the application endpoint does not answer a limited client distinctly');
}

const limits = [...fn.matchAll(/(\w+):\s*\{\s*max:\s*(\d+),\s*window:\s*(\d+)\s*\}/g)]
  .map(([, key, max, window]) => ({ key, max: Number(max), window: Number(window) }));
if (!limits.length) fail('no limits are declared in the application endpoint');

const floors = { ip: 20, email: 5 };
for (const limit of limits) {
  const floor = floors[limit.key];
  if (floor === undefined) continue;
  if (limit.max < floor) {
    fail(`${limit.key} limit of ${limit.max} per ${limit.window}s is tighter than the ${floor} floor a real applicant needs`);
  }
  if (limit.window > 86400) fail(`${limit.key} window of ${limit.window}s is longer than a day`);
}

console.log(`Public rate-limit contract passed: ${limits.map((l) => `${l.key} ${l.max}/${l.window}s`).join(', ')}.`);
