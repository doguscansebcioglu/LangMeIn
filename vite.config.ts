import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';

const enableHttps =
  !process.env.VITEST && process.env.VITE_DISABLE_HTTPS !== 'true';

export default defineConfig({
  server: {
    allowedHosts: ['.ts.net', 'desktop-1jlnm1c'],
  },
  preview: {
    allowedHosts: ['.ts.net', 'desktop-1jlnm1c'],
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-genai',
              test: /@google\/genai/,
            },
            {
              name: 'vendor-dexie',
              test: /dexie/,
            },
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|lucide-react)/,
            },
            {
              name: 'curriculum-guides',
              test: /src[\\/]content[\\/]/,
            },
          ],
        },
      },
    },
  },
  plugins: [
    ...(enableHttps
      ? [
          basicSsl({
            name: 'langmein-local',
            domains: ['localhost', '127.0.0.1', '100.65.55.121', 'desktop-1jlnm1c'],
            ttlDays: 365,
          }),
        ]
      : []),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'icon.svg',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'pwa-maskable-512x512.png',
      ],
      manifest: {
        id: '/',
        name: 'LangMeIn',
        short_name: 'LangMeIn',
        description:
          'Local-first AI language learning with live voice tutoring and spaced repetition',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#4f46e5',
        background_color: '#f8fafc',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
      devOptions: {
        enabled: true,
      },
    }),
  ],
});
