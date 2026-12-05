import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

// Roadmap linkage on save, per-specialty places, minimum counts, sign-off display and the rotation summary.
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const all = ['ophthalmology-student', 'pediatrics', 'medical-oncology', 'general-surgery', 'anesthesia-icu', 'cardiology', 'orthopedics', 'gastroenterology', 'obgyn', 'ent', 'neurology'];
const slugs = process.argv.slice(2).length ? process.argv.slice(2) : all;
const shotDir = process.env.PROGRESS_SHOT_DIR;
if (shotDir) mkdirSync(shotDir, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const bannedPlaces = { 'ophthalmology-student': ['CCU', 'Cath lab'], 'anesthesia-icu': ['CCU', 'Cath lab'], cardiology: [], orthopedics: ['CCU', 'Cath lab'], gastroenterology: ['CCU', 'Cath lab'], obgyn: ['CCU', 'Cath lab'], ent: ['CCU', 'Cath lab'], neurology: ['Cath lab'] };
const browser = await chromium.launch();
try {
  for (const slug of slugs) {
    const anes = ['anesthesia-icu', 'pediatrics', 'medical-oncology', 'general-surgery'].includes(slug);
    // Surgery and oncology now have the mentor-review path (stable entry ids + reviews getter), so every logbook is tested for sign-off.
    const noReviews = false;
    const legacySingleFile = ['medical-oncology', 'general-surgery'].includes(slug);
    const content = anes ? null : JSON.parse(readFileSync(join(repo, 'vercel-logbooks', slug, 'content.json'), 'utf8'));
    let minItem = anes ? '' : Object.keys(content.minimums)[0];
    const minimum = 3;
    const SUM = anes ? 'summary' : 'view-summary';
    const F = anes ? '#modalForm' : '#entryForm';
    const goView = async (v) => { if (anes) await page.evaluate((x) => go(x), v); else await page.click(`[data-view="${v}"]`); };
    const openAdd = async (type, view) => { await goView(view); if (anes) await page.evaluate((k) => openModal(k), type); else await page.click(`[data-add="${type}"]`); };
    const base = join(repo, 'vercel-logbooks', slug);
    const srv = createServer((q, r) => {
      let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      const f = join(base, p);
      if (!existsSync(f) || p === '/sw.js') { r.writeHead(404); return r.end('nf'); }
      r.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f));
    }).listen(0);
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('mentoro_safety_notice_ack_v1', '1'); } catch (_) {} });
    await ctx.route('https://fake.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify({ ok: true, licenseId: 'l', deviceId: 'd', deviceToken: 't', traineeLabel: 'Test Trainee', licenseHint: 'ABCD1234', validUntil: new Date(Date.now() + 7 * 864e5).toISOString(), expiresAt: null, deviceCount: 1 }) }));
    await ctx.route('**/api/license/config', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ supabaseUrl: 'https://fake.supabase.co', publishableKey: 'x', functionName: 'f' }) }));
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${srv.address().port}/`);
    if (await page.waitForSelector('#licenseCodeInput', { timeout: legacySingleFile ? 7000 : 15000 }).then(() => true, () => false)) {
    await page.fill('#licenseCodeInput', 'MTR-AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH');
    await page.click('#licenseActivateButton');
    await page.waitForSelector('#mentoroLicenseGate', { state: 'detached', timeout: 10000 });
    }
    await page.waitForFunction(() => window.MentoroLogbook && window.MentoroLogbook.items().length > 0, null, { timeout: 8000 }).catch(async (e) => { console.log(await page.evaluate(() => ({ml: !!window.MentoroLogbook, ex: !!window.MentoroExtras, body: document.body.innerText.slice(0, 200)}))); console.log(errors); throw e; });

    if (anes) { minItem = await page.evaluate(() => { const c = window.MentoroLogbook.content.minimums; return Object.keys(c)[0]; }); }
    // Places come from this specialty, not cardiology.
    if (!anes) {
    await openAdd('session', 'sessions');
    const places = await page.$$eval('#entryForm select[name="setting"] option', (o) => o.map((x) => x.value));
    for (const bad of bannedPlaces[slug]) assert.ok(!places.includes(bad), `${slug}: place list must not offer ${bad}`);
    assert.deepEqual(places, content.places, `${slug}: place list`);
    await page.click('#dialogCancel');
    }

    // Save `minimum` cases linked to one roadmap item: the item must count x of y and tick at y.
    for (let i = 1; i <= minimum; i++) {
      await openAdd('case', 'cases');
      if (slug === 'pediatrics') await page.selectOption(`${F} select[name="guardianConsentStatus"]`, { index: 2 });
      await page.fill(`${F} input[name="presentation"]`, `Case ${i}`);
      await page.fill('[data-mx-search]', minItem.split(' ').slice(0, 2).join(' '));
      await page.click(`[data-mx-results] .mx-hit:has-text("${minItem.replace(/"/g, '\\"')}")`);
      assert.equal(await page.locator(`${F} input[name="roadmapIds"]`).count(), 1);
      await page.click(anes ? '#modalForm .btn.primary' : '#entryForm button[type="submit"]');
      const state = await page.evaluate(() => JSON.parse(JSON.stringify(window.MentoroLogbook.data.roadmap)));
      const id = await page.evaluate((t) => window.MentoroLogbook.items().find((x) => x.item === t).id, minItem);
      assert.equal(state['~' + id].n, i, `${slug}: marker count after case ${i}`);
      assert.ok(state['~' + id].date, `${slug}: marker stores the date`);
      assert.equal(state[id] === 'done', i >= minimum, `${slug}: done only at the minimum (${i}/${minimum})`);
    }
    await goView('roadmap');
    await page.fill('#roadSearch', minItem);
    await page.waitForSelector('.mx-prog');
    const prog = await page.innerText('#roadRows .mx-prog');
    assert.match(prog, new RegExp(`${minimum} of ${minimum} done`), `${slug}: progress text`);
    if (!noReviews) assert.match(prog, /Awaiting mentor sign-off/, `${slug}: sign-off state before mentor review`);
    if (shotDir) await page.screenshot({ path: `${shotDir}/${slug}-roadmap.png` });
    // Removing a linked entry drops the count and the automatic tick.
    await goView('cases');
    page.once('dialog', (d) => d.accept());
    await page.click(anes ? '#caseRows [onclick^="removeItem"]' : '#caseRows [data-remove]');
    const id2 = await page.evaluate((t) => window.MentoroLogbook.items().find((x) => x.item === t).id, minItem);
    assert.notEqual(await page.evaluate((i) => window.MentoroLogbook.data.roadmap[i], id2), 'done', `${slug}: auto tick removed when below the minimum`);

    // Mentor sign-off: verified linked entries sign the item off.
    await page.evaluate(() => {
      const l = window.MentoroLogbook; if (!l.reviews) return; l.reviews.length = 0;
      l.data.cases.forEach((c) => l.reviews.push({ item_type: 'case', item_id: c.id, decision: 'VERIFIED', is_current: true }));
    });
    // Summary page.
    if (anes) await page.evaluate(() => closeModal());
    await goView('summary');
    await page.waitForSelector('#' + SUM + ' .mx-bars');
    const summary = await page.innerText('#' + SUM + '');
    assert.match(summary, /Rotation summary/); assert.match(summary, /Still missing/); assert.match(summary, /Mentor final evaluation/);
    if (noReviews) { assert.match(summary, /not available in this logbook yet/); } else {
    assert.match(summary, new RegExp(`Clinical cases\\s*${minimum - 1}`), `${slug}: summary case total`);
    await page.click('[data-mx-final]');
    await page.waitForSelector('#' + SUM + ' .mx-final:has-text("Waiting for your mentor")');
    }
    if (shotDir) await page.screenshot({ path: `${shotDir}/${slug}-summary.png`, fullPage: true });
    assert.deepEqual(errors, [], `${slug}: page errors ${errors.join(' | ')}`);
    console.log(`${slug}: linkage, places, minimum ${minimum}, sign-off, summary passed`);
    await ctx.close(); srv.close();
  }
  console.log('MENTORO logbook progress check passed.');
} finally { await browser.close(); }
