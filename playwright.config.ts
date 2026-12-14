import { defineConfig, devices } from '@playwright/test';

// Les tests visent le build servi par Wrangler comme Cloudflare Pages le servira :
// en-têtes de public/_headers (CSP comprise) et retour vers index.html.
const port = '8787';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${port}` },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run build && npx wrangler pages dev dist --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    env: { WRANGLER_SEND_METRICS: 'false' },
  },
});
