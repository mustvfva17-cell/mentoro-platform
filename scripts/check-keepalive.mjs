// Contract check for the daily Supabase keep-alive: vercel.json schedules it and the handler behaves.
import { readFileSync } from 'node:fs';
import handler from '../api/keepalive.js';
import assert from 'node:assert/strict';

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
assert.ok(config.crons?.some((c) => c.path === '/api/keepalive' && /^\S+ \S+ \S+ \S+ \S+$/.test(c.schedule)), 'vercel.json must schedule /api/keepalive');

const run = async (request) => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handler(request, res);
  return res;
};
const realFetch = globalThis.fetch;
const env = { ...process.env };
try {
  delete process.env.CRON_SECRET;
  process.env.SUPABASE_URL = 'https://example-project.supabase.co';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
  let seen;
  globalThis.fetch = async (url, init) => { seen = { url: String(url), init }; return { status: 200 }; };
  let res = await run({ method: 'GET', headers: {} });
  assert.equal(res.code, 200); assert.equal(res.body.ok, true);
  assert.match(seen.url, /^https:\/\/example-project\.supabase\.co\/rest\/v1\/specialties\?/);
  assert.equal(seen.init.headers.apikey, 'sb_publishable_test');
  globalThis.fetch = async () => ({ status: 503 });
  res = await run({ method: 'GET', headers: {} }); assert.equal(res.code, 502);
  globalThis.fetch = async () => { throw new Error('down'); };
  res = await run({ method: 'GET', headers: {} }); assert.equal(res.code, 502);
  res = await run({ method: 'POST', headers: {} }); assert.equal(res.code, 405);
  process.env.CRON_SECRET = 's3cret';
  globalThis.fetch = async () => ({ status: 200 });
  res = await run({ method: 'GET', headers: {} }); assert.equal(res.code, 401);
  res = await run({ method: 'GET', headers: { authorization: 'Bearer s3cret' } }); assert.equal(res.code, 200);
  process.env.SUPABASE_URL = 'https://evil.example.com';
  res = await run({ method: 'GET', headers: { authorization: 'Bearer s3cret' } }); assert.equal(res.code, 503);
  console.log('Keep-alive contract passed: cron scheduled daily, handler reaches Supabase, reports failures, honours CRON_SECRET.');
} finally { globalThis.fetch = realFetch; process.env = env; }
