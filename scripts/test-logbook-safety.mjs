import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

// Every standalone logbook: first-open patient-data notice, "Clear data on this device" with confirmation,
// license activation kept after clearing. The four newer multi-file logbooks also get accessibility checks.
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const all = ['anesthesia-icu', 'cardiology', 'general-surgery', 'medical-oncology', 'neurology', 'ophthalmology', 'orthopedics', 'gastroenterology', 'obgyn', 'ent', 'ophthalmology-student', 'pediatrics'];
const a11y = ['orthopedics', 'gastroenterology', 'obgyn', 'ent', 'ophthalmology-student'];
const slugs = process.argv.slice(2).length ? process.argv.slice(2) : all;
const shotDir = process.env.SAFETY_SHOT_DIR;
if (shotDir) mkdirSync(shotDir, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const browser = await chromium.launch();
try {
  for (const slug of slugs) {
    const base = join(repo, 'vercel-logbooks', slug);
    const srv = createServer((q, r) => {
      let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      const f = join(base, p);
      if (!existsSync(f) || p === '/sw.js') { r.writeHead(404); return r.end('nf'); }
      r.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f));
    }).listen(0);
    const port = srv.address().port;
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
    await ctx.route('https://fake.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify({ ok: true, licenseId: 'l', deviceId: 'd', deviceToken: 't', traineeLabel: 'Test Trainee', licenseHint: 'ABCD1234', validUntil: new Date(Date.now() + 7 * 864e5).toISOString(), expiresAt: null, deviceCount: 1 }) }));
    await ctx.route('**/api/license/config', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ supabaseUrl: 'https://fake.supabase.co', publishableKey: 'x', functionName: 'f' }) }));
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForSelector('#licenseCodeInput', { timeout: 15000 });
    // The notice must not cover the license gate.
    assert.equal(await page.locator('#mfs-notice').count(), 0, `${slug}: notice must wait for the license gate`);
    await page.fill('#licenseCodeInput', 'MTR-AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH');
    await page.click('#licenseActivateButton');
    await page.waitForSelector('#mentoroLicenseGate', { state: 'detached', timeout: 10000 });
    await page.waitForSelector('#mfs-notice', { timeout: 6000 });
    const text = await page.innerText('#mfs-notice');
    assert.match(text, /name, ID number/i, `${slug}: notice wording`);
    assert.equal(await page.getAttribute('#mfs-notice .mfs-box', 'aria-modal'), 'true');
    if (shotDir) await page.screenshot({ path: `${shotDir}/${slug}-notice.png` });
    await page.click('#mfs-notice button');
    assert.equal(await page.locator('#mfs-notice').count(), 0);
    // On desktop the floating Photos button must not cover the sidebar controls.
    const overlaps = await page.evaluate(() => {
      const pill = document.querySelector('.mp-pill'); if (!pill) return 0;
      const pr = pill.getBoundingClientRect();
      return [...document.querySelectorAll('.sidebar button, .sidebar a, #mfsClearButton')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && !(q.right < pr.left || q.left > pr.right || q.bottom < pr.top || q.top > pr.bottom); }).length;
    });
    assert.equal(overlaps, 0, `${slug}: the Photos button covers sidebar controls`);
    // Seed device data, then try to clear it.
    await page.evaluate(() => { localStorage.setItem('mentoro_training_x_demo_sessions', '[{"a":1}]'); localStorage.setItem('mentoro_theme', 'dark'); });
    await page.click('#mfsClearButton');
    await page.waitForSelector('#mfs-clear');
    if (shotDir) await page.screenshot({ path: `${shotDir}/${slug}-clear.png` });
    await page.click('#mfs-clear .mfs-btn:not(.danger)');
    assert.equal(await page.locator('#mfs-clear').count(), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem('mentoro_training_x_demo_sessions')), '[{"a":1}]', `${slug}: cancel must keep data`);
    await page.click('#mfsClearButton');
    await page.waitForSelector('#mfs-clear');
    await Promise.all([page.waitForNavigation(), page.click('#mfs-clear .mfs-btn.danger')]);
    assert.equal(await page.evaluate(() => localStorage.getItem('mentoro_training_x_demo_sessions')), null, `${slug}: clear must remove data`);
    assert.equal(await page.evaluate(() => localStorage.getItem('mentoro_theme')), 'dark', `${slug}: theme kept`);
    const keys = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('mentoro-local-logbooks'); r.onsuccess = () => { const q = r.result.transaction('records').objectStore('records').getAllKeys(); q.onsuccess = () => res(q.result.map(String)); }; r.onerror = () => res([]); }));
    assert.ok(keys.some((k) => k.startsWith('license:')), `${slug}: license activation must survive clearing (keys: ${keys.join(',')})`);
    // The acknowledgement survives, so the notice does not return.
    await page.waitForTimeout(1500);
    assert.equal(await page.locator('#mfs-notice').count(), 0, `${slug}: notice shown once`);
    if (a11y.includes(slug)) {
      const html = readFileSync(join(base, 'index.html'), 'utf8');
      const css = readFileSync(join(base, 'style.css'), 'utf8');
      assert.match(html, /class="skip-link"/); assert.match(html, /<nav class="navigation" aria-label=/);
      assert.match(html, /id="syncStatus"[^>]*role="status"/); assert.match(html, /id="roadSearch"[^>]*aria-label=/);
      assert.match(css, /prefers-reduced-motion:\s*reduce/); assert.match(css, /:focus-visible/);
    }
    assert.deepEqual(errors, [], `${slug}: page errors ${errors.join(' | ')}`);
    console.log(`${slug}: notice, clear-with-confirmation, license kept${a11y.includes(slug) ? ', accessibility' : ''} passed`);
    await ctx.close(); srv.close();
  }
  console.log('MENTORO logbook safety check passed.');
} finally { await browser.close(); }
