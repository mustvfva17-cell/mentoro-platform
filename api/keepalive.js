// Daily keep-alive, called by the Vercel cron in vercel.json.
// A Supabase free project pauses after a week without activity, which takes the whole site down.
// This runs one tiny read against the project's REST API (a real database query, no user data) so the project counts as active.
export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store, max-age=0');
  response.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'method_not_allowed' });
  }

  // When CRON_SECRET is set in Vercel, the platform sends it as a bearer token on cron calls. Require it then.
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.authorization !== `Bearer ${secret}`) {
    return response.status(401).json({ error: 'unauthorized' });
  }

  // The browser app reads VITE_SUPABASE_*, the server functions read SUPABASE_*. Production has had these point at different
  // projects, so keep every distinct configured project awake instead of trusting one pair.
  const pairs = [
    [process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY],
    [process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY]
  ].filter(([url, key]) => url && key);
  const seen = new Set();
  const targets = pairs.filter(([url]) => (seen.has(url) ? false : seen.add(url)));
  if (!targets.length) {
    return response.status(503).json({ error: 'supabase_configuration_missing' });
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

  // The run succeeds when at least one project was reached; the body lists every project so a dead one is visible in the logs.
  const reached = results.some((r) => r.ok);
  return response.status(reached ? 200 : 502).json({ ok: reached, checkedAt: new Date().toISOString(), projects: results });
}
