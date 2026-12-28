import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 3200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          if (id.includes('node_modules/opencc-js')) return 'opencc';
          if (id.includes('/src/data/questions/')) return 'question-bank';
          return undefined;
        },
      },
    },
  },
});
