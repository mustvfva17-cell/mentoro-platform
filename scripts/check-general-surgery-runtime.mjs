import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../public/logbooks/general-surgery/index.html', import.meta.url), 'utf8');

assert.match(html, /onclick="exportLogbook\(\)">Export backup/,
  'General Surgery must expose the JSON backup action.');
assert.match(html, /function exportLogbook\(\)/,
  'General Surgery must implement its JSON backup action.');
assert.match(html, /data:currentCloudState\(\)/,
  'Backups must reflect the current in-memory logbook state.');
assert.match(html, /if\(readonlyMode\)\{[\s\S]*?Backup export is unavailable in read-only review views\./,
  'Backup export must be blocked in read-only review views.');
assert.doesNotMatch(html, /logbookInstanceId/,
  'Portable backups must not expose internal logbook instance IDs.');

const readOnlyGuard = html.match(/function applyReadOnlyMode\(\)\{([\s\S]*?)\n\}/)?.[1] || '';
assert.ok(readOnlyGuard && !readOnlyGuard.includes('/export/i.test(inline)'),
  'Read-only mode must disable backup export controls.');

assert.match(html, /instanceId&&window\.opener&&!htmlCloudReady/,
  'A connected logbook must not export before cloud state finishes loading.');
assert.match(html, /MENTORO_LOGBOOK_READY/,
  'The runtime must retain the parent-window cloud handshake.');
assert.match(html, /MENTORO_LOGBOOK_STATE_CHANGED/,
  'The runtime must retain the cloud save bridge.');
assert.match(html, /MENTORO_LOGBOOK_LOAD_STATE/,
  'The runtime must retain cloud state loading.');
assert.match(html, /MENTORO_LOGBOOK_MENTOR_REVIEW_RESULT/,
  'The runtime must retain mentor-review responses.');
assert.match(html, /if\(readonlyMode\)return;/,
  'Read-only mode must continue to block local save mutations.');

assert.match(html, /get reviews\(\)\{return mentorHtmlReviews\}/,
  'The central runtime must expose mentor reviews to the shared progress layer.');
assert.match(html, /const idsBackfilled=applyStateObject\(incoming\);[\s\S]*?if\(idsBackfilled&&!recovery\)save\(\);/,
  'IDs backfilled from a cloud load must sync back to the cloud copy.');

console.log('General Surgery runtime contract passed: backup export and cloud bridge are present.');


// The standalone Vercel deployment has its own HTML copy and inline scripts.
// Keep it in syntax validation; the public/ runtime check alone does not cover it.
const standaloneHtml = readFileSync(new URL('../vercel-logbooks/general-surgery/index.html', import.meta.url), 'utf8');
// External scripts (the offline service worker registration) are not inline code and are tested by test-general-surgery-pwa.mjs.
// The shared MENTORO Flow mobile layer is inlined by scripts/sync-logbook-flow.mjs and verified there.
const standaloneScripts = [...standaloneHtml.matchAll(/<script\b(?![^>]*\bid="mentoro-flow-js")(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
assert.equal(standaloneScripts.length, 2,
  'The standalone General Surgery page must keep its license runtime and app scripts.');
standaloneScripts.forEach((match, index) => {
  assert.ok(match[1].trim(), `Standalone script ${index + 1} must not be empty.`);
  new vm.Script(match[1], { filename: `general-surgery-inline-${index + 1}.js` });
});
assert.doesNotMatch(standaloneHtml, /onclick=&quot;openModal/,
  'Standalone Add buttons must use executable, unescaped inline handlers.');
const standaloneMenuStart = standaloneHtml.indexOf('id="moreSheet"');
assert.ok(standaloneMenuStart >= 0 &&
  standaloneHtml.indexOf('data-view="roadmap"', standaloneMenuStart) > standaloneMenuStart,
  'The standalone mobile menu must provide a Roadmap shortcut.');

console.log('Standalone General Surgery scripts passed syntax validation.');

for (const [label, source] of [['central', html], ['standalone', standaloneHtml]]) {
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
  assert.ok(source.includes('.modal-body input[type="checkbox"]'),
    `${label} General Surgery forms must size checkbox controls independently from text inputs.`);
  assert.ok(source.includes('.modal-body input[type="radio"]'),
    `${label} General Surgery forms must size radio controls independently from text inputs.`);
  assert.ok(source.includes('min-width:18px;') && source.includes('min-height:18px;'),
    `${label} General Surgery choices must retain compact, touch-friendly control dimensions.`);
  assert.ok(source.includes('grid-template-columns:minmax(108px,.72fr) minmax(0,1.7fr)'),
    `${label} General Surgery mobile forms must keep Save and Cancel actions inside the sheet.`);
}


assert.match(standaloneHtml, /startsWith\(["']mentoro-surgery-git-fix-general-surgery-["']\)/,
  'The standalone license-free preview must be restricted to this General Surgery PR preview hostname.');
assert.match(standaloneHtml, /const previewMode = isGeneralSurgeryUiPreview && pageParams\.get\(["']mode["']\) === ["']preview["']/,
  'The standalone local-only preview must require an explicit preview mode query on its allowed host.');
assert.match(standaloneHtml, /const licensedMode = !previewMode;/,
  'All standalone hosts outside the allowlisted preview must keep license activation enabled.');
assert.doesNotMatch(standaloneHtml, /const licensedMode = true;/,
  'The standalone runtime must not hard-code license activation in the preview build.');

console.log('General Surgery mobile form layout contract passed for both HTML runtimes.');

