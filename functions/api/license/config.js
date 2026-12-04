// Cloudflare Pages Functions port of api/license/config.js (Vercel).
//
// Vercel-specific piece that does NOT carry over: the handler pins one Preview
// branch (VERCEL_ENV === 'preview' && VERCEL_GIT_COMMIT_REF ===
// 'fix/licensed-pilot-followups') to the Supabase Development project. Pages has
// no VERCEL_ENV or VERCEL_GIT_COMMIT_REF, and Cloudflare preview deployments of
// this project would all share one environment. Rather than guess at a preview
// identity, the Development pin is now an explicit opt-in: set
// LICENSE_PILOT_DEV=true in a Pages environment that must use Development.
// Everything else (status codes, validation, response shape) is unchanged.

export async function onRequest({ request, env }) {
  const baseHeaders = {
    'Cache-Control': 'no-store, max-age=0',
    'Content-Type': 'application/json; charset=utf-8'
  };

  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
      status: 405,
      headers: { ...baseHeaders, Allow: 'GET' }
    });
  }

  const developmentPreview = env.LICENSE_PILOT_DEV === 'true';

  const supabaseUrl = developmentPreview
    ? 'https://ocsgokwtfwhgeintsokr.supabase.co'
    : (env.SUPABASE_URL || env.VITE_SUPABASE_URL);
  const publishableKey = developmentPreview
    ? 'sb_publishable_9Za7C-wblrwqXIPPT2dT-w_2DWWg1nT'
    : (env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY);

  if (!supabaseUrl || !publishableKey) {
    return new Response(JSON.stringify({ error: 'license_configuration_missing' }), {
      status: 503,
      headers: baseHeaders
    });
  }

  try {
    const url = new URL(supabaseUrl);
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.supabase.co')) {
      return new Response(JSON.stringify({ error: 'license_configuration_invalid' }), {
        status: 503,
        headers: baseHeaders
      });
    }

    return new Response(JSON.stringify({
      supabaseUrl: url.origin,
      publishableKey,
      functionName: 'mentoro-license'
    }), { status: 200, headers: baseHeaders });
  } catch {
    return new Response(JSON.stringify({ error: 'license_configuration_invalid' }), {
      status: 503,
      headers: baseHeaders
    });
  }
}
