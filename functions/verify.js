// The public training-record check at /verify.
//
// Pages resolves an extensionless path to its .html file, so this route would work
// without a Function. It exists so /verify, /verify/ and /verify/<code> all answer
// with the same page: without it, a path Pages does not recognise falls back to
// index.html, and the verifier would land in the portal instead of the record.
export async function onRequestGet(context) {
  return serveSheet(context);
}

async function serveSheet(context) {
  const asset = await context.env.ASSETS.fetch(new URL('/verify.html', context.request.url));
  return new Response(asset.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache'
    }
  });
}
