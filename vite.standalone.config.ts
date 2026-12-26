import { defineConfig } from 'vite';

// De losse build gebruikt Preact in plaats van React, zodat een gewone webpagina geen React hoeft te laden.
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: {
      'react/jsx-runtime': 'preact/jsx-runtime',
      'react-dom/client': 'preact/compat/client',
      'react-dom': 'preact/compat',
      react: 'preact/compat',
    },
  },
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'dist/standalone',
    lib: { entry: 'src/standalone/index.tsx', formats: ['es'], fileName: () => 'prestige-player.js' },
    rollupOptions: { output: { chunkFileNames: '[name].js' } },
  },
});
