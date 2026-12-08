import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({ command }) => {
  return {
    // Django serves the SPA entry point and collects the generated assets.
    base: command === 'build' ? '/static/frontend/' : '/',
    build: {
      outDir: path.resolve(import.meta.dirname, '../backend/static/frontend'),
      emptyOutDir: true,
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // Keep local React -> Django requests same-origin for session cookies.
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8000',
          // The API is local to the Vite host. Normalize the Host/Origin so
          // Django's development allow-lists also work when the UI is opened
          // from Vite's LAN URL (for example, http://172.20.x.x:3000).
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyRequest, request) => {
              if (request.headers.origin) {
                proxyRequest.setHeader('origin', 'http://localhost:3000');
              }
            });
          },
        },
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
