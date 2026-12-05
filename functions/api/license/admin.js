// Cloudflare Pages Functions port of api/license/admin.js (Vercel).
//
// Same contract: POST only, a bearer token is required, the request body is
// forwarded to the Supabase Edge Function mentoro-license, and the upstream
// status and JSON body are returned unchanged.
//
// Deliberate differences from the Vercel handler, both mechanical:
// - the body arrives as a stream, so it is read with request.json() instead of
//   Vercel's pre-parsed request.body; a parse failure still returns 400
//   invalid_json.
// - environment variables come from context.env.

function json(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Cache-Control': 'no-store, max-age=0',
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders
    }
  });
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' }, { Allow: 'POST' });
  }

  const authorization = request.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+$/i.test(authorization)) {
    return json(401, { error: 'authentication_required' });
  }

  const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
  const publishableKey =
    env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    env.SUPABASE_PUBLISHABLE_KEY ||
    env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !publishableKey) {
    return json(503, { error: 'license_configuration_missing' });
  }

  let endpoint;
  try {
    const base = new URL(supabaseUrl);
    if (base.protocol !== 'https:' || !base.hostname.endsWith('.supabase.co')) {
      return json(503, { error: 'license_configuration_invalid' });
    }
    endpoint = new URL('/functions/v1/mentoro-license', base.origin);
  } catch {
    return json(503, { error: 'license_configuration_invalid' });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json(400, { error: 'invalid_request' });
  }

  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: publishableKey,
        Authorization: authorization
      },
      body: JSON.stringify(body),
      cache: 'no-store'
    });
    const text = await upstream.text();
    let result;
    try {
      result = JSON.parse(text);
    } catch {
      result = { error: 'license_service_invalid_response' };
    }
    return json(upstream.status, result);
  } catch (error) {
    console.error('License admin proxy failed:', error instanceof Error ? error.message : 'unknown_error');
    return json(502, { error: 'license_service_unreachable' });
  }
}
