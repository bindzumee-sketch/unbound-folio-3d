import { defineConfig } from 'vite';
import { injectServiceWorker } from './tools/pwa.js';

function pwaPlugin() {
  let outDir = 'dist';
  return {
    name: 'folio-pwa',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      injectServiceWorker(outDir);
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [pwaPlugin()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'] }
      }
    }
  },
  server: { host: true }
});
