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
//   mentors.html   the public doctors page, reached at /mentors (Cloudflare Pages
//                  resolves the extensionless path; vercel.json rewrites it)
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        portal: resolve(__dirname, 'index.html'),
        workspace: resolve(__dirname, 'workspace.html'),
        verify: resolve(__dirname, 'verify.html'),
        mentors: resolve(__dirname, 'mentors.html')
      }
    }
  }
});
