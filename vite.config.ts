/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';

// Isolation cross-origin aussi en développement, comme en production (public/_headers) :
// sans elle, AVIF et Oxipng retombent sur un seul cœur et les différences passent inaperçues.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  plugins: [react()],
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
