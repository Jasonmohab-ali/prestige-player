import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Het beheer komt naast de losse speler te staan, zodat één Worker beide levert.
export default defineConfig({
  base: '/beheer/',
  plugins: [react()],
  server: { port: 5189, proxy: { '/api': 'http://localhost:8787', '/files': 'http://localhost:8787' } },
  build: { outDir: '../dist/standalone/beheer', emptyOutDir: true },
});
