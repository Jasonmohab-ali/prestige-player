import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The admin sits next to the standalone player, so one Worker serves both.
export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: { port: 5189, proxy: { '/api': 'http://localhost:8787', '/files': 'http://localhost:8787' } },
  build: { outDir: '../dist/standalone/admin', emptyOutDir: true },
});
