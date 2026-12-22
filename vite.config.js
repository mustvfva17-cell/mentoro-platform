import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Three entry points, all in the same deployment.
//
//   index.html     the Arabic trainee/admin portal, the front door at /
//   workspace.html the original platform workspace, reached at /workspace
//                  (rewritten by public/_redirects on Cloudflare Pages and by
//                  vercel.json on Vercel, so its bookmarked URL still works)
//   verify.html    the public training-record check, reached at /verify and
//                  /verify/<code> (a Pages Function serves it under a code,
//                  vercel.json rewrites it on Vercel)
//
// mentors.html is no longer built: the public doctors page was removed on 2026-12-06
// and /mentors now redirects to the portal home (public/_redirects, vercel.json).
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        portal: resolve(__dirname, 'index.html'),
        workspace: resolve(__dirname, 'workspace.html'),
        verify: resolve(__dirname, 'verify.html'),
        apply: resolve(__dirname, 'apply.html')
      }
    }
  }
});
