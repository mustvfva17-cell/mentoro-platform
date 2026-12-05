#!/usr/bin/env node
// Photo attachments on the licensed standalone builds (vercel-logbooks/<slug>) at 390px.
// Per slug: open the case form, require the photo box and the patient-identifier warning, attach a
// large JPEG that carries an EXIF segment, cover part of it, and require: warning gate before the picker,
// stored blob re-encoded without EXIF and within 1600px / 400 KB, entry keeps only the photo id,
// photo is still attached when the entry is edited, and the gallery lists it.
// Usage: node scripts/test-logbook-photos.mjs [slug ...]  (MENTORO_CHROMIUM_NO_SANDBOX=1 for local sandboxes)
import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const all = ['anesthesia-icu', 'cardiology', 'general-surgery', 'medical-oncology', 'neurology', 'ophthalmology', 'orthopedics', 'gastroenterology', 'obgyn', 'ent', 'ophthalmology-student', 'ophthalmology-clinical', 'infectious-diseases', 'hematology', 'rheumatology', 'endocrinology-and-diabetes', 'pulmonology', 'nephrology', 'radiology', 'psychiatry', 'urology', 'dermatology', 'pediatric-surgery', 'pediatrics'];
const slugs = process.argv.slice(2).length ? process.argv.slice(2) : all;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const shotDir = process.env.FLOW_SHOT_DIR;
const failures = [];

const browser = await chromium.launch({ args: process.env.MENTORO_CHROMIUM_NO_SANDBOX ? ['--no-sandbox'] : [] });
for (const slug of slugs) {
  const fail = (m) => failures.push(`${slug}: ${m}`);
  const base = path.join(root, 'vercel-logbooks', slug);
  const server = createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(base, p);
    if (!f.startsWith(base) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
    res.end(fs.readFileSync(f));
  }).listen(0);
  const port = server.address().port;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('mentoro_safety_notice_ack_v1', '1'); } catch (_) {} }); // the first-open patient-data notice has its own test
  await ctx.route('**/api/license/config', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ supabaseUrl: 'https://fake.supabase.co', publishableKey: 'x', functionName: 'mentoro-license' }) }));
  await ctx.route('https://fake.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify({ ok: true, licenseId: 'l', deviceId: 'd', deviceToken: 't', traineeLabel: 'Test Trainee', licenseHint: 'ABCD1234', validUntil: new Date(Date.now() + 7 * 864e5).toISOString(), expiresAt: null, deviceCount: 1 }) }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForSelector('#licenseCodeInput', { timeout: 15000 });
  await page.fill('#licenseCodeInput', 'MTR-AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH');
  await page.click('#licenseActivateButton');
  await page.waitForSelector('#mentoroLicenseGate', { state: 'detached', timeout: 10000 });
  await page.waitForTimeout(400);

  const openCase = (edit) => page.evaluate((e) => {
    if (typeof window.openModal === 'function') { window.openModal('case', e ? 0 : null); return 'global'; }
    const b = e ? document.querySelector('[data-edit][data-type="case"]') : document.querySelector('[data-add="case"]');
    if (!b) return 'none';
    b.click(); return 'click';
  }, edit);
  const how = await openCase(false);
  if (how === 'none') { fail('could not open the case form'); await ctx.close(); server.close(); continue; }
  await page.waitForSelector('.mp-box', { timeout: 5000 }).catch(() => fail('photo box missing from the case form'));
  if (!(await page.$('input[name=photoIds]'))) fail('hidden photoIds field missing');
  const warnText = await page.evaluate(() => (document.querySelector('.mp-box .mp-warn') || {}).textContent || '');
  if (!/names|IDs|faces/i.test(warnText)) fail('identifier warning missing in the form');

  // JPEG with an EXIF segment (fake GPS marker), 3000x2000
  const jpeg = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 3000; c.height = 2000;
    const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 3000, 2000); g.addColorStop(0, '#2a6'); g.addColorStop(1, '#a24'); x.fillStyle = g; x.fillRect(0, 0, 3000, 2000);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${i % 360},70%,50%)`; x.fillRect((i * 37) % 3000, (i * 91) % 2000, 20, 20); }
    const b = new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95))).arrayBuffer());
    const exif = new TextEncoder().encode('Exif\0\0MM\0*GPSLatitudeSECRET');
    const seg = new Uint8Array(4 + exif.length); seg[0] = 0xff; seg[1] = 0xe1; seg[2] = (exif.length + 2) >> 8; seg[3] = (exif.length + 2) & 255; seg.set(exif, 4);
    const out = new Uint8Array(b.length + seg.length); out.set(b.slice(0, 2), 0); out.set(seg, 2); out.set(b.slice(2), 2 + seg.length);
    return Array.from(out);
  });
  const buf = Buffer.from(jpeg);
  if (!buf.includes('GPSLatitudeSECRET')) fail('test image lost its EXIF marker');

  await page.click('.mp-addpick');
  await page.waitForSelector('.mp-ov .mp-warn', { timeout: 3000 }).catch(() => fail('warning gate did not appear before the picker'));
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await page.screenshot({ path: path.join(shotDir, `${slug}-warn.png`) }); }
  const gateText = await page.$eval('.mp-ov .mp-warn', (e) => e.textContent).catch(() => '');
  if (slug === 'obgyn' && !/intimate/i.test(gateText)) fail('the OB/GYN photo warning must forbid intimate-area photos');
  if (slug !== 'obgyn' && /intimate/i.test(gateText)) fail('only OB/GYN uses the intimate-area warning');
  const goDisabled = await page.$eval('.mp-ov .mp-primary', (b) => b.disabled).catch(() => null);
  if (goDisabled !== true) fail('Choose photo must stay disabled until the confirmation is ticked');
  await page.check('.mp-ov .mp-check input');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.click('.mp-ov .mp-primary')]);
  await chooser.setFiles({ name: 'record.jpg', mimeType: 'image/jpeg', buffer: buf });
  await page.waitForSelector('.mp-cv', { timeout: 8000 }).catch(() => fail('cover editor did not open'));
  const box = await page.$eval('.mp-cv', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }).catch(() => null);
  if (box) {
    await page.mouse.move(box.x + box.w * 0.1, box.y + box.h * 0.1); await page.mouse.down();
    await page.mouse.move(box.x + box.w * 0.5, box.y + box.h * 0.3, { steps: 4 }); await page.mouse.up();
    const covered = await page.$eval('.mp-count', (e) => e.textContent);
    if (!/1 covered/.test(covered)) fail(`cover box not recorded (${covered})`);
    if (shotDir) await page.screenshot({ path: path.join(shotDir, `${slug}-editor.png`) });
    await page.click('.mp-ov .mp-primary');
  }
  await page.waitForSelector('.mp-cell img', { timeout: 8000 }).catch(() => fail('thumbnail did not appear'));
  const ids = await page.$eval('input[name=photoIds]', (i) => i.value);
  if (!/^ph-/.test(ids) || ids.includes(',')) fail(`photoIds field wrong: ${ids}`);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over > 0) fail(`form with photo overflows by ${over}px`);
  if (shotDir) { await page.evaluate(() => document.querySelector('.mp-box').scrollIntoView({ block: 'center' })); await page.screenshot({ path: path.join(shotDir, `${slug}-form.png`) }); }

  const stored = await page.evaluate((id) => new Promise((resolve) => {
    const names = []; indexedDB.databases().then(async (dbs) => {
      const d = dbs.find((x) => x.name.startsWith('mentoro_photos:')); if (!d) return resolve(null);
      const r = indexedDB.open(d.name); r.onsuccess = () => { const g = r.result.transaction('photos').objectStore('photos').get(id); g.onsuccess = async () => {
        const rec = g.result; if (!rec) return resolve(null);
        const bytes = new Uint8Array(await rec.blob.arrayBuffer()); const txt = new TextDecoder('latin1').decode(bytes);
        resolve({ size: rec.bytes, w: rec.w, h: rec.h, exif: txt.includes('Exif') || txt.includes('GPSLatitude'), type: rec.blob.type });
      }; };
    });
  }), ids);
  if (!stored) fail('photo is not in IndexedDB');
  else {
    if (stored.exif) fail('stored photo still contains EXIF');
    if (Math.max(stored.w, stored.h) > 1600) fail(`stored photo too large: ${stored.w}x${stored.h}`);
    if (stored.size > 420 * 1024) fail(`stored photo too heavy: ${stored.size}`);
    if (stored.type !== 'image/jpeg') fail(`stored type ${stored.type}`);
  }

  // save the entry, then edit it
  await page.evaluate(() => { const f = document.querySelector('input[name=photoIds]').form; const n = f.elements.presentation; if (n) n.value = 'Photo test case'; const g = f.elements.guardianConsentStatus; if (g) g.selectedIndex = 2 > g.options.length - 1 ? g.options.length - 1 : 1; const r = f.elements.role; if (r && r.options) r.value = 'Observed'; });
  await page.evaluate(() => document.querySelector('input[name=photoIds]').form.requestSubmit());
  await page.waitForTimeout(600);
  const how2 = await openCase(true);
  if (how2 === 'none') fail('could not reopen the case for editing');
  else {
    await page.waitForSelector('.mp-box', { timeout: 5000 }).catch(() => fail('photo box missing on edit'));
    await page.waitForTimeout(400);
    const n = await page.$$eval('.mp-cell img', (l) => l.length);
    const v = await page.$eval('input[name=photoIds]', (i) => i.value);
    if (n !== 1 || v !== ids) fail(`edit lost the photo (cells ${n}, ids "${v}")`);
  }
  await page.evaluate(() => window.MentoroPhotos.openGallery());
  await page.waitForSelector('.mp-gal .mp-item', { timeout: 4000 }).catch(() => fail('gallery does not list the photo'));
  if (shotDir) await page.screenshot({ path: path.join(shotDir, `${slug}-gallery.png`) });
  if (errors.length) fail(`page errors: ${errors.join(' | ')}`);
  console.log(`${slug}: ${failures.some((f) => f.startsWith(slug + ':')) ? 'FAIL' : 'ok'}`);
  await ctx.close();
  server.close();
}
await browser.close();
if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
console.log('MENTORO photo attachment check passed.');
