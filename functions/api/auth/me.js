// Cloudflare Pages Functions port of api/auth/me.js (Vercel).
//
// Same contract, same status codes, same bodies. The Vercel handler used
// @supabase/supabase-js createClient().auth.getUser(token), which is a GET to
// /auth/v1/user with the project key and the caller's bearer token. This does
// that call directly so the function has no npm dependency to bundle.
//
// Deliberate difference: none in behaviour. Environment variable names are the
// same (SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY), read from context.env.

function send(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8'
    }
  });
}

export async function onRequest({ request, env }) {
  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
      status: 405,
      headers: {
        Allow: 'GET',
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json; charset=utf-8'
      }
    });
  }

  const supabaseUrl = env.SUPABASE_URL;
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    return send(503, { error: 'auth_configuration_missing' });
  }

  const authorization = request.headers.get('authorization') || '';
  const match = authorization.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) {
    return send(401, { error: 'authentication_required' });
  }

  try {
    const endpoint = new URL('/auth/v1/user', supabaseUrl);
    const upstream = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: publishableKey,
        Authorization: 'Bearer ' + match[1],
        Accept: 'application/json'
      }
    });

    if (!upstream.ok) {
      // getUser() reports an error for any non-2xx; the handler maps that to 401.
      return send(401, { error: 'invalid_or_expired_session' });
    }

    const user = await upstream.json().catch(() => null);
    if (!user || !user.id) {
      return send(401, { error: 'invalid_or_expired_session' });
    }

    return send(200, {
      authenticated: true,
      user: {
        id: user.id,
        email: user.email ?? null,
        emailVerified: Boolean(user.email_confirmed_at)
      }
    });
  } catch {
    // Avoid returning provider details, tokens, or internal errors to clients.
    return send(503, { error: 'auth_verification_unavailable' });
  }
}
