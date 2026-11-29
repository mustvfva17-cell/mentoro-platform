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

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    return response.status(503).json({ error: 'supabase_configuration_missing' });
  }

  try {
    const base = new URL(supabaseUrl);
    if (base.protocol !== 'https:' || !base.hostname.endsWith('.supabase.co')) {
      return response.status(503).json({ error: 'supabase_configuration_invalid' });
    }
    const target = new URL('/rest/v1/specialties?select=id&limit=1', base.origin);
    const result = await fetch(target, {
      headers: { apikey: publishableKey, Authorization: `Bearer ${publishableKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(15000)
    });
    // Any answer below 500 means the database was reached and woken. A 5xx or a timeout is reported so the cron run shows as failed.
    if (result.status >= 500) {
      return response.status(502).json({ ok: false, supabaseStatus: result.status });
    }
    return response.status(200).json({ ok: true, supabaseStatus: result.status, checkedAt: new Date().toISOString() });
  } catch {
    return response.status(502).json({ ok: false, error: 'supabase_unreachable' });
  }
}
