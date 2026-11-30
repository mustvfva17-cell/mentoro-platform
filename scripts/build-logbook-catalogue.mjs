import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

// Generates src/logbook-catalogue.json: roadmap totals per student logbook, read from the running logbooks
// (window.MentoroLogbook.items()), so legacy single-file logbooks are exact. `--check` fails on drift.
// The college ophthalmology logbook is a private copy and is deliberately not listed.
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(repo, 'src/logbook-catalogue.json');
const slugs = ['anesthesia-icu', 'cardiology', 'general-surgery', 'medical-oncology', 'neurology', 'orthopedics', 'gastroenterology', 'obgyn', 'ent', 'ophthalmology-student', 'pediatrics'];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const browser = await chromium.launch();
const result = {};
try {
  for (const slug of slugs) {
    const base = join(repo, 'vercel-logbooks', slug);
    const srv = createServer((q, r) => {
      let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      const f = join(base, p);
      if (!existsSync(f) || p === '/sw.js') { r.writeHead(404); return r.end('nf'); }
      r.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f));
    }).listen(0);
    const ctx = await browser.newContext();
    await ctx.route('https://fake.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify({ ok: true, licenseId: 'l', deviceId: 'd', deviceToken: 't', traineeLabel: 'T', licenseHint: 'ABCD1234', validUntil: new Date(Date.now() + 7 * 864e5).toISOString(), expiresAt: null, deviceCount: 1 }) }));
    await ctx.route('**/api/license/config', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ supabaseUrl: 'https://fake.supabase.co', publishableKey: 'x', functionName: 'f' }) }));
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${srv.address().port}/`);
    if (await page.waitForSelector('#licenseCodeInput', { timeout: 8000 }).then(() => true, () => false)) {
      await page.fill('#licenseCodeInput', 'MTR-AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH');
      await page.click('#licenseActivateButton');
      await page.waitForSelector('#mentoroLicenseGate', { state: 'detached', timeout: 10000 });
    }
    await page.waitForFunction(() => window.MentoroLogbook && window.MentoroLogbook.items().length > 0, null, { timeout: 15000 });
    result[slug] = await page.evaluate(() => {
      const t = window.MentoroLogbook.items().filter((i) => i.tier !== '\u2014' && i.tier !== '-');
      return { total: t.length, core: t.filter((i) => i.tier === 'Core').length };
    });
    await ctx.close(); srv.close();
  }
} finally { await browser.close(); }
const text = JSON.stringify(result, null, 2) + '\n';
if (process.argv.includes('--check')) {
  const current = existsSync(out) ? readFileSync(out, 'utf8') : '';
  if (current !== text) { console.error('src/logbook-catalogue.json is out of date. Run: node scripts/build-logbook-catalogue.mjs'); process.exit(1); }
  console.log('Logbook catalogue is up to date.');
} else { writeFileSync(out, text); console.log('Wrote', out); }
