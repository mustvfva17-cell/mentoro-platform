#!/usr/bin/env node
// 390px check of the MENTORO Flow layer on the licensed standalone builds (vercel-logbooks/<slug>).
// For each slug: activate with a stubbed license service, then require the bottom navigation, the
// primary Log button, no horizontal overflow, and every visible control at least 44px high and wide.
// Also opens the Log sheet and fails on any control below 44px inside it.
// Usage: node scripts/test-logbook-flow-mobile.mjs [slug ...]  (MENTORO_CHROMIUM_NO_SANDBOX=1 for local sandboxes)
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
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForSelector('#licenseCodeInput', { timeout: 15000 });
  await page.fill('#licenseCodeInput', 'MTR-AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH');
  await page.click('#licenseActivateButton');
  await page.waitForSelector('#mentoroLicenseGate', { state: 'detached', timeout: 10000 });
  await page.waitForSelector('.mf-nav .mf-log', { timeout: 10000 }).catch(() => {});

  const probe = () => page.evaluate(() => {
    const own = (e) => ((e.type === 'checkbox' || e.type === 'radio') && e.closest('label')) || e;
    const els = [...document.querySelectorAll('button,a[href],input,select,textarea')].filter((e) => {
      const r = own(e).getBoundingClientRect();
      return r.width > 0 && r.height > 0 && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden' && !e.classList.contains('mf-hidden-select') && e.type !== 'hidden' && e.type !== 'file';
    });
    return {
      hasNav: !!document.querySelector('.mf-nav'), hasLog: !!document.querySelector('.mf-nav .mf-log'),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      small: els.filter((e) => { const r = own(e).getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((e) => `${e.id || e.className || e.tagName}(${Math.round(own(e).getBoundingClientRect().width)}x${Math.round(own(e).getBoundingClientRect().height)})`),
    };
  });
  const home = await probe();
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await page.screenshot({ path: path.join(shotDir, `${slug}-home.png`) }); }
  if (!home.hasNav || !home.hasLog) failures.push(`${slug}: Flow bottom navigation is missing`);
  if (home.overflow > 0) failures.push(`${slug}: home overflows horizontally by ${home.overflow}px`);
  if (home.small.length) failures.push(`${slug}: home has controls under 44px: ${home.small.join(', ')}`);

  // The Entries sheet must list each entry type once (the page can carry two sets of view buttons).
  await page.click('.mf-nav [data-mf="entries"]');
  await page.waitForTimeout(300);
  const entryTexts = await page.$$eval('.mf-sheet .mf-item span', (n) => n.map((e) => e.textContent.trim()));
  if (shotDir) await page.screenshot({ path: path.join(shotDir, `${slug}-entries.png`) });
  if (!entryTexts.length || new Set(entryTexts).size !== entryTexts.length) failures.push(`${slug}: Entries sheet is empty or repeats items: ${entryTexts.join(', ')}`);
  await page.click('.mf-scrim', { position: { x: 10, y: 10 } }).catch(() => {});
  // The real Mentoro logo must be present and loaded in the header.
  const logoOk = await page.evaluate(() => [...document.querySelectorAll('img[src*="mentoro_logo"],img[src*="mentoro_lockup"]')].some((i) => i.complete && i.naturalWidth > 0));
  if (!logoOk) failures.push(`${slug}: the Mentoro logo image is missing or did not load`);
  await page.click('.mf-nav .mf-log');
  await page.waitForTimeout(500);
  const form = await probe();
  if (shotDir) await page.screenshot({ path: path.join(shotDir, `${slug}-log.png`) });
  if (form.overflow > 0) failures.push(`${slug}: log form overflows horizontally by ${form.overflow}px`);
  if (form.small.length) failures.push(`${slug}: log form has controls under 44px: ${form.small.join(', ')}`);
  if (errors.length) failures.push(`${slug}: page errors: ${errors.join(' | ')}`);
  console.log(`${slug}: ${failures.some((f) => f.startsWith(slug + ':')) ? 'FAIL' : 'ok'}`);
  await ctx.close();
  server.close();
}
await browser.close();
if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
console.log('MENTORO Flow mobile check passed.');
