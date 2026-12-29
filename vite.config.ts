import { copyFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    react(),
    { name: 'copy-styles', closeBundle: () => copyFileSync('src/styles.css', 'dist/styles.css') },
  ],
  publicDir: false,
  build: {
    lib: {
      entry: { index: 'src/index.ts', core: 'src/core/index.ts', server: 'server/index.ts' },
      formats: ['es'],
    },
    rollupOptions: { external: ['react', 'react-dom', 'react/jsx-runtime', 'react-dom/client', 'hls.js'] },
    minify: false,
  },
  test: { environment: 'jsdom', include: ['test/{unit,native}/**/*.test.{ts,tsx}'] },
});
