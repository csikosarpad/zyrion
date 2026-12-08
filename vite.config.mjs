import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import levelEditorSavePlugin from './scripts/level-editor-save-plugin.mjs';

export default defineConfig({
  plugins: [levelEditorSavePlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-dom/client', 'zustand'],
          'audio-vendor': ['howler'],
        },
      },
    },
  },
});
