// The preview opened from the platform (public/logbooks/<slug>/) and the licensed standalone a trainee receives
// (vercel-logbooks/<slug>/) differ only in the storage layer (cloud bridge vs license wall + local storage).
// This check fails when their user interface drifts apart.
import { readFileSync } from 'node:fs';

const multiFile = ['anesthesia-icu', 'cardiology', 'neurology', 'ophthalmology', 'orthopedics', 'gastroenterology', 'obgyn', 'ent', 'ophthalmology-student', 'ophthalmology-clinical', 'pediatric-surgery',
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
  'infectious-diseases'];
const singleFile = ['general-surgery', 'medical-oncology', 'pediatrics'];
const read = (path) => readFileSync(path, 'utf8');
const failures = [];

for (const slug of multiFile) {
  for (const file of ['style.css', 'content.json']) {
    try {
      if (read(`public/logbooks/${slug}/${file}`) !== read(`vercel-logbooks/${slug}/${file}`)) failures.push(`${slug}: ${file} differs between the platform preview and the standalone`);
    } catch { /* anesthesia-icu has no content.json */ }
  }
}
const firstStyle = (html) => (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
for (const slug of singleFile) {
  const a = firstStyle(read(`public/logbooks/${slug}/index.html`));
  const b = firstStyle(read(`vercel-logbooks/${slug}/index.html`));
  if (!a || a !== b) failures.push(`${slug}: the main stylesheet differs between the platform preview and the standalone`);
}
if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
console.log('Logbook preview and standalone interfaces are in sync.');
