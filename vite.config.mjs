import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import levelEditorSavePlugin from './scripts/level-editor-save-plugin.mjs';

const accountPort = process.env.ZYRION_LOCAL_ACCOUNT_PORT ?? '18888';
if (process.env.VITE_LOCAL_ACCOUNT === '1'
  && (!/^\d+$/.test(accountPort) || Number(accountPort) < 1 || Number(accountPort) > 65535)) {
  throw new Error('Invalid local account server port.');
}

export default defineConfig({
  plugins: [levelEditorSavePlugin()],
  server: {
    proxy: process.env.VITE_LOCAL_ACCOUNT === '1'
      ? { '/api/local-account.php': { target: `http://127.0.0.1:${accountPort}`, changeOrigin: false } }
      : undefined,
  },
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
