// Not a port of a Vercel handler: an addition that only exists because Pages
// serves index.html for any path it does not recognise. Without this, a request
// to a missing /api/* route comes back 200 text/html, which is exactly how the
// license config fetch failed silently before functions/api existed. Here an
// unmatched /api/* path answers a JSON 404 instead, like an API should.
//
// Drop this file if the static fallback behaviour is preferred; nothing else
// depends on it.
export async function onRequest(context) {
  const response = await context.next();
  const contentType = response.headers.get('content-type') || '';
  if (response.status === 200 && contentType.includes('text/html')) {
    return new Response(JSON.stringify({ error: 'not_found' }), {
      status: 404,
      headers: {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json; charset=utf-8'
      }
    });
  }
  return response;
}
