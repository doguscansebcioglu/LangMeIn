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
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'LangMeIn',
        short_name: 'LangMeIn',
        description: 'Local-first AI language learning with spaced repetition',
        theme_color: '#4f46e5',
        background_color: '#f8fafc',
        display: 'standalone',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
});
