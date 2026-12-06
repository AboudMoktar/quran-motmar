import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // « prompt » : l'utilisateur est averti d'une nouvelle version (UpdatePrompt.jsx).
      registerType: 'prompt',
      manifest: {
        name: 'الرابطة الوطنية للقرآن الكريم - الفرع المحلي بمعتمر',
        short_name: 'الرابطة القرآنية',
        description: 'تطبيق إدارة الجمعية القرآنية المحلية بمعتمر',
        theme_color: '#1f645d',
        background_color: '#f8f7f4',
        display: 'standalone',
        start_url: '/',
        dir: 'rtl',
        lang: 'ar',
        orientation: 'portrait',
        scope: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Polices latines/étendues inutiles : seule la police arabe + latine de base est mise en cache.
        globIgnores: ['**/*-cyrillic-*', '**/*-vietnamese-*'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
})
