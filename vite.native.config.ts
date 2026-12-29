import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The app version stands on its own, so nothing for a web page, such as hls.js, ends up in an app.
export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: 'dist/native',
    lib: { entry: { index: 'src/native/index.ts' }, formats: ['es'] },
    rollupOptions: { external: [/^react($|\/)/, /^react-native/, 'expo-video', '@react-native-async-storage/async-storage'] },
    minify: false,
  },
});
