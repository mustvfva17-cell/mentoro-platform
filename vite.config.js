import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Two entry points: the existing platform workspace (index.html) and the Arabic
// trainee/admin portal (portal.html). Both ship in the same deployment.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        portal: resolve(__dirname, 'portal.html')
      }
    }
  }
});
