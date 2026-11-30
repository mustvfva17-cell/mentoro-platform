import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../public/logbooks/medical-oncology/index.html', import.meta.url), 'utf8');
const standaloneHtml = readFileSync(new URL('../vercel-logbooks/medical-oncology/index.html', import.meta.url), 'utf8');

assert.match(html, /MENTORO_LOGBOOK_MENTOR_REVIEW_RESULT/,
  'The runtime must retain mentor-review responses.');
assert.match(html, /get reviews\(\)\{return mentorHtmlReviews\}/,
  'The central runtime must expose mentor reviews to the shared progress layer.');
assert.match(html, /const idsBackfilled=applyStateObject\(msg\.state\);[\s\S]*?if\(idsBackfilled&&!recovery\)save\(\);/,
  'IDs backfilled from a cloud load must sync back to the cloud copy.');

// Inline-script syntax validation for both runtimes (excluding the shared Flow copy).
for (const [label, source] of [['central', html], ['standalone', standaloneHtml]]) {
  const scripts = [...source.matchAll(/<script\b(?![^>]*\bid="mentoro-flow-js")(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length >= 1, `${label} must contain inline scripts.`);
  scripts.forEach((match, index) => {
    assert.ok(match[1].trim(), `${label} script ${index + 1} must not be empty.`);
    new vm.Script(match[1], { filename: `medical-oncology-${label}-inline-${index + 1}.js` });
  });
  assert.ok(source.includes("function makeId(){"), `${label} must mint stable entry IDs.`);
  assert.ok(source.includes("o.id=existing?existing.id:makeId();if(kind==='session')"),
    `${label} entry forms must keep the existing ID on edit and mint one on create.`);
  assert.ok(source.includes("o.id=existing?existing.id:makeId();o.template=name;"),
    `${label} emergency forms must keep the existing ID on edit and mint one on create.`);
  assert.ok(source.includes("const base={id:makeId(),date:fd.get('date')"),
    `${label} quick-exposure entries must carry a stable ID.`);
  assert.ok(source.includes("id:base.id,kind:'procedure'") && source.includes("id:base.id,kind:'discussion'") &&
    source.includes("id:base.id,template:'Emergency case'") && source.includes("id:base.id,date:base.date,"),
    `${label} every quick-exposure write must reuse the entry ID.`);
  assert.ok(source.includes("if(typeof row.id!=='string'||!row.id.trim())row.id=makeId();"),
    `${label} must backfill IDs for entries saved before mentor review existed.`);
}

console.log('Medical Oncology runtime contract passed: mentor-review path, stable entry IDs, and inline script syntax for both runtimes.');
