// /verify/<code>. Same page as /verify; the browser reads the code off the path.
export async function onRequestGet(context) {
  const asset = await context.env.ASSETS.fetch(new URL('/verify.html', context.request.url));
  return new Response(asset.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache'
    }
  });
}
