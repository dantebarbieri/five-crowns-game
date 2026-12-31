import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';

// Set both to run a second copy next to another one.
const port = Number(process.env.WEB_PORT ?? 5183);
const api = Number(process.env.API_PORT ?? 3101);
// The online server: `cargo run -p five-crowns-server -- --port 3101`.
const proxy = { '/api': { target: `http://127.0.0.1:${api}`, ws: true, xfwd: true } };

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Five Crowns',
        short_name: 'Five Crowns',
        description: 'An unofficial fan version of the Five Crowns card game.',
        start_url: '/',
        display: 'standalone',
        theme_color: '#1f4d40',
        background_color: '#f3f1ea',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        importScripts: ['/party-takeover.js'],
        globPatterns: ['**/*.{js,css,html,wasm,png,svg,woff2}'],
        navigateFallback: '/index.html',
        // A party link needs the server anyway, so it always opens the newest version.
        // So does a shared replay, which is not to be kept on the device either.
        navigateFallbackDenylist: [/^\/api\//, /^\/party\//, /^\/shared\//],
      },
    }),
  ],
  worker: { format: 'es' },
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  server: { port, strictPort: true, proxy },
  preview: { port, strictPort: true, proxy },
  build: { target: 'esnext' },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/setup-tests.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
});
