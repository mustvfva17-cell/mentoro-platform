import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

// Regression test for the logbook <-> workspace bridge when the workspace tab is reloaded while a
// logbook window stays open (docs/SYSTEM_REVIEW.md, finding 1). The workspace is simulated by
// tests/browser/logbook-bridge-parent-stub.html, which replicates the silent drop in src/main.js;
// the logbook is the real public/logbooks/<specialty> page (default cardiology; pass the slug as the
// first argument, e.g. `node scripts/test-logbook-bridge-reload.mjs neurology`). Each scenario runs in its own browser
// context, so they cannot influence each other.
//
// Covered: no false "saved" status, a visible warning, the edit surviving the next open, the
// "cloud changed elsewhere" conflict (restore / keep), PostgreSQL jsonb key reordering, a save that
// landed without its acknowledgement, and a healthy workspace (no regression).

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicRoot = resolve(projectRoot, 'public');
const stubFile = resolve(projectRoot, 'tests/browser/logbook-bridge-parent-stub.html');
const SLUG = process.argv[2] || process.env.MENTORO_BRIDGE_TEST_LOGBOOK || 'cardiology';
if (!/^[a-z][a-z0-9-]*$/.test(SLUG)) throw new Error(`invalid logbook slug: ${SLUG}`);

// Per-logbook adapters. The scenarios are the same for every logbook; only how a field is edited, how it is read
// back, and the exact status strings differ. Add an entry here (and keep the cloud-save contract identical:
// a visible "Not saved to the cloud" error, an unsynced marker, a recovery/conflict notice) when porting the fix.
// The local copy of the whole state, read from localStorage inside the page (self-contained arrow function).
const defaultReadLocalState = (prefix) => JSON.parse(localStorage.getItem(prefix + 'state'));
const cardiologyAdapter = {
  storagePrefix: (instance, slug) => `mentoro_training_${instance}_${slug}_`,
  // The two reflection fields used as the "acknowledged baseline" and the "orphaned" edit.
  baselineField: 'confident',
  orphanField: 'limited',
  savedText: 'Saved to secure cloud',
  connectedPattern: /Secure cloud logbook connected|Saved to secure cloud/,
  async edit(child, field, text) {
    await child.click('[data-view="progress"]');
    await child.fill(`textarea[name="${field}"]`, text);
    await child.click('#reflectionForm button[type="submit"]');
  },
  async read(child, field) {
    await child.click('[data-view="progress"]');
    return child.inputValue(`textarea[name="${field}"]`);
  },
  // Apply a change to the cloud copy's state object, as another device would.
  // Must be a self-contained arrow function: it is serialised and run inside the workspace page.
  setCloudField: (state, field, value) => {
    state.reflection = Object.assign({}, state.reflection, { [field]: value });
  }
};
// Pediatrics (inline script in index.html): the reflection is a set of #ref* textareas saved by a "Save reflection"
// button, which writes every field from the page.
const pediatricsAdapter = {
  storagePrefix: (instance, slug) => `mentoro_training_${instance}_${slug}_`,
  baselineField: 'refAreas',
  orphanField: 'refLimited',
  savedText: 'Saved to MENTORO cloud',
  connectedPattern: /Connected · cloud state loaded|Saved to MENTORO cloud/,
  async edit(child, field, text) {
    await child.click('[data-view="progress"]');
    await child.fill(`#${field}`, text);
    await child.click('button:has-text("Save reflection")');
  },
  async read(child, field) {
    await child.click('[data-view="progress"]');
    return child.inputValue(`#${field}`);
  },
  setCloudField: (state, field, value) => {
    state.reflection = Object.assign({}, state.reflection, { [field]: value });
  }
};
// General Surgery (inline script in index.html): status is a notice element, the local copy is split across
// mentoro_v4_* keys, and the sync marker/backups use keys in the same family.
const generalSurgeryAdapter = {
  storagePrefix: (instance) => `mentoro_training_${instance}_`,
  metaName: 'mentoro_v4_sync_meta',
  backupName: 'mentoro_v4_unsynced_backups',
  statusSelector: '#cloud-sync-notice',
  baselineField: 'refAreas',
  orphanField: 'refLimited',
  savedText: 'Saved to this training’s secure cloud logbook',
  connectedPattern: /Cloud logbook (loaded|connected)|Saved to this training’s secure cloud logbook/,
  async edit(child, field, text) {
    await child.click('button[data-view="progress"]:visible');
    await child.fill(`#${field}`, text);
    await child.click('button:has-text("Save reflection")');
  },
  async read(child, field) {
    await child.click('button[data-view="progress"]:visible');
    return child.inputValue(`#${field}`);
  },
  setCloudField: (state, field, value) => {
    state.reflection = Object.assign({}, state.reflection, { [field]: value });
  },
  readLocalState: (prefix) => {
    const read = (name, fallback) => JSON.parse(localStorage.getItem(prefix + 'mentoro_v4_' + name) || fallback);
    return { sessions: read('sessions', '[]'), cases: read('cases', '[]'), procedures: read('procedures', '[]'), roadmap: read('roadmap', '{}'), emergency: read('emergency', '[]'), reflection: read('reflection', '{}') };
  }
};
const ADAPTERS = {
  // Medical Oncology uses the same reflection form, notice and storage keys as General Surgery.
  'medical-oncology': generalSurgeryAdapter,
  'general-surgery': generalSurgeryAdapter,
  pediatrics: pediatricsAdapter,
  // Anesthesia & ICU uses the same #ref* reflection form and wording as Pediatrics.
  'anesthesia-icu': pediatricsAdapter,
  cardiology: cardiologyAdapter,
  neurology: cardiologyAdapter,
  ophthalmology: cardiologyAdapter,
  orthopedics: cardiologyAdapter,
  gastroenterology: cardiologyAdapter,
  obgyn: cardiologyAdapter,
  ent: cardiologyAdapter,
  'ophthalmology-clinical': cardiologyAdapter,
  'pediatric-surgery': cardiologyAdapter,
  'dermatology': cardiologyAdapter,
  'urology': cardiologyAdapter,
  'psychiatry': cardiologyAdapter,
  'radiology': cardiologyAdapter,
  'nephrology': cardiologyAdapter,
  'pulmonology': cardiologyAdapter,
  'endocrinology-and-diabetes': cardiologyAdapter,
  'rheumatology': cardiologyAdapter,
  'hematology': cardiologyAdapter,
  'infectious-diseases': cardiologyAdapter,
  'emergency-medicine': cardiologyAdapter,
  'ophthalmology-student': cardiologyAdapter
};
const adapter = ADAPTERS[SLUG];
if (!adapter) throw new Error(`no bridge-reload adapter for "${SLUG}" (known: ${Object.keys(ADAPTERS).join(', ')})`);
const port = Number(process.env.MENTORO_BRIDGE_TEST_PORT || 4179);
const baseUrl = `http://127.0.0.1:${port}`;

const INSTANCE = '11111111-2222-4333-8444-555555555555';
const CLOUD_KEY = `cloud_${INSTANCE}`;
const PREFIX = adapter.storagePrefix(INSTANCE, SLUG);
const STATUS_SELECTOR = adapter.statusSelector || '#syncStatus';
const META_KEY = `${PREFIX}${adapter.metaName || 'sync_meta'}`;
const BACKUP_KEY = `${PREFIX}${adapter.backupName || 'unsynced_backups'}`;
const MARKER = 'ORPHANED-MARKER-123';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

const server = createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, baseUrl);
    let file;
    if (pathname === '/parent.html') {
      file = stubFile;
    } else {
      file = resolve(publicRoot, '.' + decodeURIComponent(pathname));
      if (file !== publicRoot && !file.startsWith(publicRoot + sep)) throw new Error('outside public/');
    }
    const body = await readFile(file);
    response.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
});
await new Promise((resolveListen) => server.listen(port, '127.0.0.1', resolveListen));

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.MENTORO_CHROMIUM_PATH || undefined,
  args: process.env.MENTORO_CHROMIUM_NO_SANDBOX ? ['--no-sandbox'] : []
});

const waitFor = (page, predicate, argument, timeout = 15000) => page.waitForFunction(predicate, argument, { timeout });
const cloudOf = (parent) => parent.evaluate((key) => JSON.parse(localStorage.getItem(key) || '{}'), CLOUD_KEY);
const statusOf = (page) => page.textContent(STATUS_SELECTOR);
const readJson = (page, key) => page.evaluate((storageKey) => JSON.parse(localStorage.getItem(storageKey) || 'null'), key);

async function openLogbook(context, parent, buttonSelector) {
  const [child] = await Promise.all([context.waitForEvent('page'), parent.click(buttonSelector)]);
  await child.waitForLoadState('load');
  return child;
}
const editReflection = (child, field, text) => adapter.edit(child, field, text);

// A fresh workspace + logbook with an acknowledged baseline edit; then the workspace tab is reloaded
// while the logbook window stays open, and an edit is entered that the workspace can no longer receive.
async function orphanScenario(context, query = '') {
  const parent = await context.newPage();
  await parent.goto(`${baseUrl}/parent.html?logbook=${SLUG}${query}`);
  const child = await openLogbook(context, parent, '#openBtn');
  await waitFor(child, (source) => new RegExp(source).test(window.__bridgeStatusNode()?.textContent || ''), adapter.connectedPattern.source);
  await editReflection(child, adapter.baselineField, 'BASELINE-EDIT acknowledged before reload');
  await waitFor(parent, (key) => (JSON.parse(localStorage.getItem(key) || '{}').revision || 0) >= 2, CLOUD_KEY);
  const revBefore = (await cloudOf(parent)).revision;
  await parent.reload();
  await parent.waitForLoadState('load');
  await editReflection(child, adapter.orphanField, `${MARKER} entered after parent reload`);
  return { parent, child, revBefore };
}
const waitForWarning = (child) => waitFor(child, () => {
  const node = window.__bridgeStatusNode();
  return node.classList.contains('error') && node.textContent.includes('Not saved to the cloud');
});
const cloudHasMarker = (parent, revisionAbove = 0) => waitFor(parent, (args) => {
  const cloud = JSON.parse(localStorage.getItem(args.key) || '{}');
  return cloud.revision > args.revision && JSON.stringify(cloud.state).includes(args.marker);
}, { key: CLOUD_KEY, revision: revisionAbove, marker: MARKER });

const scenarios = {
  // The workspace is reloaded; the logbook must say so and the edit must survive the next open.
  async A(check, context) {
    const { parent, child, revBefore } = await orphanScenario(context);
    await child.waitForTimeout(2500);
    const early = await statusOf(child);
    check('A1 an unacknowledged edit never claims a cloud save', !early.includes(adapter.savedText), JSON.stringify(early));
    await waitForWarning(child);
    check('A2 a visible "not saved to the cloud" error appears', true, JSON.stringify(await statusOf(child)));
    const meta = await readJson(child, META_KEY);
    check('A3 the unsynced marker is persisted next to the local cache', Boolean(meta && meta.dirty === true), JSON.stringify(meta));
    const cloud = await cloudOf(parent);
    check('A4 the cloud does not have the edit yet', cloud.revision === revBefore && !JSON.stringify(cloud.state).includes(MARKER), `revision ${cloud.revision}`);

    const reopened = await openLogbook(context, parent, '#reopenBtn');
    await waitFor(reopened, () => Boolean(document.getElementById('recoveryNotice')));
    const limited = await adapter.read(reopened, adapter.orphanField);
    const confident = await adapter.read(reopened, adapter.baselineField);
    check('A5 the reopened logbook restored the unsynced edit', limited.includes(MARKER), JSON.stringify(limited));
    check('A6 the reopened logbook kept the acknowledged edit', confident.includes('BASELINE-EDIT'), JSON.stringify(confident));
    await cloudHasMarker(parent, revBefore);
    check('A7 the restored edit reached the cloud', true, `revision ${(await cloudOf(parent)).revision}`);
    await waitFor(reopened, (saved) => window.__bridgeStatusNode()?.textContent.includes(saved) &&
      (document.getElementById('recoveryNotice')?.textContent || '').includes('restored and saved'), adapter.savedText);
    const after = await readJson(reopened, META_KEY);
    check('A8 after the acknowledgement the marker is clean and the notice confirms the save', Boolean(after && after.dirty === false), JSON.stringify(after));
  },

  // The cloud also changed elsewhere: keep both versions and let the trainee choose.
  async B(check, context) { await conflictScenario(check, context, 'restore'); },
  async C(check, context) { await conflictScenario(check, context, 'keep'); },

  // PostgreSQL jsonb returns object keys in a different order; recovery must still be recognised.
  async E(check, context) {
    const { parent, child, revBefore } = await orphanScenario(context);
    await waitForWarning(child);
    await child.close();
    await parent.evaluate((key) => {
      const reorder = (value) => {
        if (Array.isArray(value)) return value.map(reorder);
        if (value && typeof value === 'object') {
          const out = {};
          Object.keys(value).reverse().forEach((name) => { out[name] = reorder(value[name]); });
          return out;
        }
        return value;
      };
      const cloud = JSON.parse(localStorage.getItem(key));
      cloud.state = reorder(cloud.state);
      localStorage.setItem(key, JSON.stringify(cloud));
    }, CLOUD_KEY);
    const reopened = await openLogbook(context, parent, '#reopenBtn');
    await waitFor(reopened, () => Boolean(document.getElementById('recoveryNotice') || document.getElementById('conflictNotice')));
    const kind = await reopened.evaluate(() => (document.getElementById('recoveryNotice') ? 'recovery' : 'conflict'));
    check('E1 reordered cloud keys are still recognised as unchanged (no false conflict)', kind === 'recovery', kind);
    await cloudHasMarker(parent, revBefore);
    check('E2 the edit reached the cloud', true, `revision ${(await cloudOf(parent)).revision}`);
  },

  // The save landed but its acknowledgement was lost: nothing to recover, no noise.
  async F(check, context) {
    const { parent, child } = await orphanScenario(context);
    await waitForWarning(child);
    await child.close();
    await parent.evaluate(({ cloudKey, prefix, reader }) => {
      const cloud = JSON.parse(localStorage.getItem(cloudKey));
      cloud.state = (new Function('prefix', `return (${reader})(prefix);`))(prefix);
      cloud.revision += 1;
      localStorage.setItem(cloudKey, JSON.stringify(cloud));
    }, { cloudKey: CLOUD_KEY, prefix: PREFIX, reader: (adapter.readLocalState || defaultReadLocalState).toString() });
    const reopened = await openLogbook(context, parent, '#reopenBtn');
    await waitFor(reopened, (source) => new RegExp(source).test(window.__bridgeStatusNode()?.textContent || ''), adapter.connectedPattern.source);
    const kept = await adapter.read(reopened, adapter.orphanField);
    const quiet = (await reopened.$('#recoveryNotice')) === null && (await reopened.$('#conflictNotice')) === null;
    const meta = await readJson(reopened, META_KEY);
    check('F1 identical local and cloud state: edit kept, no notices, marker clean', kept.includes(MARKER) && quiet && Boolean(meta && meta.dirty === false),
      JSON.stringify({ keptEdit: kept.includes(MARKER), quiet, dirty: meta && meta.dirty }));
  },

  // The fixed workspace (src/main.js re-adopts the logbook window it opened) saves an edit made after the workspace reload
  // without the logbook window being closed and reopened.
  async G(check, context) {
    const { parent, child } = await orphanScenario(context, '&adopt=1');
    await cloudHasMarker(parent);
    await waitFor(child, (source) => new RegExp(source).test(window.__bridgeStatusNode()?.textContent || ''), adapter.savedText);
    const status = await statusOf(child);
    const meta = await readJson(child, META_KEY);
    const stillThere = await adapter.read(child, adapter.orphanField);
    check('G1 after a workspace reload the open logbook window is re-adopted and its edit reaches the cloud', true, `revision ${(await cloudOf(parent)).revision}`);
    check('G2 the logbook confirms the save, keeps the edit and the marker is clean', status.includes(adapter.savedText) && stillThere.includes(MARKER) && Boolean(meta && meta.dirty === false), JSON.stringify({ status, kept: stillThere.includes(MARKER), dirty: meta && meta.dirty }));
  },

  // A healthy workspace still confirms saves, and no false warning appears later.
  async D(check, context) {
    const parent = await context.newPage();
    await parent.goto(`${baseUrl}/parent.html?logbook=${SLUG}`);
    const child = await openLogbook(context, parent, '#openBtn');
    await waitFor(child, (source) => new RegExp(source).test(window.__bridgeStatusNode()?.textContent || ''), adapter.connectedPattern.source);
    await editReflection(child, adapter.baselineField, 'LIVE-PARENT-EDIT');
    await waitFor(parent, (key) => JSON.stringify(JSON.parse(localStorage.getItem(key) || '{}').state).includes('LIVE-PARENT-EDIT'), CLOUD_KEY);
    await waitFor(child, (saved) => window.__bridgeStatusNode()?.textContent.includes(saved) && !window.__bridgeStatusNode().classList.contains('error'), adapter.savedText);
    const meta = await readJson(child, META_KEY);
    check('D1 healthy workspace: edit acknowledged, status saved, marker clean', Boolean(meta && meta.dirty === false), JSON.stringify(await statusOf(child)));
    await child.waitForTimeout(9500);
    check('D2 no false "not saved" warning appears later', !(await statusOf(child)).includes('Not saved'), JSON.stringify(await statusOf(child)));
  }
};

async function conflictScenario(check, context, choice) {
  const tag = choice === 'restore' ? 'B' : 'C';
  const { parent, child } = await orphanScenario(context);
  await waitForWarning(child);
  await child.close();
  // Another device saved in the meantime.
  const elsewhere = await parent.evaluate(({ key, field, patch }) => {
    const cloud = JSON.parse(localStorage.getItem(key));
    cloud.state = (new Function('state', 'field', 'value', `(${patch})(state, field, value); return state;`))(cloud.state, field, 'CLOUD-ELSEWHERE');
    cloud.revision += 1;
    localStorage.setItem(key, JSON.stringify(cloud));
    return true;
  }, { key: CLOUD_KEY, field: adapter.baselineField, patch: adapter.setCloudField.toString() });
  if (!elsewhere) throw new Error('could not change the cloud copy');
  const reopened = await openLogbook(context, parent, '#reopenBtn');
  await waitFor(reopened, () => Boolean(document.getElementById('conflictNotice')));
  const shownConfident = await adapter.read(reopened, adapter.baselineField);
  const shownLimited = await adapter.read(reopened, adapter.orphanField);
  check(`${tag}1 the cloud version is shown while a conflict is pending`, shownConfident === 'CLOUD-ELSEWHERE' && shownLimited === '', JSON.stringify({ shownConfident, shownLimited }));
  const backups = await reopened.evaluate((key) => localStorage.getItem(key) || '', BACKUP_KEY);
  check(`${tag}2 the device edits are preserved in a backup`, backups.includes(MARKER), `backup contains the edit: ${backups.includes(MARKER)}`);

  if (choice === 'restore') {
    await reopened.click('#restoreDeviceEdits');
    const restored = await adapter.read(reopened, adapter.orphanField);
    check('B3 "Restore my device edits" brings the edit back', restored.includes(MARKER), JSON.stringify(restored));
    await cloudHasMarker(parent, 0);
    check('B4 the restored edit reached the cloud', true, `revision ${(await cloudOf(parent)).revision}`);
  } else {
    reopened.once('dialog', (dialog) => dialog.accept());
    await reopened.click('#keepCloudVersion');
    const kept = await adapter.read(reopened, adapter.orphanField);
    const cloud = await cloudOf(parent);
    check('C3 "Keep the cloud version" leaves the cloud and the form untouched', kept === '' && !JSON.stringify(cloud.state).includes(MARKER), `revision ${cloud.revision}`);
  }
  const left = JSON.parse(await reopened.evaluate((key) => localStorage.getItem(key) || '[]', BACKUP_KEY));
  check(`${tag}5 the resolved backup is removed and the notice is gone`, left.length === 0 && (await reopened.$('#conflictNotice')) === null, `backups left: ${left.length}`);
}

const outcomes = await Promise.all(Object.entries(scenarios).map(async ([name, run]) => {
  const results = [];
  const check = (label, ok, detail) => results.push({ label, ok: Boolean(ok), detail });
  const context = await browser.newContext();
  await context.addInitScript(() => { try { localStorage.setItem('mentoro_safety_notice_ack_v1', '1'); } catch (_) {} }); // the first-open patient-data notice has its own test
  await context.addInitScript((selector) => {
    window.__bridgeStatusNode = () => document.querySelector(selector);
  }, STATUS_SELECTOR);
  try {
    await run(check, context);
  } catch (error) {
    check(`${name} scenario completed`, false, error.message.split('\n')[0]);
  } finally {
    await context.close();
  }
  return results;
}));

await browser.close();
server.close();

const all = outcomes.flat().sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }));
for (const result of all) console.log(`${result.ok ? 'PASS' : 'FAIL'} | ${result.label} | ${result.detail}`);
const failed = all.filter((result) => !result.ok);
console.log(`\n${all.length - failed.length}/${all.length} bridge-reload checks passed for ${SLUG}.`);
if (failed.length) process.exitCode = 1;
