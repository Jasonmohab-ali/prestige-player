import { defineConfig } from 'vite';

// The standalone build uses Preact instead of React, so a plain web page does not have to load React.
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
