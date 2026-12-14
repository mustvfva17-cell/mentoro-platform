// The queue accept resolved the next approved doctor and then threw it away: the enrollment it
// created carried no mentor, and nothing failed loudly. This contract keeps the two halves that
// make the assignment real - the RPC stamps the mentor it resolved, and the enrollment constraint
// lets a DIRECT row carry one - from drifting apart again.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(process.cwd(), 'supabase', 'migrations');
const files = readdirSync(dir).filter((name) => name.endsWith('.sql')).sort();

const fail = (message) => {
  console.error(`Intake accept/mentor contract failed: ${message}`);
  process.exit(1);
};

const bodies = files.map((name) => ({ name, sql: readFileSync(join(dir, name), 'utf8') }));

const functionHeader = /create\s+or\s+replace\s+function\s+public\.admin_decide_application\s*\(/i;
let accept = null;
for (const file of bodies) {
  const at = file.sql.search(functionHeader);
  if (at >= 0) accept = { name: file.name, sql: file.sql.slice(at) };
}
if (!accept) fail('no migration defines public.admin_decide_application');

if (!/UPDATE\s+public\.training_enrollments/i.test(accept.sql)) {
  fail(`${accept.name} decides an application without touching the enrollment it creates`);
}
if (!/mentor_profile_id\s*=\s*v_mentor/i.test(accept.sql)) {
  fail(`${accept.name} does not stamp the resolved mentor on the enrollment`);
}
if (!/kind\s*=\s*'DIRECT'/i.test(accept.sql)) {
  fail(`${accept.name} does not scope the mentor stamp to the DIRECT enrollment it just created`);
}

const constraintName = /training_enrollments_kind_requires_mentored_fields/gi;
let constraint = null;
for (const file of bodies) {
  if (constraintName.test(file.sql)) {
    constraintName.lastIndex = 0;
    const at = file.sql.search(/add\s+constraint\s+training_enrollments_kind_requires_mentored_fields/i);
    if (at >= 0) constraint = { name: file.name, sql: file.sql.slice(at) };
  }
}
if (!constraint) fail('no migration defines training_enrollments_kind_requires_mentored_fields');

const direct = constraint.sql.split(/kind\s*=\s*'DIRECT'/i)[1] || '';
if (/mentor_profile_id\s+IS\s+NULL/i.test(direct.split(';')[0])) {
  fail(`${constraint.name} still forbids a mentor on a DIRECT enrollment, so the accept cannot assign one`);
}

console.log('Intake accept/mentor contract passed: the accept stamps the mentor it resolved, and a DIRECT enrollment may carry it.');
