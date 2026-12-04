// Cloudflare Pages Functions port of api/keepalive.js (Vercel).
//
// The logic is the same: one tiny read against every configured Supabase
// project so a free-tier project does not pause after a week of inactivity.
//
// What does NOT carry over: Vercel runs this from the `crons` entry in
// vercel.json (17 3 * * *). Cloudflare Pages Functions have no cron triggers.
// On Cloudflare this endpoint is only reachable by something that calls it:
// either an external scheduler with the CRON_SECRET bearer token, or a separate
// Worker with a Cron Trigger that fetches this URL. Until one of those exists,
// the Vercel cron is still the only thing keeping the project awake, so do not
// remove vercel.json's crons entry on the strength of this file.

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

  // When CRON_SECRET is set, the caller must send it as a bearer token.
  const secret = env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: baseHeaders
    });
  }

  // Keep every distinct configured project awake, not just one pair.
  const pairs = [
    [env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY],
    [env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY]
  ].filter(([url, key]) => url && key);
  const seen = new Set();
  const targets = pairs.filter(([url]) => (seen.has(url) ? false : seen.add(url)));
  if (!targets.length) {
    return new Response(JSON.stringify({ error: 'supabase_configuration_missing' }), {
      status: 503,
      headers: baseHeaders
    });
  }

  const results = await Promise.all(targets.map(async ([supabaseUrl, publishableKey]) => {
    try {
      const base = new URL(supabaseUrl);
      if (base.protocol !== 'https:' || !base.hostname.endsWith('.supabase.co')) {
        return { project: base.hostname, ok: false, error: 'configuration_invalid' };
      }
      const target = new URL('/rest/v1/specialties?select=id&limit=1', base.origin);
      const result = await fetch(target, {
        headers: { apikey: publishableKey, Authorization: `Bearer ${publishableKey}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(15000)
      });
      // Any answer below 500 means the database was reached and woken.
      return { project: base.hostname, ok: result.status < 500, supabaseStatus: result.status };
    } catch {
      return { project: 'unreachable', ok: false, error: 'unreachable' };
    }
  }));

  const reached = results.some((r) => r.ok);
  return new Response(JSON.stringify({
    ok: reached,
    checkedAt: new Date().toISOString(),
    projects: results
  }), { status: reached ? 200 : 502, headers: baseHeaders });
}
