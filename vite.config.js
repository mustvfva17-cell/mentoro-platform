import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Two entry points, both in the same deployment.
//
//   index.html     the Arabic trainee/admin portal — the front door at /
//   workspace.html the original platform workspace, reached at /workspace
//                  (rewritten by public/_redirects on Cloudflare Pages and by
//                  vercel.json on Vercel, so its bookmarked URL still works)
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        portal: resolve(__dirname, 'index.html'),
        workspace: resolve(__dirname, 'workspace.html')
      }
    }
  }
});
