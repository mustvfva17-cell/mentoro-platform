import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Drift guard for the logbook trees that are deployed from this repository:
//   public/logbooks/<specialty>/    integrated with the platform (cloud sync through the opener bridge)
//   vercel-logbooks/<specialty>/    standalone licensed, local-first deployments
// app.js and index.html differ on purpose between the two trees (bridge boot vs. licensed boot), so only
// files that must stay byte-identical are compared here. If a divergence is intentional, document it in
// docs/ and remove the file from the lists below in the same pull request.

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
const digest = (path) => createHash('sha256').update(read(path)).digest('hex');

function assertIdentical(canonical, copies, label) {
  const expected = digest(canonical);
  for (const copy of copies) {
    assert.equal(
      digest(copy),
      expected,
      `${label}: ${copy} differs from ${canonical}. Update every copy in the same pull request.`
    );
    console.log(`✓ ${copy} matches ${canonical}`);
  }
}

const standaloneProjects = [
  'anesthesia-icu',
  'cardiology',
  'general-surgery',
  'medical-oncology',
  'neurology',
  'ophthalmology',
  'orthopedics',
  'gastroenterology',
  'obgyn',
  'ent',
  'ophthalmology-student',
  'ophthalmology-clinical',
  'pediatric-surgery',
  'pediatrics',
  'dermatology',
  'emergency-medicine',
  'urology',
  'psychiatry',
  'radiology',
  'nephrology',
  'pulmonology',
  'endocrinology-and-diabetes',
  'rheumatology',
  'hematology',
  'infectious-diseases',
  'neurosurgery',
  'cardiothoracic-surgery',
  'vascular-surgery'
];

// 1. Licensing runtime (activation, device binding, offline grace). The standalone copies carry the
//    one-phone policy that the database enforces; every other copy must match them exactly.
assertIdentical(
  'vercel-logbooks/cardiology/shared/license-runtime.js',
  [
    'vercel-logbooks/anesthesia-icu/shared/license-runtime.js',
    'vercel-logbooks/neurology/shared/license-runtime.js',
    'vercel-logbooks/ophthalmology/shared/license-runtime.js',
    'vercel-logbooks/orthopedics/shared/license-runtime.js',
    'vercel-logbooks/gastroenterology/shared/license-runtime.js',
    'vercel-logbooks/obgyn/shared/license-runtime.js',
    'vercel-logbooks/ent/shared/license-runtime.js',
    'vercel-logbooks/ophthalmology-student/shared/license-runtime.js',
    'vercel-logbooks/ophthalmology-clinical/shared/license-runtime.js',
    'vercel-logbooks/pediatric-surgery/shared/license-runtime.js',
    'public/logbooks/shared/license-runtime.js',
    'public/logbooks/anesthesia-icu/license-runtime.js',
    'vercel-logbooks/dermatology/shared/license-runtime.js',
    'vercel-logbooks/urology/shared/license-runtime.js',
    'vercel-logbooks/psychiatry/shared/license-runtime.js',
    'vercel-logbooks/radiology/shared/license-runtime.js',
    'vercel-logbooks/nephrology/shared/license-runtime.js',
    'vercel-logbooks/pulmonology/shared/license-runtime.js',
    'vercel-logbooks/endocrinology-and-diabetes/shared/license-runtime.js',
    'vercel-logbooks/rheumatology/shared/license-runtime.js',
    'vercel-logbooks/hematology/shared/license-runtime.js',
    'vercel-logbooks/infectious-diseases/shared/license-runtime.js',
    'vercel-logbooks/neurosurgery/shared/license-runtime.js',
    'vercel-logbooks/cardiothoracic-surgery/shared/license-runtime.js',
    'vercel-logbooks/vascular-surgery/shared/license-runtime.js'
  ],
  'Licensing runtime'
);

// 2. Licensing stylesheet.
assertIdentical(
  'vercel-logbooks/cardiology/shared/license.css',
  [
    'vercel-logbooks/anesthesia-icu/shared/license.css',
    'vercel-logbooks/neurology/shared/license.css',
    'vercel-logbooks/ophthalmology/shared/license.css',
    'vercel-logbooks/orthopedics/shared/license.css',
    'vercel-logbooks/gastroenterology/shared/license.css',
    'vercel-logbooks/obgyn/shared/license.css',
    'vercel-logbooks/ent/shared/license.css',
    'vercel-logbooks/ophthalmology-student/shared/license.css',
    'vercel-logbooks/ophthalmology-clinical/shared/license.css',
    'vercel-logbooks/pediatric-surgery/shared/license.css',
    'public/logbooks/shared/license.css',
    'public/logbooks/anesthesia-icu/license.css',
    'vercel-logbooks/dermatology/shared/license.css',
    'vercel-logbooks/urology/shared/license.css',
    'vercel-logbooks/psychiatry/shared/license.css',
    'vercel-logbooks/radiology/shared/license.css',
    'vercel-logbooks/nephrology/shared/license.css',
    'vercel-logbooks/pulmonology/shared/license.css',
    'vercel-logbooks/endocrinology-and-diabetes/shared/license.css',
    'vercel-logbooks/rheumatology/shared/license.css',
    'vercel-logbooks/hematology/shared/license.css',
    'vercel-logbooks/infectious-diseases/shared/license.css',
    'vercel-logbooks/neurosurgery/shared/license.css',
    'vercel-logbooks/cardiothoracic-surgery/shared/license.css',
    'vercel-logbooks/vascular-surgery/shared/license.css'
  ],
  'Licensing stylesheet'
);

// 3. Clinical content and styling mirrored between both trees.
const mirrored = {
  'anesthesia-icu': ['style.css', 'mentoro_logo.svg'],
  cardiology: ['content.json', 'style.css'],
  neurology: ['content.json', 'style.css'],
  ophthalmology: ['content.json', 'style.css'],
  orthopedics: ['content.json', 'style.css'],
  gastroenterology: ['content.json', 'style.css'],
  obgyn: ['content.json', 'style.css'],
  ent: ['content.json', 'style.css'],
  'ophthalmology-student': ['content.json', 'style.css'],
  'neurosurgery': ['content.json', 'style.css'],
  'cardiothoracic-surgery': ['content.json', 'style.css'],
  'vascular-surgery': ['content.json', 'style.css']
};
for (const [specialty, files] of Object.entries(mirrored)) {
  for (const file of files) {
    assertIdentical(
      `public/logbooks/${specialty}/${file}`,
      [`vercel-logbooks/${specialty}/${file}`],
      `${specialty} mirrored file`
    );
  }
}

// 4. Baseline response headers: the platform and every standalone logbook project use the same set.
// Only the `headers` section is shared. The platform's vercel.json also carries its own `crons` (the keep-alive),
// which the standalone projects must not have.
// A standalone project may add its own routes (for example the General Surgery service worker and manifest),
// so only the catch-all baseline entry is compared.
const headersOf = (path) => JSON.stringify(
  JSON.parse(read(path).toString('utf8')).headers.filter((entry) => entry.source === '/(.*)')
);
for (const specialty of standaloneProjects) {
  const copy = `vercel-logbooks/${specialty}/vercel.json`;
  assert.equal(
    headersOf(copy),
    headersOf('vercel.json'),
    `Baseline security headers: ${copy} differs from vercel.json. Update every copy in the same pull request.`
  );
  console.log(`✓ ${copy} headers match vercel.json`);
}

// 5. License service configuration endpoint. Each standalone project ships its own copy of the function;
//    a change (for example removing an environment override) must reach all of them.
assertIdentical(
  'vercel-logbooks/cardiology/api/license/config.mjs',
  standaloneProjects
    .filter((specialty) => specialty !== 'cardiology')
    .map((specialty) => `vercel-logbooks/${specialty}/api/license/config.mjs`),
  'License configuration endpoint'
);

console.log('Logbook copy synchronisation contract passed.');
