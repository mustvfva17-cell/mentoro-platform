import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

// The standalone General Surgery logbook must be installable and must open offline after one visit.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'vercel-logbooks/general-surgery');
const port = Number(process.env.MENTORO_PWA_TEST_PORT || 4182);
const baseUrl = `http://127.0.0.1:${port}`;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

const manifest = JSON.parse(await readFile(resolve(root, 'manifest.webmanifest'), 'utf8'));
assert.equal(manifest.display, 'standalone');
assert.equal(manifest.start_url, '/');
assert.ok(manifest.icons.some((i) => i.sizes === '192x192') && manifest.icons.some((i) => i.sizes === '512x512'), 'manifest needs 192 and 512 icons');
assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'), 'manifest needs a maskable icon');
const swSource = await readFile(resolve(root, 'sw.js'), 'utf8');
assert.match(swSource, /pathname\.startsWith\('\/api\/'\)\) return;/, 'service worker must never intercept /api/*');
const vercel = JSON.parse(await readFile(resolve(root, 'vercel.json'), 'utf8'));
assert.ok(vercel.headers.some((h) => h.source === '/sw.js' && h.headers.some((x) => /no-cache/.test(x.value))), 'sw.js must be served with no-cache');

const server = createServer(async (request, response) => {
  const path = new URL(request.url, baseUrl).pathname;
  if (path.startsWith('/api/')) { response.statusCode = 503; response.end('offline-test'); return; }
  try {
    const file = path === '/' ? 'index.html' : path.slice(1);
    const body = await readFile(resolve(root, file));
    response.statusCode = 200;
    response.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream');
    response.end(body);
  } catch { response.statusCode = 404; response.end('not found'); }
});
await new Promise((ok, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', ok); });

let browser;
try {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(baseUrl + '/');
  const manifestHref = await page.getAttribute('link[rel="manifest"]', 'href');
  assert.equal(manifestHref, '/manifest.webmanifest');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.evaluate(async () => { for (let i = 0; i < 50 && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 100)); });
  // Reload once so the page is fetched under service worker control, then go offline.
  await page.reload();
  const cached = await page.evaluate(async () => (await caches.keys()).length > 0);
  assert.ok(cached, 'service worker must create a shell cache');
  await context.setOffline(true);
  await page.reload();
  const title = await page.title();
  assert.match(title, /General Surgery Logbook/, 'logbook must open offline');
  assert.deepEqual(errors, [], `page errors: ${errors.join(' | ')}`);
  console.log('General Surgery PWA: installable manifest and offline open passed.');
} finally {
  await browser?.close();
  server.close();
}
