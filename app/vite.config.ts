import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// GitHub Pages serves the project under this path. Set BASE_PATH=/ for a domain of its own.
const base = process.env.BASE_PATH ?? '/Trees-of-Maldives/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      manifest: {
        id: base,
        name: 'Last Trees of Maldives',
        short_name: 'Last Trees',
        description: 'A public register of the trees still standing in Malé City, and the ones that are gone.',
        lang: 'en',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#0a4d3c',
        theme_color: '#0a4d3c',
        categories: ['education', 'utilities'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
        shortcuts: [{ name: 'Add a tree', url: `${base}add` }],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,woff2,svg}', 'icons/icon-192.png', 'map/*.json'],
        maximumFileSizeToCacheInBytes: 3_000_000,
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith('/data/trees.json'),
            handler: 'NetworkFirst',
            options: { cacheName: 'register', networkTimeoutSeconds: 4 },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/photos/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'photos',
              expiration: { maxEntries: 300, purgeOnQuotaError: true },
            },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
  test: { include: ['tests/unit/**/*.test.ts'] },
})
