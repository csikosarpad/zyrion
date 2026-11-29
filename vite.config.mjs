import { defineConfig } from 'vite';

export default defineConfig({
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
