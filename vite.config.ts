/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { VitePWA } from 'vite-plugin-pwa';
import { encoderCache } from './src/encoderCache.ts';

// Isolation cross-origin aussi en développement, comme en production (public/_headers) :
// sans elle, AVIF et Oxipng retombent sur un seul cœur et les différences passent inaperçues.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // Fichier externe plutôt que script en ligne : la CSP refuse 'unsafe-inline'.
      injectRegister: 'script-defer',
      // Pas de mise à jour forcée : recharger la page perdrait les images en cours. La nouvelle
      // version prend la main quand tous les onglets de Proteus sont fermés.
      registerType: 'prompt',
      manifest: {
        name: 'Proteus',
        short_name: 'Proteus',
        description: 'Convertir et compresser des images dans le navigateur, sans les envoyer nulle part.',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // L'application et le redimensionnement (190 ko) sont gardés d'emblée. Les encodeurs, eux,
        // ne sont téléchargés qu'au premier usage de leur format (3,5 Mo pour l'AVIF), et le lecteur
        // HEIC (1,5 Mo) qu'au premier HEIC, dans un navigateur qui ne sait pas le lire.
        globPatterns: [
          '**/*.{js,css,html,svg,png,woff2,webmanifest}',
          'assets/{squoosh_resize,squooshhqx,jsquash_magic_kernel}_bg-*.wasm',
        ],
        // L'image de partage ne sert qu'aux réseaux sociaux, jamais à l'application.
        globIgnores: ['og.png'],
        navigateFallback: 'index.html',
        clientsClaim: true,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith('.wasm'),
            handler: 'CacheFirst',
            // Une version par module suffit ; les anciennes, d'un déploiement précédent, s'en vont.
            options: { cacheName: encoderCache, expiration: { maxEntries: 8 } },
          },
        ],
      },
    }),
  ],
  server: { headers: isolationHeaders },
  // En module ES, les import() du worker restent des fichiers séparés, chargés à la demande ;
  // au format par défaut (IIFE), tous les encodeurs seraient inclus dans le worker.
  worker: { format: 'es' },
  // Les petites polices seraient incluses en data: dans le CSS, ce que la CSP refuse (font-src 'self').
  build: { assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          exclude: ['src/**/*.browser.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'browser',
          include: ['src/**/*.browser.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
