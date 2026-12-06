// Logbook device gate. Runs in front of every /logbooks/* request.
//
// A logbook link alone grants nothing for a specialty the gate is enforcing: the trainee must open
// the logbook from the portal, which gets a one-use ticket; this function trades the ticket for a
// registered device (counted against the trainee's device limit) and a signed HttpOnly cookie.
//
// KILL SWITCHES, any one of them turns the gate into a pass-through:
//   1. Admin sets gate_mode = 'off' (database, effective within ~20 seconds, no deploy).
//   2. A deployment has no LOGBOOK_GATE_SECRET: that deployment refuses gated logbooks outright
//      (default closed). It never passes them through, so a half-configured build cannot be the open one.
//   3. The license service is unreachable or errors: the gate fails OPEN for the status check.
//   4. The specialty is not in gated_specialties (the default is none).
// An unreachable service never locks out a device that already has a cookie either: it keeps
// working for up to 7 days since its last successful check (the existing license grace window).

const COOKIE_PREFIX = 'mnt_lb_';
const RECHECK_MS = 60 * 60 * 1000;
const GRACE_MS = 7 * 24 * 60 * 60 * 1000;
const STATUS_TTL_MS = 20 * 1000;
const COOKIE_MAX_AGE = 60 * 60 * 24 * 400;
const SLUG_RE = /^\/logbooks\/([a-z0-9-]+)(?:\/|$)/;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// Retired directories. The faculty ophthalmology copy and the archived clinical copy must not sit
// on the platform: only the single student ophthalmology specialty belongs there. Both paths send
// the visitor to that specialty, which is gated like every other logbook. Nothing is deleted.
const RETIRED_DIRECTORIES = { ophthalmology: true, 'ophthalmology-clinical': true };
const STUDENT_OPHTHALMOLOGY = '/logbooks/ophthalmology-student/';

let statusCache = { at: 0, value: null };

function randomCode(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const chars = [...bytes].map((b) => CODE_ALPHABET[b & 31]).join('');
  return prefix + chars.match(/.{1,4}/g).join('-');
}

function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(text) {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

async function hmacKey(secret, usage) {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, usage);
}
async function sign(secret, payload) {
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret, ['sign']), new TextEncoder().encode(body)));
  return body + '.' + b64url(mac);
}
async function verify(secret, token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret, ['verify']), fromB64url(parts[1]), new TextEncoder().encode(parts[0]));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

function readCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

function cookieHeader(name, value, slug) {
  return `${name}=${value}; Path=/logbooks/${slug}/; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;
}

async function callEdge(env, request, body) {
  const base = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) throw new Error('config_missing');
  const origin = new URL(base);
  if (origin.protocol !== 'https:' || !origin.hostname.endsWith('.supabase.co')) throw new Error('config_invalid');
  const ip = request.headers.get('cf-connecting-ip') || '';
  const response = await fetch(origin.origin + '/functions/v1/mentoro-license', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, ...(ip ? { 'x-real-ip': ip } : {}) },
    body: JSON.stringify(body)
  });
  const json = await response.json().catch(() => ({}));
  if (response.status >= 500) throw new Error('service_unavailable');
  return { status: response.status, json };
}

async function getStatus(env, request) {
  const now = Date.now();
  if (statusCache.value && now - statusCache.at < STATUS_TTL_MS) return statusCache.value;
  const { status, json } = await callEdge(env, request, { action: 'gate-status' });
  if (status !== 200 || !Array.isArray(json.specialties)) throw new Error('bad_status');
  statusCache = { at: now, value: json };
  return json;
}

const SCREENS = {
  open_from_portal: {
    title: 'افتح اللوجبوك من البوابة',
    text: 'الرابط وحده مش بيفتح اللوجبوك. ادخل على حسابك في البوابة واضغط على فتح اللوجبوك.',
    action: 'الذهاب إلى البوابة'
  },
  device_limit: {
    title: 'وصلت للحد الأقصى من الأجهزة',
    text: 'اللوجبوك ده مفتوح بالفعل على أقصى عدد أجهزة مسموح لحسابك. تواصل مع الأدمن لو محتاج تنقله لجهاز جديد.',
    action: 'الرجوع إلى البوابة'
  },
  revoked: {
    title: 'الوصول غير متاح',
    text: 'تم إيقاف وصولك لهذا اللوجبوك. تواصل مع الأدمن لو شايف إن ده خطأ.',
    action: 'الرجوع إلى البوابة'
  },
  expired: {
    title: 'انتهت الجلسة',
    text: 'لازم تفتح اللوجبوك من البوابة مرة تانية علشان نتأكد من الجهاز.',
    action: 'الذهاب إلى البوابة'
  },
  offline: {
    title: 'مفيش اتصال',
    text: 'مدة الاستخدام بدون اتصال انتهت. اتصل بالإنترنت وافتح اللوجبوك من البوابة.',
    action: 'الذهاب إلى البوابة'
  }
};

function screen(kind, status) {
  const s = SCREENS[kind] || SCREENS.open_from_portal;
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>MENTORO</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:#FAFAF8;color:#101E36;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}
.card{width:100%;max-width:420px;background:#fff;border:1px solid #E6E3DC;border-radius:22px;padding:28px 24px;box-shadow:0 8px 28px rgba(16,30,54,.08)}
.rule{width:34px;height:3px;background:#A92332;border-radius:2px;margin-bottom:16px}
.brand{font-size:12px;letter-spacing:.14em;color:#A92332;font-weight:700;margin-bottom:8px}
h1{font-size:22px;line-height:1.35;margin:0 0 10px}p{font-size:16px;line-height:1.7;margin:0 0 22px;color:#3a475c}
a{display:flex;align-items:center;justify-content:center;min-height:52px;border-radius:10px;background:#1B2430;color:#fff;text-decoration:none;font-weight:700;font-size:16px}
</style></head><body><main class="card"><div class="rule"></div><div class="brand">MENTORO</div>
<h1>${s.title}</h1><p>${s.text}</p><a href="/">${s.action}</a></main></body></html>`;
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' }
  });
}

function blocked(request, kind, status) {
  const accept = request.headers.get('accept') || '';
  if (accept.includes('text/html')) return screen(kind, status);
  return new Response('Forbidden', { status, headers: { 'Cache-Control': 'private, no-store', 'Content-Type': 'text/plain; charset=utf-8' } });
}

async function passThrough(next, setCookie) {
  const response = await next();
  const out = new Response(response.body, response);
  out.headers.set('Cache-Control', 'private, no-store');
  out.headers.set('Vary', 'Cookie');
  if (setCookie) out.headers.append('Set-Cookie', setCookie);
  return out;
}

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const match = SLUG_RE.exec(url.pathname);
  if (!match || match[1] === 'shared') return next();
  const slug = match[1];

  if (RETIRED_DIRECTORIES[slug]) {
    return new Response(null, {
      status: 307,
      headers: { Location: STUDENT_OPHTHALMOLOGY, 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' }
    });
  }

  let status;
  try {
    status = await getStatus(env, request);
  } catch {
    return next(); // licence service unreachable: fail open rather than lock every trainee out
  }
  if (status.mode !== 'enforce' || !status.specialties.includes(slug)) return next();

  // Default closed. If the specialty is gated but this deployment has no signing secret, the gate
  // cannot do its job, and passing the request through would serve the logbook to anyone with the
  // link. Refuse instead: a misconfigured or half-configured deployment must never be the open one.
  const gateSecret = env.LOGBOOK_GATE_SECRET;
  if (!gateSecret || String(gateSecret).length < 32) return blocked(request, 'open_from_portal', 403);

  const secret = gateSecret;
  const cookieName = COOKIE_PREFIX + slug;
  const session = await verify(secret, readCookie(request, cookieName));
  const valid = session && session.s === slug && typeof session.d === 'string' && typeof session.i === 'string' && Number.isFinite(session.v);

  // A fresh launch ticket always wins: it is how a trainee deliberately moves to this device.
  const ticket = url.searchParams.get('t');
  if (ticket && request.method === 'GET') {
    const installationId = valid ? session.i : crypto.randomUUID();
    const deviceToken = valid ? session.d : randomCode('DEV-');
    let result;
    try {
      result = await callEdge(env, request, {
        action: 'gate-exchange', specialtySlug: slug, installationId, deviceToken, ticket
      });
    } catch {
      return next(); // license service down: fail open rather than lock a trainee out
    }
    if (result.status === 200) {
      const clean = new URL(url);
      clean.searchParams.delete('t');
      const cookie = cookieHeader(cookieName, await sign(secret, { s: slug, d: deviceToken, i: installationId, v: Date.now() }), slug);
      return new Response(null, {
        status: 302,
        headers: { Location: clean.pathname + clean.search, 'Set-Cookie': cookie, 'Cache-Control': 'private, no-store' }
      });
    }
    if (result.json && result.json.error === 'device_limit_reached') return screen('device_limit', 403);
    if (result.json && result.json.error === 'access_revoked') return screen('revoked', 403);
    return screen('expired', 403);
  }

  if (!valid) return blocked(request, 'open_from_portal', 403);

  const age = Date.now() - session.v;
  if (age < RECHECK_MS) return passThrough(next, null);

  let result;
  try {
    result = await callEdge(env, request, {
      action: 'gate-validate', specialtySlug: slug, installationId: session.i, deviceToken: session.d
    });
  } catch {
    if (age < GRACE_MS) return passThrough(next, null);
    return blocked(request, 'offline', 403);
  }
  if (result.status === 200) {
    const cookie = cookieHeader(cookieName, await sign(secret, { s: slug, d: session.d, i: session.i, v: Date.now() }), slug);
    return passThrough(next, cookie);
  }
  if (result.status === 429) return age < GRACE_MS ? passThrough(next, null) : blocked(request, 'offline', 403);
  return blocked(request, 'revoked', 403);
}
