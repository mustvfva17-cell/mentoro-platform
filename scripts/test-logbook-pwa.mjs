import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

// Every standalone logbook (except General Surgery, which has its own test) must be installable and open offline after one visit.
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const all = ['anesthesia-icu', 'cardiology', 'neurology', 'ophthalmology', 'orthopedics', 'gastroenterology', 'obgyn', 'ent', 'ophthalmology-student', 'ophthalmology-clinical', 'infectious-diseases', 'hematology', 'rheumatology', 'endocrinology-and-diabetes', 'pulmonology', 'nephrology', 'radiology', 'psychiatry', 'urology', 'dermatology', 'pediatric-surgery', 'pediatrics', 'medical-oncology', 'general-surgery'];
const slugs = process.argv.slice(2).length ? process.argv.slice(2) : all;
const shotDir = process.env.PWA_SHOT_DIR;
if (shotDir) mkdirSync(shotDir, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });

const browser = await chromium.launch({ headless: true });
try {
  for (const slug of slugs) {
    const root = resolve(repo, 'vercel-logbooks', slug);
    const manifest = JSON.parse(readFileSync(resolve(root, 'manifest.webmanifest'), 'utf8'));
    assert.equal(manifest.display, 'standalone', `${slug}: standalone display`);
    assert.equal(manifest.start_url, '/');
    assert.match(manifest.short_name, /^Mentoro /, `${slug}: short name`);
    for (const [size, purpose] of [[192, 'any'], [512, 'any'], [512, 'maskable']]) {
      const icon = manifest.icons.find((i) => i.sizes === `${size}x${size}` && i.purpose === purpose);
      assert.ok(icon, `${slug}: ${size} ${purpose} icon`);
      const file = resolve(root, icon.src.slice(1));
      assert.ok(existsSync(file), `${slug}: ${icon.src} exists`);
      assert.deepEqual(pngSize(readFileSync(file)), { w: size, h: size }, `${slug}: ${icon.src} real size`);
    }
    assert.ok(existsSync(resolve(root, 'icons/apple-touch-icon.png')));
    assert.ok(existsSync(resolve(root, 'favicon.ico')), `${slug}: favicon.ico`);
    const sw = readFileSync(resolve(root, 'sw.js'), 'utf8');
    assert.match(sw, /pathname\.startsWith\('\/api\/'\)\) return;/, `${slug}: service worker must never intercept /api/*`);
    const vercel = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'));
    assert.ok(vercel.headers.some((h) => h.source === '/sw.js' && h.headers.some((x) => /no-cache/.test(x.value))), `${slug}: sw.js no-cache`);
    const html = readFileSync(resolve(root, 'index.html'), 'utf8');
    const shell = JSON.parse(sw.match(/const SHELL = (\[.*?\]);/s)[1].replace(/'/g, '"'));
    for (const f of shell) if (f !== '/') assert.ok(existsSync(resolve(root, f.slice(1))), `${slug}: shell file ${f} exists`);
    for (const u of html.matchAll(/(?:src|href)="(\.?\/[^"#]+)"/g)) {
      const p = u[1].replace(/^\./, '');
      if (p.startsWith('/api/')) continue;
      assert.ok(shell.includes(p), `${slug}: ${p} is used by the page but is not in the offline shell`);
    }

    const server = createServer(async (request, response) => {
      const path = new URL(request.url, 'http://x').pathname;
      if (path.startsWith('/api/')) { response.statusCode = 503; response.end('offline-test'); return; }
      try {
        const file = path === '/' ? 'index.html' : path.slice(1);
        const body = await readFile(resolve(root, file));
        response.statusCode = 200;
        response.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream');
        response.end(body);
      } catch { response.statusCode = 404; response.end('not found'); }
    });
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const context = await browser.newContext({ viewport: { width: 390, height: 780 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseUrl + '/');
    assert.equal(await page.getAttribute('link[rel="manifest"]', 'href'), '/manifest.webmanifest');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.evaluate(async () => { for (let i = 0; i < 50 && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 100)); });
    await page.reload();
    const missing = await page.evaluate(async (paths) => {
      const out = [];
      for (const key of await caches.keys()) {
        const cache = await caches.open(key);
        for (const p of paths) if (!(await cache.match(p))) out.push(p);
      }
      return out;
    }, shell);
    assert.deepEqual(missing, [], `${slug}: shell files missing from the cache`);
    await context.setOffline(true);
    await page.reload();
    await page.waitForTimeout(600);
    assert.match(await page.title(), /Logbook/, `${slug}: logbook must open offline`);
    const rendered = await page.evaluate(() => document.body.innerText.trim().length);
    assert.ok(rendered > 20, `${slug}: page rendered offline`);
    assert.deepEqual(errors, [], `${slug}: page errors: ${errors.join(' | ')}`);
    if (shotDir) await page.screenshot({ path: `${shotDir}/${slug}-offline.png` });
    console.log(`${slug}: manifest, icons, shell cache (${shell.length} files) and offline open passed`);
    await context.close();
    server.close();
  }
  console.log('MENTORO logbook PWA check passed.');
} finally {
  await browser.close();
}
