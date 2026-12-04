// Cloudflare Pages Functions port of api/health.js (Vercel).
// Behaviour is identical: always 200 with the same body and no-store.
export async function onRequest({ request }) {
  const headers = {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8'
  };

  if (request.method === 'HEAD') {
    return new Response(null, { status: 200, headers });
  }

  return new Response(JSON.stringify({
    status: 'ok',
    service: 'mentoro-api',
    stage: 'foundation',
    note: 'Database and authentication integrations are not enabled yet.'
  }), { status: 200, headers });
}
