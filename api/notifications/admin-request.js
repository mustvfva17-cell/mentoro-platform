import { createClient } from '@supabase/supabase-js';

// Tells the reviewer that a trainee is waiting, without a mail provider or a domain.
// The portal calls this after a successful request; the function re-checks the caller's
// own access row with their own token, so a caller cannot announce someone else's
// request or a request that does not exist. The webhook URL stays in server config and
// is never sent to the browser.

function send(response, status, body) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.status(status).json(body);
}

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return send(response, 405, { error: 'method_not_allowed' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const webhookUrl = process.env.ADMIN_REQUEST_WEBHOOK_URL;
  const appUrl = (process.env.PUBLIC_APP_URL || '').replace(/\/+$/, '');

  if (!supabaseUrl || !publishableKey) {
    return send(response, 503, { error: 'auth_configuration_missing' });
  }

  const authorization = request.headers.authorization || '';
  const match = authorization.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) {
    return send(response, 401, { error: 'authentication_required' });
  }

  // The queue row, not the old access row: a request is an intake application now.
  const applicationId = typeof request.body?.applicationId === 'string' ? request.body.applicationId : '';
  if (!/^[0-9a-f-]{36}$/i.test(applicationId)) {
    return send(response, 400, { error: 'application_id_required' });
  }

  try {
    const supabase = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });

    const { data: userData, error: userError } = await supabase.auth.getUser(match[1]);
    if (userError || !userData?.user) {
      return send(response, 401, { error: 'invalid_or_expired_session' });
    }
    const userId = userData.user.id;

    // The function returns one row only when it belongs to the caller.
    const { data: access, error: accessError } = await supabase
      .rpc('my_intake_application', { p_id: applicationId });

    if (accessError) {
      return send(response, 503, { error: 'request_lookup_unavailable' });
    }
    if (!access) {
      return send(response, 404, { error: 'request_not_found' });
    }
    if (!['UNDER_REVIEW', 'WAITING'].includes(access.status)) {
      return send(response, 409, { error: 'request_not_pending' });
    }

    if (!webhookUrl) {
      // Nothing to send to yet. The request itself already succeeded, so this is not an error.
      return send(response, 202, { notified: false, reason: 'webhook_not_configured' });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name,email')
      .eq('id', userId)
      .maybeSingle();

    const specialty = { name_ar: access.specialty_ar, name_en: access.specialty_en };
    const payload = {
      kind: 'trainee_specialty_request',
      applicationId: access.id,
      requestedAt: access.submitted_at,
      traineeName: profile?.full_name || '',
      traineeEmail: profile?.email || userData.user.email || '',
      specialty: specialty.name_ar || specialty.name_en || '',
      queueUrl: appUrl ? `${appUrl}/portal.html` : ''
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const posted = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      if (!posted.ok) {
        return send(response, 202, { notified: false, reason: 'webhook_rejected' });
      }
    } finally {
      clearTimeout(timeout);
    }

    return send(response, 200, { notified: true });
  } catch {
    // Never leak provider details, tokens, or internal errors to the browser.
    return send(response, 202, { notified: false, reason: 'notification_unavailable' });
  }
}
