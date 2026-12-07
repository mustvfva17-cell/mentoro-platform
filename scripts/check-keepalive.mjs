// Contract check for the daily Supabase keep-alive: vercel.json schedules it and the handler behaves.
import { readFileSync } from 'node:fs';
import handler from '../api/keepalive.js';
import assert from 'node:assert/strict';

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
assert.ok(config.crons?.some((c) => c.path === '/api/keepalive' && /^\S+ \S+ \S+ \S+ \S+$/.test(c.schedule)), 'vercel.json must schedule /api/keepalive');

// A second path that does not depend on Vercel. Vercel is the host whose free-plan deploys are
// capped, and production pausing because of that would take the whole platform down.
const workflow = readFileSync(new URL('../.github/workflows/keepalive.yml', import.meta.url), 'utf8');
assert.match(workflow, /^\s*- cron: /m, 'the keep-alive workflow must run on a schedule');
assert.match(workflow, /workflow_dispatch:/, 'the keep-alive workflow must be runnable by hand, so it can be proved to fire');
assert.match(workflow, /mentoro-portal\.pages\.dev\/api\/keepalive/, 'the keep-alive workflow must call the Cloudflare endpoint');

const run = async (request) => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handler(request, res);
  return res;
};
const realFetch = globalThis.fetch;
const env = { ...process.env };
try {
  delete process.env.CRON_SECRET;
  for (const k of ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']) delete process.env[k];
  process.env.VITE_SUPABASE_URL = 'https://app-project.supabase.co';
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_app';
  process.env.SUPABASE_URL = 'https://server-project.supabase.co';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_server';
  const seen = [];
  globalThis.fetch = async (url, init) => { seen.push({ url: String(url), init }); return { status: 200 }; };
  let res = await run({ method: 'GET', headers: {} });
  assert.equal(res.code, 200); assert.equal(res.body.ok, true); assert.equal(res.body.projects.length, 2);
  assert.ok(seen.some((s) => s.url.startsWith('https://app-project.supabase.co/rest/v1/specialties?') && s.init.headers.apikey === 'sb_publishable_app'), 'app project is touched with its own key');
  assert.ok(seen.some((s) => s.url.startsWith('https://server-project.supabase.co/') && s.init.headers.apikey === 'sb_publishable_server'), 'server project is touched with its own key');
  process.env.SUPABASE_URL = process.env.VITE_SUPABASE_URL; seen.length = 0;
  res = await run({ method: 'GET', headers: {} }); assert.equal(seen.length, 1, 'same project configured twice is touched once');
  process.env.SUPABASE_URL = 'https://server-project.supabase.co';
  globalThis.fetch = async (url) => { if (String(url).includes('server-project')) throw new Error('down'); return { status: 200 }; };
  res = await run({ method: 'GET', headers: {} }); assert.equal(res.code, 200); assert.equal(res.body.projects.filter((p) => !p.ok).length, 1);
  globalThis.fetch = async () => ({ status: 503 });
  res = await run({ method: 'GET', headers: {} }); assert.equal(res.code, 502);
  globalThis.fetch = async () => { throw new Error('down'); };
  res = await run({ method: 'GET', headers: {} }); assert.equal(res.code, 502);
  res = await run({ method: 'POST', headers: {} }); assert.equal(res.code, 405);
  process.env.CRON_SECRET = 's3cret';
  globalThis.fetch = async () => ({ status: 200 });
  res = await run({ method: 'GET', headers: {} }); assert.equal(res.code, 401);
  res = await run({ method: 'GET', headers: { authorization: 'Bearer s3cret' } }); assert.equal(res.code, 200);
  process.env.VITE_SUPABASE_URL = 'https://evil.example.com'; process.env.SUPABASE_URL = 'https://evil.example.com';
  res = await run({ method: 'GET', headers: { authorization: 'Bearer s3cret' } }); assert.equal(res.code, 502);
  assert.equal(res.body.projects[0].error, 'configuration_invalid');
  console.log('Keep-alive contract passed: cron scheduled daily, every configured project is touched, failures are reported, CRON_SECRET honoured.');
} finally { globalThis.fetch = realFetch; process.env = env; }
